const express = require('express');
const { query, queryOne, queryAll, runTransaction } = require('../db/connection');
const { authenticate, requireRole, getManagedTeamIds } = require('../middleware/auth');
const { HttpError, parsePositiveInt } = require('../middleware/validate');
const { getTeamMemberProfiles } = require('../services/allocationEngine');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');

const router = express.Router();
router.use(authenticate);

// GET /api/teams/org-employees — list all active employees strictly in the caller's organization
router.get('/org-employees', requireRole('TEAM_LEADER', 'COMPANY_HEAD'), async (req, res, next) => {
  try {
    const orgId = req.user.organization_id;
    const employees = await queryAll(
      `SELECT u.id, u.employee_id, u.full_name, u.email, u.title, u.experience_level, u.avatar_color,
              COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
              STRING_AGG(DISTINCT t.name, ', ') AS team_names
       FROM users u
       LEFT JOIN employee_capacity ec ON ec.user_id = u.id
       LEFT JOIN team_memberships tm ON tm.user_id = u.id
       LEFT JOIN teams t ON t.id = tm.team_id AND t.organization_id = $1
       WHERE u.organization_id = $1 AND u.role = 'EMPLOYEE' AND u.is_active = 1
       GROUP BY u.id, ec.max_capacity_hours
       ORDER BY u.full_name ASC`,
      [orgId]
    );
    res.json({ employees, count: employees.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/teams — scoped by role
router.get('/', async (req, res, next) => {
  try {
    await refreshAllActiveProjectMetrics();

    let teams;
    if (req.user.role === 'COMPANY_HEAD') {
      teams = await queryAll(
        `SELECT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE t.organization_id = $1
         ORDER BY t.name ASC`,
        [req.user.organization_id]
      );
    } else if (req.user.role === 'TEAM_LEADER') {
      const teamIds = await getManagedTeamIds(req.user.id, req.user.organization_id);
      if (teamIds.length === 0) return res.json({ teams: [] });
      teams = await queryAll(
        `SELECT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE t.id = ANY($1::int[]) AND t.organization_id = $2
         ORDER BY t.name ASC`,
        [teamIds, req.user.organization_id]
      );
    } else {
      teams = await queryAll(
        `SELECT DISTINCT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         JOIN team_memberships tm ON tm.team_id = t.id
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE tm.user_id = $1 AND t.organization_id = $2
         ORDER BY t.name ASC`,
        [req.user.id, req.user.organization_id]
      );
    }

    const enriched = [];
    for (const t of teams) {
      const members = await getTeamMemberProfiles(t.id);
      const projectStats = await queryOne(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status IN ('ACTIVE','DELAYED') THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN is_delayed = 1 OR status = 'DELAYED' THEN 1 ELSE 0 END) AS delayed
         FROM projects WHERE team_id = $1`,
        [t.id]
      );
      enriched.push({
        ...t,
        member_count: members.length,
        members,
        project_stats: {
          total: Number(projectStats?.total || 0),
          active: Number(projectStats?.active || 0),
          completed: Number(projectStats?.completed || 0),
          delayed: Number(projectStats?.delayed || 0),
        },
      });
    }

    res.json({ teams: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/teams/leader-overview — dedicated dashboard data for Team Leader
router.get('/leader-overview', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    await refreshAllActiveProjectMetrics();
    const teamIds = await getManagedTeamIds(req.user.id, req.user.organization_id);
    if (teamIds.length === 0) {
      return res.json({
        teams: [],
        members: [],
        projects: [],
        activeSprints: [],
        delayedTasks: [],
        taskStats: { total: 0, notStarted: 0, inProgress: 0, blocked: 0, completed: 0, delayed: 0 },
        employeePerformance: [],
        recentUpdates: [],
      });
    }

    const teams = await queryAll(
      `SELECT t.*, u.full_name AS leader_name
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       WHERE t.id = ANY($1::int[])
       ORDER BY t.name ASC`,
      [teamIds]
    );

    const memberMap = new Map();
    for (const t of teams) {
      const profiles = await getTeamMemberProfiles(t.id);
      for (const m of profiles) {
        if (!memberMap.has(m.id)) {
          memberMap.set(m.id, { ...m, teams: [t.name] });
        } else {
          memberMap.get(m.id).teams.push(t.name);
        }
      }
    }
    const members = Array.from(memberMap.values()).map((m) => ({
      ...m,
      utilization_pct:
        m.max_capacity_hours > 0 ? Math.round((m.current_workload / m.max_capacity_hours) * 1000) / 10 : 0,
    }));

    const projectsRaw = await queryAll(
      `SELECT p.*, t.name AS team_name, t.department AS team_department,
              (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
              (SELECT s.name FROM sprints s WHERE s.project_id = p.id AND s.status IN ('ACTIVE','DELAYED') ORDER BY s.sprint_number ASC LIMIT 1) AS active_sprint_name,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'IN_PROGRESS') AS in_progress_tasks,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status != 'COMPLETED') AS pending_tasks,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks,
              (SELECT COUNT(DISTINCT ta.employee_id) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id WHERE tk.project_id = p.id) AS assigned_employee_count
       FROM projects p
       JOIN teams t ON t.id = p.team_id
       WHERE p.organization_id = $2 AND (p.team_id = ANY($1::int[]) OR p.created_by = $3)
       ORDER BY p.updated_at DESC`,
      [teamIds, req.user.organization_id, req.user.id]
    );

    const projects = projectsRaw.map((p) => {
      const copy = { ...p };
      delete copy.access_password_hash;
      delete copy.access_password_enc;
      return copy;
    });
    const activeProjects = projects.filter((p) => p.status === 'ACTIVE' || p.status === 'DELAYED');

    const activeSprints = await queryAll(
      `SELECT s.*, p.name AS project_name, p.code AS project_code, t.name AS team_name,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.sprint_id = s.id) AS task_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.sprint_id = s.id AND tk.status = 'COMPLETED') AS completed_tasks
       FROM sprints s
       JOIN projects p ON p.id = s.project_id
       JOIN teams t ON t.id = p.team_id
       WHERE p.team_id = ANY($1::int[]) AND s.status IN ('ACTIVE', 'DELAYED')
       ORDER BY s.end_date ASC`,
      [teamIds]
    );

    const delayedTasks = await queryAll(
      `SELECT tk.*, p.name AS project_name, p.code AS project_code, s.name AS sprint_name, s.sprint_number,
              u.full_name AS assignee_name
       FROM tasks tk
       JOIN projects p ON p.id = tk.project_id
       JOIN sprints s ON s.id = tk.sprint_id
       LEFT JOIN task_assignments ta ON ta.task_id = tk.id
       LEFT JOIN users u ON u.id = ta.employee_id
       WHERE p.team_id = ANY($1::int[]) AND (tk.is_delayed = 1 OR tk.status = 'BLOCKED')
       ORDER BY tk.due_date ASC`,
      [teamIds]
    );

    const taskStatsRow = await queryOne(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN tk.status = 'NOT_STARTED' THEN 1 ELSE 0 END) AS "notStarted",
              SUM(CASE WHEN tk.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS "inProgress",
              SUM(CASE WHEN tk.status = 'BLOCKED' THEN 1 ELSE 0 END) AS blocked,
              SUM(CASE WHEN tk.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN tk.is_delayed = 1 THEN 1 ELSE 0 END) AS delayed
       FROM tasks tk
       JOIN projects p ON p.id = tk.project_id
       WHERE p.team_id = ANY($1::int[])`,
      [teamIds]
    );

    const employeePerformance = [];
    for (const m of members) {
      const perf = await queryOne(
        `SELECT COUNT(tk.id) AS total_tasks,
                SUM(CASE WHEN tk.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_tasks,
                SUM(CASE WHEN tk.is_delayed = 1 THEN 1 ELSE 0 END) AS delayed_tasks,
                SUM(CASE WHEN tk.status = 'BLOCKED' THEN 1 ELSE 0 END) AS blocked_tasks,
                COALESCE(AVG(tk.completion_pct), 0) AS avg_completion
         FROM task_assignments ta
         JOIN tasks tk ON tk.id = ta.task_id
         JOIN projects p ON p.id = tk.project_id
         WHERE ta.employee_id = $1 AND p.team_id = ANY($2::int[])`,
        [m.id, teamIds]
      );
      const hoursRow = await queryOne(
        `SELECT COALESCE(SUM(dpu.hours_spent), 0) AS hours_logged
         FROM daily_progress_updates dpu
         JOIN projects p ON p.id = dpu.project_id
         WHERE dpu.employee_id = $1 AND p.team_id = ANY($2::int[])`,
        [m.id, teamIds]
      );

      employeePerformance.push({
        ...m,
        total_tasks: Number(perf?.total_tasks || 0),
        completed_tasks: Number(perf?.completed_tasks || 0),
        delayed_tasks: Number(perf?.delayed_tasks || 0),
        blocked_tasks: Number(perf?.blocked_tasks || 0),
        avg_completion: Math.round(Number(perf?.avg_completion || 0) * 10) / 10,
        hours_logged: Math.round(Number(hoursRow?.hours_logged || 0) * 10) / 10,
      });
    }

    const recentUpdates = await queryAll(
      `SELECT dpu.*, u.full_name AS employee_name, tk.task_code, tk.title AS task_title, p.name AS project_name
       FROM daily_progress_updates dpu
       JOIN users u ON u.id = dpu.employee_id
       JOIN tasks tk ON tk.id = dpu.task_id
       JOIN projects p ON p.id = dpu.project_id
       WHERE p.team_id = ANY($1::int[])
       ORDER BY dpu.created_at DESC, dpu.id DESC
       LIMIT 15`,
      [teamIds]
    );

    res.json({
      teams,
      members,
      projects,
      activeProjects,
      activeSprints,
      delayedTasks,
      taskStats: {
        total: Number(taskStatsRow?.total || 0),
        notStarted: Number(taskStatsRow?.notStarted || 0),
        inProgress: Number(taskStatsRow?.inProgress || 0),
        blocked: Number(taskStatsRow?.blocked || 0),
        completed: Number(taskStatsRow?.completed || 0),
        delayed: Number(taskStatsRow?.delayed || 0),
      },
      employeePerformance,
      recentUpdates,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/teams/:teamId/members/:userId — Team Leader updates member capacity, experience, skills
router.put('/:teamId/members/:userId', requireRole('TEAM_LEADER'), async (req, res, next) => {
  try {
    const teamId = parsePositiveInt(req.params.teamId, 'team ID');
    const userId = parsePositiveInt(req.params.userId, 'user ID');
    const managedIds = await getManagedTeamIds(req.user.id, req.user.organization_id);
    if (!managedIds.includes(teamId)) {
      throw new HttpError(403, 'You can only manage members of your assigned teams.');
    }

    const membership = await queryOne(
      `SELECT tm.id
       FROM team_memberships tm
       JOIN teams t ON t.id = tm.team_id
       JOIN users u ON u.id = tm.user_id
       WHERE tm.team_id = $1 AND tm.user_id = $2
         AND t.organization_id = $3 AND u.organization_id = $3`,
      [teamId, userId, req.user.organization_id]
    );
    if (!membership) {
      throw new HttpError(404, 'Member not found in this team.');
    }

    const { max_capacity_hours, hours_per_day, experience_level, years_experience, skills } = req.body || {};

    await runTransaction(async () => {
      if (max_capacity_hours !== undefined) {
        const cap = Number(max_capacity_hours);
        if (!Number.isFinite(cap) || cap <= 0 || cap > 400) {
          throw new HttpError(400, 'max_capacity_hours must be between 1 and 400.');
        }
        const hpd = hours_per_day !== undefined ? Math.min(16, Math.max(1, Number(hours_per_day))) : 8;
        await query(
          `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT(user_id) DO UPDATE SET
             max_capacity_hours = EXCLUDED.max_capacity_hours,
             hours_per_day = EXCLUDED.hours_per_day,
             updated_at = NOW()`,
          [userId, cap, hpd]
        );
      }

      if (experience_level && ['JUNIOR', 'MID', 'SENIOR', 'LEAD'].includes(experience_level)) {
        const yrs = years_experience !== undefined ? Math.max(0, Number(years_experience)) : undefined;
        if (yrs !== undefined) {
          await query(
            `UPDATE users SET experience_level = $1, years_experience = $2, updated_at = NOW() WHERE id = $3`,
            [experience_level, yrs, userId]
          );
        } else {
          await query(
            `UPDATE users SET experience_level = $1, updated_at = NOW() WHERE id = $2`,
            [experience_level, userId]
          );
        }
      }

      if (Array.isArray(skills)) {
        await query(`DELETE FROM employee_skills WHERE user_id = $1`, [userId]);
        const seen = new Set();
        for (const sk of skills) {
          const name = String(sk.skill_name || '').trim();
          if (!name || seen.has(name.toLowerCase())) continue;
          seen.add(name.toLowerCase());
          const prof = Math.min(5, Math.max(1, Math.round(Number(sk.proficiency) || 3)));
          const yrs = Math.max(0, Number(sk.years_used) || 1);
          await query(
            `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used) VALUES ($1, $2, $3, $4)`,
            [userId, name, prof, yrs]
          );
        }
      }
    });

    const updatedMembers = await getTeamMemberProfiles(teamId);
    const updated = updatedMembers.find((m) => m.id === userId);
    res.json({ member: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
