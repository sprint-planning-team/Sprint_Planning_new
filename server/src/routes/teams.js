const express = require('express');
const { db, runTransaction } = require('../db/connection');
const { authenticate, requireRole, getManagedTeamIds } = require('../middleware/auth');
const { HttpError, parsePositiveInt } = require('../middleware/validate');
const { getTeamMemberProfiles } = require('../services/allocationEngine');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');

const router = express.Router();
router.use(authenticate);

// GET /api/teams — scoped by role
router.get('/', (req, res) => {
  refreshAllActiveProjectMetrics();

  let teams;
  if (req.user.role === 'COMPANY_HEAD') {
    teams = db
      .prepare(
        `SELECT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         LEFT JOIN users u ON u.id = t.leader_id
         ORDER BY t.name ASC`
      )
      .all();
  } else if (req.user.role === 'TEAM_LEADER') {
    const teamIds = getManagedTeamIds(req.user.id);
    if (teamIds.length === 0) return res.json({ teams: [] });
    const placeholders = teamIds.map(() => '?').join(',');
    teams = db
      .prepare(
        `SELECT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE t.id IN (${placeholders})
         ORDER BY t.name ASC`
      )
      .all(...teamIds);
  } else {
    teams = db
      .prepare(
        `SELECT DISTINCT t.*, u.full_name AS leader_name, u.email AS leader_email
         FROM teams t
         JOIN team_memberships tm ON tm.team_id = t.id
         LEFT JOIN users u ON u.id = t.leader_id
         WHERE tm.user_id = ?
         ORDER BY t.name ASC`
      )
      .all(req.user.id);
  }

  const enriched = teams.map((t) => {
    const members = getTeamMemberProfiles(t.id);
    const projectStats = db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN status IN ('ACTIVE','DELAYED') THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN is_delayed = 1 OR status = 'DELAYED' THEN 1 ELSE 0 END) AS delayed
         FROM projects WHERE team_id = ?`
      )
      .get(t.id);
    return {
      ...t,
      member_count: members.length,
      members,
      project_stats: {
        total: projectStats.total || 0,
        active: projectStats.active || 0,
        completed: projectStats.completed || 0,
        delayed: projectStats.delayed || 0,
      },
    };
  });

  res.json({ teams: enriched });
});

// GET /api/teams/leader-overview — dedicated dashboard data for Team Leader
router.get('/leader-overview', requireRole('TEAM_LEADER'), (req, res) => {
  refreshAllActiveProjectMetrics();
  const teamIds = getManagedTeamIds(req.user.id);
  if (teamIds.length === 0) {
    return res.json({
      teams: [],
      members: [],
      projects: [],
      activeSprints: [],
      delayedTasks: [],
      taskStats: { total: 0, notStarted: 0, inProgress: 0, blocked: 0, completed: 0, delayed: 0 },
      employeePerformance: [],
    });
  }

  const placeholders = teamIds.map(() => '?').join(',');
  const teams = db
    .prepare(
      `SELECT t.*, u.full_name AS leader_name
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       WHERE t.id IN (${placeholders})
       ORDER BY t.name ASC`
    )
    .all(...teamIds);

  const memberMap = new Map();
  for (const t of teams) {
    for (const m of getTeamMemberProfiles(t.id)) {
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

  const projects = db
    .prepare(
      `SELECT p.*, t.name AS team_name,
              (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
       FROM projects p
       JOIN teams t ON t.id = p.team_id
       WHERE p.team_id IN (${placeholders})
       ORDER BY p.updated_at DESC`
    )
    .all(...teamIds);

  const activeSprints = db
    .prepare(
      `SELECT s.*, p.name AS project_name, p.code AS project_code, t.name AS team_name,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.sprint_id = s.id) AS task_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.sprint_id = s.id AND tk.status = 'COMPLETED') AS completed_tasks
       FROM sprints s
       JOIN projects p ON p.id = s.project_id
       JOIN teams t ON t.id = p.team_id
       WHERE p.team_id IN (${placeholders}) AND s.status IN ('ACTIVE', 'DELAYED')
       ORDER BY s.end_date ASC`
    )
    .all(...teamIds);

  const delayedTasks = db
    .prepare(
      `SELECT tk.*, p.name AS project_name, p.code AS project_code, s.name AS sprint_name, s.sprint_number,
              u.full_name AS assignee_name
       FROM tasks tk
       JOIN projects p ON p.id = tk.project_id
       JOIN sprints s ON s.id = tk.sprint_id
       LEFT JOIN task_assignments ta ON ta.task_id = tk.id
       LEFT JOIN users u ON u.id = ta.employee_id
       WHERE p.team_id IN (${placeholders}) AND (tk.is_delayed = 1 OR tk.status = 'BLOCKED')
       ORDER BY tk.due_date ASC`
    )
    .all(...teamIds);

  const taskStatsRow = db
    .prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN tk.status = 'NOT_STARTED' THEN 1 ELSE 0 END) AS notStarted,
              SUM(CASE WHEN tk.status = 'IN_PROGRESS' THEN 1 ELSE 0 END) AS inProgress,
              SUM(CASE WHEN tk.status = 'BLOCKED' THEN 1 ELSE 0 END) AS blocked,
              SUM(CASE WHEN tk.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN tk.is_delayed = 1 THEN 1 ELSE 0 END) AS delayed
       FROM tasks tk
       JOIN projects p ON p.id = tk.project_id
       WHERE p.team_id IN (${placeholders})`
    )
    .get(...teamIds);

  const employeePerformance = members.map((m) => {
    const perf = db
      .prepare(
        `SELECT COUNT(tk.id) AS total_tasks,
                SUM(CASE WHEN tk.status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_tasks,
                SUM(CASE WHEN tk.is_delayed = 1 THEN 1 ELSE 0 END) AS delayed_tasks,
                SUM(CASE WHEN tk.status = 'BLOCKED' THEN 1 ELSE 0 END) AS blocked_tasks,
                COALESCE(AVG(tk.completion_pct), 0) AS avg_completion
         FROM task_assignments ta
         JOIN tasks tk ON tk.id = ta.task_id
         JOIN projects p ON p.id = tk.project_id
         WHERE ta.employee_id = ? AND p.team_id IN (${placeholders})`
      )
      .get(m.id, ...teamIds);
    const hoursRow = db
      .prepare(
        `SELECT COALESCE(SUM(dpu.hours_spent), 0) AS hours_logged
         FROM daily_progress_updates dpu
         JOIN projects p ON p.id = dpu.project_id
         WHERE dpu.employee_id = ? AND p.team_id IN (${placeholders})`
      )
      .get(m.id, ...teamIds);

    return {
      ...m,
      total_tasks: perf.total_tasks || 0,
      completed_tasks: perf.completed_tasks || 0,
      delayed_tasks: perf.delayed_tasks || 0,
      blocked_tasks: perf.blocked_tasks || 0,
      avg_completion: Math.round(Number(perf.avg_completion || 0) * 10) / 10,
      hours_logged: Math.round(Number(hoursRow.hours_logged || 0) * 10) / 10,
    };
  });

  const recentUpdates = db
    .prepare(
      `SELECT dpu.*, u.full_name AS employee_name, tk.task_code, tk.title AS task_title, p.name AS project_name
       FROM daily_progress_updates dpu
       JOIN users u ON u.id = dpu.employee_id
       JOIN tasks tk ON tk.id = dpu.task_id
       JOIN projects p ON p.id = dpu.project_id
       WHERE p.team_id IN (${placeholders})
       ORDER BY dpu.created_at DESC, dpu.id DESC
       LIMIT 15`
    )
    .all(...teamIds);

  res.json({
    teams,
    members,
    projects,
    activeSprints,
    delayedTasks,
    taskStats: {
      total: taskStatsRow.total || 0,
      notStarted: taskStatsRow.notStarted || 0,
      inProgress: taskStatsRow.inProgress || 0,
      blocked: taskStatsRow.blocked || 0,
      completed: taskStatsRow.completed || 0,
      delayed: taskStatsRow.delayed || 0,
    },
    employeePerformance,
    recentUpdates,
  });
});

// PUT /api/teams/:teamId/members/:userId — Team Leader updates member capacity, experience, skills
router.put('/:teamId/members/:userId', requireRole('TEAM_LEADER'), (req, res, next) => {
  try {
    const teamId = parsePositiveInt(req.params.teamId, 'team ID');
    const userId = parsePositiveInt(req.params.userId, 'user ID');
    const managedIds = getManagedTeamIds(req.user.id);
    if (!managedIds.includes(teamId)) {
      throw new HttpError(403, 'You can only manage members of your assigned teams.');
    }

    const membership = db
      .prepare(`SELECT id FROM team_memberships WHERE team_id = ? AND user_id = ?`)
      .get(teamId, userId);
    if (!membership) {
      throw new HttpError(404, 'Member not found in this team.');
    }

    const { max_capacity_hours, hours_per_day, experience_level, years_experience, skills } = req.body || {};

    runTransaction(() => {
      if (max_capacity_hours !== undefined) {
        const cap = Number(max_capacity_hours);
        if (!Number.isFinite(cap) || cap <= 0 || cap > 400) {
          throw new HttpError(400, 'max_capacity_hours must be between 1 and 400.');
        }
        const hpd = hours_per_day !== undefined ? Math.min(16, Math.max(1, Number(hours_per_day))) : 8;
        db.prepare(
          `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, updated_at)
           VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET
             max_capacity_hours = excluded.max_capacity_hours,
             hours_per_day = excluded.hours_per_day,
             updated_at = datetime('now')`
        ).run(userId, cap, hpd);
      }

      if (experience_level && ['JUNIOR', 'MID', 'SENIOR', 'LEAD'].includes(experience_level)) {
        const yrs = years_experience !== undefined ? Math.max(0, Number(years_experience)) : undefined;
        if (yrs !== undefined) {
          db.prepare(`UPDATE users SET experience_level = ?, years_experience = ?, updated_at = datetime('now') WHERE id = ?`).run(
            experience_level,
            yrs,
            userId
          );
        } else {
          db.prepare(`UPDATE users SET experience_level = ?, updated_at = datetime('now') WHERE id = ?`).run(
            experience_level,
            userId
          );
        }
      }

      if (Array.isArray(skills)) {
        db.prepare(`DELETE FROM employee_skills WHERE user_id = ?`).run(userId);
        const ins = db.prepare(
          `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used) VALUES (?, ?, ?, ?)`
        );
        const seen = new Set();
        for (const sk of skills) {
          const name = String(sk.skill_name || '').trim();
          if (!name || seen.has(name.toLowerCase())) continue;
          seen.add(name.toLowerCase());
          const prof = Math.min(5, Math.max(1, Math.round(Number(sk.proficiency) || 3)));
          const yrs = Math.max(0, Number(sk.years_used) || 1);
          ins.run(userId, name, prof, yrs);
        }
      }
    });

    const updatedMembers = getTeamMemberProfiles(teamId);
    const updated = updatedMembers.find((m) => m.id === userId);
    res.json({ member: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
