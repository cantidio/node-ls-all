'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { chmodSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { describe, test } = require('node:test');
const pkg = require('../package.json');
const fixture = require('./fixtures');

function regressionTests(cli, version) {
  function invoke(cwd, args, color) {
    const env = { ...process.env, FORCE_COLOR: color ? '1' : '0' };
    delete env.NO_COLOR;
    delete env.NODE_DISABLE_COLORS;
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd,
      env,
      encoding: 'utf8',
      timeout: 10000,
    });
    assert.ifError(result.error);
    return result;
  }

  function run(cwd, args, color = false) {
    const result = invoke(cwd, args, color);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    return result.stdout;
  }

  test('defaults to the current directory and supports both spellings of each flag', (t) => {
    const cwd = fixture(t);
    mkdirSync(join(cwd, 'folder'));
    writeFileSync(join(cwd, 'folder', 'child'), '');

    assert.equal(run(cwd, []), '.\n  folder\n');
    for (const flag of ['-r', '--recurse']) {
      assert.equal(run(cwd, [flag]), '.\n  folder\n    child\n');
    }
    for (const flag of ['-f', '--flatten']) {
      assert.equal(run(cwd, [flag]), '.\nfolder\n');
    }
    for (const flags of [['-r', '-f'], ['-rf'], ['--recurse', '--flatten']]) {
      assert.equal(run(cwd, flags), '.\nfolder\nchild\n');
    }
  });

  test('prints basenames for multiple roots, even when flattened names collide', (t) => {
    const cwd = fixture(t);
    for (const name of ['first', 'second root']) {
      mkdirSync(join(cwd, name));
      writeFileSync(join(cwd, name, 'same'), '');
    }
    const roots = [join(cwd, 'second root'), './first'];
    assert.equal(run(cwd, roots), 'second root\n  same\nfirst\n  same\n');
    assert.equal(run(cwd, [...roots, '-f']), 'second root\nsame\nfirst\nsame\n');
  });

  test('accepts a dash-prefixed directory after --', (t) => {
    const cwd = fixture(t);
    mkdirSync(join(cwd, '-r'));
    assert.equal(run(cwd, ['--', '-r']), '-r\n');
  });

  test('prints usage and version to stdout', (t) => {
    const cwd = fixture(t);
    const help = run(cwd, ['--help']);
    assert.match(help, /Usage/);
    assert.match(help, /-f, --flatten/);
    assert.match(help, /-r, --recurse/);
    assert.equal(run(cwd, ['--version']), `${version}\n`);
  });

  test('reports the failed path and filesystem error code', (t) => {
    const result = invoke(fixture(t), ['missing']);
    // 1.1.0 incorrectly reports failures on stdout with status 0.
    const message = result.stdout + result.stderr;
    assert.match(message, /ENOENT/);
    assert.match(message, /missing/);
  });

  test('distinguishes directories, plain files and POSIX executables in color', (t) => {
    const cwd = fixture(t);
    writeFileSync(join(cwd, 'plain'), '');
    if (process.platform !== 'win32') {
      const script = join(cwd, 'run');
      writeFileSync(script, '');
      chmodSync(script, 0o700);
    }
    const output = run(cwd, [], true);
    assert.ok(output.includes('\x1b[34m\x1b[1m.'));
    assert.ok(output.includes('\x1b[30mplain'));
    if (process.platform !== 'win32') assert.ok(output.includes('\x1b[31m\x1b[1mrun'));
  });
}

describe('npm 1.1.0 CLI', () =>
  regressionTests(require.resolve('ls-all-v1/build/bin/ls-all.js'), '1.1.0'));
describe('working tree CLI', () =>
  regressionTests(join(__dirname, '..', pkg.bin['ls-all']), pkg.version));
