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
