const borrowingModel = require('../models/borrowingModel');
const reservationModel = require('../models/reservationModel');
const borrowingService = require('../services/borrowingService');
const returnService = require('../services/returnService');
const reservationService = require('../services/reservationService');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');

// Borrowings
async function listBorrowings(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const result = await borrowingModel.findAllBorrowings(query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function getBorrowing(req, res, next) {
  try {
    const data = await borrowingModel.findBorrowingById(req.params.id);
    if (!data) return next(new AppError('Borrowing transaction not found.', 404));
    if (req.user.role === 'member' && data.member_id !== req.user.member_id) {
      return next(new AppError('Access denied.', 403));
    }
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function listActiveBorrowedItems(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const rows = await borrowingModel.findActiveItems(query);
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function issueBorrowing(req, res, next) {
  try {
    const result = await borrowingService.issueBooks({
      memberId: Number(req.body.member_id),
      copyIds: req.body.copy_ids || [],
      copyBarcodes: req.body.copy_barcodes || [],
      dueDate: req.body.due_date || null,
      notes: req.body.notes || null,
      issuedByUser: req.user,
      req,
    });
    return created(res, result, `Books issued (${result.transactionCode}).`);
  } catch (err) {
    next(err);
  }
}

// Returns
async function listReturns(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const result = await borrowingModel.findReturns(query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function processReturn(req, res, next) {
  try {
    const result = await returnService.processReturn({
      borrowingItemId: req.body.borrowing_item_id ? Number(req.body.borrowing_item_id) : null,
      barcode: req.body.barcode || null,
      bookCondition: req.body.book_condition || 'good',
      notes: req.body.notes || null,
      processedByUser: req.user,
      req,
    });
    return created(res, result, `Return processed (${result.returnCode}).`);
  } catch (err) {
    next(err);
  }
}

// Reservations
async function listReservations(req, res, next) {
  try {
    const query = { ...req.query };
    if (req.user.role === 'member') {
      query.member_id = req.user.member_id;
    }
    const result = await reservationModel.findAll(query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function createReservation(req, res, next) {
  try {
    const memberId = req.user.role === 'member' ? req.user.member_id : Number(req.body.member_id);
    if (!memberId) return next(new AppError('Member ID is required.', 400));

    const result = await reservationService.createReservation({
      memberId,
      bookId: Number(req.body.book_id),
      notes: req.body.notes || null,
      actingUser: req.user,
      req,
    });
    return created(res, result, `Reservation created (${result.reservationCode}).`);
  } catch (err) {
    next(err);
  }
}

async function cancelReservation(req, res, next) {
  try {
    const result = await reservationService.cancelReservation({
      reservationId: Number(req.params.id),
      actingUser: req.user,
      req,
    });
    return success(res, result, result.message);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listBorrowings,
  getBorrowing,
  listActiveBorrowedItems,
  issueBorrowing,
  listReturns,
  processReturn,
  listReservations,
  createReservation,
  cancelReservation,
};
