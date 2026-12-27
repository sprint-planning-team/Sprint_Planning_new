const express = require('express');
const { queryOne, queryAll, safeJsonParse } = require('../db/connection');
const { authenticate, requireRole } = require('../middleware/auth');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');

const router = express.Router();
router.use(authenticate);

// GET /api/tasks/my-workspace — complete Employee Dashboard payload strictly scoped to req.user.id
router.get('/my-workspace', requireRole('EMPLOYEE'), async (req, res, next) => {
  try {
    await refreshAllActiveProjectMetrics();
    const userId = req.user.id;

    const rawTasks = await queryAll(
      `SELECT tk.*,
              p.name AS project_name, p.code AS project_code, p.status AS project_status,
              p.completion_pct AS project_completion, p.deadline AS project_deadline,
              s.sprint_number, s.name AS sprint_name, s.objective AS sprint_objective,
              s.start_date AS sprint_start, s.end_date AS sprint_end,
              s.status AS sprint_status, s.completion_pct AS sprint_completion,
              t.name AS team_name,
              ta.assignment_source, ta.assigned_at,
              ae.selection_reason
       FROM task_assignments ta
       JOIN tasks tk ON tk.id = ta.task_id
       JOIN projects p ON p.id = tk.project_id
       JOIN sprints s ON s.id = tk.sprint_id
       JOIN teams t ON t.id = p.team_id
       LEFT JOIN allocation_explanations ae ON ae.task_id = tk.id
       WHERE ta.employee_id = $1 AND p.organization_id = $2 AND p.status IN ('ACTIVE', 'DELAYED', 'COMPLETED')
       ORDER BY
         CASE tk.status
           WHEN 'BLOCKED' THEN 1
           WHEN 'IN_PROGRESS' THEN 2
           WHEN 'NOT_STARTED' THEN 3
           ELSE 4
         END,
         tk.due_date ASC`,
      [userId, req.user.organization_id]
    );

    const tasks = rawTasks.map((tk) => ({
      ...tk,
      is_delayed: Boolean(tk.is_delayed),
      required_skills: safeJsonParse(tk.required_skills_json, []),
      dependency_codes: safeJsonParse(tk.dependency_codes_json, []),
    }));

    const projectMap = new Map();
    const sprintMap = new Map();
    for (const tk of tasks) {
      if (!projectMap.has(tk.project_id)) {
        projectMap.set(tk.project_id, {
          id: tk.project_id,
          name: tk.project_name,
          code: tk.project_code,
          status: tk.project_status,
          completion_pct: tk.project_completion,
          deadline: tk.project_deadline,
          team_name: tk.team_name,
          my_tasks: 0,
          completed_tasks: 0,
        });
      }
      const pr = projectMap.get(tk.project_id);
      pr.my_tasks += 1;
      if (tk.status === 'COMPLETED') pr.completed_tasks += 1;

      if (!sprintMap.has(tk.sprint_id)) {
        sprintMap.set(tk.sprint_id, {
          id: tk.sprint_id,
          project_id: tk.project_id,
          project_name: tk.project_name,
          project_code: tk.project_code,
          sprint_number: tk.sprint_number,
          name: tk.sprint_name,
          objective: tk.sprint_objective,
          start_date: tk.sprint_start,
          end_date: tk.sprint_end,
          status: tk.sprint_status,
          completion_pct: tk.sprint_completion,
          my_tasks: 0,
          completed_tasks: 0,
        });
      }
      const sp = sprintMap.get(tk.sprint_id);
      sp.my_tasks += 1;
      if (tk.status === 'COMPLETED') sp.completed_tasks += 1;
    }

    const sprints = Array.from(sprintMap.values());
    const currentSprint =
      sprints.find((s) => s.status === 'ACTIVE' || s.status === 'DELAYED') || sprints[0] || null;

    const capacity = (await queryOne(
      `SELECT max_capacity_hours, hours_per_day, working_days_per_week FROM employee_capacity WHERE user_id = $1`,
      [userId]
    )) || { max_capacity_hours: 80, hours_per_day: 8, working_days_per_week: 5 };

    const skills = await queryAll(
      `SELECT skill_name, proficiency, years_used FROM employee_skills WHERE user_id = $1`,
      [userId]
    );

    const history = await queryAll(
      `SELECT dpu.*, tk.task_code, tk.title AS task_title, p.name AS project_name, p.code AS project_code,
              s.sprint_number, s.name AS sprint_name
       FROM daily_progress_updates dpu
       JOIN tasks tk ON tk.id = dpu.task_id
       JOIN projects p ON p.id = dpu.project_id
       JOIN sprints s ON s.id = dpu.sprint_id
       WHERE dpu.employee_id = $1
       ORDER BY dpu.update_date DESC, dpu.created_at DESC, dpu.id DESC
       LIMIT 50`,
      [userId]
    );

    const currentWorkload = tasks
      .filter((t) => t.status !== 'COMPLETED')
      .reduce((acc, t) => acc + Number(t.estimated_hours) * (1 - Number(t.completion_pct || 0) / 100), 0);

    const totalHoursLogged = Math.round(
      history.reduce((acc, h) => acc + Number(h.hours_spent || 0), 0) * 10
    ) / 10;

    res.json({
      stats: {
        activeProjects: Array.from(projectMap.values()).filter((p) => p.status !== 'COMPLETED').length,
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === 'COMPLETED').length,
        pendingTasks: tasks.filter((t) => t.status !== 'COMPLETED').length,
        notStartedTasks: tasks.filter((t) => t.status === 'NOT_STARTED').length,
        inProgressTasks: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
        blockedTasks: tasks.filter((t) => t.status === 'BLOCKED').length,
        delayedTasks: tasks.filter((t) => t.is_delayed).length,
        currentWorkload: Math.round(currentWorkload * 10) / 10,
        maxCapacityHours: capacity.max_capacity_hours,
        hoursPerDay: capacity.hours_per_day,
        workingDaysPerWeek: capacity.working_days_per_week,
        totalHoursLogged,
        remainingCapacity: Math.max(0, Math.round((capacity.max_capacity_hours - currentWorkload) * 10) / 10),
      },
      skills,
      projects: Array.from(projectMap.values()),
      currentSprint,
      sprints,
      tasks,
      history,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
