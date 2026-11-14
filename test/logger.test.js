const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createLogger, MAX_LOG_BYTES } = require('../src/logger');

function fixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'image-drive-log-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return { directory, filePath: path.join(directory, 'app.log') };
}

test('logs formatted messages and error stacks as JSON lines', (t) => {
  const { filePath } = fixture(t);
  const logger = createLogger({ filePath });
  logger.info('Listening on %d', 3000);
  logger.error(new Error('database unavailable'));
  const records = fs.readFileSync(filePath, 'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(records[0].message, 'Listening on 3000');
  assert.equal(records[1].level, 'error');
  assert.match(records[1].message, /Error: database unavailable\n\s+at/);
  assert.ok(Number.isFinite(Date.parse(records[0].time)));
});

test('reopens a full 50 MB log and keeps only one bounded file', (t) => {
  const { directory, filePath } = fixture(t);
  fs.writeFileSync(filePath, 'old data');
  fs.truncateSync(filePath, MAX_LOG_BYTES);
  createLogger({ filePath }).info('new entry');
  assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).message, 'new entry');
  assert.ok(fs.statSync(filePath).size <= MAX_LOG_BYTES);
  assert.deepEqual(fs.readdirSync(directory), ['app.log']);
});

test('repeated rollover and oversized Unicode entries remain bounded valid JSON', (t) => {
  const { directory, filePath } = fixture(t);
  const logger = createLogger({ filePath, maxBytes: 512 });
  for (let i = 0; i < 100; i++) logger.info('message %d', i);
  logger.warn('Ảnh 😀\n'.repeat(10000));
  assert.ok(fs.statSync(filePath).size <= 512);
  const records = fs.readFileSync(filePath, 'utf8').trim().split('\n').map(JSON.parse);
  assert.match(records.at(-1).message, /\[truncated\]/);
  assert.deepEqual(fs.readdirSync(directory), ['app.log']);
});

test('read-only filesystem falls back without repeating warnings and recovers', (t) => {
  const { filePath } = fixture(t);
  const stderr = [];
  const warnings = [];
  t.mock.method(process.stderr, 'write', (line) => { stderr.push(line); return true; });
  t.mock.method(console, 'error', (...args) => warnings.push(args));
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const open = t.mock.method(fs, 'openSync', () => {
    throw Object.assign(new Error('read-only file system'), { code: 'EROFS' });
  });
  const logger = createLogger({ filePath });
  logger.info('first');
  logger.error('second');
  assert.equal(open.mock.callCount(), 1);
  now += 60_000;
  logger.info('third');
  assert.equal(open.mock.callCount(), 2);
  assert.equal(warnings.length, 1);
  assert.deepEqual(stderr.map((line) => JSON.parse(line).message), ['first', 'second', 'third']);
  open.mock.restore();
  now += 60_000;
  logger.info('recovered');
  assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).message, 'recovered');
  assert.equal(stderr.length, 3);
});

test('LOG_FILE_PATH selects a writable location', (t) => {
  const { filePath } = fixture(t);
  const previous = process.env.LOG_FILE_PATH;
  t.after(() => {
    if (previous === undefined) delete process.env.LOG_FILE_PATH;
    else process.env.LOG_FILE_PATH = previous;
  });
  process.env.LOG_FILE_PATH = filePath;
  createLogger().info('configured location');
  assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).message, 'configured location');
});
