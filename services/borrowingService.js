const db = require('../config/db');
const AppError = require('../utils/appError');
const { generateCode } = require('../utils/codeGenerator');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');

async function recalculateBookCounts(conn, bookId) {
  await conn.execute(
    `UPDATE books SET
       total_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ?),
       available_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'available'),
       borrowed_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'borrowed'),
       damaged_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'damaged'),
       lost_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'lost'),
       missing_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'missing'),
       withdrawn_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'withdrawn')
     WHERE id = ?`,
    [bookId, bookId, bookId, bookId, bookId, bookId, bookId, bookId]
  );
}

async function issueBooks({ memberId, copyIds, copyBarcodes, dueDate, notes, issuedByUser, req }) {
  return db.withTransaction(async (conn) => {
    const [settingsRows] = await conn.execute('SELECT * FROM library_settings WHERE id = 1 LIMIT 1');
    const settings = settingsRows[0] || {
      borrowing_duration_days: 14,
      max_borrowing_limit: 5,
    };

    // 1. Validate member
    const [memberRows] = await conn.execute(
      `SELECT m.*, u.status AS user_status, up.full_name, u.email
       FROM members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN user_profiles up ON up.user_id = u.id
       WHERE m.id = ? FOR UPDATE`,
      [memberId]
    );
    if (!memberRows.length) {
      throw new AppError('Member not found.', 404);
    }
    const member = memberRows[0];

    if (member.account_status !== 'active' || member.user_status !== 'active') {
      throw new AppError(`Cannot issue books: member account is ${member.account_status}.`, 403);
    }
    if (new Date(member.expiration_date) < new Date(new Date().toDateString())) {
      throw new AppError('Cannot issue books: membership has expired. Please renew membership first.', 403);
    }

    // Resolve copy IDs from barcodes if provided
    const targetCopyIds = [...(copyIds || [])];
    if (copyBarcodes && copyBarcodes.length) {
      for (const code of copyBarcodes) {
        const [found] = await conn.execute(
          'SELECT id FROM book_copies WHERE barcode = ? OR copy_number = ? LIMIT 1',
          [code.trim(), code.trim()]
        );
        if (!found.length) {
          throw new AppError(`Book copy with barcode/number "${code}" not found.`, 404);
        }
        targetCopyIds.push(found[0].id);
      }
    }

    const uniqueCopyIds = [...new Set(targetCopyIds.map((id) => Number(id)).filter(Boolean))];
    if (!uniqueCopyIds.length) {
      throw new AppError('Please select at least one book copy to issue.', 400);
    }

    // Check active borrowed count vs limit
    const [[{ activeCount }]] = await conn.execute(
      `SELECT COUNT(*) AS activeCount
       FROM borrowing_items bi
       JOIN borrowings b ON b.id = bi.borrowing_id
       WHERE b.member_id = ? AND bi.status IN ('borrowed', 'overdue')`,
      [memberId]
    );
    const maxLimit = member.max_borrow_limit || settings.max_borrowing_limit || 5;
    if (activeCount + uniqueCopyIds.length > maxLimit) {
      throw new AppError(
        `Borrowing limit exceeded. Member currently holds ${activeCount} book(s); max limit is ${maxLimit}.`,
        400
      );
    }

    // Verify each copy
    const copies = [];
    for (const copyId of uniqueCopyIds) {
      const [copyRows] = await conn.execute(
        `SELECT bc.*, bk.title, bk.isbn
         FROM book_copies bc
         JOIN books bk ON bk.id = bc.book_id
         WHERE bc.id = ? FOR UPDATE`,
        [copyId]
      );
      if (!copyRows.length) {
        throw new AppError(`Book copy #${copyId} does not exist.`, 404);
      }
      const copy = copyRows[0];

      // Allow issuing if available, OR if reserved specifically for this member
      let readyReservation = null;
      if (copy.status === 'reserved') {
        const [resRows] = await conn.execute(
          `SELECT id FROM reservations
           WHERE book_copy_id = ? AND member_id = ? AND status = 'ready'
           LIMIT 1`,
          [copy.id, memberId]
        );
        if (!resRows.length) {
          throw new AppError(`Copy ${copy.copy_number} ("${copy.title}") is reserved for another member.`, 409);
        }
        readyReservation = resRows[0];
      } else if (copy.status !== 'available') {
        throw new AppError(`Copy ${copy.copy_number} ("${copy.title}") is not available (current status: ${copy.status}).`, 409);
      }

      copies.push({ ...copy, readyReservationId: readyReservation?.id || null });
    }

    const issueDateObj = new Date();
    const dueDateObj = dueDate
      ? new Date(dueDate)
      : new Date(Date.now() + (settings.borrowing_duration_days || 14) * 86400000);

    if (Number.isNaN(dueDateObj.getTime()) || dueDateObj <= issueDateObj) {
      throw new AppError('Due date must be a valid future date.', 400);
    }

    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM borrowings');
    const txCode = generateCode('BRW', nextSeq);

    const [brwRes] = await conn.execute(
      `INSERT INTO borrowings (transaction_code, member_id, issued_by_user_id, issue_date, due_date, status, notes)
       VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [txCode, memberId, issuedByUser.id, issueDateObj, dueDateObj, notes || null]
    );
    const borrowingId = brwRes.insertId;

    const touchedBookIds = new Set();
    for (const copy of copies) {
      await conn.execute(
        `INSERT INTO borrowing_items (borrowing_id, book_id, book_copy_id, due_date, status, condition_on_issue)
         VALUES (?, ?, ?, ?, 'borrowed', ?)`,
        [borrowingId, copy.book_id, copy.id, dueDateObj, copy.book_condition]
      );

      await conn.execute(`UPDATE book_copies SET status = 'borrowed' WHERE id = ?`, [copy.id]);
      touchedBookIds.add(copy.book_id);

      // Fulfill any ready reservation for this member & book
      if (copy.readyReservationId) {
        await conn.execute(`UPDATE reservations SET status = 'fulfilled' WHERE id = ?`, [copy.readyReservationId]);
        await conn.execute(`UPDATE reservation_queue SET status = 'fulfilled' WHERE reservation_id = ?`, [
          copy.readyReservationId,
        ]);
      } else {
        await conn.execute(
          `UPDATE reservations SET status = 'fulfilled'
           WHERE member_id = ? AND book_id = ? AND status IN ('pending', 'ready')
           LIMIT 1`,
          [memberId, copy.book_id]
        );
      }
    }

    for (const bId of touchedBookIds) {
      await recalculateBookCounts(conn, bId);
    }

    const titlesList = copies.map((c) => c.title).join(', ');
    await createNotification({
      userId: member.user_id,
      type: 'borrowing',
      title: 'Books Issued',
      message: `Borrowing ${txCode} completed for: ${titlesList}. Due date: ${dueDateObj.toLocaleDateString()}.`,
      relatedEntity: 'borrowing',
      relatedId: borrowingId,
      sendEmail: true,
      connection: conn,
    });

    await logAudit({
      userId: issuedByUser.id,
      username: issuedByUser.username,
      actionType: 'BORROW_ISSUE',
      entityType: 'borrowing',
      entityId: borrowingId,
      description: `Issued ${copies.length} book(s) (${txCode}) to member ${member.membership_number}`,
      newValues: { transactionCode: txCode, memberId, copyIds: uniqueCopyIds, dueDate: dueDateObj },
      req,
      connection: conn,
    });

    return {
      borrowingId,
      transactionCode: txCode,
      memberName: member.full_name,
      membershipNumber: member.membership_number,
      issueDate: issueDateObj,
      dueDate: dueDateObj,
      items: copies.map((c) => ({
        bookId: c.book_id,
        copyId: c.id,
        copyNumber: c.copy_number,
        barcode: c.barcode,
        title: c.title,
      })),
    };
  });
}

module.exports = {
  issueBooks,
  recalculateBookCounts,
};
