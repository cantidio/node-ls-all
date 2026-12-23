'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const list = require('..');
const fixture = require('./fixtures');

test('invalid arguments reject through the Promise', async () => {
  for (const input of [
    undefined,
    null,
    {},
    'src',
    [123],
    [Buffer.from('.')],
    [new URL('file:///')],
  ]) {
    await assert.rejects(list(input), TypeError);
  }
  await assert.rejects(list(['.'], { followSymlinks: 'false' }), TypeError);
  await assert.rejects(list(['']), { code: 'ENOENT' });
});

test('a disappearing file or directory rejects with the original path', async (t) => {
  const root = fixture(t);
  const entry = join(root, 'entry');
  const original = fs.readdir;
  t.mock.method(fs, 'readdir', (dir, done) =>
    original(dir, (error, names) => {
      if (dir === root) fs.rmSync(entry, { recursive: true });
      done(error, names);
    })
  );
  fs.writeFileSync(entry, '');
  await assert.rejects(list([root]), { code: 'ENOENT', path: entry });
  fs.mkdirSync(entry);
  await assert.rejects(list([root], { recurse: true }), { code: 'ENOENT', path: entry });
});

test('propagates resource errors without starting the remaining work', async (t) => {
  const error = Object.assign(new Error('too many open files'), { code: 'EMFILE' });
  const calls = t.mock.method(fs, 'lstat', (_, done) => setImmediate(done, error));
  await assert.rejects(list(Array(200).fill('.')), (reason) => reason === error);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(calls.mock.callCount() < 200);
});

test('rejects when a directory vanishes after its metadata was read', async (t) => {
  const root = fixture(t);
  const child = join(root, 'child');
  fs.mkdirSync(child);
  const readdir = fs.readdir;
  t.mock.method(fs, 'readdir', (dir, done) => {
    if (dir === child) fs.rmdirSync(dir);
    readdir(dir, done);
  });
  await assert.rejects(list([root], { recurse: true }), { code: 'ENOENT', path: child });
});
