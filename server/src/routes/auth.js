const express = require('express');
const bcrypt = require('bcryptjs');
const { query, queryOne, queryAll, runTransaction } = require('../db/connection');
const { authenticate, signToken, getUserById } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');
const { generateOrgCode, generateTempPassword } = require('../services/credentialCrypto');
const { sendOrganizationInviteEmail, summarizeDispatch } = require('../services/emailService');

const router = express.Router();

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#059669', '#D97706', '#0891B2', '#EA580C', '#DC2626'];
const VALID_EXPERIENCE_LEVELS = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'];

async function getUserTeams(userId, organizationId) {
  return queryAll(
    `SELECT t.id, t.name, t.department, tm.member_role
     FROM teams t
     JOIN team_memberships tm ON tm.team_id = t.id
     WHERE tm.user_id = $1 AND t.organization_id = $3
     UNION
     SELECT t.id, t.name, t.department, 'LEADER' AS member_role
     FROM teams t
     WHERE t.leader_id = $2 AND t.organization_id = $3`,
    [userId, userId, organizationId]
  );
}

async function generateUniqueOrgCode(companyName) {
  for (let i = 0; i < 10; i += 1) {
    const candidate = generateOrgCode(companyName);
    const exists = await queryOne(`SELECT 1 AS ok FROM organizations WHERE UPPER(org_code) = UPPER($1)`, [candidate]);
    if (!exists) return candidate;
  }
  return `ORG-${Date.now().toString(36).toUpperCase().slice(-7)}`;
}

async function allocateEmployeeIdGenerator() {
  const rows = await queryAll(`SELECT employee_id FROM users WHERE employee_id LIKE 'EMP-%'`);
  let maxNum = 400;
  for (const r of rows) {
    const match = /^EMP-(\d+)$/.exec(r.employee_id || '');
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return () => {
    maxNum += 1;
    return `EMP-${maxNum}`;
  };
}

// GET /api/auth/verify-org?orgCode=ORG-XXXX — verify organization code during signup
router.get('/verify-org', async (req, res, next) => {
  try {
    const orgCode = String(req.query?.orgCode || '').trim().toUpperCase();
    if (!orgCode) {
      throw new HttpError(400, 'Please enter an organization code.');
    }
    const org = await queryOne(
      `SELECT id, name, org_code FROM organizations WHERE UPPER(org_code) = $1 LIMIT 1`,
      [orgCode]
    );
    if (!org) {
      throw new HttpError(404, 'Organization code not found. Please check with your Company Head.');
    }
    const teams = await queryAll(
      `SELECT id, name, department FROM teams WHERE organization_id = $1 ORDER BY name ASC`,
      [org.id]
    );
    res.json({ valid: true, organization: org, teams });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/teams?orgCode=ORG-XXXX — STRICTLY scoped by organization code so orgs never leak team names
router.get('/teams', async (req, res, next) => {
  try {
    const orgCode = String(req.query?.orgCode || '').trim().toUpperCase();
    if (!orgCode) {
      return res.json({ teams: [] });
    }
    const org = await queryOne(
      `SELECT id FROM organizations WHERE UPPER(org_code) = $1 LIMIT 1`,
      [orgCode]
    );
    if (!org) {
      return res.json({ teams: [] });
    }
    const teams = await queryAll(
      `SELECT id, name, department FROM teams WHERE organization_id = $1 ORDER BY name ASC`,
      [org.id]
    );
    res.json({ teams });
  } catch (err) {
    next(err);
  }
});

const SIGNUP_ROLE_MAP = {
  EMPLOYEE: {
    dbRole: 'EMPLOYEE',
    defaultTitle: 'Software Engineer',
    defaultExp: 'MID',
    defaultCapacity: 80,
    memberRole: 'MEMBER',
  },
  TRAINEE: {
    dbRole: 'EMPLOYEE',
    defaultTitle: 'Trainee',
    defaultExp: 'JUNIOR',
    defaultCapacity: 60,
    memberRole: 'MEMBER',
  },
  TEAM_LEADER: {
    dbRole: 'TEAM_LEADER',
    defaultTitle: 'Team Lead',
    defaultExp: 'LEAD',
    defaultCapacity: 80,
    memberRole: 'LEADER',
  },
  TEAM_LEAD: {
    dbRole: 'TEAM_LEADER',
    defaultTitle: 'Team Lead',
    defaultExp: 'LEAD',
    defaultCapacity: 80,
    memberRole: 'LEADER',
  },
  COMPANY_HEAD: {
    dbRole: 'COMPANY_HEAD',
    defaultTitle: 'Company Head',
    defaultExp: 'LEAD',
    defaultCapacity: 80,
    memberRole: 'MEMBER',
  },
  HEAD: {
    dbRole: 'COMPANY_HEAD',
    defaultTitle: 'Company Head',
    defaultExp: 'LEAD',
    defaultCapacity: 80,
    memberRole: 'MEMBER',
  },
};

function sanitizeBatchMembers(list, kind) {
  if (!Array.isArray(list)) return [];
  const cleaned = [];
  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i] || {};
    const fullName = String(raw.fullName || raw.name || '').trim();
    const email = String(raw.email || '').trim().toLowerCase();
    // Skip completely empty rows added in UI
    if (!fullName && !email) continue;
    if (fullName.length < 2) {
      throw new HttpError(400, `${kind} row #${i + 1}: please provide a valid full name.`);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, `${kind} row #${i + 1}: please provide a valid email address.`);
    }
    const rawPassword = String(raw.password || '').trim();
    if (rawPassword && rawPassword.length < 6) {
      throw new HttpError(400, `${kind} row #${i + 1}: password must be at least 6 characters (or leave blank to auto-generate).`);
    }
    const expRaw = String(raw.experienceLevel || (kind === 'Team Lead' ? 'LEAD' : 'MID')).trim().toUpperCase();
    const skills = Array.isArray(raw.skills)
      ? raw.skills.map((s) => String(s).trim()).filter(Boolean)
      : typeof raw.skills === 'string'
      ? raw.skills.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    cleaned.push({
      fullName,
      email,
      teamName: String(raw.teamName || '').trim(),
      department: String(raw.department || 'Engineering').trim() || 'Engineering',
      title: String(raw.title || (kind === 'Team Lead' ? 'Team Lead' : 'Software Engineer')).trim().slice(0, 100),
      experienceLevel: VALID_EXPERIENCE_LEVELS.includes(expRaw) ? expRaw : kind === 'Team Lead' ? 'LEAD' : 'MID',
      skills,
      password: rawPassword || generateTempPassword(),
    });
  }
  return cleaned;
}

// POST /api/auth/register — multi-organization aware account creation
router.post('/register', async (req, res, next) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const rawRole = String(req.body?.role || 'EMPLOYEE').trim().toUpperCase().replace(/\s+/g, '_');
    const roleCfg = SIGNUP_ROLE_MAP[rawRole];
    if (!roleCfg) {
      throw new HttpError(400, 'Please select a valid organization role (Employee, Trainee, Team Lead, or Company Head).');
    }

    const title = String(req.body?.title || '').trim().slice(0, 100);
    const experienceInput = String(req.body?.experienceLevel || roleCfg.defaultExp).trim().toUpperCase();
    const experienceLevel = VALID_EXPERIENCE_LEVELS.includes(experienceInput) ? experienceInput : roleCfg.defaultExp;
    const rawTeamId = req.body?.teamId;
    const teamId = rawTeamId !== undefined && rawTeamId !== null && rawTeamId !== '' ? Number(rawTeamId) : null;

    if (fullName.length < 2 || fullName.length > 100) {
      throw new HttpError(400, 'Please enter your full name (2–100 characters).');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters long.');
    }

    const companyName = String(req.body?.companyName || '').trim();
    const orgMode = String(req.body?.orgMode || 'NEW').trim().toUpperCase(); // NEW | EXISTING
    const orgCodeInput = String(req.body?.orgCode || '').trim().toUpperCase();

    const teamLeadsInput = roleCfg.dbRole === 'COMPANY_HEAD' && orgMode === 'NEW'
      ? sanitizeBatchMembers(req.body?.teamLeads, 'Team Lead')
      : [];
    const employeesInput = roleCfg.dbRole === 'COMPANY_HEAD' && orgMode === 'NEW'
      ? sanitizeBatchMembers(req.body?.employees, 'Employee')
      : [];

    // Validate duplicate emails across main signup + onboarded team leads/employees
    const allEmails = [email, ...teamLeadsInput.map((m) => m.email), ...employeesInput.map((m) => m.email)];
    const uniqueEmailSet = new Set();
    for (const em of allEmails) {
      if (uniqueEmailSet.has(em)) {
        throw new HttpError(400, `Duplicate email address found in signup form: ${em}`);
      }
      uniqueEmailSet.add(em);
    }

    const existingUsers = await queryAll(
      `SELECT LOWER(email) AS email FROM users WHERE LOWER(email) = ANY($1::text[])`,
      [allEmails]
    );
    if (existingUsers.length > 0) {
      throw new HttpError(
        409,
        `An account with email "${existingUsers[0].email}" already exists.`
      );
    }

    // Validate organization requirements
    let targetOrg = null;
    if (roleCfg.dbRole === 'COMPANY_HEAD') {
      if (!companyName || companyName.length < 2) {
        throw new HttpError(400, 'Please enter your company name.');
      }
      if (orgMode === 'EXISTING') {
        if (!orgCodeInput) {
          throw new HttpError(400, 'Please enter the unique organization code for your existing company.');
        }
        targetOrg = await queryOne(
          `SELECT id, name, org_code FROM organizations WHERE UPPER(org_code) = $1 LIMIT 1`,
          [orgCodeInput]
        );
        if (!targetOrg) {
          throw new HttpError(404, `No organization found with code "${orgCodeInput}".`);
        }
        if (targetOrg.name.trim().toLowerCase() !== companyName.toLowerCase()) {
          throw new HttpError(
            403,
            'Company name does not match the provided organization code. Please verify both details.'
          );
        }
      } else if (orgMode !== 'NEW') {
        throw new HttpError(400, 'Invalid organization mode. Choose New or Existing.');
      }
    } else {
      // Team Lead / Employee / Trainee MUST supply a valid organization code
      if (!orgCodeInput) {
        throw new HttpError(
          400,
          'Please enter your unique Organization Code provided by your Company Head.'
        );
      }
      targetOrg = await queryOne(
        `SELECT id, name, org_code FROM organizations WHERE UPPER(org_code) = $1 LIMIT 1`,
        [orgCodeInput]
      );
      if (!targetOrg) {
        throw new HttpError(
          404,
          `Invalid Organization Code "${orgCodeInput}". Please confirm the code with your Company Head.`
        );
      }
      if (teamId !== null) {
        if (!Number.isInteger(teamId) || teamId <= 0) {
          throw new HttpError(400, 'Invalid team selection.');
        }
        const team = await queryOne(
          `SELECT id FROM teams WHERE id = $1 AND organization_id = $2`,
          [teamId, targetOrg.id]
        );
        if (!team) {
          throw new HttpError(400, 'Selected team was not found in this organization.');
        }
      }
    }

    const defaultYearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };
    const passwordHash = bcrypt.hashSync(password, 10);
    const createdOrgCode = roleCfg.dbRole === 'COMPANY_HEAD' && orgMode === 'NEW'
      ? await generateUniqueOrgCode(companyName)
      : null;

    const txResult = await runTransaction(async () => {
      const nextEmpId = await allocateEmployeeIdGenerator();
      let orgRecord = targetOrg;

      if (!orgRecord) {
        orgRecord = await queryOne(
          `INSERT INTO organizations (name, org_code)
           VALUES ($1, $2)
           RETURNING id, name, org_code`,
          [companyName, createdOrgCode]
        );
      }

      const mainEmpId = nextEmpId();
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const headInsert = await queryOne(
        `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          orgRecord.id,
          mainEmpId,
          email,
          passwordHash,
          fullName,
          roleCfg.dbRole,
          title || roleCfg.defaultTitle,
          experienceLevel,
          defaultYearsMap[experienceLevel],
          color,
        ]
      );
      const userId = headInsert.id;

      await query(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
         VALUES ($1, $2, 8, 5)`,
        [userId, roleCfg.defaultCapacity]
      );

      if (roleCfg.dbRole === 'COMPANY_HEAD' && orgMode === 'NEW') {
        await query(`UPDATE organizations SET created_by = $1 WHERE id = $2`, [userId, orgRecord.id]);
      }

      if (teamId !== null && roleCfg.dbRole !== 'COMPANY_HEAD') {
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, $3)`,
          [teamId, userId, roleCfg.memberRole]
        );
      }

      // Bulk-create Team Leads & Employees when Company Head registers a NEW organization
      const teamCache = new Map(); // lowercase teamName -> team id
      const ensureTeam = async (nameRaw, dept = 'Engineering', leaderId = null) => {
        const cleanName = String(nameRaw || 'General Engineering').trim() || 'General Engineering';
        const key = cleanName.toLowerCase();
        if (teamCache.has(key)) {
          const id = teamCache.get(key);
          if (leaderId) {
            await query(`UPDATE teams SET leader_id = COALESCE(leader_id, $1) WHERE id = $2`, [leaderId, id]);
          }
          return id;
        }
        const existingTeam = await queryOne(
          `SELECT id FROM teams WHERE organization_id = $1 AND LOWER(name) = LOWER($2)`,
          [orgRecord.id, cleanName]
        );
        if (existingTeam) {
          teamCache.set(key, existingTeam.id);
          if (leaderId) {
            await query(`UPDATE teams SET leader_id = COALESCE(leader_id, $1) WHERE id = $2`, [leaderId, existingTeam.id]);
          }
          return existingTeam.id;
        }
        const inserted = await queryOne(
          `INSERT INTO teams (organization_id, name, department, description, leader_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [orgRecord.id, cleanName, dept || 'Engineering', `${cleanName} team in ${orgRecord.name}`, leaderId]
        );
        teamCache.set(key, inserted.id);
        return inserted.id;
      };

      const onboardedMembers = [];

      for (const tl of teamLeadsInput) {
        const tlEmpId = nextEmpId();
        const tlColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
        const tlHash = bcrypt.hashSync(tl.password, 10);
        const tlRow = await queryOne(
          `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
           VALUES ($1, $2, $3, $4, $5, 'TEAM_LEADER', $6, $7, $8, $9)
           RETURNING id, employee_id, email, full_name, role, title`,
          [
            orgRecord.id,
            tlEmpId,
            tl.email,
            tlHash,
            tl.fullName,
            tl.title,
            tl.experienceLevel,
            defaultYearsMap[tl.experienceLevel],
            tlColor,
          ]
        );
        await query(
          `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
           VALUES ($1, 80, 8, 5)`,
          [tlRow.id]
        );
        const tid = await ensureTeam(tl.teamName || 'Core Engineering', tl.department, tlRow.id);
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, 'LEADER')
           ON CONFLICT (team_id, user_id) DO NOTHING`,
          [tid, tlRow.id]
        );
        onboardedMembers.push({ ...tlRow, team_name: tl.teamName || 'Core Engineering', tempPassword: tl.password });
      }

      const defaultTeamNameForEmployees =
        teamLeadsInput[0]?.teamName || (employeesInput.length > 0 ? 'Core Engineering' : '');

      for (const emp of employeesInput) {
        const empId = nextEmpId();
        const empColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
        const empHash = bcrypt.hashSync(emp.password, 10);
        const empRow = await queryOne(
          `INSERT INTO users (organization_id, employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
           VALUES ($1, $2, $3, $4, $5, 'EMPLOYEE', $6, $7, $8, $9)
           RETURNING id, employee_id, email, full_name, role, title`,
          [
            orgRecord.id,
            empId,
            emp.email,
            empHash,
            emp.fullName,
            emp.title,
            emp.experienceLevel,
            defaultYearsMap[emp.experienceLevel],
            empColor,
          ]
        );
        await query(
          `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
           VALUES ($1, $2, 8, 5)`,
          [empRow.id, emp.experienceLevel === 'JUNIOR' ? 64 : 80]
        );
        const tName = emp.teamName || defaultTeamNameForEmployees || 'Core Engineering';
        const tid = await ensureTeam(tName, emp.department, null);
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, 'MEMBER')
           ON CONFLICT (team_id, user_id) DO NOTHING`,
          [tid, empRow.id]
        );
        for (const skName of emp.skills) {
          await query(
            `INSERT INTO employee_skills (user_id, skill_name, proficiency, years_used)
             VALUES ($1, $2, 3, 2)
             ON CONFLICT (user_id, skill_name) DO NOTHING`,
            [empRow.id, skName]
          );
        }
        onboardedMembers.push({ ...empRow, team_name: tName, tempPassword: emp.password });
      }

      return { userId, orgRecord, onboardedMembers };
    });

    // Send welcome invite emails to newly onboarded Team Leads & Employees (after commit)
    const dispatchResults = [];
    for (const member of txResult.onboardedMembers) {
      const r = await sendOrganizationInviteEmail({
        organizationId: txResult.orgRecord.id,
        organizationName: txResult.orgRecord.name,
        orgCode: txResult.orgRecord.org_code,
        member,
        tempPassword: member.tempPassword,
      });
      dispatchResults.push(r);
    }

    const user = await getUserById(txResult.userId);
    const token = signToken(user);
    const teams = await getUserTeams(user.id, user.organization_id);

    res.status(201).json({
      token,
      user: {
        ...user,
        teams,
      },
      organization: txResult.orgRecord,
      isNewOrganization: roleCfg.dbRole === 'COMPANY_HEAD' && orgMode === 'NEW',
      onboardedMembers: txResult.onboardedMembers.map((m) => ({
        id: m.id,
        employee_id: m.employee_id,
        full_name: m.full_name,
        email: m.email,
        role: m.role,
        team_name: m.team_name,
        tempPassword: m.tempPassword,
      })),
      emailDispatch: dispatchResults.length > 0 ? summarizeDispatch(dispatchResults) : null,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login — accepts Email OR Employee ID + Password.
router.post('/login', async (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      throw new HttpError(400, 'Please enter your email or employee ID and password.');
    }

    const row = await queryOne(
      `SELECT * FROM users
       WHERE (LOWER(email) = LOWER($1) OR UPPER(employee_id) = UPPER($2))
       LIMIT 1`,
      [identifier, identifier]
    );

    if (!row) {
      throw new HttpError(401, 'Invalid credentials.');
    }
    if (!row.is_active) {
      throw new HttpError(403, 'This account has been deactivated. Contact your administrator.');
    }

    const validPassword = bcrypt.compareSync(password, row.password_hash);
    if (!validPassword) {
      throw new HttpError(401, 'Invalid credentials.');
    }

    const user = await getUserById(row.id);
    const token = signToken(user);
    const teams = await getUserTeams(user.id, user.organization_id);

    res.json({
      token,
      user: {
        ...user,
        teams,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const teams = await getUserTeams(req.user.id, req.user.organization_id);
    res.json({ user: { ...req.user, teams } });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 8) {
      throw new HttpError(400, 'New password must be at least 8 characters long.');
    }
    const row = await queryOne(`SELECT password_hash FROM users WHERE id = $1`, [req.user.id]);
    if (!bcrypt.compareSync(currentPassword, row.password_hash)) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    const hash = bcrypt.hashSync(newPassword, 10);
    await query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [
      hash,
      req.user.id,
    ]);
    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (_req, res) => {
  res.json({ message: 'Logged out successfully.' });
});

module.exports = router;
