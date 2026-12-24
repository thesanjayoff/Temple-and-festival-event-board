/**
 * Immutable audit log helper for all publishing, verification, moderation, and takedown actions.
 */
export function recordAudit(db, { actorUserId = null, actorName, actorRole, action, targetType, targetId = '', summary }) {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO audit_log (actor_user_id, actor_name, actor_role, action, target_type, target_id, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(actorUserId, actorName || 'System', actorRole || 'system', action, targetType, String(targetId || ''), summary, now);
}

export function getRecentAudit(db, limit = 100) {
  return db.prepare(`
    SELECT * FROM audit_log ORDER BY id DESC LIMIT ?
  `).all(limit);
}
