const db = require('../config/db');
const AppError = require('../utils/appError');
const { generateCode } = require('../utils/codeGenerator');
const { recalculateBookCounts } = require('./borrowingService');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');

async function createReservation({ memberId, bookId, notes = null, actingUser, req }) {
  return db.withTransaction(async (conn) => {
    const [settingsRows] = await conn.execute('SELECT * FROM library_settings WHERE id = 1 LIMIT 1');
    const expDays = settingsRows[0]?.reservation_duration_days || 3;

    const [memberRows] = await conn.execute(
      `SELECT m.*, u.status AS user_status, up.full_name
       FROM members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE m.id = ?`,
      [memberId]
    );
    if (!memberRows.length) throw new AppError('Member not found.', 404);
    const member = memberRows[0];
    if (member.account_status !== 'active') {
      throw new AppError(`Cannot create reservation: member account is ${member.account_status}.`, 403);
    }

    const [bookRows] = await conn.execute('SELECT * FROM books WHERE id = ? FOR UPDATE', [bookId]);
    if (!bookRows.length) throw new AppError('Book not found.', 404);
    const book = bookRows[0];

    // Prevent duplicate active reservations
    const [existing] = await conn.execute(
      `SELECT id FROM reservations
       WHERE member_id = ? AND book_id = ? AND status IN ('pending', 'waiting', 'ready')
       LIMIT 1`,
      [memberId, bookId]
    );
    if (existing.length) {
      throw new AppError('You already have an active reservation for this book.', 409);
    }

    // Check if an available copy exists right now
    const [availCopies] = await conn.execute(
      `SELECT id, copy_number FROM book_copies
       WHERE book_id = ? AND status = 'available'
       ORDER BY id ASC LIMIT 1 FOR UPDATE`,
      [bookId]
    );

    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM reservations');
    const resCode = generateCode('RES', nextSeq);

    let status = 'waiting';
    let copyId = null;
    let expirationDate = null;
    let notifiedAt = null;
    let queueStatus = 'waiting';

    if (availCopies.length) {
      status = 'ready';
      copyId = availCopies[0].id;
      expirationDate = new Date(Date.now() + expDays * 86400000);
      notifiedAt = new Date();
      queueStatus = 'notified';
      await conn.execute(`UPDATE book_copies SET status = 'reserved' WHERE id = ?`, [copyId]);
      await recalculateBookCounts(conn, bookId);
    }

    const [resInsert] = await conn.execute(
      `INSERT INTO reservations (
        reservation_code, member_id, book_id, book_copy_id, reservation_date,
        expiration_date, status, notified_at, notes
      ) VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
      [resCode, memberId, bookId, copyId, expirationDate, status, notifiedAt, notes]
    );
    const reservationId = resInsert.insertId;

    const [[{ maxPos }]] = await conn.execute(
      `SELECT COALESCE(MAX(queue_position), 0) AS maxPos FROM reservation_queue WHERE book_id = ? AND status IN ('waiting', 'notified')`,
      [bookId]
    );
    await conn.execute(
      `INSERT INTO reservation_queue (reservation_id, book_id, member_id, queue_position, status)
       VALUES (?, ?, ?, ?, ?)`,
      [reservationId, bookId, memberId, maxPos + 1, queueStatus]
    );

    await createNotification({
      userId: member.user_id,
      type: 'reservation',
      title: status === 'ready' ? 'Book Reserved & Ready for Pickup' : 'Added to Reservation Waiting List',
      message:
        status === 'ready'
          ? `Reservation ${resCode} for "${book.title}" is ready! Please pick it up within ${expDays} day(s).`
          : `Reservation ${resCode} placed you at queue position #${maxPos + 1} for "${book.title}".`,
      relatedEntity: 'reservation',
      relatedId: reservationId,
      sendEmail: true,
      connection: conn,
    });

    await logAudit({
      userId: actingUser.id,
      username: actingUser.username,
      actionType: 'RESERVATION_CREATE',
      entityType: 'reservation',
      entityId: reservationId,
      description: `Created reservation ${resCode} (${status}) for "${book.title}"`,
      req,
      connection: conn,
    });

    return {
      reservationId,
      reservationCode: resCode,
      status,
      queuePosition: maxPos + 1,
      expirationDate,
    };
  });
}

async function cancelReservation({ reservationId, actingUser, req }) {
  return db.withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT r.*, m.user_id AS member_user_id, bk.title
       FROM reservations r
       JOIN members m ON m.id = r.member_id
       JOIN books bk ON bk.id = r.book_id
       WHERE r.id = ? FOR UPDATE`,
      [reservationId]
    );
    if (!rows.length) throw new AppError('Reservation not found.', 404);
    const resv = rows[0];

    if (actingUser.role === 'member' && resv.member_user_id !== actingUser.id) {
      throw new AppError('You can only cancel your own reservations.', 403);
    }
    if (!['pending', 'waiting', 'ready'].includes(resv.status)) {
      throw new AppError(`Cannot cancel a reservation with status "${resv.status}".`, 400);
    }

    await conn.execute(`UPDATE reservations SET status = 'cancelled' WHERE id = ?`, [reservationId]);
    await conn.execute(`UPDATE reservation_queue SET status = 'removed' WHERE reservation_id = ?`, [
      reservationId,
    ]);

    // If a copy was held for this reservation, pass it to next waiting member or release it
    if (resv.book_copy_id) {
      const [settingsRows] = await conn.execute(
        'SELECT reservation_duration_days FROM library_settings WHERE id = 1 LIMIT 1'
      );
      const expDays = settingsRows[0]?.reservation_duration_days || 3;

      const [nextRows] = await conn.execute(
        `SELECT rq.id AS queue_id, rq.reservation_id, r.reservation_code, m.user_id
         FROM reservation_queue rq
         JOIN reservations r ON r.id = rq.reservation_id
         JOIN members m ON m.id = r.member_id
         WHERE rq.book_id = ? AND rq.status = 'waiting' AND r.status IN ('waiting', 'pending')
         ORDER BY rq.queue_position ASC, rq.created_at ASC
         LIMIT 1 FOR UPDATE`,
        [resv.book_id]
      );

      if (nextRows.length) {
        const next = nextRows[0];
        await conn.execute(
          `UPDATE reservations
           SET status = 'ready', book_copy_id = ?, notified_at = NOW(),
               expiration_date = DATE_ADD(NOW(), INTERVAL ? DAY)
           WHERE id = ?`,
          [resv.book_copy_id, expDays, next.reservation_id]
        );
        await conn.execute(`UPDATE reservation_queue SET status = 'notified' WHERE id = ?`, [
          next.queue_id,
        ]);
        await createNotification({
          userId: next.user_id,
          type: 'reservation',
          title: 'Reserved Book Available',
          message: `Your waitlisted reservation ${next.reservation_code} for "${resv.title}" is now ready for pickup!`,
          relatedEntity: 'reservation',
          relatedId: next.reservation_id,
          sendEmail: true,
          connection: conn,
        });
      } else {
        await conn.execute(`UPDATE book_copies SET status = 'available' WHERE id = ? AND status = 'reserved'`, [
          resv.book_copy_id,
        ]);
        await recalculateBookCounts(conn, resv.book_id);
      }
    }

    await logAudit({
      userId: actingUser.id,
      username: actingUser.username,
      actionType: 'RESERVATION_CANCEL',
      entityType: 'reservation',
      entityId: reservationId,
      description: `Cancelled reservation ${resv.reservation_code}`,
      req,
      connection: conn,
    });

    return { message: 'Reservation cancelled successfully.' };
  });
}

module.exports = {
  createReservation,
  cancelReservation,
};
