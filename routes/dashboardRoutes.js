const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/admin', requirePermission('dashboard.admin'), dashboardController.getAdminDashboard);
router.get('/librarian', requirePermission('dashboard.librarian', 'dashboard.admin'), dashboardController.getLibrarianDashboard);
router.get('/member', requirePermission('dashboard.member'), dashboardController.getMemberDashboard);
router.get('/search', dashboardController.globalSearch);

module.exports = router;
