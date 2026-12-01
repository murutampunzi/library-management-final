const express = require('express');
const notificationController = require('../controllers/notificationController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/notifications', notificationController.listNotifications);
router.patch('/notifications/read-all', notificationController.markAllRead);
router.patch('/notifications/:id/read', notificationController.markRead);
router.get('/notifications/preferences', notificationController.getPreferences);
router.put('/notifications/preferences', notificationController.updatePreferences);
router.post('/notifications/broadcast', requirePermission('notifications.manage'), notificationController.broadcastNotification);
router.post('/notifications/run-reminders', requirePermission('notifications.manage'), notificationController.triggerOverdueReminders);

router.get('/announcements', notificationController.listAnnouncements);
router.post('/announcements', requirePermission('announcements.manage'), notificationController.createAnnouncement);
router.delete('/announcements/:id', requirePermission('announcements.manage'), notificationController.deleteAnnouncement);

module.exports = router;
