import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import list from 'ls-all';

const require = createRequire(import.meta.url);
assert.equal(list, require('ls-all'));
for (const name of ['lib', 'lib/list', 'lib/index.js']) {
  assert.equal(list, require(`ls-all/build/${name}`));
}
assert.equal(typeof require('ls-all/build/lib/display'), 'function');
const Mode = require('ls-all/build/lib/mode');
assert.equal(new Mode(0o100755).exec, true);
const roots = await list(['./project', 'empty']);
assert.deepEqual(
  roots.map((root) => root.path),
  ['project', 'empty']
);
assert.deepEqual(
  roots[0].files.map((entry) => entry.path),
  [join('project', 'docs')]
);
const rows = await list(['project'], { recurse: true, flatten: true });
assert.equal(rows.length, 3);
assert.ok(rows.every((row) => !('files' in row)));
assert.deepEqual(
  rows.filter((row) => !row.mode.dir).map((row) => [relative('project', row.path), row.mode.exec]),
  [[join('docs', 'guide.txt'), false]]
);
