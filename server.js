const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');
const logger = require('./utils/logger');
const { startSchedulers, stopSchedulers } = require('./services/schedulerService');

let server;

function startServer() {
  server = app.listen(env.port, async () => {
    const baseUrl = `http://localhost:${env.port}`;
    logger.info(`ALMS Server running (env: ${env.nodeEnv})`);
    console.log('');
    console.log('====================================================');
    console.log('  Advanced Library Management System (ALMS) Ready   ');
    console.log('====================================================');
    console.log(`  Open Portal:          ${baseUrl}`);
    console.log(`  Login Page:           ${baseUrl}/login.html`);
    console.log(`  Student Registration: ${baseUrl}/register.html`);
    console.log(`  API Health Check:     ${baseUrl}/api/health`);
    console.log('====================================================');
    console.log('');
    startSchedulers();

    try {
      await db.testConnection();
      logger.info(`Connected to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
    } catch (err) {
      logger.warn(`MySQL connection check failed (${err.message}). Database operations require MySQL running.`);
    }
  });
}

process.on('SIGINT', () => {
  stopSchedulers();
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
});

process.on('SIGTERM', () => {
  stopSchedulers();
  if (server) server.close(() => process.exit(0));
  else process.exit(0);
});

startServer();

