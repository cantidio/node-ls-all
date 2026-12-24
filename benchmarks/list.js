'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { performance } = require('node:perf_hooks');
const original = require('ls-all-v1');
const current = require('..');

function directory(path, count = 0) {
  fs.mkdirSync(path);
  for (let i = 0; i < count; i++) fs.writeFileSync(join(path, `file-${i}.txt`), 'example\n');
  return path;
}

function fixtures(base) {
  const small = directory(join(base, 'small'), 8);
  const many = directory(join(base, 'many'), 4000);
  const deep = directory(join(base, 'deep'));
  let dir = deep;
  for (let i = 0; i < 75; i++) dir = directory(join(dir, 'd'), 1);
  const wide = directory(join(base, 'wide'));
  const roots = Array.from({ length: 100 }, (_, i) => directory(join(wide, String(i)), 8));
  const links = directory(join(base, 'links'));
  for (let i = 0; i < 12; i++) {
    fs.symlinkSync(
      roots[i],
      join(links, `alias-${i}`),
      process.platform === 'win32' ? 'junction' : 'dir'
    );
  }
  const flat = { recurse: true, flatten: true };
  return [
    ['small', [small], {}],
    ['4000 files', [many], {}],
    ['75 levels', [deep], { recurse: true }],
    ['100 x 8', [wide], { recurse: true }],
    ['100 x 8 flat', [wide], flat],
    ['16 roots', roots.slice(0, 16), flat],
    ['12 links', [links], { ...flat, followSymlinks: true }],
  ];
}

// Count public fs calls in a separate run so instrumentation does not affect timings.
async function operations(list, roots, options) {
  const saved = {};
  let pending = 0;
  const counts = { reads: 0, metadata: 0, sync: 0, peak: 0 };
  try {
    for (const key of ['readdir', 'stat', 'lstat', 'statSync', 'lstatSync', 'readdirSync']) {
      saved[key] = fs[key];
      fs[key] = (...args) => {
        if (key.startsWith('readdir')) counts.reads++;
        else counts.metadata++;
        if (key.endsWith('Sync')) {
          counts.sync++;
          return saved[key](...args);
        }
        counts.peak = Math.max(counts.peak, ++pending);
        const done = args.pop();
        return saved[key](...args, (...result) => {
          pending--;
          done(...result);
        });
      };
    }
    const entries = await list(roots, options);
    return { entries, counts };
  } finally {
    Object.assign(fs, saved);
  }
}

function paths(entries) {
  return entries.map((entry) => [entry.path, entry.files && paths(entry.files)]);
}

async function sample(list, roots, options) {
  global.gc();
  const heap = process.memoryUsage().heapUsed;
  const start = performance.now();
  let previous = start;
  let gap = 0;
  function tick() {
    const now = performance.now();
    gap = Math.max(gap, now - previous);
    previous = now;
    immediate = setImmediate(tick);
  }
  let immediate = setImmediate(tick);
  try {
    const output = await list(roots, options);
    const end = performance.now();
    assert.ok(output.length);
    return {
      ms: end - start,
      gap: Math.max(gap, end - previous),
      heap: (process.memoryUsage().heapUsed - heap) / 1048576,
    };
  } finally {
    clearImmediate(immediate);
  }
}

function median(samples, key) {
  const values = samples.map((sample) => sample[key]).sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)].toFixed(2);
}

async function compare(base) {
  const check = process.argv.includes('--check');
  const results = [];
  for (const [name, roots, options] of fixtures(base)) {
    const before = await operations(original, roots, options);
    const after = await operations(current, roots, options);
    assert.deepEqual(paths(after.entries), paths(before.entries));
    assert.equal(after.counts.sync, 0);
    assert.equal(after.counts.reads, before.counts.reads);
    assert.ok(after.counts.peak > 0 && after.counts.peak <= 16);
    if (name === '100 x 8') assert.equal(after.counts.metadata, 901);
    const old = [];
    const updated = [];
    if (!check) {
      // The counted runs warm the filesystem. Alternate the first implementation.
      for (let i = 0; i < 9; i++) {
        if (i % 2 === 0) old.push(await sample(original, roots, options));
        updated.push(await sample(current, roots, options));
        if (i % 2) old.push(await sample(original, roots, options));
      }
    }
    for (const [version, run, times] of [
      ['1.1.0', before, old],
      ['local', after, updated],
    ]) {
      const row = { name, version, ...run.counts };
      for (const key of ['ms', 'gap', 'heap']) if (!check) row[key] = median(times, key);
      results.push(row);
    }
  }
  console.table(results);
}

const base = fs.mkdtempSync(join(tmpdir(), 'ls-all-bench-'));
console.log(process.version, process.platform, process.arch);
compare(base).finally(() => fs.rmSync(base, { recursive: true, force: true }));
