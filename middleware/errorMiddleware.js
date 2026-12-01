const logger = require('../utils/logger');
const env = require('../config/env');

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;

  if (statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} ->`, err);
  }

  // Handle MySQL connection and schema errors clearly
  if (err.code === 'ECONNREFUSED' || err.name === 'AggregateError') {
    return res.status(503).json({
      success: false,
      message: `Cannot connect to MySQL at ${env.db.host}:${env.db.port}. Start MySQL (e.g. XAMPP MySQL) or check DB_HOST/DB_PORT in .env.`,
    });
  }
  if (err.code === 'ER_ACCESS_DENIED_ERROR') {
    return res.status(503).json({
      success: false,
      message: `MySQL access denied for user "${env.db.user}" on port ${env.db.port}. Check DB_USER/DB_PASSWORD in .env.`,
    });
  }
  if (err.code === 'ER_BAD_DB_ERROR' || err.code === 'ER_NO_SUCH_TABLE') {
    return res.status(503).json({
      success: false,
      message: `Database "${env.db.database}" is not initialized. Run "npm run db:init" first.`,
    });
  }

  // Handle MySQL duplicate key and foreign key errors gracefully
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      message: 'A record with this unique value already exists.',
    });
  }
  if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(409).json({
      success: false,
      message: 'Operation blocked by relational data constraints.',
    });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: err.message || 'File upload failed.',
    });
  }

  const payload = {
    success: false,
    message: err.isOperational ? err.message : 'An unexpected internal error occurred.',
  };

  if (err.errors) {
    payload.errors = err.errors;
  }
  if (env.nodeEnv === 'development' && !err.isOperational) {
    payload.detail = err.message;
  }

  res.status(statusCode).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
