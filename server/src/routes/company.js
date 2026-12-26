const express = require('express');
const { queryOne, queryAll } = require('../db/connection');
const { authenticate, requireRole } = require('../middleware/auth');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');

const router = express.Router();

// All company routes are strictly restricted to COMPANY_HEAD (read-only executive visibility)
router.use(authenticate, requireRole('COMPANY_HEAD'));

// GET /api/company/overview
router.get('/overview', async (_req, res, next) => {
  try {
    await refreshAllActiveProjectMetrics();

    const teamCountRow = await queryOne(`SELECT COUNT(*) AS count FROM teams`);
    const teamCount = Number(teamCountRow?.count || 0);

    const projectRows = await queryAll(
      `SELECT p.*, t.name AS team_name, t.department, u.full_name AS leader_name,
              (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id) AS sprint_count,
              (SELECT COUNT(*) FROM sprints s WHERE s.project_id = p.id AND s.status = 'COMPLETED') AS completed_sprints,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM tasks tk WHERE tk.project_id = p.id AND tk.is_delayed = 1) AS delayed_tasks
       FROM projects p
       JOIN teams t ON t.id = p.team_id
       LEFT JOIN users u ON u.id = t.leader_id
       ORDER BY p.updated_at DESC`
    );

    const activeProjects = projectRows.filter((p) => p.status === 'ACTIVE' || p.status === 'DELAYED').length;
    const completedProjects = projectRows.filter((p) => p.status === 'COMPLETED').length;
    const ongoingProjects = projectRows.filter((p) => p.status === 'ACTIVE').length;
    const delayedProjects = projectRows.filter((p) => p.status === 'DELAYED' || Number(p.is_delayed) === 1).length;
    const planningProjects = projectRows.filter((p) => p.status === 'DRAFT' || p.status === 'PLANNING').length;

    const trackedProjects = projectRows.filter((p) => !['DRAFT'].includes(p.status));
    const overallCompletionPct =
      trackedProjects.length > 0
        ? Math.round((trackedProjects.reduce((acc, p) => acc + Number(p.completion_pct || 0), 0) / trackedProjects.length) * 10) / 10
        : 0;

    // Team-wise performance comparison
    const teamRows = await queryAll(
      `SELECT t.id, t.name, t.department, u.full_name AS leader_name,
              (SELECT COUNT(DISTINCT tm.user_id) FROM team_memberships tm
               JOIN users mu ON mu.id = tm.user_id
               WHERE tm.team_id = t.id AND mu.role = 'EMPLOYEE' AND mu.is_active = 1) AS member_count,
              (SELECT COUNT(*) FROM projects p WHERE p.team_id = t.id AND p.status != 'DRAFT') AS project_count,
              (SELECT COUNT(*) FROM projects p WHERE p.team_id = t.id AND (p.status = 'DELAYED' OR p.is_delayed = 1)) AS delayed_projects,
              (SELECT COALESCE(AVG(p.completion_pct), 0) FROM projects p WHERE p.team_id = t.id AND p.status != 'DRAFT') AS avg_completion_pct,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id) AS total_tasks,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id AND tk.is_delayed = 1) AS delayed_tasks
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       ORDER BY avg_completion_pct DESC, t.name ASC`
    );

    const teams = teamRows.map((t) => ({
      ...t,
      avg_completion_pct: Math.round(Number(t.avg_completion_pct || 0) * 10) / 10,
      on_time_rate:
        t.total_tasks > 0 ? Math.round(((t.total_tasks - t.delayed_tasks) / t.total_tasks) * 1000) / 10 : 100,
    }));

    // Employee productivity overview (PostgreSQL STRING_AGG + strict GROUP BY)
    const employeeRows = await queryAll(
      `SELECT u.id, u.employee_id, u.full_name, u.title, u.experience_level, u.avatar_color,
              COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
              STRING_AGG(DISTINCT t.name, ',') AS team_names,
              (SELECT COUNT(*) FROM task_assignments ta WHERE ta.employee_id = u.id) AS total_assigned,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id
               WHERE ta.employee_id = u.id AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id
               WHERE ta.employee_id = u.id AND tk.status = 'BLOCKED') AS blocked_tasks,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id
               WHERE ta.employee_id = u.id AND tk.is_delayed = 1) AS delayed_tasks,
              (SELECT COALESCE(SUM(tk.estimated_hours * (1.0 - tk.completion_pct / 100.0)), 0)
               FROM task_assignments ta
               JOIN tasks tk ON tk.id = ta.task_id
               JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND tk.status != 'COMPLETED' AND p.status IN ('ACTIVE','DELAYED','PLANNING')) AS current_workload,
              (SELECT COALESCE(SUM(dpu.hours_spent), 0) FROM daily_progress_updates dpu WHERE dpu.employee_id = u.id) AS hours_logged,
              (SELECT COALESCE(AVG(tk.completion_pct), 0) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id WHERE ta.employee_id = u.id) AS avg_task_completion
       FROM users u
       LEFT JOIN employee_capacity ec ON ec.user_id = u.id
       LEFT JOIN team_memberships tm ON tm.user_id = u.id
       LEFT JOIN teams t ON t.id = tm.team_id
       WHERE u.role = 'EMPLOYEE' AND u.is_active = 1
       GROUP BY u.id, ec.max_capacity_hours
       ORDER BY completed_tasks DESC, avg_task_completion DESC`
    );

    const employees = employeeRows.map((e) => ({
      ...e,
      current_workload: Math.round(Number(e.current_workload || 0) * 10) / 10,
      hours_logged: Math.round(Number(e.hours_logged || 0) * 10) / 10,
      avg_task_completion: Math.round(Number(e.avg_task_completion || 0) * 10) / 10,
      utilization_pct:
        e.max_capacity_hours > 0
          ? Math.round((Number(e.current_workload || 0) / e.max_capacity_hours) * 1000) / 10
          : 0,
    }));

    const recentActivity = await queryAll(
      `SELECT pal.*, p.name AS project_name, p.code AS project_code
       FROM project_activity_logs pal
       LEFT JOIN projects p ON p.id = pal.project_id
       ORDER BY pal.created_at DESC, pal.id DESC
       LIMIT 20`
    );

    const statusBreakdown = [
      { name: 'Ongoing', value: ongoingProjects, color: '#4F46E5' },
      { name: 'Completed', value: completedProjects, color: '#10B981' },
      { name: 'Delayed', value: delayedProjects, color: '#EF4444' },
      { name: 'Planning', value: planningProjects, color: '#F59E0B' },
    ].filter((item) => item.value > 0);

    res.json({
      kpis: {
        totalTeams: teamCount,
        totalProjects: projectRows.length,
        activeProjects,
        ongoingProjects,
        completedProjects,
        delayedProjects,
        planningProjects,
        overallCompletionPct,
        totalEmployees: employees.length,
      },
      statusBreakdown,
      teams,
      employees,
      projects: projectRows,
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
