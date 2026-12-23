'use strict';

const assert = require('node:assert/strict');
const { chmodSync, mkdirSync, symlinkSync, writeFileSync } = require('node:fs');
const { join, sep } = require('node:path');
const { test } = require('node:test');
const list = require('..');
const fixture = require('./fixtures');

const directoryLink = process.platform === 'win32' ? 'junction' : 'dir';

test('follows external directory links by default and can list the link alone', async (t) => {
  const root = fixture(t);
  const external = fixture(t);
  const alias = join(root, 'alias');
  writeFileSync(join(external, 'file'), '');
  symlinkSync(external, alias, directoryLink);

  const [tree] = await list([root], { recurse: true });
  const [link] = tree.files;
  assert.equal(link.mode.link, true);
  assert.equal(link.mode.dir, true);
  assert.equal(link.mode.socket, false);
  assert.deepEqual(
    link.files.map((file) => file.path),
    [join(alias, 'file')]
  );

  const [shallow] = await list([root], { followSymlinks: true });
  assert.equal(shallow.files[0].mode.dir, true);
  assert.deepEqual(shallow.files[0].files, []);

  const options = { recurse: true, followSymlinks: false };
  const [safe] = await list([root], options);
  const [leaf] = safe.files;
  assert.equal(leaf.mode.link, true);
  assert.equal(leaf.mode.dir, false);
  assert.deepEqual(leaf.files, []);
  for (const path of [alias, alias + sep]) {
    const [entry] = await list([path], options);
    assert.equal(entry.path, path);
    assert.equal(entry.mode.link, true);
    assert.deepEqual(entry.files, []);
    const [followed] = await list([path]);
    assert.equal(followed.mode.link, true);
    assert.equal(followed.files.length, 1);
  }
});

test('uses target permissions for file links and identifies the link itself', async (t) => {
  const root = fixture(t);
  const target = join(root, 'target');
  writeFileSync(target, '');
  try {
    symlinkSync('target', join(root, 'alias'), 'file');
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') {
      return t.skip('File symlinks require Windows Developer Mode or privileges');
    }
    throw error;
  }
  for (const bits of [0o600, 0o700]) {
    if (process.platform !== 'win32') chmodSync(target, bits);
    const [, link, file] = await list([root], { flatten: true });
    assert.deepEqual({ ...link.mode }, { ...file.mode, link: true });
    assert.equal(file.mode.link, false);
  }
});

test('rejects dangling targets unless following is disabled', async (t) => {
  const root = fixture(t);
  const alias = join(root, 'missing');
  const target = join(root, 'target');
  mkdirSync(target);
  symlinkSync(target, alias, directoryLink);
  require('node:fs').rmdirSync(target);
  await assert.rejects(list([root]), { code: 'ENOENT', path: alias });
  const rows = await list([root], { followSymlinks: false, flatten: true });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].mode.link, true);
});

test('rejects a link to an ancestor without suppressing independent aliases', async (t) => {
  const root = fixture(t);
  const child = join(root, 'child');
  const back = join(child, 'back');
  mkdirSync(child);
  symlinkSync(root, back, directoryLink);
  await assert.rejects(list([root], { recurse: true }), { code: 'ELOOP', path: back });
  const rows = await list([root], { recurse: true, followSymlinks: false, flatten: true });
  assert.deepEqual(
    rows.map((entry) => entry.path),
    [root, child, back]
  );
});

test('propagates a native self-link loop and can list it without following', async (t) => {
  if (process.platform === 'win32')
    return t.skip('Windows junction cycles are tested with the parent link');
  const root = fixture(t);
  const link = join(root, 'self');
  symlinkSync('self', link);
  await assert.rejects(list([root]), { code: 'ELOOP', path: link });
  const [tree] = await list([root], { recurse: true, followSymlinks: false });
  assert.equal(tree.files[0].mode.link, true);
});
