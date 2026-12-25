const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db/connection');
const { authenticate, signToken, getUserById } = require('../middleware/auth');
const { HttpError } = require('../middleware/validate');

const router = express.Router();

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

    const teams = db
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
      .all(user.id, user.id);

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
  const teams = db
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
    .all(req.user.id, req.user.id);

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
