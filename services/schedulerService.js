const env = require('../config/env');
const db = require('../config/db');
const logger = require('../utils/logger');
const { runOverdueAndReminderSweep } = require('./notificationService');
const { createDatabaseBackup } = require('./backupService');

let intervalHandle = null;
let backupIntervalHandle = null;

function startSchedulers() {
  const intervalMs = Math.max(5, env.scheduler.overdueCheckIntervalMinutes) * 60 * 1000;

  // Initial sweep shortly after startup
  setTimeout(() => {
    runOverdueAndReminderSweep().catch((err) => logger.error('Initial sweep error:', err.message));
  }, 5000);

  intervalHandle = setInterval(() => {
    runOverdueAndReminderSweep().catch((err) => logger.error('Scheduled sweep error:', err.message));
  }, intervalMs);

  // Daily automated backup check (runs every 24h if enabled in library_settings or .env)
  backupIntervalHandle = setInterval(async () => {
    try {
      const rows = await db.query('SELECT auto_backup_enabled FROM library_settings WHERE id = 1 LIMIT 1');
      const enabled = rows[0]?.auto_backup_enabled || env.scheduler.autoBackupEnabled;
      if (enabled) {
        await createDatabaseBackup({ username: 'scheduler' });
      }
    } catch (err) {
      logger.error('Automated backup error:', err.message);
    }
  }, 24 * 60 * 60 * 1000);

  logger.info(`Background schedulers started (sweep every ${env.scheduler.overdueCheckIntervalMinutes}m).`);
}

function stopSchedulers() {
  if (intervalHandle) clearInterval(intervalHandle);
  if (backupIntervalHandle) clearInterval(backupIntervalHandle);
}

module.exports = {
  startSchedulers,
  stopSchedulers,
};
