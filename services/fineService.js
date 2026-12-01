const db = require('../config/db');
const AppError = require('../utils/appError');
const { generateCode } = require('../utils/codeGenerator');
const { logAudit } = require('./auditService');
const { createNotification } = require('./notificationService');

async function adjustFine({ fineId, adjustedAmount, reason, actingUser, req }) {
  return db.withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT f.*, m.user_id AS member_user_id
       FROM fines f
       JOIN members m ON m.id = f.member_id
       WHERE f.id = ? FOR UPDATE`,
      [fineId]
    );
    if (!rows.length) throw new AppError('Fine record not found.', 404);
    const fine = rows[0];

    const adj = Number(adjustedAmount);
    if (Number.isNaN(adj) || adj < 0) {
      throw new AppError('Adjusted amount must be zero or positive.', 400);
    }

    const maxAdjustable = Number((Number(fine.amount) - Number(fine.paid_amount)).toFixed(2));
    if (adj > maxAdjustable) {
      throw new AppError(`Adjustment cannot exceed remaining unpaid amount (${maxAdjustable.toFixed(2)}).`, 400);
    }

    const newBalance = Number((Number(fine.amount) - Number(fine.paid_amount) - adj).toFixed(2));
    let newStatus = fine.status;
    if (newBalance <= 0) {
      newStatus = Number(fine.paid_amount) > 0 ? 'paid' : 'waived';
    } else if (adj > 0) {
      newStatus = 'adjusted';
    }

    await conn.execute(
      `UPDATE fines
       SET adjusted_amount = ?, balance = ?, status = ?, adjustment_reason = ?, adjusted_by_user_id = ?
       WHERE id = ?`,
      [adj, newBalance, newStatus, reason, actingUser.id, fineId]
    );

    await createNotification({
      userId: fine.member_user_id,
      type: 'fine',
      title: 'Fine Adjusted',
      message: `Fine ${fine.fine_code} was adjusted by ${adj.toFixed(2)}. Remaining balance: ${newBalance.toFixed(2)}.`,
      relatedEntity: 'fine',
      relatedId: fineId,
      connection: conn,
    });

    await logAudit({
      userId: actingUser.id,
      username: actingUser.username,
      actionType: 'FINE_ADJUST',
      entityType: 'fine',
      entityId: fineId,
      description: `Adjusted fine ${fine.fine_code} by ${adj.toFixed(2)} (${reason})`,
      oldValues: { adjusted_amount: fine.adjusted_amount, balance: fine.balance, status: fine.status },
      newValues: { adjusted_amount: adj, balance: newBalance, status: newStatus },
      req,
      connection: conn,
    });

    return { fineId, fineCode: fine.fine_code, balance: newBalance, status: newStatus };
  });
}

async function recordPayment({ fineId, amount, paymentMethod = 'cash', paymentReference = null, notes = null, actingUser, req }) {
  return db.withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT f.*, m.user_id AS member_user_id, m.membership_number, up.full_name AS member_name
       FROM fines f
       JOIN members m ON m.id = f.member_id
       LEFT JOIN user_profiles up ON up.user_id = m.user_id
       WHERE f.id = ? FOR UPDATE`,
      [fineId]
    );
    if (!rows.length) throw new AppError('Fine record not found.', 404);
    const fine = rows[0];

    const payAmt = Number(amount);
    if (Number.isNaN(payAmt) || payAmt <= 0) {
      throw new AppError('Payment amount must be greater than zero.', 400);
    }

    const currentBalance = Number(fine.balance);
    if (currentBalance <= 0) {
      throw new AppError('This fine has no outstanding balance.', 400);
    }
    if (payAmt > currentBalance) {
      throw new AppError(`Payment (${payAmt.toFixed(2)}) exceeds outstanding balance (${currentBalance.toFixed(2)}).`, 400);
    }

    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM payments');
    const paymentCode = generateCode('PAY', nextSeq);
    const receiptNumber = generateCode('RCPT', nextSeq);

    const [payRes] = await conn.execute(
      `INSERT INTO payments (
        payment_code, receipt_number, fine_id, member_id, amount,
        payment_method, payment_reference, received_by_user_id, payment_date, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [
        paymentCode,
        receiptNumber,
        fineId,
        fine.member_id,
        payAmt,
        paymentMethod,
        paymentReference || null,
        actingUser.id,
        notes || null,
      ]
    );

    const newPaid = Number((Number(fine.paid_amount) + payAmt).toFixed(2));
    const newBalance = Number((Number(fine.amount) - newPaid - Number(fine.adjusted_amount)).toFixed(2));
    const newStatus = newBalance <= 0 ? 'paid' : 'partial';

    await conn.execute(
      `UPDATE fines SET paid_amount = ?, balance = ?, status = ? WHERE id = ?`,
      [newPaid, Math.max(0, newBalance), newStatus, fineId]
    );

    await createNotification({
      userId: fine.member_user_id,
      type: 'payment',
      title: 'Payment Confirmation',
      message: `Payment ${receiptNumber} of ${payAmt.toFixed(2)} (${paymentMethod}) received for fine ${fine.fine_code}. Remaining balance: ${Math.max(0, newBalance).toFixed(2)}.`,
      relatedEntity: 'payment',
      relatedId: payRes.insertId,
      sendEmail: true,
      connection: conn,
    });

    await logAudit({
      userId: actingUser.id,
      username: actingUser.username,
      actionType: 'PAYMENT_RECORD',
      entityType: 'payment',
      entityId: payRes.insertId,
      description: `Recorded payment ${receiptNumber} of ${payAmt.toFixed(2)} via ${paymentMethod} for ${fine.fine_code}`,
      newValues: { paymentCode, receiptNumber, amount: payAmt, paymentMethod, fineId },
      req,
      connection: conn,
    });

    return {
      paymentId: payRes.insertId,
      paymentCode,
      receiptNumber,
      fineCode: fine.fine_code,
      memberName: fine.member_name,
      membershipNumber: fine.membership_number,
      amount: payAmt,
      paymentMethod,
      paymentReference,
      remainingBalance: Math.max(0, newBalance),
      paymentDate: new Date(),
    };
  });
}

module.exports = {
  adjustFine,
  recordPayment,
};
