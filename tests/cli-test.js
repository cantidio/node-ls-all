'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { chmodSync, mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { describe, test } = require('node:test');
const pkg = require('../package.json');
const fixture = require('./fixtures');

const command = join(__dirname, '..', pkg.bin['ls-all']);

function invoke(cwd, args, colors = {}, cli = command) {
  const env = { ...process.env };
  for (const name of ['FORCE_COLOR', 'NO_COLOR', 'NODE_DISABLE_COLORS']) delete env[name];
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd,
    env: { ...env, ...colors },
    encoding: 'utf8',
    timeout: 10000,
  });
  assert.ifError(result.error);
  return result;
}

function regressionTests(cli, version) {
  function run(cwd, args, color = false) {
    const result = invoke(cwd, args, { FORCE_COLOR: color ? '1' : '0' }, cli);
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
    const result = invoke(fixture(t), ['missing'], {}, cli);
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
    assert.ok(output.includes('plain'));
    if (cli === command) assert.ok(output.includes('  plain\n'));
    if (process.platform !== 'win32') assert.ok(output.includes('\x1b[31m\x1b[1mrun'));
  });
}

describe('npm 1.1.0 CLI', () =>
  regressionTests(require.resolve('ls-all-v1/build/bin/ls-all.js'), '1.1.0'));
describe('working tree CLI', () => regressionTests(command, pkg.version));

test('does not consume positional directories as values of boolean options', (t) => {
  const cwd = fixture(t);
  mkdirSync(join(cwd, 'src', 'sub'), { recursive: true });
  writeFileSync(join(cwd, 'src', 'sub', 'file'), '');
  mkdirSync(join(cwd, '123'));
  for (const flags of [['-rf'], ['--recurse', '--flatten'], ['-f', '-r']]) {
    const result = invoke(cwd, [...flags, 'src', '123']);
    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(result.stdout, 'src\nsub\nfile\n123\n');
  }
  assert.equal(invoke(cwd, ['-r', 'src']).stdout, 'src\n  sub\n    file\n');
});

test('negative switches override recursion and flattening independently', (t) => {
  const cwd = fixture(t);
  mkdirSync(join(cwd, 'dir'));
  writeFileSync(join(cwd, 'dir', 'file'), '');
  assert.equal(invoke(cwd, ['-rf', '--no-recurse']).stdout, '.\ndir\n');
  assert.equal(invoke(cwd, ['-rf', '--no-flatten']).stdout, '.\n  dir\n    file\n');
});

test('keeps errors off stdout and returns a failure status', (t) => {
  const cwd = fixture(t);
  for (const [arg, code, pattern] of [
    ['missing', 1, /ENOENT/],
    ['--oops', 2, /--oops/],
  ]) {
    const result = invoke(cwd, [arg]);
    assert.equal(result.status, code);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, pattern);
  }
});

test('keeps pipes plain by default and respects color settings', (t) => {
  const cwd = fixture(t);
  const plain = '.\n';
  assert.equal(invoke(cwd, [], { TERM: 'xterm-256color', COLORTERM: 'truecolor' }).stdout, plain);
  assert.equal(invoke(cwd, ['--color'], { NO_COLOR: '1' }).stdout, plain);
  assert.equal(invoke(cwd, ['--no-color'], { FORCE_COLOR: '1' }).stdout, plain);
  assert.equal(invoke(cwd, ['--color'], { NODE_DISABLE_COLORS: '1' }).stdout, plain);
  assert.ok(invoke(cwd, ['--color']).stdout.includes('\x1b[34m'));
});

test('the CLI follows links only when explicitly enabled', (t) => {
  const cwd = fixture(t);
  const dir = fixture(t);
  writeFileSync(join(dir, 'outside'), '');
  require('node:fs').symlinkSync(
    dir,
    join(cwd, 'link'),
    process.platform === 'win32' ? 'junction' : 'dir'
  );
  const result = invoke(cwd, ['-r']);
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '.\n  link\n');
  for (const args of [[], ['--follow-symlinks']]) {
    const output = invoke(cwd, ['--color', ...args]).stdout;
    assert.ok(output.includes('\x1b[36m\x1b[1mlink'));
  }
  assert.equal(invoke(cwd, ['-r', '--follow-symlinks']).stdout, '.\n  link\n    outside\n');
  assert.equal(
    invoke(cwd, ['-r', '--follow-symlinks', '--no-follow-symlinks']).stdout,
    result.stdout
  );
});

test('a closed pipeline is quiet and other output failures are reported', (t) => {
  for (const code of ['EPIPE', 'EIO']) {
    const program = `
      require(process.argv[1]);
      const error = new Error('write failed');
      error.code = '${code}';
      process.stdout.emit('error', error);
    `;
    const result = spawnSync(process.execPath, ['-e', program, command, '--version'], {
      cwd: fixture(t),
      encoding: 'utf8',
    });
    assert.equal(result.status, code === 'EPIPE' ? 0 : 1);
    assert.equal(result.stderr, code === 'EPIPE' ? '' : 'ls-all: write failed\n');
  }
});

test('uses color on an interactive terminal unless TERM is dumb', (t) => {
  for (const term of ['dumb', 'xterm']) {
    const env = { ...process.env, TERM: term };
    for (const key of ['FORCE_COLOR', 'NODE_DISABLE_COLORS', 'NO_COLOR']) delete env[key];
    const result = spawnSync(
      process.execPath,
      ['-e', 'process.stdout.isTTY = true; require(process.argv[1]);', command],
      { cwd: fixture(t), encoding: 'utf8', env }
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.includes('\x1b[34m'), term === 'xterm');
  }
});
