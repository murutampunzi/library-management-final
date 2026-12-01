const db = require('../config/db');
const logger = require('../utils/logger');

async function logAudit({
  userId = null,
  username = null,
  actionType,
  entityType = null,
  entityId = null,
  description,
  oldValues = null,
  newValues = null,
  req = null,
  connection = null,
}) {
  try {
    const ip = req
      ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || null
      : null;
    const ua = req ? String(req.headers['user-agent'] || '').slice(0, 255) : null;

    const sql = `
      INSERT INTO audit_logs
      (user_id, username_snapshot, action_type, entity_type, entity_id, description, old_values, new_values, ip_address, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
      userId,
      username,
      actionType,
      entityType,
      entityId,
      description,
      oldValues ? JSON.stringify(oldValues) : null,
      newValues ? JSON.stringify(newValues) : null,
      ip,
      ua,
    ];

    if (connection) {
      await connection.execute(sql, params);
    } else {
      await db.query(sql, params);
    }
  } catch (err) {
    logger.error('Audit log write failed:', err.message);
  }
}

module.exports = {
  logAudit,
};
