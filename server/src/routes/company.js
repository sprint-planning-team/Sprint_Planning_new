const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { query, queryOne, queryAll, runTransaction } = require('../db/connection');
const { authenticate, requireRole } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');
const { refreshAllActiveProjectMetrics } = require('../services/progressService');
const { generateTempPassword } = require('../services/credentialCrypto');
const { sendOrganizationInviteEmail, summarizeDispatch } = require('../services/emailService');
const {
  IMPORT_FIELD_DEFS,
  parseSpreadsheetBuffer,
  parsePastedSheetText,
  fetchAndParseGoogleSheet,
  detectColumnMapping,
  normalizeAndValidateRows,
  validateConfirmedRows,
  parseSkillsList,
} = require('../services/peopleImportService');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#059669', '#D97706', '#0891B2', '#EA580C', '#DC2626'];

// All company routes are strictly restricted to COMPANY_HEAD and scoped to req.user.organization_id
router.use(authenticate, requireRole('COMPANY_HEAD'));

async function createEmployeeIdGenerator() {
  const rows = await queryAll(`SELECT employee_id FROM users WHERE employee_id LIKE 'EMP-%'`);
  let maxNum = 400;
  for (const r of rows) {
    const match = /^EMP-(\d+)$/.exec(r.employee_id || '');
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  const used = new Set(rows.map((r) => String(r.employee_id || '').toUpperCase()));
  return () => {
    do {
      maxNum += 1;
    } while (used.has(`EMP-${maxNum}`));
    const id = `EMP-${maxNum}`;
    used.add(id);
    return id;
  };
}

async function generateNextEmployeeId() {
  const gen = await createEmployeeIdGenerator();
  return gen();
}

async function ensureOrgTeam(orgId, teamNameRaw, department = 'Engineering', leaderId = null) {
  const cleanName = String(teamNameRaw || '').trim();
  if (!cleanName) return null;
  const existingTeam = await queryOne(
    `SELECT id, leader_id FROM teams WHERE organization_id = $1 AND LOWER(name) = LOWER($2)`,
    [orgId, cleanName]
  );
  if (existingTeam) {
    if (leaderId && !existingTeam.leader_id) {
      await query(`UPDATE teams SET leader_id = $1 WHERE id = $2`, [leaderId, existingTeam.id]);
    }
    return existingTeam.id;
  }
  const newTeam = await queryOne(
    `INSERT INTO teams (organization_id, name, department, description, leader_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [orgId, cleanName, department || 'Engineering', `${cleanName} team`, leaderId]
  );
  return newTeam.id;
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
      `SELECT t.id, t.name, t.department, t.leader_id, u.full_name AS leader_name,
              (SELECT COUNT(DISTINCT tm.user_id) FROM team_memberships tm
               JOIN users mu ON mu.id = tm.user_id
               WHERE tm.team_id = t.id AND mu.organization_id = $1 AND mu.is_active = 1) AS member_count
       FROM teams t
       LEFT JOIN users u ON u.id = t.leader_id
       WHERE t.organization_id = $1
       ORDER BY t.name ASC`,
      [orgId]
    );
    const members = await queryAll(
      `SELECT u.id, u.employee_id, u.full_name, u.email, u.role, u.title, u.department,
              u.experience_level, u.years_experience, u.avatar_color, u.is_active,
              COALESCE(ec.max_capacity_hours, 80) AS max_capacity_hours,
              STRING_AGG(DISTINCT t.name, ', ') AS team_names,
              (SELECT STRING_AGG(es.skill_name, ', ') FROM employee_skills es WHERE es.user_id = u.id) AS skills_list
       FROM users u
       LEFT JOIN employee_capacity ec ON ec.user_id = u.id
       LEFT JOIN team_memberships tm ON tm.user_id = u.id
       LEFT JOIN teams t ON t.id = tm.team_id AND t.organization_id = $1
       WHERE u.organization_id = $1
       GROUP BY u.id, ec.max_capacity_hours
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
    const customEmployeeId = String(req.body?.employeeId || req.body?.employee_id || '').trim().toUpperCase();
    const roleRaw = String(req.body?.role || 'EMPLOYEE').trim().toUpperCase();
    const dbRole = roleRaw === 'TEAM_LEADER' || roleRaw === 'TEAM_LEAD' ? 'TEAM_LEADER' : 'EMPLOYEE';
    const isTrainee = roleRaw === 'TRAINEE';
    const defaultTitle = dbRole === 'TEAM_LEADER' ? 'Team Lead' : isTrainee ? 'Trainee' : 'Software Engineer';
    const title = String(req.body?.title || req.body?.designation || defaultTitle).trim().slice(0, 100);
    const defaultExp = dbRole === 'TEAM_LEADER' ? 'LEAD' : isTrainee ? 'JUNIOR' : 'MID';
    const expRaw = String(req.body?.experienceLevel || defaultExp).trim().toUpperCase();
    const experienceLevel = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'].includes(expRaw) ? expRaw : defaultExp;
    const teamName = String(req.body?.teamName || '').trim();
    const department = String(req.body?.department || 'Engineering').trim() || 'Engineering';
    const rawTeamId = req.body?.teamId ? Number(req.body.teamId) : null;
    const rawPassword = String(req.body?.password || '').trim();
    const rawCap = req.body?.maxCapacityHours ?? req.body?.max_capacity_hours;
    const maxCapacityHours =
      rawCap !== undefined && rawCap !== null && rawCap !== ''
        ? Number(rawCap)
        : isTrainee || experienceLevel === 'JUNIOR'
        ? 60
        : 80;

    if (fullName.length < 2) throw new HttpError(400, 'Please enter the member full name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
    if (!Number.isFinite(maxCapacityHours) || maxCapacityHours <= 0 || maxCapacityHours > 400) {
      throw new HttpError(400, 'Maximum capacity hours must be between 1 and 400.');
    }

    const existing = await queryOne(`SELECT id FROM users WHERE LOWER(email) = LOWER($1)`, [email]);
    if (existing) throw new HttpError(409, 'An account with this email already exists.');

    if (customEmployeeId) {
      const existingEmpId = await queryOne(
        `SELECT id FROM users WHERE UPPER(employee_id) = UPPER($1)`,
        [customEmployeeId]
      );
      if (existingEmpId) {
        throw new HttpError(409, `Employee ID "${customEmployeeId}" is already in use.`);
      }
    }

    const tempPassword = rawPassword.length >= 8 ? rawPassword : generateTempPassword();
    const passwordHash = bcrypt.hashSync(tempPassword, 10);
    const yearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };
    const skillsInput = parseSkillsList(req.body?.skills);

    const createdMember = await runTransaction(async () => {
      const empId = customEmployeeId || (await generateNextEmployeeId());
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const member = await queryOne(
        `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, department, experience_level, years_experience, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, employee_id, email, full_name, role, title, department, experience_level, avatar_color`,
        [orgId, empId, email, passwordHash, fullName, dbRole, title, department, experienceLevel, yearsMap[experienceLevel], color]
      );

      await query(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
         VALUES ($1, $2, 8, 5)`,
        [member.id, Math.round(maxCapacityHours * 10) / 10]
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
        targetTeamId = await ensureOrgTeam(orgId, teamName, department, dbRole === 'TEAM_LEADER' ? member.id : null);
      }

      if (targetTeamId) {
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, $3)
           ON CONFLICT (team_id, user_id) DO NOTHING`,
          [targetTeamId, member.id, dbRole === 'TEAM_LEADER' ? 'LEADER' : 'MEMBER']
        );
        if (dbRole === 'TEAM_LEADER') {
          await query(`UPDATE teams SET leader_id = COALESCE(leader_id, $1) WHERE id = $2`, [
            member.id,
            targetTeamId,
          ]);
        }
      }

      for (const skName of skillsInput) {
        await query(
          `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, skill_name) DO NOTHING`,
          [member.id, skName, 3, 2]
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

async function buildPreviewResponse(parsed, mappingOverride = null) {
  let mapping = detectColumnMapping(parsed.headers, parsed.rows);
  if (mappingOverride) {
    try {
      const override = typeof mappingOverride === 'string' ? JSON.parse(mappingOverride) : mappingOverride;
      if (override && typeof override === 'object') {
        mapping = override;
      }
    } catch {
      // Keep auto-detected mapping if override JSON is invalid
    }
  }

  const existingRows = await queryAll(`SELECT LOWER(email) AS email, UPPER(employee_id) AS employee_id FROM users`);
  const existingEmails = new Set(existingRows.map((r) => r.email).filter(Boolean));
  const existingEmployeeIds = new Set(existingRows.map((r) => r.employee_id).filter(Boolean));

  const { previewRows, summary } = normalizeAndValidateRows({
    rows: parsed.rows,
    columnMapping: mapping,
    existingEmails,
    existingEmployeeIds,
  });

  return {
    filename: parsed.filename,
    sheetName: parsed.sheetName,
    sheetNames: parsed.sheetNames,
    headers: parsed.headers,
    mapping,
    fieldDefs: IMPORT_FIELD_DEFS,
    totalRows: parsed.totalRows,
    rawRows: parsed.rows,
    previewRows,
    summary,
  };
}

// POST /api/company/members/import/preview — parse Excel/CSV/TSV/ODS, auto-detect columns, validate & return preview
router.post('/members/import/preview', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new HttpError(400, 'Please upload an Excel (.xlsx, .xls), ODS (.ods), CSV (.csv), or TSV (.tsv) file.');
    }

    let parsed;
    try {
      parsed = parseSpreadsheetBuffer(req.file, req.body?.sheetName || null);
    } catch (parseErr) {
      throw new HttpError(400, parseErr.message || 'Unable to parse the uploaded file.');
    }

    res.json(await buildPreviewResponse(parsed, req.body?.mapping || null));
  } catch (err) {
    next(err);
  }
});

// POST /api/company/members/import/preview-text — parse rows pasted directly from Excel / Google Sheets / CSV
router.post('/members/import/preview-text', async (req, res, next) => {
  try {
    const text = String(req.body?.text || '');
    let parsed;
    try {
      parsed = parsePastedSheetText(text);
    } catch (parseErr) {
      throw new HttpError(400, parseErr.message || 'Unable to parse pasted sheet rows.');
    }
    res.json(await buildPreviewResponse(parsed, req.body?.mapping || null));
  } catch (err) {
    next(err);
  }
});

// POST /api/company/members/import/preview-google-sheet — fetch and parse a shared Google Sheets URL
router.post('/members/import/preview-google-sheet', async (req, res, next) => {
  try {
    const url = String(req.body?.url || '').trim();
    if (!url) {
      throw new HttpError(400, 'Please paste a Google Sheets URL.');
    }
    let parsed;
    try {
      parsed = await fetchAndParseGoogleSheet(url);
    } catch (parseErr) {
      throw new HttpError(400, parseErr.message || 'Unable to read the Google Sheet.');
    }
    res.json(await buildPreviewResponse(parsed, req.body?.mapping || null));
  } catch (err) {
    next(err);
  }
});

// POST /api/company/members/import/revalidate — re-run validation after manual column mapping changes
router.post('/members/import/revalidate', async (req, res, next) => {
  try {
    const rawRows = Array.isArray(req.body?.rawRows) ? req.body.rawRows : [];
    const mapping = req.body?.mapping && typeof req.body.mapping === 'object' ? req.body.mapping : {};

    const existingRows = await queryAll(`SELECT LOWER(email) AS email, UPPER(employee_id) AS employee_id FROM users`);
    const existingEmails = new Set(existingRows.map((r) => r.email).filter(Boolean));
    const existingEmployeeIds = new Set(existingRows.map((r) => r.employee_id).filter(Boolean));

    const { previewRows, summary } = normalizeAndValidateRows({
      rows: rawRows,
      columnMapping: mapping,
      existingEmails,
      existingEmployeeIds,
    });

    res.json({ mapping, previewRows, summary });
  } catch (err) {
    next(err);
  }
});

// POST /api/company/members/import/confirm — validate and bulk-insert employees & team leads into DB
router.post('/members/import/confirm', async (req, res, next) => {
  try {
    const orgId = req.user.organization_id;
    const organization = await queryOne(
      `SELECT id, name, org_code FROM organizations WHERE id = $1`,
      [orgId]
    );
    if (!organization) throw new HttpError(404, 'Organization not found.');

    const inputRows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (inputRows.length === 0) {
      throw new HttpError(400, 'No rows provided for import.');
    }

    const existingRows = await queryAll(`SELECT LOWER(email) AS email, UPPER(employee_id) AS employee_id FROM users`);
    const existingEmails = new Set(existingRows.map((r) => r.email).filter(Boolean));
    const existingEmployeeIds = new Set(existingRows.map((r) => r.employee_id).filter(Boolean));

    const validated = validateConfirmedRows({
      rows: inputRows,
      existingEmails,
      existingEmployeeIds,
    });

    const nextEmpId = await createEmployeeIdGenerator();
    const yearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };

    // Process Team Leads first so teams & leaders are created before employees are attached
    const validTeamLeads = validated.filter((r) => r.status === 'VALID' && r.data.role === 'TEAM_LEADER');
    const validEmployees = validated.filter((r) => r.status === 'VALID' && r.data.role !== 'TEAM_LEADER');
    const skipped = validated
      .filter((r) => r.status === 'DUPLICATE')
      .map((r) => ({ rowNumber: r.rowNumber, email: r.data.email, full_name: r.data.full_name, reason: 'Duplicate email address' }));
    const failed = validated
      .filter((r) => r.status === 'ERROR')
      .map((r) => ({ rowNumber: r.rowNumber, email: r.data.email, full_name: r.data.full_name, errors: r.errors }));

    const importedMembers = [];
    const dispatchResults = [];
    const createdLeadTeams = []; // { leaderId, teamId, teamMembers[] }

    const ordered = [...validTeamLeads, ...validEmployees];
    for (const entry of ordered) {
      const d = entry.data;
      const dbRole = d.role === 'TEAM_LEADER' ? 'TEAM_LEADER' : 'EMPLOYEE';
      const tempPassword = generateTempPassword();
      const passwordHash = bcrypt.hashSync(tempPassword, 10);
      const empId = d.employee_id || nextEmpId();
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

      try {
        const created = await runTransaction(async () => {
          const inserted = await queryOne(
            `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, department, experience_level, years_experience, avatar_color)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             RETURNING id, employee_id, email, full_name, role, title, department, experience_level`,
            [
              orgId,
              empId,
              d.email,
              passwordHash,
              d.full_name,
              dbRole,
              d.title,
              d.department,
              d.experience_level,
              yearsMap[d.experience_level] || 3,
              color,
            ]
          );

          await query(
            `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
             VALUES ($1, $2, 8, 5)`,
            [inserted.id, d.max_capacity_hours]
          );

          const effectiveTeamName = d.team_name || (dbRole === 'TEAM_LEADER' ? d.department || 'Core Engineering' : '');
          let teamId = null;
          if (effectiveTeamName) {
            teamId = await ensureOrgTeam(orgId, effectiveTeamName, d.department, dbRole === 'TEAM_LEADER' ? inserted.id : null);
            await query(
              `INSERT INTO team_memberships (team_id, user_id, member_role)
               VALUES ($1, $2, $3)
               ON CONFLICT (team_id, user_id) DO NOTHING`,
              [teamId, inserted.id, dbRole === 'TEAM_LEADER' ? 'LEADER' : 'MEMBER']
            );
            if (dbRole === 'TEAM_LEADER') {
              await query(`UPDATE teams SET leader_id = COALESCE(leader_id, $1) WHERE id = $2`, [inserted.id, teamId]);
            }
          }

          for (const skName of d.skills) {
            await query(
              `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used)
               VALUES ($1, $2, 3, 2)
               ON CONFLICT (user_id, skill_name) DO NOTHING`,
              [inserted.id, skName]
            );
          }

          return { inserted, teamId, teamName: effectiveTeamName };
        });

        existingEmails.add(d.email);
        existingEmployeeIds.add(empId);

        if (dbRole === 'TEAM_LEADER' && created.teamId && d.team_members.length > 0) {
          createdLeadTeams.push({
            leaderId: created.inserted.id,
            teamId: created.teamId,
            teamMembers: d.team_members,
          });
        }

        const emailRes = await sendOrganizationInviteEmail({
          organizationId: orgId,
          organizationName: organization.name,
          orgCode: organization.org_code,
          member: created.inserted,
          tempPassword,
        });
        dispatchResults.push(emailRes);

        importedMembers.push({
          ...created.inserted,
          team_name: created.teamName || '',
          tempPassword,
        });
      } catch (rowErr) {
        if (rowErr.code === '23505') {
          skipped.push({ rowNumber: entry.rowNumber, email: d.email, full_name: d.full_name, reason: 'Duplicate record' });
        } else {
          failed.push({ rowNumber: entry.rowNumber, email: d.email, full_name: d.full_name, errors: [rowErr.message || 'Database insert failed.'] });
        }
      }
    }

    // Link explicitly listed Team Members to each Team Lead's team
    for (const lt of createdLeadTeams) {
      for (const identifier of lt.teamMembers) {
        const clean = String(identifier || '').trim();
        if (!clean) continue;
        const memberRow = await queryOne(
          `SELECT id FROM users
           WHERE organization_id = $1 AND id != $2
             AND (LOWER(email) = LOWER($3) OR UPPER(employee_id) = UPPER($3) OR LOWER(full_name) = LOWER($3))
           LIMIT 1`,
          [orgId, lt.leaderId, clean]
        );
        if (memberRow) {
          await query(
            `INSERT INTO team_memberships (team_id, user_id, member_role)
             VALUES ($1, $2, 'MEMBER')
             ON CONFLICT (team_id, user_id) DO NOTHING`,
            [lt.teamId, memberRow.id]
          );
        }
      }
    }

    const teamLeadsCreated = importedMembers.filter((m) => m.role === 'TEAM_LEADER').length;
    const employeesCreated = importedMembers.filter((m) => m.role !== 'TEAM_LEADER').length;

    res.status(201).json({
      summary: {
        total: validated.length,
        imported: importedMembers.length,
        skippedDuplicates: skipped.length,
        failed: failed.length,
        teamLeadsCreated,
        employeesCreated,
      },
      importedMembers,
      skipped,
      failed,
      emailDispatch: dispatchResults.length > 0 ? summarizeDispatch(dispatchResults) : null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
