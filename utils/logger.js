function formatTimestamp() {
  return new Date().toISOString();
}

function info(...args) {
  console.log(`[${formatTimestamp()}] [INFO]`, ...args);
}

function warn(...args) {
  console.warn(`[${formatTimestamp()}] [WARN]`, ...args);
}

function error(...args) {
  console.error(`[${formatTimestamp()}] [ERROR]`, ...args);
}

module.exports = {
  info,
  warn,
  error,
};
