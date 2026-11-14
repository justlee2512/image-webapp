const fs = require('node:fs');
const path = require('node:path');
const { format } = require('node:util');

const MAX_LOG_BYTES = 50 * 1024 * 1024;

// One writer per file: each replica must use its own log directory.
function createLogger({ filePath = process.env.LOG_FILE_PATH || path.join(__dirname, '..', 'logs', 'app.log'), maxBytes = MAX_LOG_BYTES } = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 256) throw new Error('Invalid log size limit');
  let initialized = false;
  let retryAt = 0;
  let failureReported = false;
  function write(level, ...args) {
    let message = format(...args);
    const encode = () => JSON.stringify({ time: new Date().toISOString(), level, message }) + '\n';
    let line = encode();
    // Keep even an oversized entry valid JSON and within the byte limit.
    while (Buffer.byteLength(line) > maxBytes) {
      message = message.slice(0, Math.floor(message.length / 2)) + ' [truncated]';
      line = encode();
    }
    if (Date.now() < retryAt) {
      process.stderr.write(line);
      return;
    }
    try {
      if (!initialized) {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.closeSync(fs.openSync(filePath, 'a', 0o600));
        initialized = true;
      }
      // Synchronous writes serialize size checks, truncation and append, including
      // errors immediately before process exit. No backup files are created.
      if (fs.statSync(filePath).size + Buffer.byteLength(line) > maxBytes) fs.truncateSync(filePath, 0);
      fs.appendFileSync(filePath, line);
      failureReported = false;
      retryAt = 0;
    } catch (error) {
      initialized = false;
      retryAt = Date.now() + 60_000;
      if (!failureReported) {
        console.error('Cannot write application log: %s. Using stderr; retrying every 60s. Mount a writable directory or set LOG_FILE_PATH.', error.message);
        failureReported = true;
      }
      process.stderr.write(line);
    }
  }
  return {
    info: (...args) => write('info', ...args),
    warn: (...args) => write('warn', ...args),
    error: (...args) => write('error', ...args)
  };
}

const logger = createLogger();

function requestLogger(req, res, next) {
  const started = process.hrtime.bigint();
  let logged = false;
  const record = () => {
    if (logged) return;
    logged = true;
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const level = !res.writableFinished || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    // Route templates avoid recording query strings, tokens or user input.
    logger[level]('HTTP %s %s status=%d durationMs=%s completed=%s', req.method,
      req.route?.path || '(unmatched/static)', res.statusCode, durationMs.toFixed(1), res.writableFinished);
  };
  res.once('finish', record);
  res.once('close', record);
  next();
}

module.exports = { logger, requestLogger, createLogger, MAX_LOG_BYTES };
