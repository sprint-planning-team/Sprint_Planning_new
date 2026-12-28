const jwt = require('jsonwebtoken');
const config = require('../config');
const { queryOne, queryAll } = require('../db/connection');

async function getUserById(id) {
  const user = await queryOne(
    `SELECT u.id, u.organization_id, u.employee_id, u.email, u.full_name, u.role, u.title,
            u.department, u.experience_level, u.years_experience, u.avatar_color, u.is_active, u.created_at,
            o.name AS organization_name, o.org_code AS organization_code
     FROM users u
     LEFT JOIN organizations o ON o.id = u.organization_id
     WHERE u.id = $1`,
    [id]
  );
  if (!user || !user.is_active) return null;

  const permRows = await queryAll(
    `SELECT permission_key FROM user_permissions WHERE user_id = $1`,
    [user.id]
  );
  const permissions = permRows.map((p) => p.permission_key);

  const orgCode =
    user.role === 'COMPANY_HEAD' || user.role === 'TEAM_LEADER'
      ? user.organization_code
      : undefined;

  const safeUser = {
    ...user,
    permissions,
    organization: user.organization_id
      ? {
          id: user.organization_id,
          name: user.organization_name || 'Organization',
          ...(orgCode ? { org_code: orgCode } : {}),
        }
      : null,
  };
  delete safeUser.organization_code;
  return safeUser;
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    // Always reload user & role from DB — never trust client or stale role claims
    const user = await getUserById(payload.sub);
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

async function getManagedTeamIds(userId, organizationId = null) {
  const rows = organizationId
    ? await queryAll(
        `SELECT DISTINCT t.id FROM teams t
         LEFT JOIN team_memberships tm ON tm.team_id = t.id AND tm.user_id = $1 AND tm.member_role = 'LEADER'
         WHERE t.organization_id = $3 AND (t.leader_id = $2 OR tm.user_id IS NOT NULL)`,
        [userId, userId, organizationId]
      )
    : await queryAll(
        `SELECT DISTINCT t.id FROM teams t
         LEFT JOIN team_memberships tm ON tm.team_id = t.id AND tm.user_id = $1 AND tm.member_role = 'LEADER'
         WHERE t.leader_id = $2 OR tm.user_id IS NOT NULL`,
        [userId, userId]
      );
  return rows.map((r) => r.id);
}

async function canViewProject(user, projectId) {
  if (!user || !user.organization_id) return false;

  const project = await queryOne(
    `SELECT id, organization_id, team_id, created_by FROM projects WHERE id = $1`,
    [projectId]
  );
  if (!project) return false;
  // Strict multi-tenant isolation: never allow cross-organization access
  if (Number(project.organization_id) !== Number(user.organization_id)) return false;

  if (user.role === 'COMPANY_HEAD') return true;

  if (user.role === 'TEAM_LEADER') {
    const teamIds = await getManagedTeamIds(user.id, user.organization_id);
    return teamIds.includes(project.team_id) || project.created_by === user.id;
  }

  if (user.role === 'EMPLOYEE') {
    const assigned = await queryOne(
      `SELECT 1 AS ok FROM task_assignments ta
       JOIN tasks t ON t.id = ta.task_id
       WHERE t.project_id = $1 AND ta.employee_id = $2
       LIMIT 1`,
      [projectId, user.id]
    );
    return Boolean(assigned);
  }
  return false;
}

async function canManageProject(user, projectId) {
  if (!user || !user.organization_id) return false;
  const project = await queryOne(
    `SELECT id, organization_id, team_id, created_by FROM projects WHERE id = $1`,
    [projectId]
  );
  if (!project) return false;
  if (Number(project.organization_id) !== Number(user.organization_id)) return false;

  if (user.role === 'COMPANY_HEAD') {
    return hasPermission(user, 'PROJECT_WRITE');
  }
  if (user.role === 'TEAM_LEADER') {
    const teamIds = await getManagedTeamIds(user.id, user.organization_id);
    return teamIds.includes(project.team_id) || project.created_by === user.id;
  }
  return false;
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, empId: user.employee_id, orgId: user.organization_id },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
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
