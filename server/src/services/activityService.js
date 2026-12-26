const { query } = require('../db/connection');

async function logActivity({ projectId = null, actor = null, action, entityType, entityId = null, summary, metadata = {} }) {
  await query(
    `INSERT INTO project_activity_logs (project_id, actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata_json)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      projectId,
      actor?.id || null,
      actor?.full_name || 'System',
      actor?.role || 'SYSTEM',
      action,
      entityType,
      entityId,
      summary,
      JSON.stringify(metadata || {}),
    ]
  );
}

module.exports = { logActivity };
