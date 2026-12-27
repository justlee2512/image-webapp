const test = require('node:test');
const assert = require('node:assert/strict');
const ejs = require('ejs');

const user = { id: 1, username: 'owner', email: 'owner@example.com' };
const common = { assetVersion: 'test', csrfToken: 'token', error: null, success: null, form: {}, user };
const render = (view, data = {}) => ejs.renderFile(require.resolve('../views/' + view + '.ejs'), { ...common, ...data });

test('authentication forms have a named password field and use the shared toggle', async () => {
  for (const view of ['login', 'register']) {
    const html = await render(view);
    assert.match(html, /<label for="password">/);
    assert.match(html, /id="password" type="password"/);
    assert.match(html, /data-password-toggle/);
    assert.match(html, /src="\/auth.js\?/);
  }
});

test('shared folders keep preview and download but omit owner actions', async () => {
  const html = await render('drive', {
    folders: [], currentFolder: { name: 'Ảnh', owner_name: 'another' },
    isOwner: false, isAdmin: false,
    images: [{ id: 'img', user_id: 2, original_name: 'a"b.jpg', size_bytes: 1024, created_at: new Date() }]
  });
  assert.match(html, /<dialog class="lightbox"/);
  assert.match(html, /href="\/images\/img\/download"/);
  assert.match(html, /aria-label="Chọn a&#34;b.jpg"/);
  assert.doesNotMatch(html, /data-upload-trigger|delete-button|batch-delete|batch-move|share-panel/);
});

test('administrative and folder deletions use external confirmation handlers', async () => {
  const admin = await render('admin-users', { accountRequests: [user], users: [{ ...user, id: 2 }] });
  const folder = await render('drive', {
    folders: [], currentFolder: { id: 1, name: 'Ảnh' }, images: [], sharedUsers: [],
    isOwner: true, isAdmin: false, maxFileSizeMb: 30
  });
  for (const html of [admin, folder]) {
    assert.match(html, /src="\/confirm.js\?/);
    assert.match(html, /data-confirm="Xóa/);
    assert.doesNotMatch(html, /\son(?:submit|click)=/);
  }
});

test('login Enter submits once, validates natively and respects composition', async () => {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const handlers = {};
  const submit = {};
  const password = { value: 'example', addEventListener() {} };
  let count = 0;
  const login = {
    elements: { identity: {} },
    addEventListener(type, handler) { handlers[type] = handler; },
    querySelector(selector) {
      assert.equal(selector, 'button[type="submit"]');
      return submit;
    },
    requestSubmit(button) { assert.equal(button, submit); count++; }
  };
  const fields = { '#login-form': login, '#password': password, '.pause-art': { addEventListener() {} } };
  const document = { querySelector: selector => fields[selector] };
  vm.runInNewContext(fs.readFileSync(require.resolve('../public/auth.js'), 'utf8'), { document });
  let prevented = 0;
  const event = { target: password, key: 'Enter', preventDefault() { prevented++; } };
  handlers.keydown({ ...event, isComposing: true });
  handlers.keydown({ ...event, keyCode: 229 });
  handlers.keydown({ ...event, target: submit });
  assert.equal(prevented, 0);
  handlers.keydown(event);
  handlers.keydown({ ...event, repeat: true });
  assert.equal(prevented, 2);
  assert.equal(count, 1);
});

test('workspace and expiry pages share one full-page animated background and pause control', async () => {
  const pages = [
    await render('session-expired'),
    await render('drive', { isAdmin: false, folders: [], images: [], isOwner: true, currentFolder: null, maxFileSizeMb: 10 }),
    await render('admin-users', { users: [user], accountRequests: [] }),
    await render('dashboard', {
      days: 7, formatStorage: require('../src/dashboard').formatStorage,
      report: { photos: 0, accounts: [], bytes: 0, pending: 0, folders: 0,
        history: Array.from({ length: 7 }, (_, i) => ({ date: (i + 1) + '/12', photos: 0 })) }
    })
  ];
  for (const html of pages) {
    assert.equal(html.match(/class="coast"/g)?.length, 1);
    assert.match(html, /<body[^>]*>\s*<div class="coast" aria-hidden="true">/);
    assert.match(html, /class="pause-art" aria-label="Tạm dừng chuyển động"/);
    assert.match(html, /class="sweep"/);
    assert.match(html, /class="voyage"/);
  }
});
