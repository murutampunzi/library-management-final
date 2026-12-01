const path = require('path');
const fs = require('fs');
const express = require('express');
const db = require('../config/db');
const { optionalAuth } = require('../middleware/authMiddleware');
const { checkMaintenanceMode } = require('../middleware/maintenanceMiddleware');
const AppError = require('../utils/appError');

const authRoutes = require('./authRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const bookRoutes = require('./bookRoutes');
const catalogRoutes = require('./catalogRoutes');
const memberRoutes = require('./memberRoutes');
const circulationRoutes = require('./circulationRoutes');
const financeRoutes = require('./financeRoutes');
const inventoryRoutes = require('./inventoryRoutes');
const notificationRoutes = require('./notificationRoutes');
const reportRoutes = require('./reportRoutes');
const adminRoutes = require('./adminRoutes');

const router = express.Router();

router.get('/health', async (_req, res) => {
  try {
    await db.testConnection();
    res.json({ success: true, status: 'healthy', database: 'connected', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ success: false, status: 'unhealthy', database: 'disconnected' });
  }
});

// Controlled uploaded file access
router.get('/files/:folder/:filename', optionalAuth, (req, res, next) => {
  const folder = req.params.folder;
  const filename = path.basename(req.params.filename);
  if (!['books', 'members', 'library'].includes(folder)) {
    return next(new AppError('Invalid file folder.', 400));
  }
  if (folder === 'members' && !req.user) {
    return next(new AppError('Authentication required to view member files.', 401));
  }
  const fullPath = path.join(__dirname, '..', 'uploads', folder, filename);
  if (!fs.existsSync(fullPath)) {
    return next(new AppError('File not found.', 404));
  }
  return res.sendFile(fullPath);
});

router.use(optionalAuth);
router.use(checkMaintenanceMode);

router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/books', bookRoutes);
router.use('/', catalogRoutes);
router.use('/members', memberRoutes);
router.use('/', circulationRoutes);
router.use('/', financeRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/', notificationRoutes);
router.use('/reports', reportRoutes);
router.use('/', adminRoutes);

module.exports = router;
