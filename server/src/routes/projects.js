const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { query, queryOne, queryAll, runTransaction, safeJsonParse } = require('../db/connection');
const {
  authenticate,
  requireRole,
  getManagedTeamIds,
  canViewProject,
  canManageProject,
} = require('../middleware/auth');
const { HttpError, isValidDateString, parsePositiveInt } = require('../middleware/validate');
const { extractAbstractText } = require('../services/abstractParser');
const { generateSprintPlan } = require('../services/aiService');
const {
  getTeamMemberProfiles,
  computeProjectAllocation,
  validateProjectAssignments,
  persistAllocationResults,
  recalculateManualAssignmentExplanation,
} = require('../services/allocationEngine');
const { recalculateProjectMetrics } = require('../services/progressService');
const { logActivity } = require('../services/activityService');
const {
  encryptCredential,
  decryptCredential,
  generateProjectPassword,
} = require('../services/credentialCrypto');
const {
  sendProductAssignmentEmail,
  summarizeDispatch,
} = require('../services/emailService');
const { broadcastProjectSync } = require('../services/wsHub');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(authenticate);

async function generateProjectCode(name) {
  const prefix = String(name || 'PRJ')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = Math.floor(100 + Math.random() * 900);
  const candidate = `${prefix}-${suffix}`;
  const exists = await queryOne(`SELECT 1 AS ok FROM projects WHERE code = $1`, [candidate]);
  return exists ? `${prefix}-${Date.now().toString().slice(-4)}` : candidate;
}

function getProjectMemberOptions(project) {
  return {
    includeAllOrg: Boolean(Number(project?.include_all_org_employees || 0)),
    organizationId: project?.organization_id || null,
  };
}

function generateAccessPassword() {
  return generateProjectPassword();
}

async function ensureAndGetProjectPassword(project) {
  let plain = decryptCredential(project.access_password_enc);
  if (plain) return plain;
  // Legacy project created before encrypted credential storage — generate and store cleanly
  plain = generateAccessPassword();
  const hash = bcrypt.hashSync(plain, 10);
  const enc = encryptCredential(plain);
  await query(
    `UPDATE projects SET access_password_hash = $1, access_password_enc = $2, updated_at = NOW() WHERE id = $3`,
    [hash, enc, project.id]
  );
  return plain;
}

/**
 * Send Product ID & Product Password emails to employees assigned to task(s)/sprint(s).
 * Never throws so core DB mutations remain committed even if SMTP is temporarily unreachable.
 */
async function dispatchProductCredentials({
  project,
  employeeIds = null,
  taskIds = null,
  reason = 'TASK_ASSIGNED',
}) {
  try {
    const accessPassword = await ensureAndGetProjectPassword(project);
    const orgRow = await queryOne(`SELECT name FROM organizations WHERE id = $1`, [
      project.organization_id,
    ]);
    const organizationName = orgRow?.name || 'Your Organization';

    const params = [project.id, project.organization_id];
    let filterSql = '';
    if (Array.isArray(employeeIds) && employeeIds.length > 0) {
      params.push(employeeIds);
      filterSql += ` AND ta.employee_id = ANY($${params.length}::int[])`;
    }
    if (Array.isArray(taskIds) && taskIds.length > 0) {
      params.push(taskIds);
      filterSql += ` AND tk.id = ANY($${params.length}::int[])`;
    }

    const rows = await queryAll(
      `SELECT u.id AS employee_id, u.full_name, u.email,
              tk.id AS task_id, tk.task_code, tk.title, tk.due_date,
              s.sprint_number, s.name AS sprint_name
       FROM task_assignments ta
       JOIN tasks tk ON tk.id = ta.task_id
       JOIN sprints s ON s.id = tk.sprint_id
       JOIN users u ON u.id = ta.employee_id
       WHERE tk.project_id = $1
         AND u.organization_id = $2
         AND u.is_active = 1
         ${filterSql}
       ORDER BY u.id ASC, s.sprint_number ASC, tk.sort_order ASC`,
      params
    );

    const byEmployee = new Map();
    for (const r of rows) {
      if (!byEmployee.has(r.employee_id)) {
        byEmployee.set(r.employee_id, {
          employee: { id: r.employee_id, full_name: r.full_name, email: r.email },
          tasks: [],
        });
      }
      byEmployee.get(r.employee_id).tasks.push({
        task_code: r.task_code,
        title: r.title,
        due_date: r.due_date,
        sprint_name: `Sprint ${r.sprint_number}: ${r.sprint_name}`,
      });
    }

    const results = [];
    for (const { employee, tasks } of byEmployee.values()) {
      const res = await sendProductAssignmentEmail({
        organizationId: project.organization_id,
        organizationName,
        employee,
        project,
        accessPassword,
        tasks,
        reason,
      });
      results.push(res);
    }

    return summarizeDispatch(results);
  } catch (err) {
    console.error('[Credential Dispatch Error]', err.message);
    return summarizeDispatch([]);
  }
}

async function hydrateProject(projectId) {
  const project = await queryOne(
    `SELECT p.*, t.name AS team_name, t.department,
            u.full_name AS leader_name,
            c.full_name AS created_by_name,
            a.full_name AS approved_by_name
     FROM projects p
     JOIN teams t ON t.id = p.team_id
     LEFT JOIN users u ON u.id = t.leader_id
     LEFT JOIN users c ON c.id = p.created_by
     LEFT JOIN users a ON a.id = p.approved_by
     WHERE p.id = $1`,
    [projectId]
  );
  if (!project) return null;
  project.has_access_password = Boolean(project.access_password_hash);
  delete project.access_password_hash;
  delete project.access_password_enc;

  const abstractRow = await queryOne(
    `SELECT * FROM project_abstracts WHERE project_id = $1 ORDER BY id DESC LIMIT 1`,
    [projectId]
  );

  const sprintsRaw = await queryAll(
    `SELECT * FROM sprints WHERE project_id = $1 ORDER BY sprint_number ASC`,
    [projectId]
  );

  const tasksRaw = await queryAll(
    `SELECT tk.*,
            ta.employee_id AS assignee_id,
            ta.assignment_source,
            eu.full_name AS assignee_name,
            eu.title AS assignee_title,
            eu.experience_level AS assignee_experience,
            eu.avatar_color AS assignee_avatar_color,
            ae.match_score,
            ae.skill_score,
            ae.experience_score,
            ae.capacity_score,
            ae.fairness_score,
            ae.deadline_score,
            ae.matched_skills_json,
            ae.missing_skills_json,
            ae.workload_before,
            ae.workload_after,
            ae.remaining_capacity,
            ae.max_capacity,
            ae.selection_reason,
            ae.alternatives_json,
            ae.validation_warnings_json
     FROM tasks tk
     LEFT JOIN task_assignments ta ON ta.task_id = tk.id
     LEFT JOIN users eu ON eu.id = ta.employee_id
     LEFT JOIN allocation_explanations ae ON ae.task_id = tk.id
     WHERE tk.project_id = $1
     ORDER BY tk.sprint_id ASC, tk.sort_order ASC, tk.id ASC`,
    [projectId]
  );

  const tasksBySprint = new Map();
  const formattedTasks = tasksRaw.map((t) => {
    const formatted = {
      id: t.id,
      project_id: t.project_id,
      sprint_id: t.sprint_id,
      task_code: t.task_code,
      title: t.title,
      description: t.description,
      priority: t.priority,
      complexity: t.complexity,
      required_skills: safeJsonParse(t.required_skills_json, []),
      dependency_codes: safeJsonParse(t.dependency_codes_json, []),
      estimated_hours: t.estimated_hours,
      actual_hours: t.actual_hours,
      completion_pct: t.completion_pct,
      status: t.status,
      due_date: t.due_date,
      deliverable: t.deliverable,
      acceptance_criteria: t.acceptance_criteria,
      is_delayed: Boolean(t.is_delayed),
      sort_order: t.sort_order,
      assignee_id: t.assignee_id || null,
      assignee_name: t.assignee_name || null,
      assignee_title: t.assignee_title || null,
      assignee_experience: t.assignee_experience || null,
      assignee_avatar_color: t.assignee_avatar_color || '#64748B',
      assignment_source: t.assignment_source || null,
      explanation: t.selection_reason
        ? {
            match_score: t.match_score,
            skill_score: t.skill_score,
            experience_score: t.experience_score,
            capacity_score: t.capacity_score,
            fairness_score: t.fairness_score,
            deadline_score: t.deadline_score,
            matched_skills: safeJsonParse(t.matched_skills_json, []),
            missing_skills: safeJsonParse(t.missing_skills_json, []),
            workload_before: t.workload_before,
            workload_after: t.workload_after,
            remaining_capacity: t.remaining_capacity,
            max_capacity: t.max_capacity,
            selection_reason: t.selection_reason,
            alternatives: safeJsonParse(t.alternatives_json, []),
            warnings: safeJsonParse(t.validation_warnings_json, []),
          }
        : null,
    };
    if (!tasksBySprint.has(t.sprint_id)) tasksBySprint.set(t.sprint_id, []);
    tasksBySprint.get(t.sprint_id).push(formatted);
    return formatted;
  });

  const sprints = sprintsRaw.map((s) => {
    const sTasks = tasksBySprint.get(s.id) || [];
    const sCompleted = sTasks.filter((t) => t.status === 'COMPLETED').length;
    const sInProgress = sTasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const sBlocked = sTasks.filter((t) => t.status === 'BLOCKED').length;
    const sPending = sTasks.filter((t) => t.status !== 'COMPLETED').length;
    const sDelayed = sTasks.filter((t) => t.is_delayed).length;
    return {
      ...s,
      is_delayed: Boolean(s.is_delayed),
      deliverables: safeJsonParse(s.deliverables_json, []),
      tasks: sTasks,
      task_counts: {
        total: sTasks.length,
        completed: sCompleted,
        in_progress: sInProgress,
        pending: sPending,
        blocked: sBlocked,
        delayed: sDelayed,
      },
    };
  });

  const currentSprint =
    sprints.find((s) => s.status === 'ACTIVE' || s.status === 'DELAYED') ||
    sprints.find((s) => s.status === 'PLANNED') ||
    sprints[sprints.length - 1] ||
    null;

  const memberOpts = getProjectMemberOptions(project);
  const teamMembers = await getTeamMemberProfiles(project.team_id, projectId, memberOpts);
  const employeeProgressMap = new Map();
  for (const t of formattedTasks) {
    if (!t.assignee_id) continue;
    if (!employeeProgressMap.has(t.assignee_id)) {
      const mProfile = teamMembers.find((m) => m.id === t.assignee_id);
      employeeProgressMap.set(t.assignee_id, {
        employee_id: t.assignee_id,
        employee_code: mProfile?.employee_id || '',
        full_name: t.assignee_name,
        title: t.assignee_title,
        department: mProfile?.department || project.department || 'Engineering',
        experience_level: t.assignee_experience,
        avatar_color: t.assignee_avatar_color,
        skills: mProfile?.skills || [],
        max_capacity_hours: mProfile?.max_capacity_hours || 80,
        existing_workload: mProfile?.existing_workload || 0,
        assigned_hours: 0,
        remaining_project_hours: 0,
        actual_hours: 0,
        total_tasks: 0,
        completed_tasks: 0,
        in_progress_tasks: 0,
        pending_tasks: 0,
        blocked_tasks: 0,
        delayed_tasks: 0,
        weighted_completion: 0,
        tasks: [],
      });
    }
    const ep = employeeProgressMap.get(t.assignee_id);
    const est = Number(t.estimated_hours || 0);
    ep.assigned_hours += est;
    ep.actual_hours += Number(t.actual_hours || 0);
    ep.total_tasks += 1;
    ep.weighted_completion += Number(t.estimated_hours || 1) * Number(t.completion_pct || 0);
    if (t.status === 'COMPLETED') {
      ep.completed_tasks += 1;
    } else {
      ep.pending_tasks += 1;
      ep.remaining_project_hours += est * (1 - Number(t.completion_pct || 0) / 100);
    }
    if (t.status === 'IN_PROGRESS') ep.in_progress_tasks += 1;
    if (t.status === 'BLOCKED') ep.blocked_tasks += 1;
    if (t.is_delayed) ep.delayed_tasks += 1;
    ep.tasks.push({
      id: t.id,
      task_code: t.task_code,
      title: t.title,
      status: t.status,
      completion_pct: t.completion_pct,
      is_delayed: t.is_delayed,
    });
  }

  const employeeProgress = Array.from(employeeProgressMap.values()).map((ep) => {
    const currentWorkload = Math.round((ep.existing_workload + ep.remaining_project_hours) * 10) / 10;
    const utilizationPct =
      ep.max_capacity_hours > 0 ? Math.round((currentWorkload / ep.max_capacity_hours) * 1000) / 10 : 0;
    return {
      ...ep,
      assigned_hours: Math.round(ep.assigned_hours * 10) / 10,
      remaining_project_hours: Math.round(ep.remaining_project_hours * 10) / 10,
      current_workload: currentWorkload,
      utilization_pct: utilizationPct,
      completion_pct: ep.assigned_hours > 0 ? Math.round((ep.weighted_completion / ep.assigned_hours) * 10) / 10 : 0,
      actual_hours: Math.round(ep.actual_hours * 10) / 10,
    };
  });

  const totalTaskCount = formattedTasks.length;
  const completedTaskCount = formattedTasks.filter((t) => t.status === 'COMPLETED').length;
  const inProgressTaskCount = formattedTasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const blockedTaskCount = formattedTasks.filter((t) => t.status === 'BLOCKED').length;
  const pendingTaskCount = formattedTasks.filter((t) => t.status !== 'COMPLETED').length;
  const delayedTaskCount = formattedTasks.filter((t) => t.is_delayed).length;
  const teamPerformance = {
    overall_completion_pct: Number(project.completion_pct || 0),
    total_tasks: totalTaskCount,
    completed_tasks: completedTaskCount,
    in_progress_tasks: inProgressTaskCount,
    pending_tasks: pendingTaskCount,
    blocked_tasks: blockedTaskCount,
    delayed_tasks: delayedTaskCount,
    total_assigned_employees: employeeProgress.length,
  };

  const activityRows = await queryAll(
    `SELECT * FROM project_activity_logs
     WHERE project_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 30`,
    [projectId]
  );
  const activity = activityRows.map((a) => ({ ...a, metadata: safeJsonParse(a.metadata_json, {}) }));

  const validation = await validateProjectAssignments(projectId, project.team_id, null, memberOpts);

  return {
    ...project,
    include_all_org_employees: Boolean(Number(project.include_all_org_employees || 0)),
    is_delayed: Boolean(project.is_delayed),
    abstract: abstractRow
      ? {
          id: abstractRow.id,
          raw_text: abstractRow.raw_text,
          source_filename: abstractRow.source_filename,
          file_type: abstractRow.file_type,
          ai_analysis: safeJsonParse(abstractRow.ai_analysis_json, {}),
          created_at: abstractRow.created_at,
        }
      : null,
    sprints,
    current_sprint: currentSprint,
    team_performance: teamPerformance,
    employeeProgress,
    teamMembers,
    validation,
    activity,
  };
}

// GET /api/projects — list projects scoped strictly by organization AND role
router.get('/', async (req, res, next) => {
  try {
    const orgId = req.user.organization_id;
    let rows;
    if (req.user.role === 'COMPANY_HEAD') {
      rows = await queryAll(
        `SELECT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE p.organization_id = $1
         ORDER BY p.updated_at DESC`,
        [orgId]
      );
    } else if (req.user.role === 'TEAM_LEADER') {
      const teamIds = await getManagedTeamIds(req.user.id, orgId);
      if (teamIds.length === 0) return res.json({ projects: [] });
      rows = await queryAll(
        `SELECT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE p.organization_id = $3 AND (p.team_id = ANY($1::int[]) OR p.created_by = $2)
         ORDER BY p.updated_at DESC`,
        [teamIds, req.user.id, orgId]
      );
    } else {
      rows = await queryAll(
        `SELECT DISTINCT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = $1) AS task_count,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = $2 AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = $3 AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         JOIN tasks tk2 ON tk2.project_id = p.id
         JOIN task_assignments ta2 ON ta2.task_id = tk2.id AND ta2.employee_id = $4
         WHERE p.organization_id = $5
         ORDER BY p.updated_at DESC`,
        [req.user.id, req.user.id, req.user.id, req.user.id, orgId]
      );
    }

    const safeRows = rows.map((p) => {
      const copy = { ...p };
      delete copy.access_password_hash;
      delete copy.access_password_enc;
      return copy;
    });

    res.json({ projects: safeRows });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects — create draft project & analyze abstract
router.post('/', requireRole('TEAM_LEADER'), upload.single('abstractFile'), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || '').trim();
    const teamId = parsePositiveInt(req.body?.teamId || req.body?.team_id, 'team');
    const startDate = String(req.body?.startDate || req.body?.start_date || '').trim();
    const deadline = String(req.body?.deadline || '').trim();
    let abstractText = String(req.body?.abstractText || req.body?.abstract_text || '').trim();

    if (!name || name.length < 3) {
      throw new HttpError(400, 'Project name must be at least 3 characters.');
    }
    if (!isValidDateString(startDate) || !isValidDateString(deadline)) {
      throw new HttpError(400, 'Valid start date and deadline (YYYY-MM-DD) are required.');
    }
    if (deadline <= startDate) {
      throw new HttpError(400, 'Deadline must be after the project start date.');
    }

    const managedTeams = await getManagedTeamIds(req.user.id, req.user.organization_id);
    if (!managedTeams.includes(teamId)) {
      throw new HttpError(403, 'You can only create projects for your assigned teams.');
    }

    let sourceFilename = '';
    let fileType = 'TEXT';
    if (req.file) {
      const extracted = await extractAbstractText(req.file);
      abstractText = abstractText ? `${abstractText}\n\n${extracted.text}` : extracted.text;
      sourceFilename = extracted.filename;
      fileType = extracted.fileType;
    }

    if (!abstractText || abstractText.length < 25) {
      throw new HttpError(400, 'Please provide a project abstract (at least 25 characters) or upload a PDF/TXT file.');
    }

    const rawIncludeAll = req.body?.includeAllOrgEmployees ?? req.body?.include_all_org_employees;
    const includeAllOrgEmployees =
      rawIncludeAll === true || rawIncludeAll === 'true' || rawIncludeAll === 1 || rawIncludeAll === '1';

    const members = await getTeamMemberProfiles(teamId, null, {
      includeAllOrg: includeAllOrgEmployees,
      organizationId: req.user.organization_id,
    });
    const teamSkills = Array.from(
      new Set(members.flatMap((m) => m.skills.map((s) => s.skill_name)))
    );

    const rawTargetSprints = req.body?.targetSprints ?? req.body?.target_sprints;
    const targetSprints = rawTargetSprints ? Number(rawTargetSprints) : null;

    const aiResult = await generateSprintPlan({
      projectName: name,
      description,
      abstractText,
      startDate,
      deadline,
      teamSkills,
      targetSprints: Number.isInteger(targetSprints) && targetSprints >= 2 && targetSprints <= 8 ? targetSprints : null,
    });

    const projectCode = await generateProjectCode(name);
    const rawAccessPassword = String(req.body?.accessPassword || req.body?.access_password || '').trim();
    if (rawAccessPassword && rawAccessPassword.length < 4) {
      throw new HttpError(400, 'Project update password must be at least 4 characters long.');
    }
    const projectAccessPassword = rawAccessPassword || generateAccessPassword();
    const accessPasswordHash = bcrypt.hashSync(projectAccessPassword, 10);
    const accessPasswordEnc = encryptCredential(projectAccessPassword);

    const projectId = await runTransaction(async () => {
      const insertProj = await queryOne(
        `INSERT INTO projects (organization_id, name, code, description, team_id, created_by, start_date, deadline, status, ai_provider_used, access_password_hash, access_password_enc, include_all_org_employees)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PLANNING', $9, $10, $11, $12)
         RETURNING id`,
        [
          req.user.organization_id,
          name,
          projectCode,
          description,
          teamId,
          req.user.id,
          startDate,
          deadline,
          aiResult.provider,
          accessPasswordHash,
          accessPasswordEnc,
          includeAllOrgEmployees ? 1 : 0,
        ]
      );

      const newProjectId = insertProj.id;

      await query(
        `INSERT INTO project_abstracts (project_id, raw_text, source_filename, file_type, ai_analysis_json)
         VALUES ($1, $2, $3, $4, $5)`,
        [newProjectId, abstractText, sourceFilename, fileType, JSON.stringify(aiResult.analysis)]
      );

      for (const sprint of aiResult.sprints) {
        const spRes = await queryOne(
          `INSERT INTO sprints (project_id, sprint_number, name, objective, duration_days, start_date, end_date, status, deliverables_json)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'PLANNED', $8)
           RETURNING id`,
          [
            newProjectId,
            sprint.sprint_number,
            sprint.name,
            sprint.objective,
            sprint.duration_days,
            sprint.start_date,
            sprint.end_date,
            JSON.stringify(sprint.deliverables || []),
          ]
        );
        const sprintId = spRes.id;

        for (const task of sprint.tasks) {
          await query(
            `INSERT INTO tasks (
               project_id, sprint_id, task_code, title, description, priority, complexity,
               required_skills_json, dependency_codes_json, estimated_hours, due_date,
               deliverable, acceptance_criteria, sort_order
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
            [
              newProjectId,
              sprintId,
              task.task_code,
              task.title,
              task.description,
              task.priority,
              task.complexity,
              JSON.stringify(task.required_skills || []),
              JSON.stringify(task.dependency_codes || []),
              task.estimated_hours,
              task.due_date || sprint.end_date,
              task.deliverable || '',
              task.acceptance_criteria || '',
              task.sort_order || 0,
            ]
          );
        }
      }

      await logActivity({
        projectId: newProjectId,
        actor: req.user,
        action: 'PROJECT_CREATED',
        entityType: 'PROJECT',
        entityId: newProjectId,
        summary: `Created project "${name}" (${projectCode}) with ${aiResult.sprints.length} AI-generated sprints via ${aiResult.provider}${
          includeAllOrgEmployees ? ` (all ${members.length} organization employees included)` : ''
        }.`,
        metadata: { provider: aiResult.provider, sourceFilename, fileType, includeAllOrgEmployees },
      });

      return newProjectId;
    });

    const project = await hydrateProject(projectId);
    res.status(201).json({
      project,
      projectAccessPassword,
      aiMeta: {
        provider: aiResult.provider,
        note: aiResult.note,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/access-password — set or regenerate the employee update sheet password (Team Leader only)
router.put('/:id/access-password', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to manage this project password.');
    }

    const project = await queryOne(`SELECT id, organization_id, code, name FROM projects WHERE id = $1`, [projectId]);
    if (!project) throw new HttpError(404, 'Project not found.');

    const rawPassword = String(req.body?.password || '').trim();
    if (rawPassword && rawPassword.length < 4) {
      throw new HttpError(400, 'Project password must be at least 4 characters long.');
    }
    const newPassword = rawPassword || generateAccessPassword();
    const hash = bcrypt.hashSync(newPassword, 10);
    const enc = encryptCredential(newPassword);

    await query(
      `UPDATE projects SET access_password_hash = $1, access_password_enc = $2, updated_at = NOW() WHERE id = $3`,
      [hash, enc, projectId]
    );

    await logActivity({
      projectId,
      actor: req.user,
      action: 'PROJECT_PASSWORD_UPDATED',
      entityType: 'PROJECT',
      entityId: projectId,
      summary: `${req.user.full_name} updated the employee update-sheet password for ${project.code}.`,
    });

    const emailDispatch = await dispatchProductCredentials({
      project: { ...project, access_password_enc: enc },
      reason: 'PASSWORD_ROTATED',
    });

    res.json({
      projectId,
      projectCode: project.code,
      accessPassword: newPassword,
      has_access_password: true,
      emailDispatch,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/send-credentials — manually send/resend Product ID & Password to assigned employees
router.post('/:id/send-credentials', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to send credentials for this project.');
    }
    const project = await queryOne(
      `SELECT id, organization_id, code, name, access_password_enc FROM projects WHERE id = $1`,
      [projectId]
    );
    if (!project) throw new HttpError(404, 'Project not found.');

    const employeeIds = Array.isArray(req.body?.employeeIds)
      ? req.body.employeeIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : null;

    const emailDispatch = await dispatchProductCredentials({
      project,
      employeeIds,
      reason: 'MANUAL_RESEND',
    });

    await logActivity({
      projectId,
      actor: req.user,
      action: 'CREDENTIALS_EMAILED',
      entityType: 'PROJECT',
      entityId: projectId,
      summary: `${req.user.full_name} dispatched Product ID & Password emails to ${emailDispatch.total} assigned employee(s).`,
      metadata: { emailDispatch },
    });

    res.json({ projectId, projectCode: project.code, emailDispatch });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/member-scope — toggle whether all organization employees can be assigned to this project
router.put('/:id/member-scope', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to update this project member scope.');
    }
    const project = await queryOne(
      `SELECT id, organization_id, code, name, team_id, include_all_org_employees FROM projects WHERE id = $1`,
      [projectId]
    );
    if (!project) throw new HttpError(404, 'Project not found.');

    const raw = req.body?.includeAllOrgEmployees ?? req.body?.include_all_org_employees;
    const includeAll = raw === true || raw === 'true' || raw === 1 || raw === '1';

    await query(
      `UPDATE projects SET include_all_org_employees = $1, updated_at = NOW() WHERE id = $2`,
      [includeAll ? 1 : 0, projectId]
    );

    await logActivity({
      projectId,
      actor: req.user,
      action: 'PROJECT_MEMBER_SCOPE_UPDATED',
      entityType: 'PROJECT',
      entityId: projectId,
      summary: includeAll
        ? `${req.user.full_name} added all organization employees to ${project.code}.`
        : `${req.user.full_name} restricted ${project.code} back to its assigned team.`,
    });

    const updated = await hydrateProject(projectId);
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id/notifications — org-scoped email notification audit log (passwords masked)
router.get('/:id/notifications', requireRole('TEAM_LEADER', 'COMPANY_HEAD'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canViewProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have access to this project.');
    }
    const notifications = await queryAll(
      `SELECT en.id, en.recipient_email, en.email_type, en.subject, en.body_masked,
              en.delivery_status, en.error_message, en.created_at, u.full_name AS recipient_name
       FROM email_notifications en
       LEFT JOIN users u ON u.id = en.recipient_user_id
       WHERE en.project_id = $1 AND en.organization_id = $2
       ORDER BY en.created_at DESC, en.id DESC
       LIMIT 50`,
      [projectId, req.user.organization_id]
    );
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/member-scope — toggle whether all organization employees can be assigned to this project
router.put('/:id/member-scope', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to update this project member scope.');
    }
    const project = await queryOne(
      `SELECT id, organization_id, code, name, team_id, include_all_org_employees FROM projects WHERE id = $1`,
      [projectId]
    );
    if (!project) throw new HttpError(404, 'Project not found.');

    const raw = req.body?.includeAllOrgEmployees ?? req.body?.include_all_org_employees;
    const includeAll = raw === true || raw === 'true' || raw === 1 || raw === '1';

    await query(
      `UPDATE projects SET include_all_org_employees = $1, updated_at = NOW() WHERE id = $2`,
      [includeAll ? 1 : 0, projectId]
    );

    await logActivity({
      projectId,
      actor: req.user,
      action: 'PROJECT_MEMBER_SCOPE_UPDATED',
      entityType: 'PROJECT',
      entityId: projectId,
      summary: includeAll
        ? `${req.user.full_name} added all organization employees to ${project.code}.`
        : `${req.user.full_name} restricted ${project.code} back to its assigned team.`,
    });

    const updated = await hydrateProject(projectId);
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id
router.get('/:id', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canViewProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have access to this project.');
    }
    const project = await hydrateProject(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/plan — edit generated sprint plan before approval
router.put('/:id/plan', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to modify this project plan.');
    }
    const existing = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!existing) throw new HttpError(404, 'Project not found.');

    const sprints = req.body?.sprints;
    if (!Array.isArray(sprints) || sprints.length === 0) {
      throw new HttpError(400, 'At least one sprint is required.');
    }

    await runTransaction(async () => {
      const validPriorities = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
      const validComplexities = new Set(['LOW', 'MEDIUM', 'HIGH', 'EXPERT']);

      const existingTasks = await queryAll(`SELECT id, task_code FROM tasks WHERE project_id = $1`, [projectId]);
      const existingTaskMap = new Map(existingTasks.map((t) => [t.id, t]));
      const existingSprints = await queryAll(`SELECT id FROM sprints WHERE project_id = $1`, [projectId]);
      const keepSprintIds = new Set();
      const keepTaskIds = new Set();

      for (let sIdx = 0; sIdx < sprints.length; sIdx += 1) {
        const sp = sprints[sIdx];
        const sprintNum = sIdx + 1;
        const startDate = isValidDateString(sp.start_date) ? sp.start_date : existing.start_date;
        const endDate = isValidDateString(sp.end_date) ? sp.end_date : existing.deadline;
        const durationDays = Math.max(1, Number(sp.duration_days) || 14);
        const deliverablesJson = JSON.stringify(Array.isArray(sp.deliverables) ? sp.deliverables.filter(Boolean) : []);

        let sprintId;
        if (sp.id && existingSprints.some((es) => es.id === Number(sp.id))) {
          sprintId = Number(sp.id);
          await query(
            `UPDATE sprints
             SET sprint_number = $1, name = $2, objective = $3, duration_days = $4, start_date = $5, end_date = $6, deliverables_json = $7, updated_at = NOW()
             WHERE id = $8 AND project_id = $9`,
            [
              sprintNum,
              String(sp.name || `Sprint ${sprintNum}`).trim(),
              String(sp.objective || '').trim(),
              durationDays,
              startDate,
              endDate,
              deliverablesJson,
              sprintId,
              projectId,
            ]
          );
        } else {
          const tempNum = 1000 + sprintNum;
          const r = await queryOne(
            `INSERT INTO sprints (project_id, sprint_number, name, objective, duration_days, start_date, end_date, status, deliverables_json)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'PLANNED', $8)
             RETURNING id`,
            [
              projectId,
              tempNum,
              String(sp.name || `Sprint ${sprintNum}`).trim(),
              String(sp.objective || '').trim(),
              durationDays,
              startDate,
              endDate,
              deliverablesJson,
            ]
          );
          sprintId = r.id;
        }
        keepSprintIds.add(sprintId);

        const tasks = Array.isArray(sp.tasks) ? sp.tasks : [];
        for (let tIdx = 0; tIdx < tasks.length; tIdx += 1) {
          const tk = tasks[tIdx];
          const priority = validPriorities.has(tk.priority) ? tk.priority : 'MEDIUM';
          const complexity = validComplexities.has(tk.complexity) ? tk.complexity : 'MEDIUM';
          const estHours = Math.max(1, Math.min(200, Number(tk.estimated_hours) || 8));
          const reqSkills = JSON.stringify(Array.isArray(tk.required_skills) ? tk.required_skills.map(String).filter(Boolean) : []);
          const depCodes = JSON.stringify(Array.isArray(tk.dependency_codes) ? tk.dependency_codes.map((d) => String(d).trim().toUpperCase()).filter(Boolean) : []);
          const taskCode = String(tk.task_code || `SP${sprintNum}-T${tIdx + 1}`).trim().toUpperCase();
          const dueDate = isValidDateString(tk.due_date) ? tk.due_date : endDate;

          if (tk.id && existingTaskMap.has(Number(tk.id))) {
            const taskId = Number(tk.id);
            await query(
              `UPDATE tasks
               SET sprint_id = $1, task_code = $2, title = $3, description = $4, priority = $5, complexity = $6,
                   required_skills_json = $7, dependency_codes_json = $8, estimated_hours = $9, due_date = $10,
                   deliverable = $11, acceptance_criteria = $12, sort_order = $13, updated_at = NOW()
               WHERE id = $14 AND project_id = $15`,
              [
                sprintId,
                taskCode,
                String(tk.title || 'Untitled Task').trim(),
                String(tk.description || '').trim(),
                priority,
                complexity,
                reqSkills,
                depCodes,
                estHours,
                dueDate,
                String(tk.deliverable || '').trim(),
                String(tk.acceptance_criteria || '').trim(),
                tIdx,
                taskId,
                projectId,
              ]
            );
            keepTaskIds.add(taskId);
          } else {
            const r = await queryOne(
              `INSERT INTO tasks (
                 project_id, sprint_id, task_code, title, description, priority, complexity,
                 required_skills_json, dependency_codes_json, estimated_hours, due_date,
                 deliverable, acceptance_criteria, sort_order
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
               RETURNING id`,
              [
                projectId,
                sprintId,
                taskCode,
                String(tk.title || 'Untitled Task').trim(),
                String(tk.description || '').trim(),
                priority,
                complexity,
                reqSkills,
                depCodes,
                estHours,
                dueDate,
                String(tk.deliverable || '').trim(),
                String(tk.acceptance_criteria || '').trim(),
                tIdx,
              ]
            );
            keepTaskIds.add(r.id);
          }
        }
      }

      for (const t of existingTasks) {
        if (!keepTaskIds.has(t.id)) {
          await query(`DELETE FROM tasks WHERE id = $1`, [t.id]);
        }
      }
      for (const s of existingSprints) {
        if (!keepSprintIds.has(s.id)) {
          await query(`DELETE FROM sprints WHERE id = $1`, [s.id]);
        }
      }

      for (let idx = 0; idx < sprints.length; idx += 1) {
        const sp = sprints[idx];
        if (!sp.id || !existingSprints.some((es) => es.id === Number(sp.id))) {
          await query(
            `UPDATE sprints SET sprint_number = $1 WHERE project_id = $2 AND sprint_number = $3`,
            [idx + 1, projectId, 1000 + idx + 1]
          );
        }
      }

      await logActivity({
        projectId,
        actor: req.user,
        action: 'PLAN_UPDATED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Updated sprint plan (${sprints.length} sprints).`,
      });
    });

    await recalculateProjectMetrics(projectId);
    const updated = await hydrateProject(projectId);
    broadcastProjectSync(projectId, updated.team_id, [], 'project:updated', { action: 'plan_updated' }, existing.organization_id);
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/allocate — run intelligent workload-aware allocation algorithm
router.post('/:id/allocate', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to allocate tasks for this project.');
    }
    const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!project) throw new HttpError(404, 'Project not found.');

    const result = await computeProjectAllocation(projectId, project.team_id, getProjectMemberOptions(project));

    await runTransaction(async () => {
      await persistAllocationResults(projectId, req.user.id, result);
      await logActivity({
        projectId,
        actor: req.user,
        action: 'TASKS_ALLOCATED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Ran workload-aware allocation: ${result.assignments.length} assigned, ${result.unassigned.length} unassigned.`,
        metadata: {
          assigned: result.assignments.length,
          unassigned: result.unassigned.length,
          cycleWarnings: result.cycleWarnings,
        },
      });
    });

    const updated = await hydrateProject(projectId);
    const assignedEmployeeIds = Array.from(new Set(result.assignments.map((a) => a.employee_id).filter(Boolean)));
    const emailDispatch =
      assignedEmployeeIds.length > 0
        ? await dispatchProductCredentials({
            project,
            employeeIds: assignedEmployeeIds,
            reason: 'SPRINT_ALLOCATED',
          })
        : null;
    res.json({ project: updated, allocation: result, emailDispatch });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/assignments/:taskId — manual override with deterministic validation
router.put('/:id/assignments/:taskId', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    const taskId = parsePositiveInt(req.params.taskId, 'task ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to modify assignments for this project.');
    }

    const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!project) throw new HttpError(404, 'Project not found.');
    const task = await queryOne(`SELECT * FROM tasks WHERE id = $1 AND project_id = $2`, [taskId, projectId]);
    if (!task) throw new HttpError(404, 'Task not found in this project.');

    const employeeId = req.body?.employee_id ? parsePositiveInt(req.body.employee_id, 'employee ID') : null;

    if (employeeId) {
      const currentRows = await queryAll(
        `SELECT t.id AS task_id, ta.employee_id
         FROM tasks t
         LEFT JOIN task_assignments ta ON ta.task_id = t.id
         WHERE t.project_id = $1`,
        [projectId]
      );
      const currentTasks = currentRows.map((row) => ({
        task_id: row.task_id,
        employee_id: row.task_id === taskId ? employeeId : row.employee_id,
      }));

      const validation = await validateProjectAssignments(projectId, project.team_id, currentTasks, getProjectMemberOptions(project));
      const blockingErrors = validation.errors.filter(
        (e) => e.type === 'CAPACITY_EXCEEDED' || e.type === 'INVALID_ASSIGNEE'
      );
      if (blockingErrors.length > 0 && !req.body?.force) {
        return res.status(422).json({
          error: blockingErrors[0].message,
          validation,
        });
      }
      if (blockingErrors.some((e) => e.type === 'INVALID_ASSIGNEE')) {
        throw new HttpError(400, blockingErrors[0].message);
      }
    }

    await runTransaction(async () => {
      if (!employeeId) {
        await query(`DELETE FROM task_assignments WHERE task_id = $1`, [taskId]);
        await query(`DELETE FROM allocation_explanations WHERE task_id = $1`, [taskId]);
        await logActivity({
          projectId,
          actor: req.user,
          action: 'TASK_UNASSIGNED',
          entityType: 'TASK',
          entityId: taskId,
          summary: `Unassigned task ${task.task_code}.`,
        });
      } else {
        await query(
          `INSERT INTO task_assignments (task_id, employee_id, assigned_by, assignment_source, updated_at)
           VALUES ($1, $2, $3, 'MANUAL', NOW())
           ON CONFLICT(task_id) DO UPDATE SET
             employee_id = EXCLUDED.employee_id,
             assigned_by = EXCLUDED.assigned_by,
             assignment_source = 'MANUAL',
             updated_at = NOW()`,
          [taskId, employeeId, req.user.id]
        );

        const exp = await recalculateManualAssignmentExplanation(projectId, project.team_id, taskId, employeeId, getProjectMemberOptions(project));
        const emp = await queryOne(`SELECT full_name FROM users WHERE id = $1`, [employeeId]);
        await logActivity({
          projectId,
          actor: req.user,
          action: 'TASK_REASSIGNED',
          entityType: 'TASK',
          entityId: taskId,
          summary: `Reassigned ${task.task_code} to ${emp?.full_name || 'employee'} (${exp?.scored?.totalScore || 0} match score).`,
        });
      }
    });

    const updated = await hydrateProject(projectId);
    const affected = employeeId ? [employeeId] : [];
    const emailDispatch = employeeId
      ? await dispatchProductCredentials({
          project,
          employeeIds: [employeeId],
          taskIds: [taskId],
          reason: 'TASK_ASSIGNED',
        })
      : null;
    broadcastProjectSync(projectId, project.team_id, affected, 'assignment:updated', { taskId, employeeId }, project.organization_id);
    res.json({ project: updated, emailDispatch });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/allocations/validate — deterministic validation check
router.post('/:id/allocations/validate', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canViewProject(req.user, projectId))) {
      throw new HttpError(403, 'Access denied.');
    }
    const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!project) throw new HttpError(404, 'Project not found.');
    const validation = await validateProjectAssignments(projectId, project.team_id, req.body?.assignments || null, getProjectMemberOptions(project));
    res.json({ validation });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/approve — approve & launch sprint plan (ACTIVE)
router.post('/:id/approve', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to approve this project.');
    }
    const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!project) throw new HttpError(404, 'Project not found.');

    const validation = await validateProjectAssignments(projectId, project.team_id, null, getProjectMemberOptions(project));
    if (!validation.valid) {
      return res.status(422).json({
        error: 'Cannot approve sprint plan while deterministic validation errors exist.',
        validation,
      });
    }

    const sprintCount = Number((await queryOne(`SELECT COUNT(*) AS count FROM sprints WHERE project_id = $1`, [projectId]))?.count || 0);
    const taskCount = Number((await queryOne(`SELECT COUNT(*) AS count FROM tasks WHERE project_id = $1`, [projectId]))?.count || 0);
    if (sprintCount === 0 || taskCount === 0) {
      throw new HttpError(400, 'Project must contain at least one sprint and one task before approval.');
    }

    await runTransaction(async () => {
      await query(
        `UPDATE projects
         SET status = 'ACTIVE', approved_at = NOW(), approved_by = $1, updated_at = NOW()
         WHERE id = $2`,
        [req.user.id, projectId]
      );

      await query(
        `UPDATE sprints SET status = 'ACTIVE', updated_at = NOW()
         WHERE project_id = $1 AND sprint_number = 1`,
        [projectId]
      );

      await recalculateProjectMetrics(projectId);

      await logActivity({
        projectId,
        actor: req.user,
        action: 'PROJECT_APPROVED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Approved and launched "${project.name}" with ${sprintCount} sprints and ${taskCount} tasks.`,
      });
    });

    const assigneeRows = await queryAll(
      `SELECT DISTINCT ta.employee_id FROM task_assignments ta
       JOIN tasks t ON t.id = ta.task_id
       WHERE t.project_id = $1`,
      [projectId]
    );
    const assigneeIds = assigneeRows.map((r) => r.employee_id);

    const updated = await hydrateProject(projectId);
    const emailDispatch =
      assigneeIds.length > 0
        ? await dispatchProductCredentials({
            project,
            employeeIds: assigneeIds,
            reason: 'PROJECT_LAUNCHED',
          })
        : null;
    broadcastProjectSync(projectId, project.team_id, assigneeIds, 'project:approved', { name: project.name }, project.organization_id);
    res.json({ project: updated, emailDispatch });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id — Company Head can delete any org project at any time; Team Leader can delete draft/planning projects they manage
router.delete('/:id', async (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    const isCompanyHead = req.user.role === 'COMPANY_HEAD';
    if (!isCompanyHead && !(await canManageProject(req.user, projectId))) {
      throw new HttpError(403, 'You do not have permission to delete this project.');
    }

    const project = await queryOne(`SELECT * FROM projects WHERE id = $1`, [projectId]);
    if (!project || !req.user.organization_id || Number(project.organization_id) !== Number(req.user.organization_id)) {
      throw new HttpError(403, 'You do not have permission to delete this project.');
    }

    if (!isCompanyHead && !['DRAFT', 'PLANNING'].includes(project.status)) {
      throw new HttpError(
        400,
        'Only draft or planning projects can be deleted by Team Leaders. Ask your Company Head to delete active or completed projects.'
      );
    }

    const assigneeRows = await queryAll(
      `SELECT DISTINCT ta.employee_id
       FROM task_assignments ta
       JOIN tasks t ON t.id = ta.task_id
       WHERE t.project_id = $1`,
      [projectId]
    );
    const assigneeIds = assigneeRows.map((r) => r.employee_id);

    await runTransaction(async () => {
      await query(`DELETE FROM projects WHERE id = $1`, [projectId]);
      await logActivity({
        projectId: null,
        actor: req.user,
        action: 'PROJECT_DELETED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Deleted project "${project.name}" (${project.code}) [${project.status}].`,
        metadata: {
          projectCode: project.code,
          projectName: project.name,
          previousStatus: project.status,
          teamId: project.team_id,
        },
      });
    });

    broadcastProjectSync(
      projectId,
      project.team_id,
      assigneeIds,
      'project:deleted',
      { projectId, name: project.name, code: project.code },
      project.organization_id
    );

    res.json({
      message: ['DRAFT', 'PLANNING'].includes(project.status)
        ? 'Draft project deleted.'
        : `Project "${project.name}" deleted permanently.`,
      deletedProjectId: projectId,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
