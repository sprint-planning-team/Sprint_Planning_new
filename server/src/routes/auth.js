const express = require('express');
const bcrypt = require('bcryptjs');
const { query, queryOne, queryAll, runTransaction } = require('../db/connection');
const { authenticate, signToken, getUserById } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');

const router = express.Router();

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#059669', '#D97706', '#0891B2', '#EA580C', '#DC2626'];
const VALID_EXPERIENCE_LEVELS = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'];

async function getUserTeams(userId) {
  return queryAll(
    `SELECT t.id, t.name, t.department, tm.member_role
     FROM teams t
     JOIN team_memberships tm ON tm.team_id = t.id
     WHERE tm.user_id = $1
     UNION
     SELECT t.id, t.name, t.department, 'LEADER' AS member_role
     FROM teams t
     WHERE t.leader_id = $2`,
    [userId, userId]
  );
}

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

// GET /api/auth/teams — public list of team names/departments for Sign Up dropdown
router.get('/teams', async (_req, res, next) => {
  try {
    const teams = await queryAll(`SELECT id, name, department FROM teams ORDER BY name ASC`);
    res.json({ teams });
  } catch (err) {
    next(err);
  }
});

// Maps self-registration organization role options to database roles and safe defaults.
// Trainee maps to EMPLOYEE role with Trainee title, JUNIOR level, and 60h/sprint capacity.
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

// POST /api/auth/register — self-service account creation with organization role selection.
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

    // Optional invite code enforcement if configured in server environment variables
    const inviteCode = String(req.body?.inviteCode || '').trim();
    if (roleCfg.dbRole === 'TEAM_LEADER' && process.env.TEAM_LEADER_INVITE_CODE) {
      if (inviteCode !== process.env.TEAM_LEADER_INVITE_CODE) {
        throw new HttpError(403, 'A valid Team Lead invite code is required for this role.');
      }
    }
    if (roleCfg.dbRole === 'COMPANY_HEAD' && process.env.COMPANY_HEAD_INVITE_CODE) {
      if (inviteCode !== process.env.COMPANY_HEAD_INVITE_CODE) {
        throw new HttpError(403, 'A valid Company Head invite code is required for this role.');
      }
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

    const existing = await queryOne(
      `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
      [email]
    );
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists. Please sign in instead.');
    }

    if (teamId !== null) {
      if (!Number.isInteger(teamId) || teamId <= 0) {
        throw new HttpError(400, 'Invalid team selection.');
      }
      const team = await queryOne(`SELECT id FROM teams WHERE id = $1`, [teamId]);
      if (!team) {
        throw new HttpError(400, 'Selected team was not found.');
      }
    }

    const defaultYearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };
    const passwordHash = bcrypt.hashSync(password, 10);

    const newUserId = await runTransaction(async () => {
      const employeeId = await generateNextEmployeeId();
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const result = await queryOne(
        `INSERT INTO users (employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [
          employeeId,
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

      const userId = result.id;

      await query(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
         VALUES ($1, $2, 8, 5)`,
        [userId, roleCfg.defaultCapacity]
      );

      if (teamId !== null && roleCfg.dbRole !== 'COMPANY_HEAD') {
        await query(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES ($1, $2, $3)`,
          [teamId, userId, roleCfg.memberRole]
        );
      }

      return userId;
    });

    const user = await getUserById(newUserId);
    const token = signToken(user);
    const teams = await getUserTeams(user.id);

    res.status(201).json({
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
    const teams = await getUserTeams(user.id);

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
    const teams = await getUserTeams(req.user.id);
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
