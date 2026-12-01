const db = require('../config/db');
const { sendNotificationEmail } = require('./emailService');
const logger = require('../utils/logger');

async function createNotification({
  userId,
  type = 'system',
  title,
  message,
  relatedEntity = null,
  relatedId = null,
  sendEmail = false,
  connection = null,
}) {
  try {
    const exec = connection ? (sql, p) => connection.execute(sql, p) : (sql, p) => db.pool.execute(sql, p);

    // Check user notification preferences
    const [prefsRows] = await exec(
      'SELECT * FROM notification_preferences WHERE user_id = ? LIMIT 1',
      [userId]
    );
    const prefs = prefsRows[0] || {
      in_app_enabled: 1,
      email_enabled: 1,
      due_reminders: 1,
      overdue_alerts: 1,
      reservation_alerts: 1,
      fine_alerts: 1,
      announcement_alerts: 1,
    };

    if (!prefs.in_app_enabled) {
      return null;
    }

    const [result] = await exec(
      `INSERT INTO notifications (user_id, type, title, message, related_entity, related_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, type, title, message, relatedEntity, relatedId]
    );

    if (sendEmail && prefs.email_enabled) {
      const [settingsRows] = await exec(
        'SELECT email_notifications_enabled FROM library_settings WHERE id = 1 LIMIT 1',
        []
      );
      if (!settingsRows.length || settingsRows[0].email_notifications_enabled) {
        const [userRows] = await exec('SELECT email FROM users WHERE id = ? LIMIT 1', [userId]);
        if (userRows.length && userRows[0].email) {
          const emailRes = await sendNotificationEmail({
            to: userRows[0].email,
            subject: `[ALMS] ${title}`,
            title,
            message,
          });
          if (!emailRes.error) {
            await exec('UPDATE notifications SET email_sent = 1 WHERE id = ?', [result.insertId]);
          }
        }
      }
    }

    return result.insertId;
  } catch (err) {
    logger.error('Failed to create notification:', err.message);
    return null;
  }
}

async function runOverdueAndReminderSweep() {
  try {
    const [settingsRows] = await db.pool.execute(
      'SELECT due_reminder_days_before FROM library_settings WHERE id = 1 LIMIT 1'
    );
    const reminderDays = settingsRows[0]?.due_reminder_days_before ?? 2;

    // 1. Mark overdue borrowing_items and borrowings
    await db.query(
      `UPDATE borrowing_items
       SET status = 'overdue'
       WHERE status = 'borrowed' AND due_date < NOW()`
    );
    await db.query(
      `UPDATE borrowings b
       SET status = 'overdue'
       WHERE status IN ('active', 'partial_return')
         AND EXISTS (
           SELECT 1 FROM borrowing_items bi
           WHERE bi.borrowing_id = b.id AND bi.status = 'overdue'
         )`
    );

    // 2. Notify members with newly overdue items (at most once per 24h per borrowing)
    const overdueBorrowings = await db.query(
      `SELECT b.id AS borrowing_id, b.transaction_code, b.due_date, m.user_id, bk.title
       FROM borrowings b
       JOIN borrowing_items bi ON bi.borrowing_id = b.id AND bi.status = 'overdue'
       JOIN books bk ON bk.id = bi.book_id
       JOIN members m ON m.id = b.member_id
       WHERE NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.user_id = m.user_id
           AND n.type = 'overdue'
           AND n.related_entity = 'borrowing'
           AND n.related_id = b.id
           AND n.created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
       )
       GROUP BY b.id, b.transaction_code, b.due_date, m.user_id, bk.title`
    );

    for (const ob of overdueBorrowings) {
      await createNotification({
        userId: ob.user_id,
        type: 'overdue',
        title: 'Overdue Book Reminder',
        message: `Borrowing ${ob.transaction_code} ("${ob.title}") is overdue. Please return it promptly to avoid additional fines.`,
        relatedEntity: 'borrowing',
        relatedId: ob.borrowing_id,
        sendEmail: true,
      });
    }

    // 3. Upcoming due date reminders
    const upcomingBorrowings = await db.query(
      `SELECT b.id AS borrowing_id, b.transaction_code, b.due_date, m.user_id, bk.title
       FROM borrowings b
       JOIN borrowing_items bi ON bi.borrowing_id = b.id AND bi.status = 'borrowed'
       JOIN books bk ON bk.id = bi.book_id
       JOIN members m ON m.id = b.member_id
       WHERE b.due_date BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL ? DAY)
         AND NOT EXISTS (
           SELECT 1 FROM notifications n
           WHERE n.user_id = m.user_id
             AND n.type = 'due_reminder'
             AND n.related_entity = 'borrowing'
             AND n.related_id = b.id
             AND n.created_at > DATE_SUB(NOW(), INTERVAL 48 HOUR)
         )
       GROUP BY b.id, b.transaction_code, b.due_date, m.user_id, bk.title`,
      [reminderDays]
    );

    for (const ub of upcomingBorrowings) {
      await createNotification({
        userId: ub.user_id,
        type: 'due_reminder',
        title: 'Upcoming Book Due Date',
        message: `Reminder: Borrowing ${ub.transaction_code} ("${ub.title}") is due on ${new Date(ub.due_date).toLocaleDateString()}.`,
        relatedEntity: 'borrowing',
        relatedId: ub.borrowing_id,
        sendEmail: true,
      });
    }

    // 4. Mark expired memberships
    await db.query(
      `UPDATE members SET account_status = 'expired'
       WHERE account_status = 'active' AND expiration_date < CURDATE()`
    );

    // 5. Mark expired ready reservations & advance queue
    const expiredReady = await db.query(
      `SELECT id, book_id, book_copy_id, member_id
       FROM reservations
       WHERE status = 'ready' AND expiration_date IS NOT NULL AND expiration_date < NOW()`
    );

    for (const resv of expiredReady) {
      await db.query(`UPDATE reservations SET status = 'expired' WHERE id = ?`, [resv.id]);
      await db.query(`UPDATE reservation_queue SET status = 'removed' WHERE reservation_id = ?`, [resv.id]);
      if (resv.book_copy_id) {
        await db.query(`UPDATE book_copies SET status = 'available' WHERE id = ? AND status = 'reserved'`, [
          resv.book_copy_id,
        ]);
        await db.query(
          `UPDATE books SET available_copies = (
             SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'available'
           ) WHERE id = ?`,
          [resv.book_id, resv.book_id]
        );
      }
    }
  } catch (err) {
    logger.error('Overdue/reminder sweep error:', err.message);
  }
}

module.exports = {
  createNotification,
  runOverdueAndReminderSweep,
};
