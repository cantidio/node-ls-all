'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const pkg = require('../package.json');

const npm = process.env.npm_execpath;
if (!npm) {
  console.error('Run this check with "npm run test:package".');
  process.exit(1);
}

const cwd = mkdtempSync(join(tmpdir(), 'ls-all-package-'));

function run(...args) {
  return execFileSync(process.execPath, args, { cwd, encoding: 'utf8' });
}

function cli(...args) {
  // npm resolves the actual installed executable, including the .cmd shim on Windows.
  return run(npm, 'run', '--silent', 'list', '--', ...args);
}

try {
  const [pack] = JSON.parse(
    execFileSync(process.execPath, [
      npm,
      'pack',
      '--json',
      '--ignore-scripts',
      '--pack-destination',
      cwd,
    ])
  );
  const files = pack.files.map((file) => file.path).sort();
  assert.deepEqual(files, [
    'LICENSE',
    'README.md',
    'build/bin/ls-all.js',
    'build/lib/display.js',
    'build/lib/index.js',
    'build/lib/list.js',
    'build/lib/mode.js',
    'package.json',
    'src/cli.js',
    'src/display.js',
    'src/ls-all.d.ts',
    'src/ls-all.js',
    'src/mode.js',
  ]);
  console.log(pack.filename, pack.size, 'bytes', files);
  if (process.platform !== 'win32') {
    for (const file of pack.files.filter(
      (file) => file.path === 'src/cli.js' || file.path === 'build/bin/ls-all.js'
    )) {
      assert.ok(file.mode & 0o111, file.path);
    }
  }

  writeFileSync(
    join(cwd, 'package.json'),
    JSON.stringify({ private: true, scripts: { list: 'ls-all' } })
  );
  run(
    npm,
    'install',
    '--ignore-scripts',
    '--prefer-offline',
    '--no-audit',
    '--no-fund',
    `./${pack.filename}`
  );
  const installed = join(cwd, 'node_modules/ls-all');
  assert.deepEqual(require(join(installed, 'package.json')).dependencies, {
    'tree-flatten': pkg.dependencies['tree-flatten'],
  });
  assert.match(
    readFileSync(join(installed, pkg.bin['ls-all']), 'utf8'),
    /^#!\/usr\/bin\/env node\n/
  );

  mkdirSync(join(cwd, 'project/docs'), { recursive: true });
  mkdirSync(join(cwd, 'empty'));
  writeFileSync(join(cwd, 'project/docs/guide.txt'), 'example');
  cpSync('tests/consumer', cwd, { recursive: true });
  run('javascript.mjs');
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/typescript/bin/tsc'),
      '--strict',
      '--module',
      'nodenext',
      '--target',
      'es2022',
      'commonjs.cts',
      'module.mts',
    ],
    { cwd, stdio: 'inherit' }
  );
  run('commonjs.cjs');
  run('module.mjs');
  assert.equal(cli('--version').trim(), pkg.version);
  assert.match(cli('--help'), /--no-follow-symlinks/);
  assert.equal(cli('--no-color', '-r', './project'), 'project\n  docs\n    guide.txt\n');
  assert.equal(cli('--no-color', '-rf', 'project', 'empty'), 'project\ndocs\nguide.txt\nempty\n');
  assert.equal(run(join(installed, 'build/bin/ls-all.js'), '--version').trim(), pkg.version);
  console.log('Packed CommonJS, ESM, TypeScript and CLI consumers passed.');
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
