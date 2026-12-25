const { db } = require('../db/connection');

function logActivity({ projectId = null, actor = null, action, entityType, entityId = null, summary, metadata = {} }) {
  db.prepare(
    `INSERT INTO project_activity_logs (project_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    projectId,
    actor?.id || null,
    actor?.full_name || 'System',
    actor?.role || 'SYSTEM',
    action,
    entityType,
    entityId,
    summary,
    JSON.stringify(metadata || {})
  );
}

module.exports = { logActivity };
