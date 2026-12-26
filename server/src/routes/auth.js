const express = require('express');
const bcrypt = require('bcryptjs');
const { db, runTransaction } = require('../db/connection');
const { authenticate, signToken, getUserById } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');

const router = express.Router();

const AVATAR_COLORS = ['#4F46E5', '#2563EB', '#0D9488', '#7C3AED', '#059669', '#D97706', '#0891B2', '#EA580C', '#DC2626'];
const VALID_EXPERIENCE_LEVELS = ['JUNIOR', 'MID', 'SENIOR', 'LEAD'];

function getUserTeams(userId) {
  return db
    .prepare(
      `SELECT t.id, t.name, t.department, tm.member_role
       FROM teams t
       JOIN team_memberships tm ON tm.team_id = t.id
       WHERE tm.user_id = ?
       UNION
       SELECT t.id, t.name, t.department, 'LEADER' AS member_role
       FROM teams t
       WHERE t.leader_id = ?`
    )
    .all(userId, userId);
}

function generateNextEmployeeId() {
  const rows = db.prepare(`SELECT employee_id FROM users WHERE employee_id LIKE 'EMP-%'`).all();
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
router.get('/teams', (_req, res) => {
  const teams = db
    .prepare(`SELECT id, name, department FROM teams ORDER BY name ASC`)
    .all();
  res.json({ teams });
});

// POST /api/auth/register — self-service account creation.
// Role is strictly enforced server-side as EMPLOYEE (never accepts elevated roles from client).
router.post('/register', (req, res, next) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const title = String(req.body?.title || '').trim().slice(0, 100);
    const experienceInput = String(req.body?.experienceLevel || 'MID').trim().toUpperCase();
    const experienceLevel = VALID_EXPERIENCE_LEVELS.includes(experienceInput) ? experienceInput : 'MID';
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

    const existing = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`)
      .get(email);
    if (existing) {
      throw new HttpError(409, 'An account with this email already exists. Please sign in instead.');
    }

    if (teamId !== null) {
      if (!Number.isInteger(teamId) || teamId <= 0) {
        throw new HttpError(400, 'Invalid team selection.');
      }
      const team = db.prepare(`SELECT id FROM teams WHERE id = ?`).get(teamId);
      if (!team) {
        throw new HttpError(400, 'Selected team was not found.');
      }
    }

    const defaultYearsMap = { JUNIOR: 1, MID: 3, SENIOR: 6, LEAD: 9 };
    const passwordHash = bcrypt.hashSync(password, 10);

    const newUserId = runTransaction(() => {
      const employeeId = generateNextEmployeeId();
      const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      const result = db
        .prepare(
          `INSERT INTO users (employee_id, email, password_hash, full_name, role, title, experience_level, years_experience, avatar_color)
           VALUES (?, ?, ?, ?, 'EMPLOYEE', ?, ?, ?, ?)`
        )
        .run(
          employeeId,
          email,
          passwordHash,
          fullName,
          title || 'Software Engineer',
          experienceLevel,
          defaultYearsMap[experienceLevel],
          color
        );

      const userId = Number(result.lastInsertRowid);

      db.prepare(
        `INSERT INTO employee_capacity (user_id, max_capacity_hours, hours_per_day, working_days_per_week)
         VALUES (?, 80, 8, 5)`
      ).run(userId);

      if (teamId !== null) {
        db.prepare(
          `INSERT INTO team_memberships (team_id, user_id, member_role)
           VALUES (?, ?, 'MEMBER')`
        ).run(teamId, userId);
      }

      return userId;
    });

    const user = getUserById(newUserId);
    const token = signToken(user);
    const teams = getUserTeams(user.id);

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
// Role is ALWAYS resolved from the authenticated user's database record, never from client input.
router.post('/login', (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      throw new HttpError(400, 'Please enter your email or employee ID and password.');
    }

    const row = db
      .prepare(
        `SELECT * FROM users
         WHERE (LOWER(email) = LOWER(?) OR UPPER(employee_id) = UPPER(?))
         LIMIT 1`
      )
      .get(identifier, identifier);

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

    const user = getUserById(row.id);
    const token = signToken(user);
    const teams = getUserTeams(user.id);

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
router.get('/me', authenticate, (req, res) => {
  const teams = getUserTeams(req.user.id);
  res.json({ user: { ...req.user, teams } });
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!currentPassword || newPassword.length < 8) {
      throw new HttpError(400, 'New password must be at least 8 characters long.');
    }
    const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(req.user.id);
    if (!bcrypt.compareSync(currentPassword, row.password_hash)) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hash,
      req.user.id
    );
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
