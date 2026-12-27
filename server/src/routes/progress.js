const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { query, queryOne, queryAll, runTransaction, safeJsonParse } = require('../db/connection');
const { authenticate, requireRole, canViewProject } = require('../middleware/auth');
const { HttpError, isValidDateString, parsePositiveInt } = require('../middleware/validate');
const { recalculateProjectMetrics, todayIso } = require('../services/progressService');
const { logActivity } = require('../services/activityService');
const { broadcastProjectSync } = require('../services/wsHub');

const router = express.Router();
router.use(authenticate);

const VALID_STATUSES = new Set(['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED']);

function signProjectUnlockToken(userId, project) {
  return jwt.sign(
    {
      sub: userId,
      projectId: project.id,
      projectCode: project.code,
      purpose: 'PROJECT_PROGRESS_UNLOCK',
    },
    config.jwtSecret,
    { expiresIn: '2h' }
  );
}

function verifyProjectUnlockToken(token, userId, expectedProjectId) {
  if (!token) {
    throw new HttpError(
      403,
      'Project update sheet is locked. Please verify the Project ID and password first.'
    );
  }
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(
      403,
      'Your project unlock session expired. Please re-enter the Project ID and password.'
    );
  }
  if (
    payload.purpose !== 'PROJECT_PROGRESS_UNLOCK' ||
    Number(payload.sub) !== Number(userId) ||
    Number(payload.projectId) !== Number(expectedProjectId)
  ) {
    throw new HttpError(403, 'Invalid unlock session for this project. Please verify again.');
  }
  return payload;
}

async function getEmployeeProjectSheet(userId, projectId) {
  const project = await queryOne(
    `SELECT id, name, code, description, status, completion_pct, start_date, deadline, is_delayed
     FROM projects WHERE id = $1`,
    [projectId]
  );
  if (!project) throw new HttpError(404, 'Project not found.');

  const rawTasks = await queryAll(
    `SELECT tk.*, s.sprint_number, s.name AS sprint_name, s.status AS sprint_status,
            s.start_date AS sprint_start, s.end_date AS sprint_end, s.completion_pct AS sprint_completion
     FROM task_assignments ta
     JOIN tasks tk ON tk.id = ta.task_id
     JOIN sprints s ON s.id = tk.sprint_id
     WHERE ta.employee_id = $1 AND tk.project_id = $2
     ORDER BY
       CASE tk.status
         WHEN 'BLOCKED' THEN 1
         WHEN 'IN_PROGRESS' THEN 2
         WHEN 'NOT_STARTED' THEN 3
         ELSE 4
       END,
       tk.due_date ASC`,
    [userId, projectId]
  );

  const tasks = rawTasks.map((tk) => ({
    ...tk,
    is_delayed: Boolean(tk.is_delayed),
    required_skills: safeJsonParse(tk.required_skills_json, []),
    dependency_codes: safeJsonParse(tk.dependency_codes_json, []),
  }));

  const history = await queryAll(
    `SELECT dpu.*, tk.task_code, tk.title AS task_title, s.sprint_number, s.name AS sprint_name
     FROM daily_progress_updates dpu
     JOIN tasks tk ON tk.id = dpu.task_id
     JOIN sprints s ON s.id = dpu.sprint_id
     WHERE dpu.employee_id = $1 AND dpu.project_id = $2
     ORDER BY dpu.update_date DESC, dpu.created_at DESC, dpu.id DESC
     LIMIT 50`,
    [userId, projectId]
  );

  return { project, tasks, history };
}

// POST /api/progress/verify-project — unlock employee update sheet using Project ID + password
router.post('/verify-project', requireRole('EMPLOYEE'), async (req, res, next) => {
  try {
    const projectCode = String(req.body?.projectCode || req.body?.project_code || '').trim().toUpperCase();
    const password = String(req.body?.password || '');

    if (!projectCode || !password) {
      throw new HttpError(400, 'Please enter both the Project ID and project password.');
    }

    const project = await queryOne(
      `SELECT id, organization_id, code, name, status, access_password_hash
       FROM projects
       WHERE UPPER(code) = $1 AND organization_id = $2
       LIMIT 1`,
      [projectCode, req.user.organization_id]
    );
    if (!project) {
      throw new HttpError(404, `No product/project found with ID "${projectCode}" in your organization.`);
    }

    const assigned = await queryOne(
      `SELECT 1 AS ok FROM task_assignments ta
       JOIN tasks tk ON tk.id = ta.task_id
       WHERE tk.project_id = $1 AND ta.employee_id = $2
       LIMIT 1`,
      [project.id, req.user.id]
    );
    if (!assigned) {
      throw new HttpError(403, `You do not have tasks assigned on project ${project.code}.`);
    }

    if (!project.access_password_hash) {
      throw new HttpError(
        403,
        `No update password has been set for ${project.code} yet. Please ask your Team Leader to set one.`
      );
    }

    const valid = bcrypt.compareSync(password, project.access_password_hash);
    if (!valid) {
      throw new HttpError(401, 'Incorrect project password. Please check with your Team Leader.');
    }

    const unlockToken = signProjectUnlockToken(req.user.id, project);
    const sheet = await getEmployeeProjectSheet(req.user.id, project.id);

    res.json({
      unlocked: true,
      unlockToken,
      ...sheet,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/progress/sheet/:projectId — load unlocked project update sheet (requires valid unlock token)
router.get('/sheet/:projectId', requireRole('EMPLOYEE'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.projectId, 'project ID');
    const unlockToken = String(req.headers['x-project-unlock-token'] || '').trim();
    verifyProjectUnlockToken(unlockToken, req.user.id, projectId);
    const sheet = await getEmployeeProjectSheet(req.user.id, projectId);
    res.json({ unlocked: true, ...sheet });
  } catch (err) {
    next(err);
  }
});

// POST /api/progress — append immutable daily progress update (Employees only, requires unlocked project token)
router.post('/', requireRole('EMPLOYEE'), async (req, res, next) => {
  try {
    const taskId = parsePositiveInt(req.body?.taskId || req.body?.task_id, 'task ID');
    const workCompleted = String(req.body?.workCompleted || req.body?.work_completed || '').trim();
    const completionPct = Number(req.body?.completionPct ?? req.body?.completion_pct);
    const hoursSpent = Number(req.body?.hoursSpent ?? req.body?.hours_spent);
    const remainingWork = String(req.body?.remainingWork || req.body?.remaining_work || '').trim();
    const blockers = String(req.body?.blockers || '').trim();
    const status = String(req.body?.status || 'IN_PROGRESS').toUpperCase();
    const updateDate = req.body?.updateDate || req.body?.update_date || todayIso();

    if (!workCompleted || workCompleted.length < 5) {
      throw new HttpError(400, 'Please describe the work completed today (at least 5 characters).');
    }
    if (!Number.isFinite(completionPct) || completionPct < 0 || completionPct > 100) {
      throw new HttpError(400, 'Completion percentage must be between 0 and 100.');
    }
    if (!Number.isFinite(hoursSpent) || hoursSpent < 0 || hoursSpent > 24) {
      throw new HttpError(400, 'Hours spent must be between 0 and 24.');
    }
    if (!VALID_STATUSES.has(status)) {
      throw new HttpError(400, 'Status must be NOT_STARTED, IN_PROGRESS, BLOCKED, or COMPLETED.');
    }
    if (!isValidDateString(updateDate)) {
      throw new HttpError(400, 'Invalid update date (expected YYYY-MM-DD).');
    }

    const task = await queryOne(
      `SELECT tk.*, p.team_id, p.organization_id, p.name AS project_name, ta.employee_id
       FROM tasks tk
       JOIN projects p ON p.id = tk.project_id
       JOIN task_assignments ta ON ta.task_id = tk.id
       WHERE tk.id = $1 AND ta.employee_id = $2 AND p.organization_id = $3`,
      [taskId, req.user.id, req.user.organization_id]
    );

    if (!task) {
      throw new HttpError(403, 'You can only submit progress updates for tasks assigned to you.');
    }

    // Strictly verify project unlock token matches this user and project
    const unlockToken = String(
      req.headers['x-project-unlock-token'] || req.body?.unlockToken || ''
    ).trim();
    verifyProjectUnlockToken(unlockToken, req.user.id, task.project_id);

    const effectiveCompletion = status === 'COMPLETED' ? 100 : status === 'NOT_STARTED' ? 0 : Math.round(completionPct * 10) / 10;
    const effectiveStatus = effectiveCompletion >= 100 ? 'COMPLETED' : status;

    const result = await runTransaction(async () => {
      const ins = await queryOne(
        `INSERT INTO daily_progress_updates (
           task_id, employee_id, project_id, sprint_id, update_date,
           work_completed, completion_pct, hours_spent, remaining_work, blockers, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          taskId,
          req.user.id,
          task.project_id,
          task.sprint_id,
          updateDate,
          workCompleted,
          effectiveCompletion,
          hoursSpent,
          remainingWork,
          blockers,
          effectiveStatus,
        ]
      );

      const totalHoursRow = await queryOne(
        `SELECT COALESCE(SUM(hours_spent), 0) AS total FROM daily_progress_updates WHERE task_id = $1`,
        [taskId]
      );
      const totalActualHours = Math.round(Number(totalHoursRow?.total || 0) * 10) / 10;

      await query(
        `UPDATE tasks
         SET completion_pct = $1, status = $2, actual_hours = $3, updated_at = NOW()
         WHERE id = $4`,
        [effectiveCompletion, effectiveStatus, totalActualHours, taskId]
      );

      const updatedProject = await recalculateProjectMetrics(task.project_id);
      const updatedSprint = await queryOne(`SELECT * FROM sprints WHERE id = $1`, [task.sprint_id]);

      await logActivity({
        projectId: task.project_id,
        actor: req.user,
        action: effectiveStatus === 'BLOCKED' ? 'TASK_BLOCKED' : 'PROGRESS_SUBMITTED',
        entityType: 'TASK',
        entityId: taskId,
        summary: `${req.user.full_name} logged ${hoursSpent}h on ${task.task_code} (${effectiveCompletion}%, ${effectiveStatus.replace('_', ' ')}).`,
        metadata: {
          updateDate,
          completionPct: effectiveCompletion,
          hoursSpent,
          status: effectiveStatus,
          blockers: blockers || undefined,
        },
      });

      return {
        entry: ins,
        updatedProject,
        updatedSprint,
        actualHours: totalActualHours,
      };
    });

    broadcastProjectSync(
      task.project_id,
      task.team_id,
      [req.user.id],
      'progress:updated',
      {
        taskId,
        taskCode: task.task_code,
        projectName: task.project_name,
        employeeName: req.user.full_name,
        completionPct: effectiveCompletion,
        sprintCompletionPct: result.updatedSprint?.completion_pct,
        projectCompletionPct: result.updatedProject?.completion_pct,
        status: effectiveStatus,
      },
      task.organization_id
    );

    res.status(201).json({
      update: result.entry,
      task: {
        id: taskId,
        completion_pct: effectiveCompletion,
        status: effectiveStatus,
        actual_hours: result.actualHours,
      },
      sprint: result.updatedSprint,
      project: result.updatedProject,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/progress/task/:taskId — view full immutable update history for a task
router.get('/task/:taskId', async (req, res, next) => {
  try {
    const taskId = parsePositiveInt(req.params.taskId, 'task ID');
    const task = await queryOne(`SELECT id, project_id, task_code, title FROM tasks WHERE id = $1`, [taskId]);
    if (!task) throw new HttpError(404, 'Task not found.');
    if (!(await canViewProject(req.user, task.project_id))) {
      throw new HttpError(403, 'Access denied.');
    }

    const updates = await queryAll(
      `SELECT dpu.*, u.full_name AS employee_name, u.employee_id AS emp_code
       FROM daily_progress_updates dpu
       JOIN users u ON u.id = dpu.employee_id
       WHERE dpu.task_id = $1
       ORDER BY dpu.update_date DESC, dpu.created_at DESC, dpu.id DESC`,
      [taskId]
    );

    res.json({ task, updates });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
