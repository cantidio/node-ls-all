'use strict';

const assert = require('node:assert/strict');
const {
  chmodSync,
  mkdirSync,
  readdirSync,
  statSync,
  symlinkSync,
  writeFileSync,
} = require('node:fs');
const { join, relative, sep } = require('node:path');
const { describe, test } = require('node:test');
const fixture = require('./fixtures');

// Check the public fields without making 1.1.0's link and socket false positives a contract.
function checkMode({ mode, ...entry }) {
  const stats = statSync(entry.path);
  assert.deepEqual(Object.keys(mode).sort(), ['dir', 'exec', 'link', 'socket']);
  assert.equal(mode.dir, stats.isDirectory());
  assert.equal(mode.exec, Boolean(stats.mode & 0o100));
  assert.equal(typeof mode.link, 'boolean');
  assert.equal(typeof mode.socket, 'boolean');
  if (Object.hasOwn(entry, 'files')) entry.files = entry.files.map(checkMode);
  return entry;
}

function regressionTests(list) {
  test('defaults to immediate children, including hidden and unusual names in readdir order', async (t) => {
    const root = fixture(t);
    mkdirSync(join(root, '.hidden'));
    writeFileSync(join(root, '.hidden', 'nested'), '');
    for (const name of ['README', '.env', 'two words', 'test.min.js', '東京']) {
      writeFileSync(join(root, name), '');
    }

    const result = list([root]);
    assert.ok(result instanceof Promise);
    const files = readdirSync(root).map((name) => ({ path: join(root, name), files: [] }));
    assert.deepEqual((await result).map(checkMode), [{ path: root, files }]);
  });

  for (const recurse of [false, true]) {
    for (const flatten of [false, true]) {
      test(`includes roots in input order with recurse=${recurse}, flatten=${flatten}`, async (t) => {
        const root = fixture(t);
        const empty = join(root, 'empty');
        const src = join(root, 'src');
        const dir = join(src, 'lib');
        const child = join(dir, 'index.js');
        const sibling = join(src, 'main.js');
        mkdirSync(empty);
        mkdirSync(dir, { recursive: true });
        writeFileSync(child, '');
        writeFileSync(sibling, '');

        const paths = Object.freeze([src, empty]);
        const options = Object.freeze({ recurse, flatten });
        const result = await list(paths, options);
        const expected = flatten
          ? [src, dir, ...(recurse ? [child] : []), sibling, empty].map((path) => ({ path }))
          : [
              {
                path: src,
                files: [
                  { path: dir, files: recurse ? [{ path: child, files: [] }] : [] },
                  { path: sibling, files: [] },
                ],
              },
              { path: empty, files: [] },
            ];
        assert.deepEqual(result.map(checkMode), expected);
      });
    }
  }

  test('normalizes relative paths, retaining a trailing separator on the root', async (t) => {
    const root = fixture(t, '.');
    const child = join(root, 'a b');
    writeFileSync(child, '');
    const path = `.${sep}${root}${sep}`;
    const result = await list([path], { flatten: true });
    assert.deepEqual(
      result.map((entry) => entry.path),
      [join(path), child]
    );
  });

  test('accepts an empty array and keeps repeated roots independent', async (t) => {
    assert.deepEqual(await list([]), []);
    assert.deepEqual(await list([], { flatten: true }), []);
    const root = fixture(t);
    const [a, b] = await list([root, root]);
    assert.deepEqual(a, b);
    assert.notEqual(a, b);
    assert.notEqual(a.files, b.files);
    assert.notEqual(a.mode, b.mode);
  });

  test('keeps concurrent calls independent across deep and wide subtrees', async (t) => {
    const root = fixture(t);
    const deep = join(root, ...Array(40).fill('d'));
    mkdirSync(deep, { recursive: true });
    for (let i = 0; i < 64; i++) {
      const dir = join(root, `branch-${i}`);
      mkdirSync(dir);
      writeFileSync(join(dir, 'leaf'), '');
    }
    const [flat, [shallow]] = await Promise.all([
      list([root], { recurse: true, flatten: true }),
      list([root]),
    ]);
    assert.equal(flat.length, 1 + 40 + 64 * 2);
    assert.ok(flat.some((entry) => entry.path === deep));
    assert.equal(shallow.files.length, 65);
    assert.ok(shallow.files.every((entry) => entry.files.length === 0));
  });

  test('keeps distinct paths to the same directory, including Windows junctions', async (t) => {
    const root = fixture(t);
    const target = join(root, 'target');
    mkdirSync(target);
    writeFileSync(join(target, 'file'), '');
    for (const name of ['a', 'b']) {
      symlinkSync(target, join(root, name), process.platform === 'win32' ? 'junction' : 'dir');
    }
    const files = await list([root], { recurse: true, flatten: true });
    assert.deepEqual(
      files.filter((entry) => !entry.mode.dir).map((entry) => relative(root, entry.path)),
      ['a', 'b', 'target'].map((name) => join(name, 'file'))
    );
  });

  test('provides github-pages with relative blob paths and owner execute bits', async (t) => {
    const root = fixture(t);
    const script = join(root, 'bin', 'start');
    const page = join(root, 'index.html');
    mkdirSync(join(root, 'bin'));
    writeFileSync(script, '');
    writeFileSync(page, '');
    if (process.platform !== 'win32') {
      chmodSync(script, 0o700);
      chmodSync(page, 0o611); // Group and other execute bits do not set mode.exec.
    }
    const files = await list([root], { recurse: true, flatten: true });
    const blobs = files
      .filter((entry) => !entry.mode.dir)
      .map((entry) => [relative(root, entry.path), entry.mode.exec ? '100755' : '100644']);
    assert.deepEqual(blobs, [
      [join('bin', 'start'), process.platform === 'win32' ? '100644' : '100755'],
      ['index.html', '100644'],
    ]);
  });

  test('rejects missing roots, non-directories and invalid path elements', async (t) => {
    const root = fixture(t);
    const missing = join(root, 'missing');
    const file = join(root, 'file');
    writeFileSync(file, '');
    await assert.rejects(list([root, missing]), { code: 'ENOENT', path: missing });
    await assert.rejects(list([file]), { code: 'ENOTDIR', path: file });
    await assert.rejects(list([null]), TypeError);
    await assert.rejects(list(['bad\0path']), TypeError);
  });

  test('rejects unreadable directories with the native permission error', async (t) => {
    if (process.platform === 'win32' || process.getuid() === 0) {
      return t.skip('Requires POSIX permissions and an unprivileged user');
    }
    const root = fixture(t);
    chmodSync(root, 0);
    try {
      await assert.rejects(list([root]), { code: 'EACCES', path: root });
    } finally {
      chmodSync(root, 0o700);
    }
  });
}

describe('npm 1.1.0', () => regressionTests(require('ls-all-v1')));
describe('working tree', () => regressionTests(require('..')));

test('copies only own options on legacy runtimes without Object.assign', async (t) => {
  const { readFileSync } = require('node:fs');
  const { createRequire } = require('node:module');
  const { createContext, runInContext } = require('node:vm');
  const filename = require.resolve('../build/lib/list');
  const context = createContext({ module: {}, require: createRequire(filename) });
  runInContext('Object.assign = undefined', context);
  runInContext(readFileSync(filename, 'utf8'), context, { filename });

  const root = fixture(t);
  const dir = join(root, 'dir');
  mkdirSync(dir);
  writeFileSync(join(dir, 'child'), '');
  const options = Object.create({ recurse: true });
  options.flatten = true;
  const rows = await context.module.exports([root], options);
  assert.deepEqual(
    Array.from(rows, (row) => row.path),
    [root, dir]
  );
  assert.ok(rows.every((row) => !('files' in row)));
});
