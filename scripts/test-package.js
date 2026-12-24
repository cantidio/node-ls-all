'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const { join, normalize, resolve } = require('node:path');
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
  return run(npm, 'run', '--silent', 'list', '--', '--no-color', ...args);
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
    'package.json',
    'src/cli.js',
    'src/display.js',
    'src/ls-all.d.ts',
    'src/ls-all.js',
    'src/mode.js',
  ]);
  console.log(pack.filename, pack.size, 'bytes', files);
  if (process.platform !== 'win32') {
    const bin = pack.files.find((file) => file.path === 'src/cli.js');
    assert.ok(bin.mode & 0o111, bin.path);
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
  const readme = readFileSync(join(installed, 'README.md'), 'utf8').replaceAll('\r\n', '\n');
  const examples = [...readme.matchAll(/^```(js|mjs|ts)\n([\s\S]*?)^```$/gm)];
  assert.deepEqual(
    examples.map((match) => match[1]),
    ['js', 'mjs', 'ts']
  );
  for (const [, language, source] of examples) {
    const extension = { js: 'cjs', mjs: 'mjs', ts: 'mts' }[language];
    writeFileSync(join(cwd, `readme-${language}.${extension}`), source);
  }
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
      'readme-ts.mts',
    ],
    { cwd, stdio: 'inherit' }
  );
  run('commonjs.cjs');
  run('module.mjs');
  const outputs = [...readme.matchAll(/^```json\n([\s\S]*?)^```$/gm)].map((match) =>
    JSON.parse(match[1], (_, value) => {
      // The README shows POSIX separators and directory permissions.
      if (process.platform === 'win32' && value?.path) {
        value.path = normalize(value.path);
        value.mode.exec = Boolean(statSync(join(cwd, value.path)).mode & 0o100);
      }
      return value;
    })
  );
  assert.deepEqual(outputs, [JSON.parse(run('readme-js.cjs')), JSON.parse(run('readme-mjs.mjs'))]);
  assert.deepEqual(JSON.parse(run('readme-ts.mjs')), [join('project', 'docs', 'guide.txt')]);

  const commands = [...readme.matchAll(/^ls-all(.*)$/gm)].map((match) => match[1].trim());
  const results = commands.map((args) => cli(...(args ? args.split(' ') : [])));
  const flat = 'project\ndocs\nguide.txt\n';
  assert.equal(results.length, 7);
  assert.equal(results[0], ['.', ...readdirSync(cwd).map((name) => `  ${name}`), ''].join('\n'));
  assert.equal(results[1], 'project\n  docs\nempty\n');
  assert.equal(results[2], 'project\n  docs\n    guide.txt\n');
  assert.equal(results[3], flat);
  assert.equal(results[4], flat);
  assert.match(results[5], /--follow-symlinks/);
  assert.equal(results[6].trim(), pkg.version);

  symlinkSync(
    join(cwd, 'project/docs'),
    join(cwd, 'project/alias'),
    process.platform === 'win32' ? 'junction' : 'dir'
  );
  assert.equal(cli('-r', 'project/alias'), 'alias\n');
  assert.equal(cli('-r', '--follow-symlinks', 'project/alias'), 'alias\n  guide.txt\n');
  assert.deepEqual(JSON.parse(run('readme-ts.mjs')), [join('project', 'docs', 'guide.txt')]);
  console.log('Packed CommonJS, ESM, TypeScript, CLI and README examples passed.');
} finally {
  rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
}
