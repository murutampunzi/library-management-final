const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');

const router = express.Router();
router.use(authenticate);
router.use(requirePermission('reports.view', 'reports.export'));

router.get('/books', reportController.booksReport);
router.get('/members', reportController.membersReport);
router.get('/borrowings', reportController.borrowingsReport);
router.get('/finances', reportController.financesReport);

module.exports = router;
