'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { lstatSync, mkdirSync, symlinkSync } = require('node:fs');
const { createServer } = require('node:net');
const { join } = require('node:path');
const { test } = require('node:test');
const FileMode = require('../build/lib/mode');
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
  const socket = join(fixture(t), 's');
  const server = createServer().listen(socket);
  try {
    await once(server, 'listening');
    const stats = lstatSync(socket);
    assert.ok(stats.isSocket());
    assert.equal(new FileMode(stats.mode).socket, true);
  } finally {
    server.close();
  }
});
