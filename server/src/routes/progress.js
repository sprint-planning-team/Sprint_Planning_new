const express = require('express');
const { db, runTransaction } = require('../db/connection');
const { authenticate, requireRole, canViewProject } = require('../middleware/auth');
const { HttpError, isValidDateString, parsePositiveInt } = require('../middleware/validate');
const { recalculateProjectMetrics, todayIso } = require('../services/progressService');
const { logActivity } = require('../services/activityService');
const { broadcastProjectSync } = require('../services/wsHub');

const router = express.Router();
router.use(authenticate);

const VALID_STATUSES = new Set(['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED']);

// POST /api/progress — append immutable daily progress update (Employees only)
// Triggers transactional task update, sprint/project completion recalculation, activity log, and real-time WS broadcast.
router.post('/', requireRole('EMPLOYEE'), (req, res, next) => {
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

    // Verify task is strictly assigned to this employee
    const task = db
      .prepare(
        `SELECT tk.*, p.team_id, p.name AS project_name, ta.employee_id
         FROM tasks tk
         JOIN projects p ON p.id = tk.project_id
         JOIN task_assignments ta ON ta.task_id = tk.id
         WHERE tk.id = ? AND ta.employee_id = ?`
      )
      .get(taskId, req.user.id);

    if (!task) {
      throw new HttpError(403, 'You can only submit progress updates for tasks assigned to you.');
    }

    const effectiveCompletion = status === 'COMPLETED' ? 100 : status === 'NOT_STARTED' ? 0 : Math.round(completionPct * 10) / 10;
    const effectiveStatus = effectiveCompletion >= 100 ? 'COMPLETED' : status;

    const result = runTransaction(() => {
      // 1. Append immutable history record (NEVER overwrites prior updates)
      const ins = db
        .prepare(
          `INSERT INTO daily_progress_updates (
             task_id, employee_id, project_id, sprint_id, update_date,
             work_completed, completion_pct, hours_spent, remaining_work, blockers, status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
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
          effectiveStatus
        );

      // 2. Sum actual hours from full immutable history so numbers stay exact
      const totalHoursRow = db
        .prepare(`SELECT COALESCE(SUM(hours_spent), 0) AS total FROM daily_progress_updates WHERE task_id = ?`)
        .get(taskId);
      const totalActualHours = Math.round(Number(totalHoursRow.total || 0) * 10) / 10;

      // 3. Update task snapshot
      db.prepare(
        `UPDATE tasks
         SET completion_pct = ?, status = ?, actual_hours = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(effectiveCompletion, effectiveStatus, totalActualHours, taskId);

      // 4. Recalculate sprint & project completion + delay flags
      const updatedProject = recalculateProjectMetrics(task.project_id);
      const updatedSprint = db.prepare(`SELECT * FROM sprints WHERE id = ?`).get(task.sprint_id);

      // 5. Log activity event
      logActivity({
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

      const entry = db.prepare(`SELECT * FROM daily_progress_updates WHERE id = ?`).get(Number(ins.lastInsertRowid));
      return {
        entry,
        updatedProject,
        updatedSprint,
        actualHours: totalActualHours,
      };
    });

    // 6. Real-time WebSocket push to Company Heads, Team Leaders, and the Employee
    broadcastProjectSync(task.project_id, task.team_id, [req.user.id], 'progress:updated', {
      taskId,
      taskCode: task.task_code,
      projectName: task.project_name,
      employeeName: req.user.full_name,
      completionPct: effectiveCompletion,
      sprintCompletionPct: result.updatedSprint?.completion_pct,
      projectCompletionPct: result.updatedProject?.completion_pct,
      status: effectiveStatus,
    });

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
router.get('/task/:taskId', (req, res, next) => {
  try {
    const taskId = parsePositiveInt(req.params.taskId, 'task ID');
    const task = db.prepare(`SELECT id, project_id, task_code, title FROM tasks WHERE id = ?`).get(taskId);
    if (!task) throw new HttpError(404, 'Task not found.');
    if (!canViewProject(req.user, task.project_id)) {
      throw new HttpError(403, 'Access denied.');
    }

    const updates = db
      .prepare(
        `SELECT dpu.*, u.full_name AS employee_name, u.employee_id AS emp_code
         FROM daily_progress_updates dpu
         JOIN users u ON u.id = dpu.employee_id
         WHERE dpu.task_id = ?
         ORDER BY dpu.update_date DESC, dpu.created_at DESC, dpu.id DESC`
      )
      .all(taskId);

    res.json({ task, updates });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
