const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission, requireRole } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { createStaffValidator, updateStaffValidator } = require('../validators/staffValidator');
const { updateSettingsValidator } = require('../validators/settingsValidator');
const { uploadLibraryLogo, uploadMemberPhoto } = require('../config/upload');

const router = express.Router();

// Public library branding/maintenance status for login screen
router.get('/settings/public', adminController.getPublicSettings);

router.use(authenticate);

// User Profile (all authenticated roles)
router.get('/profile', adminController.getProfile);
router.put('/profile', uploadMemberPhoto.single('avatar'), adminController.updateProfile);

// Staff management (Super Admin)
router.get('/staff', requirePermission('staff.manage'), adminController.listStaff);
router.post('/staff', requirePermission('staff.manage'), createStaffValidator, validateRequest, adminController.createStaff);
router.put('/staff/:id', requirePermission('staff.manage'), updateStaffValidator, validateRequest, adminController.updateStaff);
router.get('/login-history', requirePermission('staff.manage', 'audit.view'), adminController.listLoginHistory);

// Roles & Permissions (Super Admin)
router.get('/roles', requirePermission('roles.manage', 'staff.manage'), adminController.listRoles);
router.put('/roles/:id/permissions', requirePermission('roles.manage'), adminController.updateRolePermissions);

// Audit Logs (Super Admin only)
router.get('/audit-logs', requireRole('super_admin'), adminController.listAuditLogs);

// Settings
router.get('/settings', requirePermission('settings.manage', 'borrowings.issue'), adminController.getSettings);
router.put('/settings', requirePermission('settings.manage'), uploadLibraryLogo.single('library_logo'), updateSettingsValidator, validateRequest, adminController.updateSettings);

// Backups
router.get('/backups', requirePermission('backups.manage'), adminController.listBackups);
router.post('/backups', requirePermission('backups.manage'), adminController.createBackup);
router.get('/backups/:fileName/download', requirePermission('backups.manage'), adminController.downloadBackup);

module.exports = router;
