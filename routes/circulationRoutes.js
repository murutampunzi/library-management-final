const express = require('express');
const circulationController = require('../controllers/circulationController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const {
  issueBorrowingValidator,
  processReturnValidator,
  createReservationValidator,
} = require('../validators/circulationValidator');

const router = express.Router();
router.use(authenticate);

// Borrowings
router.get('/borrowings', requirePermission('borrowings.view', 'borrowings.issue'), circulationController.listBorrowings);
router.get('/borrowings/active-items', requirePermission('borrowings.view', 'returns.process'), circulationController.listActiveBorrowedItems);
router.get('/borrowings/:id', requirePermission('borrowings.view', 'borrowings.issue'), circulationController.getBorrowing);
router.post('/borrowings', requirePermission('borrowings.issue'), issueBorrowingValidator, validateRequest, circulationController.issueBorrowing);

// Returns
router.get('/returns', requirePermission('returns.view', 'returns.process'), circulationController.listReturns);
router.post('/returns', requirePermission('returns.process'), processReturnValidator, validateRequest, circulationController.processReturn);

// Reservations
router.get('/reservations', requirePermission('reservations.view', 'reservations.manage'), circulationController.listReservations);
router.post('/reservations', requirePermission('reservations.create', 'reservations.manage'), createReservationValidator, validateRequest, circulationController.createReservation);
router.delete('/reservations/:id', requirePermission('reservations.create', 'reservations.manage'), circulationController.cancelReservation);

module.exports = router;
