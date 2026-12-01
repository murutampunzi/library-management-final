const db = require('../config/db');
const { success, created } = require('../utils/apiResponse');
const { createNotification, runOverdueAndReminderSweep } = require('../services/notificationService');

async function listNotifications(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60`,
      [req.user.id]
    );
    const [[{ unreadCount }]] = await db.pool.execute(
      `SELECT COUNT(*) AS unreadCount FROM notifications WHERE user_id = ? AND is_read = 0`,
      [req.user.id]
    );
    return success(res, { notifications: rows, unreadCount });
  } catch (err) {
    next(err);
  }
}

async function markRead(req, res, next) {
  try {
    await db.query(
      'UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    return success(res, null, 'Notification marked as read.');
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    await db.query(
      'UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0',
      [req.user.id]
    );
    return success(res, null, 'All notifications marked as read.');
  } catch (err) {
    next(err);
  }
}

async function getPreferences(req, res, next) {
  try {
    const rows = await db.query('SELECT * FROM notification_preferences WHERE user_id = ? LIMIT 1', [
      req.user.id,
    ]);
    return success(res, rows[0] || {});
  } catch (err) {
    next(err);
  }
}

async function updatePreferences(req, res, next) {
  try {
    const fields = [
      'in_app_enabled',
      'email_enabled',
      'due_reminders',
      'overdue_alerts',
      'reservation_alerts',
      'fine_alerts',
      'announcement_alerts',
    ];
    const updates = fields.map((f) => `${f} = ?`).join(', ');
    const vals = fields.map((f) => (req.body[f] ? 1 : 0));
    await db.query(
      `INSERT INTO notification_preferences (user_id, ${fields.join(', ')})
       VALUES (?, ${fields.map(() => '?').join(', ')})
       ON DUPLICATE KEY UPDATE ${updates}`,
      [req.user.id, ...vals, ...vals]
    );
    return success(res, null, 'Notification preferences updated.');
  } catch (err) {
    next(err);
  }
}

async function broadcastNotification(req, res, next) {
  try {
    const { title, message, target_audience = 'all', send_email = false } = req.body;
    let roleFilter = '';
    if (target_audience === 'members') roleFilter = "WHERE r.name = 'member' AND u.status = 'active'";
    else if (target_audience === 'staff') roleFilter = "WHERE r.name IN ('super_admin', 'librarian') AND u.status = 'active'";
    else roleFilter = "WHERE u.status = 'active'";

    const users = await db.query(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id ${roleFilter}`
    );

    for (const u of users) {
      await createNotification({
        userId: u.id,
        type: 'announcement',
        title,
        message,
        sendEmail: Boolean(send_email),
      });
    }

    return created(res, { recipientCount: users.length }, `Sent notification to ${users.length} user(s).`);
  } catch (err) {
    next(err);
  }
}

async function triggerOverdueReminders(_req, res, next) {
  try {
    await runOverdueAndReminderSweep();
    return success(res, null, 'Overdue & due-date reminder check completed.');
  } catch (err) {
    next(err);
  }
}

// Announcements
async function listAnnouncements(req, res, next) {
  try {
    let audienceFilter = '';
    if (req.user.role === 'member') {
      audienceFilter = "AND a.is_active = 1 AND a.target_audience IN ('all', 'members')";
    }
    const rows = await db.query(
      `SELECT a.*, up.full_name AS published_by_name
       FROM announcements a
       JOIN users u ON u.id = a.published_by_user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE 1=1 ${audienceFilter}
       ORDER BY a.published_at DESC`
    );
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createAnnouncement(req, res, next) {
  try {
    const { title, content, priority = 'normal', target_audience = 'all', expires_at = null } = req.body;
    const [resInsert] = await db.pool.execute(
      `INSERT INTO announcements (title, content, priority, target_audience, is_active, published_by_user_id, expires_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [title, content, priority, target_audience, req.user.id, expires_at || null]
    );

    // Notify target users
    let roleSql = "WHERE u.status = 'active'";
    if (target_audience === 'members') roleSql += " AND r.name = 'member'";
    if (target_audience === 'staff') roleSql += " AND r.name IN ('super_admin', 'librarian')";
    const users = await db.query(`SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id ${roleSql}`);
    for (const u of users) {
      await createNotification({
        userId: u.id,
        type: 'announcement',
        title: `Announcement: ${title}`,
        message: content.slice(0, 200),
        relatedEntity: 'announcement',
        relatedId: resInsert.insertId,
      });
    }

    return created(res, { id: resInsert.insertId }, 'Announcement published.');
  } catch (err) {
    next(err);
  }
}

async function deleteAnnouncement(req, res, next) {
  try {
    await db.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
    return success(res, null, 'Announcement deleted.');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listNotifications,
  markRead,
  markAllRead,
  getPreferences,
  updatePreferences,
  broadcastNotification,
  triggerOverdueReminders,
  listAnnouncements,
  createAnnouncement,
  deleteAnnouncement,
};
