const db = require('../config/db');

async function checkMaintenanceMode(req, res, next) {
  try {
    // Allow auth, public settings status, and super_admin requests
    if (
      req.path.startsWith('/auth/') ||
      req.path === '/health' ||
      req.path === '/settings/public'
    ) {
      return next();
    }

    if (req.user && req.user.role === 'super_admin') {
      return next();
    }

    const rows = await db.query(
      'SELECT maintenance_mode, maintenance_message FROM library_settings WHERE id = 1 LIMIT 1'
    );
    if (rows.length && rows[0].maintenance_mode) {
      return res.status(503).json({
        success: false,
        maintenance: true,
        message: rows[0].maintenance_message || 'System is under maintenance. Please try again later.',
      });
    }
    next();
  } catch (err) {
    next();
  }
}

module.exports = {
  checkMaintenanceMode,
};
