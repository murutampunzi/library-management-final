const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const env = require('../config/env');
const { logAudit } = require('./auditService');

function getBackupDir() {
  const dir = path.resolve(__dirname, '..', env.scheduler.backupDir);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function escapeSqlValue(val) {
  if (val === null || val === undefined) return 'NULL';
  if (val instanceof Date) {
    return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
  }
  if (typeof val === 'number' || typeof val === 'boolean') return String(Number(val));
  if (typeof val === 'object') {
    val = JSON.stringify(val);
  }
  return `'${String(val)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')}'`;
}

async function createDatabaseBackup({ userId = null, username = 'system', req = null } = {}) {
  const backupDir = getBackupDir();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `alms-backup-${timestamp}.sql`;
  const filePath = path.join(backupDir, fileName);

  const tablesRows = await db.query('SHOW TABLES');
  const tableKey = Object.keys(tablesRows[0] || {})[0];
  const tableNames = tablesRows.map((row) => row[tableKey]);

  const chunks = [];
  chunks.push(`-- ALMS MySQL Backup\n-- Generated: ${new Date().toISOString()}\n-- Database: ${env.db.database}\n\n`);
  chunks.push(`CREATE DATABASE IF NOT EXISTS \`${env.db.database}\`;\nUSE \`${env.db.database}\`;\nSET FOREIGN_KEY_CHECKS = 0;\n\n`);

  for (const table of tableNames) {
    const createRows = await db.query(`SHOW CREATE TABLE \`${table}\``);
    const createSql = createRows[0]['Create Table'];
    chunks.push(`DROP TABLE IF EXISTS \`${table}\`;\n${createSql};\n\n`);

    const rows = await db.query(`SELECT * FROM \`${table}\``);
    if (rows.length > 0) {
      const cols = Object.keys(rows[0]).map((c) => `\`${c}\``).join(', ');
      const valuesList = rows.map(
        (r) => `(${Object.values(r).map((v) => escapeSqlValue(v)).join(', ')})`
      );
      chunks.push(`INSERT INTO \`${table}\` (${cols}) VALUES\n${valuesList.join(',\n')};\n\n`);
    }
  }

  chunks.push('SET FOREIGN_KEY_CHECKS = 1;\n');
  fs.writeFileSync(filePath, chunks.join(''), 'utf8');
  const stats = fs.statSync(filePath);

  await logAudit({
    userId,
    username,
    actionType: 'BACKUP_CREATE',
    entityType: 'backup',
    description: `Created database backup ${fileName} (${stats.size} bytes)`,
    req,
  });

  return {
    fileName,
    sizeBytes: stats.size,
    createdAt: stats.birthtime,
  };
}

function listBackups() {
  const backupDir = getBackupDir();
  const files = fs.readdirSync(backupDir).filter((f) => f.endsWith('.sql'));
  return files
    .map((fileName) => {
      const stat = fs.statSync(path.join(backupDir, fileName));
      return {
        fileName,
        sizeBytes: stat.size,
        createdAt: stat.mtime,
      };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function resolveBackupPath(fileName) {
  const safeName = path.basename(fileName);
  if (!safeName.endsWith('.sql')) return null;
  const fullPath = path.join(getBackupDir(), safeName);
  return fs.existsSync(fullPath) ? fullPath : null;
}

module.exports = {
  createDatabaseBackup,
  listBackups,
  resolveBackupPath,
};
