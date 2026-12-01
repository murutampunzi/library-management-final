const db = require('../config/db');
const AppError = require('../utils/appError');
const { generateCode } = require('../utils/codeGenerator');
const { recalculateBookCounts } = require('./borrowingService');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');

async function processReturn({
  borrowingItemId,
  barcode,
  bookCondition = 'good',
  notes = null,
  processedByUser,
  req,
}) {
  return db.withTransaction(async (conn) => {
    const [settingsRows] = await conn.execute('SELECT * FROM library_settings WHERE id = 1 LIMIT 1');
    const settings = settingsRows[0] || {
      daily_fine_rate: 1.0,
      damaged_fine_percentage: 50.0,
      lost_book_penalty_fee: 10.0,
      reservation_duration_days: 3,
    };

    let itemQuery = `
      SELECT bi.*, b.member_id, b.transaction_code, m.user_id AS member_user_id,
             m.membership_number, up.full_name AS member_name,
             bc.copy_number, bc.barcode, bk.title, bk.replacement_cost
      FROM borrowing_items bi
      JOIN borrowings b ON b.id = bi.borrowing_id
      JOIN members m ON m.id = b.member_id
      LEFT JOIN user_profiles up ON up.user_id = m.user_id
      JOIN book_copies bc ON bc.id = bi.book_copy_id
      JOIN books bk ON bk.id = bi.book_id
      WHERE bi.status IN ('borrowed', 'overdue')
    `;
    const params = [];
    if (borrowingItemId) {
      itemQuery += ' AND bi.id = ?';
      params.push(borrowingItemId);
    } else if (barcode) {
      itemQuery += ' AND (bc.barcode = ? OR bc.copy_number = ?)';
      params.push(barcode.trim(), barcode.trim());
    } else {
      throw new AppError('Please provide either a borrowing item ID or a book copy barcode/number.', 400);
    }
    itemQuery += ' LIMIT 1 FOR UPDATE';

    const [itemRows] = await conn.execute(itemQuery, params);
    if (!itemRows.length) {
      throw new AppError('Active borrowed item not found for this transaction/barcode.', 404);
    }

    const item = itemRows[0];
    const now = new Date();
    const dueDate = new Date(item.due_date);
    const msDiff = now.getTime() - dueDate.getTime();
    const overdueDays = msDiff > 0 ? Math.ceil(msDiff / 86400000) : 0;

    let overdueFine = Number((overdueDays * Number(settings.daily_fine_rate || 1)).toFixed(2));
    let conditionFine = 0;
    let fineType = 'overdue';
    let fineReasonParts = [];

    if (overdueDays > 0) {
      fineReasonParts.push(`Overdue by ${overdueDays} day(s)`);
    }

    const replacementCost = Number(item.replacement_cost || 25);
    if (bookCondition === 'damaged') {
      conditionFine = Number(
        ((replacementCost * Number(settings.damaged_fine_percentage || 50)) / 100).toFixed(2)
      );
      fineType = overdueFine > 0 ? 'damaged' : 'damaged';
      fineReasonParts.push(`Book returned damaged (${settings.damaged_fine_percentage}% replacement fee)`);
    } else if (bookCondition === 'lost') {
      conditionFine = Number(
        (replacementCost + Number(settings.lost_book_penalty_fee || 10)).toFixed(2)
      );
      fineType = 'lost';
      fineReasonParts.push('Book declared lost (replacement cost + penalty)');
    }

    const totalFine = Number((overdueFine + conditionFine).toFixed(2));

    // Update borrowing_item
    const newItemStatus =
      bookCondition === 'lost' ? 'lost' : bookCondition === 'damaged' ? 'damaged' : 'returned';
    await conn.execute(
      `UPDATE borrowing_items
       SET status = ?, returned_at = NOW(), condition_on_return = ?
       WHERE id = ?`,
      [newItemStatus, bookCondition, item.id]
    );

    // Update book_copy status & condition
    let newCopyStatus = 'available';
    let newCopyCondition = bookCondition;
    if (bookCondition === 'damaged') {
      newCopyStatus = 'damaged';
    } else if (bookCondition === 'lost') {
      newCopyStatus = 'lost';
      newCopyCondition = item.condition_on_issue || 'good';
    }

    await conn.execute(
      `UPDATE book_copies SET status = ?, book_condition = ? WHERE id = ?`,
      [newCopyStatus, newCopyCondition, item.book_copy_id]
    );

    // Insert return record
    const [[{ nextRetSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextRetSeq FROM returns');
    const returnCode = generateCode('RET', nextRetSeq);

    const [retRes] = await conn.execute(
      `INSERT INTO returns (
        return_code, borrowing_id, borrowing_item_id, book_copy_id, member_id,
        processed_by_user_id, return_date, overdue_days, fine_amount, book_condition, notes
      ) VALUES (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
      [
        returnCode,
        item.borrowing_id,
        item.id,
        item.book_copy_id,
        item.member_id,
        processedByUser.id,
        overdueDays,
        totalFine,
        bookCondition,
        notes || null,
      ]
    );
    const returnId = retRes.insertId;

    // Update parent borrowing status
    const [[counts]] = await conn.execute(
      `SELECT
         COUNT(*) AS totalItems,
         SUM(CASE WHEN status IN ('borrowed', 'overdue') THEN 1 ELSE 0 END) AS remainingItems
       FROM borrowing_items
       WHERE borrowing_id = ?`,
      [item.borrowing_id]
    );

    const newBorrowingStatus =
      Number(counts.remainingItems) === 0 ? 'returned' : 'partial_return';
    await conn.execute('UPDATE borrowings SET status = ? WHERE id = ?', [
      newBorrowingStatus,
      item.borrowing_id,
    ]);

    // Create fine record if fine > 0
    let fineId = null;
    let fineCode = null;
    if (totalFine > 0) {
      const [[{ nextFineSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextFineSeq FROM fines');
      fineCode = generateCode('FIN', nextFineSeq);
      const [finRes] = await conn.execute(
        `INSERT INTO fines (
          fine_code, member_id, borrowing_id, return_id, fine_type,
          amount, paid_amount, adjusted_amount, balance, status, reason, assessed_by_user_id
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, 'unpaid', ?, ?)`,
        [
          fineCode,
          item.member_id,
          item.borrowing_id,
          returnId,
          fineType,
          totalFine,
          totalFine,
          fineReasonParts.join('; '),
          processedByUser.id,
        ]
      );
      fineId = finRes.insertId;

      await createNotification({
        userId: item.member_user_id,
        type: 'fine',
        title: 'Fine Assessed on Book Return',
        message: `Fine ${fineCode} of ${totalFine.toFixed(2)} was assessed for "${item.title}" (${fineReasonParts.join('; ')}).`,
        relatedEntity: 'fine',
        relatedId: fineId,
        sendEmail: true,
        connection: conn,
      });
    }

    // Check reservation queue if returned copy is available
    let promotedReservation = null;
    if (newCopyStatus === 'available') {
      const [queueRows] = await conn.execute(
        `SELECT rq.id AS queue_id, rq.reservation_id, r.member_id, r.reservation_code, m.user_id
         FROM reservation_queue rq
         JOIN reservations r ON r.id = rq.reservation_id
         JOIN members m ON m.id = r.member_id
         WHERE rq.book_id = ? AND rq.status = 'waiting' AND r.status IN ('waiting', 'pending')
         ORDER BY rq.queue_position ASC, rq.created_at ASC
         LIMIT 1 FOR UPDATE`,
        [item.book_id]
      );

      if (queueRows.length) {
        const nextInQueue = queueRows[0];
        const expDays = settings.reservation_duration_days || 3;
        await conn.execute(`UPDATE book_copies SET status = 'reserved' WHERE id = ?`, [item.book_copy_id]);
        await conn.execute(
          `UPDATE reservations
           SET status = 'ready', book_copy_id = ?, notified_at = NOW(),
               expiration_date = DATE_ADD(NOW(), INTERVAL ? DAY)
           WHERE id = ?`,
          [item.book_copy_id, expDays, nextInQueue.reservation_id]
        );
        await conn.execute(`UPDATE reservation_queue SET status = 'notified' WHERE id = ?`, [
          nextInQueue.queue_id,
        ]);

        await createNotification({
          userId: nextInQueue.user_id,
          type: 'reservation',
          title: 'Reserved Book Now Available',
          message: `Good news! "${item.title}" (${nextInQueue.reservation_code}) is now available for pickup for ${expDays} day(s).`,
          relatedEntity: 'reservation',
          relatedId: nextInQueue.reservation_id,
          sendEmail: true,
          connection: conn,
        });
        promotedReservation = nextInQueue.reservation_code;
      }
    }

    await recalculateBookCounts(conn, item.book_id);

    await createNotification({
      userId: item.member_user_id,
      type: 'return',
      title: 'Book Return Confirmed',
      message: `Your return ${returnCode} for "${item.title}" (Copy ${item.copy_number}) has been processed.`,
      relatedEntity: 'return',
      relatedId: returnId,
      sendEmail: true,
      connection: conn,
    });

    await logAudit({
      userId: processedByUser.id,
      username: processedByUser.username,
      actionType: 'BOOK_RETURN',
      entityType: 'return',
      entityId: returnId,
      description: `Processed return ${returnCode} for copy ${item.copy_number} (${bookCondition}, overdue ${overdueDays}d, fine ${totalFine})`,
      newValues: { returnCode, borrowingId: item.borrowing_id, overdueDays, totalFine, bookCondition },
      req,
      connection: conn,
    });

    return {
      returnId,
      returnCode,
      transactionCode: item.transaction_code,
      memberName: item.member_name,
      membershipNumber: item.membership_number,
      bookTitle: item.title,
      copyNumber: item.copy_number,
      barcode: item.barcode,
      overdueDays,
      fineAmount: totalFine,
      fineCode,
      bookCondition,
      promotedReservation,
      returnDate: now,
    };
  });
}

module.exports = {
  processReturn,
};
