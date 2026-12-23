'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { lstatSync, mkdirSync, symlinkSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:net');
const { join } = require('node:path');
const { test } = require('node:test');
const list = require('..');
const FileMode = require('../src/mode');
const fixture = require('./fixtures');

test('preserves the published FileMode constructor contract', () => {
  assert.throws(() => FileMode(0), TypeError);
});

test('detects a link from its own metadata', (t) => {
  const root = fixture(t);
  const target = join(root, 'dir');
  const link = join(root, 'link');
  mkdirSync(target);
  symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  const stats = lstatSync(link);
  assert.ok(stats.isSymbolicLink());
  const mode = new FileMode(stats.mode);
  assert.equal(mode.link, true);
  assert.equal(mode.dir, false);
});

test('detects a Unix domain socket', async (t) => {
  if (process.platform === 'win32') return t.skip('Windows named pipes have no socket file');
  const root = fixture(t);
  const socket = join(root, 's');
  const server = createServer().listen(socket);
  try {
    await once(server, 'listening');
    const stats = lstatSync(socket);
    assert.ok(stats.isSocket());
    assert.equal(new FileMode(stats.mode).socket, true);
    const [, entry] = await list([root], {
      recurse: true,
      flatten: true,
    });
    assert.deepEqual(
      { ...entry.mode },
      { exec: Boolean(stats.mode & 0o100), dir: false, link: false, socket: true }
    );
  } finally {
    server.close();
  }
});

test('distinguishes regular files, directories and other native file types', async (t) => {
  const root = fixture(t);
  writeFileSync(join(root, 'plain'), '');
  const [directory, file] = await list([root], { flatten: true });
  for (const entry of [directory, file]) {
    assert.deepEqual(
      { ...entry.mode },
      {
        exec: Boolean(lstatSync(entry.path).mode & 0o100),
        dir: entry === directory,
        link: false,
        socket: false,
      }
    );
  }
  // Legacy callers can still pass a numeric st_mode to build/lib/mode.
  for (const bits of [0o100644, 0o010644, 0o020600, 0o060600]) {
    assert.deepEqual(
      { ...new FileMode(bits) },
      { exec: false, dir: false, link: false, socket: false }
    );
  }
});

test('a FIFO is a non-directory leaf', async (t) => {
  if (process.platform === 'win32') return t.skip('Requires a POSIX named pipe');
  const { execFileSync } = require('node:child_process');
  const root = fixture(t);
  execFileSync('mkfifo', [join(root, 'pipe')]);
  const [, pipe] = await list([root], { recurse: true, flatten: true });
  assert.deepEqual({ ...pipe.mode }, { exec: false, dir: false, link: false, socket: false });
});
