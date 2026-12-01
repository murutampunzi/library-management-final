const express = require('express');
const financeController = require('../controllers/financeController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const {
  createFineValidator,
  adjustFineValidator,
  recordPaymentValidator,
} = require('../validators/financeValidator');

const router = express.Router();
router.use(authenticate);

// Fines
router.get('/fines', requirePermission('fines.view', 'fines.manage'), financeController.listFines);
router.get('/fines/:id', requirePermission('fines.view', 'fines.manage'), financeController.getFine);
router.post('/fines', requirePermission('fines.manage'), createFineValidator, validateRequest, financeController.createFine);
router.patch('/fines/:id/adjust', requirePermission('fines.adjust', 'fines.manage'), adjustFineValidator, validateRequest, financeController.adjustFine);

// Payments
router.get('/payments', requirePermission('payments.view', 'payments.record'), financeController.listPayments);
router.post('/payments', requirePermission('payments.record'), recordPaymentValidator, validateRequest, financeController.recordPayment);

module.exports = router;
