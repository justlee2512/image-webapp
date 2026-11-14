const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { logger } = require('../src/logger');
const { auditUserActions } = require('../src/audit');
const { setFlash } = require('../src/flash');

function setup(t, route, method = 'POST') {
  const records = [];
  for (const level of ['info', 'warn']) t.mock.method(logger, level, (line) => records.push(JSON.parse(line)));
  const req = { method, route: { path: route }, params: { id: 'file-id' },
    session: { user: { id: 'user-id', username: 'alice' } },
    body: { password: 'secret-password', token: 'secret-token' } };
  const res = Object.assign(new EventEmitter(), { statusCode: 200, writableFinished: true });
  auditUserActions(req, res, () => {});
  return { req, res, records };
}

test('upload audit identifies the user and file without request secrets', (t) => {
  const { req, res, records } = setup(t, '/images');
  req.audit.files.push({ id: 'image-id', name: 'ảnh.png', sizeBytes: 123 });
  req.audit.ok = true;
  res.emit('finish');
  res.emit('close');
  assert.equal(records.length, 1);
  assert.equal(records[0].action, 'file_upload');
  assert.equal(records[0].userId, 'user-id');
  assert.equal(records[0].outcome, 'success');
  assert.equal(records[0].files[0].sizeBytes, 123);
  assert.doesNotMatch(JSON.stringify(records), /secret-password|secret-token/);
});

test('failed form action remains failure with HTTP redirect', (t) => {
  const { req, res, records } = setup(t, '/folders');
  res.statusCode = 302;
  setFlash(req, 'error', 'Cannot create folder');
  res.emit('finish');
  assert.equal(records[0].outcome, 'failure');
});

test('download interrupted after headers is aborted, not successful', (t) => {
  const { res, records } = setup(t, '/images/:id/download', 'GET');
  res.writableFinished = false;
  res.emit('close');
  assert.equal(records[0].action, 'file_download');
  assert.equal(records[0].outcome, 'aborted');
});

test('ZIP download lists the files actually appended', (t) => {
  const { req, res, records } = setup(t, '/images/download-batch');
  req.audit.files.push({ id: 'one', name: 'one.png', sizeBytes: 10 });
  req.audit.requestedCount = 2;
  res.emit('finish');
  assert.equal(records[0].action, 'file_download');
  assert.equal(records[0].requestedCount, 2);
  assert.equal(records[0].files.length, 1);
});

test('logout retains actor after session destruction', (t) => {
  const { req, res, records } = setup(t, '/logout');
  delete req.session;
  res.statusCode = 302;
  res.emit('finish');
  assert.equal(records[0].userId, 'user-id');
});
