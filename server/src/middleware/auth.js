const jwt = require('jsonwebtoken');
const config = require('../config');
const { db } = require('../db/connection');

function getUserById(id) {
  const user = db
    .prepare(
      `SELECT id, employee_id, email, full_name, role, title, experience_level, years_experience, avatar_color, is_active, created_at
       FROM users WHERE id = ?`
    )
    .get(id);
  if (!user || !user.is_active) return null;

  const permissions = db
    .prepare(`SELECT permission_key FROM user_permissions WHERE user_id = ?`)
    .all(user.id)
    .map((p) => p.permission_key);

  return { ...user, permissions };
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    // Always reload user & role from DB — never trust client or stale role claims
    const user = getUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Account not found or deactivated.' });
    }
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

function hasPermission(user, permissionKey) {
  return Array.isArray(user?.permissions) && user.permissions.includes(permissionKey);
}

function getManagedTeamIds(userId) {
  const rows = db
    .prepare(
      `SELECT DISTINCT t.id FROM teams t
       LEFT JOIN team_memberships tm ON tm.team_id = t.id AND tm.user_id = ? AND tm.member_role = 'LEADER'
       WHERE t.leader_id = ? OR tm.user_id IS NOT NULL`
    )
    .all(userId, userId);
  return rows.map((r) => r.id);
}

function canViewProject(user, projectId) {
  if (!user) return false;
  if (user.role === 'COMPANY_HEAD') return true;

  const project = db.prepare(`SELECT id, team_id, created_by FROM projects WHERE id = ?`).get(projectId);
  if (!project) return false;

  if (user.role === 'TEAM_LEADER') {
    const teamIds = getManagedTeamIds(user.id);
    return teamIds.includes(project.team_id) || project.created_by === user.id;
  }

  if (user.role === 'EMPLOYEE') {
    const assigned = db
      .prepare(
        `SELECT 1 FROM task_assignments ta
         JOIN tasks t ON t.id = ta.task_id
         WHERE t.project_id = ? AND ta.employee_id = ?
         LIMIT 1`
      )
      .get(projectId, user.id);
    return Boolean(assigned);
  }
  return false;
}

function canManageProject(user, projectId) {
  if (!user) return false;
  if (user.role === 'COMPANY_HEAD') {
    return hasPermission(user, 'PROJECT_WRITE');
  }
  if (user.role === 'TEAM_LEADER') {
    const project = db.prepare(`SELECT id, team_id, created_by FROM projects WHERE id = ?`).get(projectId);
    if (!project) return false;
    const teamIds = getManagedTeamIds(user.id);
    return teamIds.includes(project.team_id) || project.created_by === user.id;
  }
  return false;
}

function signToken(user) {
  return jwt.sign({ sub: user.id, empId: user.employee_id }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

module.exports = {
  authenticate,
  requireRole,
  hasPermission,
  getUserById,
  getManagedTeamIds,
  canViewProject,
  canManageProject,
  signToken,
};
