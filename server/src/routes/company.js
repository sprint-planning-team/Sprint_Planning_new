const express = require('express');
const bcrypt = require('bcryptjs');
const { query, queryOne, queryAll, runTransaction } = require('../db/connection');
const { authenticate, requireRole } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');
const { generateTempPassword } = require('../services/credentialCrypto');
const { sendOrganizationInviteEmail, summarizeDispatch } = require('../services/emailService');

const router = express.Router();

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#059669', '#D97706', '#0891B2', '#EA580C', '#DC2626'];

// All company routes are strictly restricted to COMPANY_HEAD and scoped to req.user.organization_id
router.use(authenticate, requireRole('COMPANY_HEAD'));

async function generateNextEmployeeId() {
  const rows = await queryAll(`SELECT employee_id FROM users WHERE employee_id LIKE 'EMP-%'`);
  let maxNum = 400;
  for (const r of rows) {
    const match = /^EMP-(\d+)$/.exec(r.employee_id || '');
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `EMP-${maxNum + 1}`;
}

// GET /api/company/overview — strictly scoped to the Company Head's organization
router.get('/overview', async (req, res, next) => {
  try {
    await refreshAllActiveProjectMetrics();
    const orgId = req.user.organization_id;

    const orgRow = await queryOne(
      `SELECT id, name, org_code, created_at FROM organizations WHERE id = $1`,
      [orgId]
    );

    const teamCountRow = await queryOne(
      `SELECT COUNT(*) AS count FROM teams WHERE organization_id = $1`,
      [orgId]
    );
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
       WHERE p.organization_id = $1
       ORDER BY p.updated_at DESC`,
      [orgId]
    );

    const safeProjects = projectRows.map((p) => {
      const copy = { ...p };
      delete copy.access_password_hash;
      delete copy.access_password_enc;
      return copy;
    });

    const activeProjects = safeProjects.filter((p) => p.status === 'ACTIVE' || p.status === 'DELAYED').length;
    const completedProjects = safeProjects.filter((p) => p.status === 'COMPLETED').length;
    const ongoingProjects = safeProjects.filter((p) => p.status === 'ACTIVE').length;
    const delayedProjects = safeProjects.filter((p) => p.status === 'DELAYED' || Number(p.is_delayed) === 1).length;
    const planningProjects = safeProjects.filter((p) => p.status === 'DRAFT' || p.status === 'PLANNING').length;

    const trackedProjects = safeProjects.filter((p) => !['DRAFT'].includes(p.status));
    const overallCompletionPct =
      trackedProjects.length > 0
        ? Math.round((trackedProjects.reduce((acc, p) => acc + Number(p.completion_pct || 0), 0) / trackedProjects.length) * 10) / 10
        : 0;

    // Team-wise performance comparison (org-scoped)
    const teamRows = await queryAll(
      `SELECT t.id, t.name, t.department, u.full_name AS leader_name,
              (SELECT COUNT(DISTINCT tm.user_id) FROM team_memberships tm
               JOIN users mu ON mu.id = tm.user_id
               WHERE tm.team_id = t.id AND mu.organization_id = $1 AND mu.role = 'EMPLOYEE' AND mu.is_active = 1) AS member_count,
              (SELECT COUNT(*) FROM projects p WHERE p.team_id = t.id AND p.organization_id = $1 AND p.status != 'DRAFT') AS project_count,
              (SELECT COUNT(*) FROM projects p WHERE p.team_id = t.id AND p.organization_id = $1 AND (p.status = 'DELAYED' OR p.is_delayed = 1)) AS delayed_projects,
              (SELECT COALESCE(AVG(p.completion_pct), 0) FROM projects p WHERE p.team_id = t.id AND p.organization_id = $1 AND p.status != 'DRAFT') AS avg_completion_pct,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id AND p.organization_id = $1) AS total_tasks,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id AND p.organization_id = $1 AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM tasks tk JOIN projects p ON p.id = tk.project_id WHERE p.team_id = t.id AND p.organization_id = $1 AND tk.is_delayed = 1) AS delayed_tasks
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       WHERE t.organization_id = $1
       ORDER BY avg_completion_pct DESC, t.name ASC`,
      [orgId]
    );

    const teams = teamRows.map((t) => ({
      ...t,
      avg_completion_pct: Math.round(Number(t.avg_completion_pct || 0) * 10) / 10,
      on_time_rate:
        t.total_tasks > 0 ? Math.round(((t.total_tasks - t.delayed_tasks) / t.total_tasks) * 1000) / 10 : 100,
    }));

    // Employee productivity overview (org-scoped)
    const employeeRows = await queryAll(
      `SELECT u.id, u.employee_id, u.full_name, u.email, u.title, u.experience_level, u.avatar_color,
              COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
              STRING_AGG(DISTINCT t.name, ',') AS team_names,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1) AS total_assigned,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1 AND tk.status = 'COMPLETED') AS completed_tasks,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1 AND tk.status = 'BLOCKED') AS blocked_tasks,
              (SELECT COUNT(*) FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1 AND tk.is_delayed = 1) AS delayed_tasks,
              (SELECT COALESCE(SUM(tk.estimated_hours * (1.0 - tk.completion_pct / 100.0)), 0)
               FROM task_assignments ta
               JOIN tasks tk ON tk.id = ta.task_id
               JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1 AND tk.status != 'COMPLETED' AND p.status IN ('ACTIVE','DELAYED','PLANNING')) AS current_workload,
              (SELECT COALESCE(SUM(dpu.hours_spent), 0)
               FROM daily_progress_updates dpu JOIN projects p ON p.id = dpu.project_id
               WHERE dpu.employee_id = u.id AND p.organization_id = $1) AS hours_logged,
              (SELECT COALESCE(AVG(tk.completion_pct), 0)
               FROM task_assignments ta JOIN tasks tk ON tk.id = ta.task_id JOIN projects p ON p.id = tk.project_id
               WHERE ta.employee_id = u.id AND p.organization_id = $1) AS avg_task_completion
       FROM users u
       LEFT JOIN employee_capacity ec ON ec.user_id = u.id
       LEFT JOIN team_memberships tm ON tm.user_id = u.id
       LEFT JOIN teams t ON t.id = tm.team_id AND t.organization_id = $1
       WHERE u.organization_id = $1 AND u.role = 'EMPLOYEE' AND u.is_active = 1
       GROUP BY u.id, ec.max_capacity_hours
       ORDER BY completed_tasks DESC, avg_task_completion DESC`,
      [orgId]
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
       LEFT JOIN users au ON au.id = pal.actor_id
       WHERE p.organization_id = $1 OR (pal.project_id IS NULL AND au.organization_id = $1)
       ORDER BY pal.created_at DESC, pal.id DESC
       LIMIT 20`,
      [orgId]
    );

    const statusBreakdown = [
      { name: 'Ongoing', value: ongoingProjects, color: '#4F46E5' },
      { name: 'Completed', value: completedProjects, color: '#10B981' },
      { name: 'Delayed', value: delayedProjects, color: '#EF4444' },
      { name: 'Planning', value: planningProjects, color: '#F59E0B' },
    ].filter((item) => item.value > 0);

    res.json({
      organization: orgRow,
      kpis: {
        totalTeams: teamCount,
        totalProjects: safeProjects.length,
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
      projects: safeProjects,
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/company/organization — organization directory, org code, team leads, employees & email logs
router.get('/organization', async (req, res, next) => {
  try {
    const orgId = req.user.organization_id;
    const organization = await queryOne(
      `SELECT id, name, org_code, created_at FROM organizations WHERE id = $1`,
      [orgId]
    );
    const teams = await queryAll(
      `SELECT t.id, t.name, t.department, t.leader_id, u.full_name AS leader_name
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       WHERE t.organization_id = $1
       ORDER BY t.name ASC`,
      [orgId]
    );
    const members = await queryAll(
      `SELECT u.id, u.employee_id, u.full_name, u.email, u.role, u.title, u.experience_level, u.avatar_color, u.is_active,
              STRING_AGG(DISTINCT t.name, ', ') AS team_names
       FROM users u
       LEFT JOIN team_memberships tm ON tm.user_id = u.id
       LEFT JOIN teams t ON t.id = tm.team_id AND t.organization_id = $1
       WHERE u.organization_id = $1
       GROUP BY u.id
       ORDER BY
         CASE u.role WHEN 'COMPANY_HEAD' THEN 1 WHEN 'TEAM_LEADER' THEN 2 ELSE 3 END,
         u.full_name ASC`,
      [orgId]
    );
    const emailLogs = await queryAll(
      `SELECT en.id, en.recipient_email, en.email_type, en.subject, en.delivery_status, en.error_message, en.created_at,
              p.code AS project_code
       FROM email_notifications en
       LEFT JOIN projects p ON p.id = en.project_id
       WHERE en.organization_id = $1
       ORDER BY en.created_at DESC, en.id DESC
       LIMIT 30`,
      [orgId]
    );

    res.json({ organization, teams, members, emailLogs });
  } catch (err) {
    next(err);
  }
});

// POST /api/company/members — Company Head adds a Team Lead or Employee to their own organization
router.post('/members', async (req, res, next) => {
  try {
    const orgId = req.user.organization_id;
    const organization = await queryOne(
      `SELECT id, name, org_code FROM organizations WHERE id = $1`,
      [orgId]
    );
    if (!organization) throw new HttpError(404, 'Organization not found.');

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const roleRaw = String(req.body?.role || 'EMPLOYEE').trim().toUpperCase();
    const role = roleRaw === 'TEAM_LEADER' || roleRaw === 'TEAM_LEAD' ? 'TEAM_LEADER' : 'EMPLOYEE';
    const title = String(req.body?.title || (role === 'TEAM_LEADER' ? 'Team Lead' : 'Software Engineer')).trim().slice(0, 100);
    const expRaw = String(req.body?.experienceLevel || (role === 'TEAM_LEADER' ? 'LEAD' : 'MID')).trim().toUpperCase();
    const experienceLevel = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'].includes(expRaw) ? expRaw : 'MID';
    const teamName = String(req.body?.teamName || '').trim();
    const department = String(req.body?.department || 'Engineering').trim() || 'Engineering';
    const rawTeamId = req.body?.teamId ? Number(req.body.teamId) : null;
    const rawPassword = String(req.body?.password || '').trim();

    if (fullName.length < 2) throw new HttpError(400, 'Please enter the member full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');

    const existing = await queryOne(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
    if (existing) throw new HttpError(409, 'An account with this email already exists.');

    const tempPassword = rawPassword.length >= 8 ? rawPassword : generateTempPassword();
    const passwordHash = bcrypt.hashSync(tempPassword, 10);
    const yearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };
    const skillsInput = Array.isArray(req.body?.skills)
      ? req.body.skills
      : typeof req.body?.skills === 'string'
      ? req.body.skills.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    const createdMember = await runTransaction(async () => {
      const empId = await generateNextEmployeeId();
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const member = await queryOne(
        `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, employee_id, email, full_name, role, title, experience_level, avatar_color`,
        [orgId, empId, email, passwordHash, fullName, role, title, experienceLevel, yearsMap[experienceLevel], color]
      );

      await query(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
         VALUES ($1, $2, 8, 5)`,
        [member.id, experienceLevel === 'JUNIOR' ? 64 : 80]
      );

      let targetTeamId = null;
      if (rawTeamId) {
        const t = await queryOne(
          `SELECT id FROM teams WHERE id = $1 AND organization_id = $2`,
          [rawTeamId, orgId]
        );
        if (!t) throw new HttpError(400, 'Selected team does not belong to your organization.');
        targetTeamId = t.id;
      } else if (teamName) {
        const existingTeam = await queryOne(
          `SELECT id FROM teams WHERE organization_id = $1 AND LOWER(name) = LOWER($2)`,
          [orgId, teamName]
        );
        if (existingTeam) {
          targetTeamId = existingTeam.id;
        } else {
          const newTeam = await queryOne(
            `INSERT INTO teams (organization_id, name, department, leader_id)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [orgId, teamName, department, role === 'TEAM_LEADER' ? member.id : null]
          );
          targetTeamId = newTeam.id;
        }
      }

      if (targetTeamId) {
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, $3)
           ON CONFLICT (team_id, user_id) DO NOTHING`,
          [targetTeamId, member.id, role === 'TEAM_LEADER' ? 'LEADER' : 'MEMBER']
        );
        if (role === 'TEAM_LEADER') {
          await query(`UPDATE teams SET leader_id = COALESCE(leader_id, $1) WHERE id = $2`, [
            member.id,
            targetTeamId,
          ]);
        }
      }

      for (const sk of skillsInput) {
        const skName = typeof sk === 'string' ? sk.trim() : String(sk?.skill_name || '').trim();
        if (!skName) continue;
        await query(
          `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, skill_name) DO NOTHING`,
          [member.id, skName, Math.min(5, Math.max(1, Number(sk?.proficiency) || 3)), Math.max(1, Number(sk?.years_used) || 2)]
        );
      }

      return member;
    });

    const emailResult = await sendOrganizationInviteEmail({
      organizationId: orgId,
      organizationName: organization.name,
      orgCode: organization.org_code,
      member: createdMember,
      tempPassword,
    });

    res.status(201).json({
      member: createdMember,
      tempPassword,
      emailDispatch: summarizeDispatch([emailResult]),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
