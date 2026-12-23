'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chmodSync, lstatSync, mkdirSync, rmdirSync, symlinkSync, writeFileSync } = fs;
const { join, sep } = require('node:path');
const { test } = require('node:test');
const list = require('..');
const fixture = require('./fixtures');

const directoryLink = process.platform === 'win32' ? 'junction' : 'dir';

function externalLink(t) {
  const root = fixture(t);
  const external = fixture(t);
  const alias = join(root, 'alias');
  writeFileSync(join(external, 'file'), '');
  symlinkSync(external, alias, directoryLink);
  return { root, alias, paths: [alias, alias + sep, `${alias}${sep}.`] };
}

test('recursive listings never read link targets by default, including explicit link roots', async (t) => {
  const { root, paths } = externalLink(t);
  const stat = t.mock.method(fs, 'stat');
  const readdir = t.mock.method(fs, 'readdir');
  const [tree] = await list([root], { recurse: true });
  const [leaf] = tree.files;
  assert.equal(leaf.mode.link, true);
  assert.equal(leaf.mode.dir, false);
  assert.deepEqual(leaf.files, []);
  for (const path of paths) {
    const [entry] = await list([path]);
    assert.deepEqual(entry, { ...leaf, path: join(path) });
  }
  assert.equal(stat.mock.callCount(), 0);
  assert.deepEqual(
    readdir.mock.calls.map((call) => call.arguments[0]),
    [root]
  );
});

test('only an explicit true follows external links, retaining each alias path', async (t) => {
  const { root, alias, paths } = externalLink(t);
  const [tree] = await list([root], { recurse: true, followSymlinks: true });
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

  for (const path of paths) {
    const [followed] = await list([path], { followSymlinks: true });
    assert.equal(followed.mode.link, true);
    assert.equal(followed.files.length, 1);
  }
  for (const options of [{ followSymlinks: false }, Object.create({ followSymlinks: true })]) {
    const [entry] = await list([alias], options);
    assert.equal(entry.mode.dir, false);
    assert.deepEqual(entry.files, []);
  }
});

test('file links use their own permissions unless following is enabled', async (t) => {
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
    const [, leaf] = await list([root], { flatten: true });
    assert.deepEqual(
      { ...leaf.mode },
      {
        exec: Boolean(lstatSync(leaf.path).mode & 0o100),
        dir: false,
        link: true,
        socket: false,
      }
    );
    const [, link, file] = await list([root], { flatten: true, followSymlinks: true });
    assert.deepEqual({ ...link.mode }, { ...file.mode, link: true });
    assert.equal(file.mode.link, false);
  }
});

test('lists dangling links by default and rejects missing targets when following', async (t) => {
  const root = fixture(t);
  const alias = join(root, 'missing');
  const target = join(root, 'target');
  mkdirSync(target);
  symlinkSync(target, alias, directoryLink);
  rmdirSync(target);
  await assert.rejects(list([root], { followSymlinks: true }), { code: 'ENOENT', path: alias });
  const rows = await list([root], { flatten: true });
  assert.equal(rows.length, 2);
  assert.equal(rows[1].mode.link, true);
});

test('only rejects a directory link to an ancestor when following it', async (t) => {
  const root = fixture(t);
  const child = join(root, 'child');
  const back = join(child, 'back');
  mkdirSync(child);
  symlinkSync(root, back, directoryLink);
  await assert.rejects(list([root], { recurse: true, followSymlinks: true }), {
    code: 'ELOOP',
    path: back,
  });
  const rows = await list([root], { recurse: true, flatten: true });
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
  await assert.rejects(list([root], { followSymlinks: true }), { code: 'ELOOP', path: link });
  const [tree] = await list([root], { recurse: true });
  assert.equal(tree.files[0].mode.link, true);
});
