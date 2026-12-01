const fineModel = require('../models/fineModel');
const fineService = require('../services/fineService');
const db = require('../config/db');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');

async function listFines(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const result = await fineModel.findAllFines(query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function getFine(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT f.*, m.membership_number, up.full_name AS member_name
       FROM fines f JOIN members m ON m.id = f.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
       WHERE f.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!rows.length) return next(new AppError('Fine not found.', 404));
    if (req.user.role === 'member' && rows[0].member_id !== req.user.member_id) {
      return next(new AppError('Access denied.', 403));
    }
    const payments = await db.query('SELECT * FROM payments WHERE fine_id = ? ORDER BY payment_date DESC', [
      req.params.id,
    ]);
    return success(res, { ...rows[0], payments });
  } catch (err) {
    next(err);
  }
}

async function createFine(req, res, next) {
  try {
    const data = await fineModel.createManualFine({
      member_id: Number(req.body.member_id),
      borrowing_id: req.body.borrowing_id ? Number(req.body.borrowing_id) : null,
      fine_type: req.body.fine_type || 'manual',
      amount: req.body.amount,
      reason: req.body.reason,
      assessed_by_user_id: req.user.id,
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'FINE_CREATE',
      entityType: 'fine',
      entityId: data.id,
      description: `Assessed manual fine ${data.fine_code} for amount ${req.body.amount}`,
      req,
    });

    return created(res, data, 'Fine assessed successfully.');
  } catch (err) {
    next(err);
  }
}

async function adjustFine(req, res, next) {
  try {
    const result = await fineService.adjustFine({
      fineId: Number(req.params.id),
      adjustedAmount: req.body.adjusted_amount,
      reason: req.body.reason,
      actingUser: req.user,
      req,
    });
    return success(res, result, 'Fine adjusted successfully.');
  } catch (err) {
    next(err);
  }
}

async function listPayments(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const result = await fineModel.findAllPayments(query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function recordPayment(req, res, next) {
  try {
    const result = await fineService.recordPayment({
      fineId: Number(req.body.fine_id),
      amount: req.body.amount,
      paymentMethod: req.body.payment_method,
      paymentReference: req.body.payment_reference,
      notes: req.body.notes,
      actingUser: req.user,
      req,
    });
    return created(res, result, `Payment recorded (${result.receiptNumber}).`);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listFines,
  getFine,
  createFine,
  adjustFine,
  listPayments,
  recordPayment,
};
