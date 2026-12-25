const express = require('express');
const multer = require('multer');
const { db, runTransaction, safeJsonParse } = require('../db/connection');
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
const { broadcastProjectSync } = require('../services/wsHub');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.use(authenticate);

function generateProjectCode(name) {
  const prefix = String(name || 'PRJ')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 4)
    .padEnd(3, 'X');
  const suffix = Math.floor(100 + Math.random() * 900);
  const candidate = `${prefix}-${suffix}`;
  const exists = db.prepare(`SELECT 1 FROM projects WHERE code = ?`).get(candidate);
  return exists ? `${prefix}-${Date.now().toString().slice(-4)}` : candidate;
}

function hydrateProject(projectId) {
  const project = db
    .prepare(
      `SELECT p.*, t.name AS team_name, t.department,
              u.full_name AS leader_name,
              c.full_name AS created_by_name,
              a.full_name AS approved_by_name
       FROM projects p
       JOIN teams t ON t.id = p.team_id
       LEFT JOIN users u ON u.id = t.leader_id
       LEFT JOIN users c ON c.id = p.created_by
       LEFT JOIN users a ON a.id = p.approved_by
       WHERE p.id = ?`
    )
    .get(projectId);
  if (!project) return null;

  const abstractRow = db
    .prepare(`SELECT * FROM project_abstracts WHERE project_id = ? ORDER BY id DESC LIMIT 1`)
    .get(projectId);

  const sprintsRaw = db
    .prepare(`SELECT * FROM sprints WHERE project_id = ? ORDER BY sprint_number ASC`)
    .all(projectId);

  const tasksRaw = db
    .prepare(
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
       WHERE tk.project_id = ?
       ORDER BY tk.sprint_id ASC, tk.sort_order ASC, tk.id ASC`
    )
    .all(projectId);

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

  const sprints = sprintsRaw.map((s) => ({
    ...s,
    is_delayed: Boolean(s.is_delayed),
    deliverables: safeJsonParse(s.deliverables_json, []),
    tasks: tasksBySprint.get(s.id) || [],
  }));

  const teamMembers = getTeamMemberProfiles(project.team_id, projectId);
  const employeeProgressMap = new Map();
  for (const t of formattedTasks) {
    if (!t.assignee_id) continue;
    if (!employeeProgressMap.has(t.assignee_id)) {
      const mProfile = teamMembers.find((m) => m.id === t.assignee_id);
      employeeProgressMap.set(t.assignee_id, {
        employee_id: t.assignee_id,
        full_name: t.assignee_name,
        title: t.assignee_title,
        experience_level: t.assignee_experience,
        avatar_color: t.assignee_avatar_color,
        max_capacity_hours: mProfile?.max_capacity_hours || 80,
        existing_workload: mProfile?.existing_workload || 0,
        assigned_hours: 0,
        actual_hours: 0,
        total_tasks: 0,
        completed_tasks: 0,
        pending_tasks: 0,
        blocked_tasks: 0,
        delayed_tasks: 0,
        weighted_completion: 0,
      });
    }
    const ep = employeeProgressMap.get(t.assignee_id);
    ep.assigned_hours += Number(t.estimated_hours || 0);
    ep.actual_hours += Number(t.actual_hours || 0);
    ep.total_tasks += 1;
    ep.weighted_completion += Number(t.estimated_hours || 1) * Number(t.completion_pct || 0);
    if (t.status === 'COMPLETED') ep.completed_tasks += 1;
    else ep.pending_tasks += 1;
    if (t.status === 'BLOCKED') ep.blocked_tasks += 1;
    if (t.is_delayed) ep.delayed_tasks += 1;
  }

  const employeeProgress = Array.from(employeeProgressMap.values()).map((ep) => ({
    ...ep,
    completion_pct: ep.assigned_hours > 0 ? Math.round((ep.weighted_completion / ep.assigned_hours) * 10) / 10 : 0,
    actual_hours: Math.round(ep.actual_hours * 10) / 10,
  }));

  const activity = db
    .prepare(
      `SELECT * FROM project_activity_logs
       WHERE project_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 30`
    )
    .all(projectId)
    .map((a) => ({ ...a, metadata: safeJsonParse(a.metadata_json, {}) }));

  const validation = validateProjectAssignments(projectId, project.team_id);

  return {
    ...project,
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
    employeeProgress,
    teamMembers,
    validation,
    activity,
  };
}

// GET /api/projects — list projects scoped strictly by role
router.get('/', (req, res) => {
  let rows;
  if (req.user.role === 'COMPANY_HEAD') {
    rows = db
      .prepare(
        `SELECT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         ORDER BY p.updated_at DESC`
      )
      .all();
  } else if (req.user.role === 'TEAM_LEADER') {
    const teamIds = getManagedTeamIds(req.user.id);
    if (teamIds.length === 0) return res.json({ projects: [] });
    const ph = teamIds.map(() => '?').join(',');
    rows = db
      .prepare(
        `SELECT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE p.team_id IN (${ph}) OR p.created_by = ?
         ORDER BY p.updated_at DESC`
      )
      .all(...teamIds, req.user.id);
  } else {
    rows = db
      .prepare(
        `SELECT DISTINCT p.*, t.name AS team_name, u.full_name AS leader_name,
                (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = ?) AS task_count,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = ? AND tk.status = 'COMPLETED') AS completed_tasks,
                (SELECT COUNT(*) FROM tasks tk JOIN task_assignments ta ON ta.task_id = tk.id WHERE tk.project_id = p.id AND ta.employee_id = ? AND tk.is_delayed = 1) AS delayed_tasks
         FROM projects p
         JOIN teams t ON t.id = p.team_id
         LEFT JOIN users u ON u.id = t.leader_id
         JOIN tasks tk2 ON tk2.project_id = p.id
         JOIN task_assignments ta2 ON ta2.task_id = tk2.id AND ta2.employee_id = ?
         ORDER BY p.updated_at DESC`
      )
      .all(req.user.id, req.user.id, req.user.id, req.user.id);
  }

  res.json({ projects: rows });
});

// POST /api/projects — create draft project & analyze abstract (supports multipart PDF/TXT upload OR raw JSON)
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

    const managedTeams = getManagedTeamIds(req.user.id);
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

    // Collect team skills so AI recommends aligned skill labels
    const members = getTeamMemberProfiles(teamId);
    const teamSkills = Array.from(
      new Set(members.flatMap((m) => m.skills.map((s) => s.skill_name)))
    );

    // Call AI Server / LLM (with transparent NLP fallback)
    const aiResult = await generateSprintPlan({
      projectName: name,
      description,
      abstractText,
      startDate,
      deadline,
      teamSkills,
    });

    const projectCode = generateProjectCode(name);

    const projectId = runTransaction(() => {
      const insertProj = db
        .prepare(
          `INSERT INTO projects (name, code, description, team_id, created_by, start_date, deadline, status, ai_provider_used)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'PLANNING', ?)`
        )
        .run(name, projectCode, description, teamId, req.user.id, startDate, deadline, aiResult.provider);

      const newProjectId = Number(insertProj.lastInsertRowid);

      db.prepare(
        `INSERT INTO project_abstracts (project_id, raw_text, source_filename, file_type, ai_analysis_json)
         VALUES (?, ?, ?, ?, ?)`
      ).run(newProjectId, abstractText, sourceFilename, fileType, JSON.stringify(aiResult.analysis));

      const insSprint = db.prepare(
        `INSERT INTO sprints (project_id, sprint_number, name, objective, duration_days, start_date, end_date, status, deliverables_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'PLANNED', ?)`
      );
      const insTask = db.prepare(
        `INSERT INTO tasks (
           project_id, sprint_id, task_code, title, description, priority, complexity,
           required_skills_json, dependency_codes_json, estimated_hours, due_date,
           deliverable, acceptance_criteria, sort_order
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const sprint of aiResult.sprints) {
        const spRes = insSprint.run(
          newProjectId,
          sprint.sprint_number,
          sprint.name,
          sprint.objective,
          sprint.duration_days,
          sprint.start_date,
          sprint.end_date,
          JSON.stringify(sprint.deliverables || [])
        );
        const sprintId = Number(spRes.lastInsertRowid);

        for (const task of sprint.tasks) {
          insTask.run(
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
            task.sort_order || 0
          );
        }
      }

      logActivity({
        projectId: newProjectId,
        actor: req.user,
        action: 'PROJECT_CREATED',
        entityType: 'PROJECT',
        entityId: newProjectId,
        summary: `Created project "${name}" (${projectCode}) with ${aiResult.sprints.length} AI-generated sprints via ${aiResult.provider}.`,
        metadata: { provider: aiResult.provider, sourceFilename, fileType },
      });

      return newProjectId;
    });

    const project = hydrateProject(projectId);
    res.status(201).json({
      project,
      aiMeta: {
        provider: aiResult.provider,
        note: aiResult.note,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id
router.get('/:id', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canViewProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have access to this project.');
    }
    const project = hydrateProject(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/plan — edit generated sprint plan before approval
router.put('/:id/plan', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canManageProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have permission to modify this project plan.');
    }
    const existing = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!existing) throw new HttpError(404, 'Project not found.');

    const sprints = req.body?.sprints;
    if (!Array.isArray(sprints) || sprints.length === 0) {
      throw new HttpError(400, 'At least one sprint is required.');
    }

    runTransaction(() => {
      const validPriorities = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
      const validComplexities = new Set(['LOW', 'MEDIUM', 'HIGH', 'EXPERT']);

      // Track existing task IDs & assignments so edits preserve IDs/assignments where possible
      const existingTasks = db.prepare(`SELECT id, task_code FROM tasks WHERE project_id = ?`).all(projectId);
      const existingTaskMap = new Map(existingTasks.map((t) => [t.id, t]));
      const existingSprints = db.prepare(`SELECT id FROM sprints WHERE project_id = ?`).all(projectId);
      const keepSprintIds = new Set();
      const keepTaskIds = new Set();

      sprints.forEach((sp, sIdx) => {
        const sprintNum = sIdx + 1;
        const startDate = isValidDateString(sp.start_date) ? sp.start_date : existing.start_date;
        const endDate = isValidDateString(sp.end_date) ? sp.end_date : existing.deadline;
        const durationDays = Math.max(1, Number(sp.duration_days) || 14);
        const deliverablesJson = JSON.stringify(Array.isArray(sp.deliverables) ? sp.deliverables.filter(Boolean) : []);

        let sprintId;
        if (sp.id && existingSprints.some((es) => es.id === Number(sp.id))) {
          sprintId = Number(sp.id);
          db.prepare(
            `UPDATE sprints
             SET sprint_number = ?, name = ?, objective = ?, duration_days = ?, start_date = ?, end_date = ?, deliverables_json = ?, updated_at = datetime('now')
             WHERE id = ? AND project_id = ?`
          ).run(
            sprintNum,
            String(sp.name || `Sprint ${sprintNum}`).trim(),
            String(sp.objective || '').trim(),
            durationDays,
            startDate,
            endDate,
            deliverablesJson,
            sprintId,
            projectId
          );
        } else {
          // Temporarily avoid unique sprint_number collision
          const tempNum = 1000 + sprintNum;
          const r = db
            .prepare(
              `INSERT INTO sprints (project_id, sprint_number, name, objective, duration_days, start_date, end_date, status, deliverables_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'PLANNED', ?)`
            )
            .run(
              projectId,
              tempNum,
              String(sp.name || `Sprint ${sprintNum}`).trim(),
              String(sp.objective || '').trim(),
              durationDays,
              startDate,
              endDate,
              deliverablesJson
            );
          sprintId = Number(r.lastInsertRowid);
        }
        keepSprintIds.add(sprintId);

        const tasks = Array.isArray(sp.tasks) ? sp.tasks : [];
        tasks.forEach((tk, tIdx) => {
          const priority = validPriorities.has(tk.priority) ? tk.priority : 'MEDIUM';
          const complexity = validComplexities.has(tk.complexity) ? tk.complexity : 'MEDIUM';
          const estHours = Math.max(1, Math.min(200, Number(tk.estimated_hours) || 8));
          const reqSkills = JSON.stringify(Array.isArray(tk.required_skills) ? tk.required_skills.map(String).filter(Boolean) : []);
          const depCodes = JSON.stringify(Array.isArray(tk.dependency_codes) ? tk.dependency_codes.map((d) => String(d).trim().toUpperCase()).filter(Boolean) : []);
          const taskCode = String(tk.task_code || `SP${sprintNum}-T${tIdx + 1}`).trim().toUpperCase();
          const dueDate = isValidDateString(tk.due_date) ? tk.due_date : endDate;

          if (tk.id && existingTaskMap.has(Number(tk.id))) {
            const taskId = Number(tk.id);
            db.prepare(
              `UPDATE tasks
               SET sprint_id = ?, task_code = ?, title = ?, description = ?, priority = ?, complexity = ?,
                   required_skills_json = ?, dependency_codes_json = ?, estimated_hours = ?, due_date = ?,
                   deliverable = ?, acceptance_criteria = ?, sort_order = ?, updated_at = datetime('now')
               WHERE id = ? AND project_id = ?`
            ).run(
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
              projectId
            );
            keepTaskIds.add(taskId);
          } else {
            const r = db
              .prepare(
                `INSERT INTO tasks (
                   project_id, sprint_id, task_code, title, description, priority, complexity,
                   required_skills_json, dependency_codes_json, estimated_hours, due_date,
                   deliverable, acceptance_criteria, sort_order
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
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
                tIdx
              );
            keepTaskIds.add(Number(r.lastInsertRowid));
          }
        });
      });

      // Remove deleted tasks & sprints
      for (const t of existingTasks) {
        if (!keepTaskIds.has(t.id)) {
          db.prepare(`DELETE FROM tasks WHERE id = ?`).run(t.id);
        }
      }
      for (const s of existingSprints) {
        if (!keepSprintIds.has(s.id)) {
          db.prepare(`DELETE FROM sprints WHERE id = ?`).run(s.id);
        }
      }

      // Normalize sprint_number sequence (in case temp numbers 1000+ were used)
      sprints.forEach((sp, idx) => {
        if (!sp.id || !existingSprints.some((es) => es.id === Number(sp.id))) {
          db.prepare(`UPDATE sprints SET sprint_number = ? WHERE project_id = ? AND sprint_number = ?`).run(
            idx + 1,
            projectId,
            1000 + idx + 1
          );
        }
      });

      logActivity({
        projectId,
        actor: req.user,
        action: 'PLAN_UPDATED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Updated sprint plan (${sprints.length} sprints).`,
      });
    });

    recalculateProjectMetrics(projectId);
    const updated = hydrateProject(projectId);
    broadcastProjectSync(projectId, updated.team_id, [], 'project:updated', { action: 'plan_updated' });
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/allocate — run intelligent workload-aware allocation algorithm
router.post('/:id/allocate', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canManageProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have permission to allocate tasks for this project.');
    }
    const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');

    const result = computeProjectAllocation(projectId, project.team_id);

    runTransaction(() => {
      persistAllocationResults(projectId, req.user.id, result);
      logActivity({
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

    const updated = hydrateProject(projectId);
    res.json({ project: updated, allocation: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id/assignments/:taskId — manual override with deterministic validation
router.put('/:id/assignments/:taskId', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    const taskId = parsePositiveInt(req.params.taskId, 'task ID');
    if (!canManageProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have permission to modify assignments for this project.');
    }

    const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');
    const task = db.prepare(`SELECT * FROM tasks WHERE id = ? AND project_id = ?`).get(taskId, projectId);
    if (!task) throw new HttpError(404, 'Task not found in this project.');

    const employeeId = req.body?.employee_id ? parsePositiveInt(req.body.employee_id, 'employee ID') : null;

    if (employeeId) {
      // Deterministic hard check: employee must belong to team and NOT exceed capacity
      const currentTasks = db
        .prepare(
          `SELECT t.id AS task_id, ta.employee_id
           FROM tasks t
           LEFT JOIN task_assignments ta ON ta.task_id = t.id
           WHERE t.project_id = ?`
        )
        .all(projectId)
        .map((row) => ({
          task_id: row.task_id,
          employee_id: row.task_id === taskId ? employeeId : row.employee_id,
        }));

      const validation = validateProjectAssignments(projectId, project.team_id, currentTasks);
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

    runTransaction(() => {
      if (!employeeId) {
        db.prepare(`DELETE FROM task_assignments WHERE task_id = ?`).run(taskId);
        db.prepare(`DELETE FROM allocation_explanations WHERE task_id = ?`).run(taskId);
        logActivity({
          projectId,
          actor: req.user,
          action: 'TASK_UNASSIGNED',
          entityType: 'TASK',
          entityId: taskId,
          summary: `Unassigned task ${task.task_code}.`,
        });
      } else {
        db.prepare(
          `INSERT INTO task_assignments (task_id, employee_id, assigned_by, assignment_source, updated_at)
           VALUES (?, ?, ?, 'MANUAL', datetime('now'))
           ON CONFLICT(task_id) DO UPDATE SET
             employee_id = excluded.employee_id,
             assigned_by = excluded.assigned_by,
             assignment_source = 'MANUAL',
             updated_at = datetime('now')`
        ).run(taskId, employeeId, req.user.id);

        const exp = recalculateManualAssignmentExplanation(projectId, project.team_id, taskId, employeeId);
        const emp = db.prepare(`SELECT full_name FROM users WHERE id = ?`).get(employeeId);
        logActivity({
          projectId,
          actor: req.user,
          action: 'TASK_REASSIGNED',
          entityType: 'TASK',
          entityId: taskId,
          summary: `Reassigned ${task.task_code} to ${emp?.full_name || 'employee'} (${exp?.scored?.totalScore || 0} match score).`,
        });
      }
    });

    const updated = hydrateProject(projectId);
    const affected = employeeId ? [employeeId] : [];
    broadcastProjectSync(projectId, project.team_id, affected, 'assignment:updated', { taskId, employeeId });
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/allocations/validate — deterministic validation check
router.post('/:id/allocations/validate', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canViewProject(req.user, projectId)) {
      throw new HttpError(403, 'Access denied.');
    }
    const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');
    const validation = validateProjectAssignments(projectId, project.team_id, req.body?.assignments || null);
    res.json({ validation });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:id/approve — approve & launch sprint plan (ACTIVE)
router.post('/:id/approve', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canManageProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have permission to approve this project.');
    }
    const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');

    const validation = validateProjectAssignments(projectId, project.team_id);
    if (!validation.valid) {
      return res.status(422).json({
        error: 'Cannot approve sprint plan while deterministic validation errors exist.',
        validation,
      });
    }

    const sprintCount = db.prepare(`SELECT COUNT(*) AS count FROM sprints WHERE project_id = ?`).get(projectId).count;
    const taskCount = db.prepare(`SELECT COUNT(*) AS count FROM tasks WHERE project_id = ?`).get(projectId).count;
    if (sprintCount === 0 || taskCount === 0) {
      throw new HttpError(400, 'Project must contain at least one sprint and one task before approval.');
    }

    runTransaction(() => {
      db.prepare(
        `UPDATE projects
         SET status = 'ACTIVE', approved_at = datetime('now'), approved_by = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(req.user.id, projectId);

      // Mark first sprint ACTIVE
      db.prepare(
        `UPDATE sprints SET status = 'ACTIVE', updated_at = datetime('now')
         WHERE project_id = ? AND sprint_number = 1`
      ).run(projectId);

      recalculateProjectMetrics(projectId);

      logActivity({
        projectId,
        actor: req.user,
        action: 'PROJECT_APPROVED',
        entityType: 'PROJECT',
        entityId: projectId,
        summary: `Approved and launched "${project.name}" with ${sprintCount} sprints and ${taskCount} tasks.`,
      });
    });

    const assigneeIds = db
      .prepare(
        `SELECT DISTINCT ta.employee_id FROM task_assignments ta
         JOIN tasks t ON t.id = ta.task_id
         WHERE t.project_id = ?`
      )
      .all(projectId)
      .map((r) => r.employee_id);

    const updated = hydrateProject(projectId);
    broadcastProjectSync(projectId, project.team_id, assigneeIds, 'project:approved', { name: project.name });
    res.json({ project: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id — only planning/draft projects by managing Team Leader
router.delete('/:id', (req, res, next) => {
  try {
    const projectId = parsePositiveInt(req.params.id, 'project ID');
    if (!canManageProject(req.user, projectId)) {
      throw new HttpError(403, 'You do not have permission to delete this project.');
    }
    const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
    if (!project) throw new HttpError(404, 'Project not found.');
    if (!['DRAFT', 'PLANNING'].includes(project.status)) {
      throw new HttpError(400, 'Only draft or planning projects can be deleted.');
    }
    db.prepare(`DELETE FROM projects WHERE id = ?`).run(projectId);
    broadcastProjectSync(projectId, project.team_id, [], 'project:deleted', { projectId });
    res.json({ message: 'Draft project deleted.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
