import list = require('ls-all');

const roots = ['project'] as const;
const tree: Promise<list.Entry[]> = list(roots);
const nested: Promise<list.Entry[]> = list(roots, { recurse: true, flatten: false });
const flat: Promise<list.FlatEntry[]> = list(roots, { flatten: true, followSymlinks: false });

async function verify() {
  const [root] = await tree;
  if (root.files[0].files.length !== 0) throw new Error('Expected shallow output');
  const [dir] = await nested;
  const mode: list.FileMode = dir.files[0].mode;
  if (!mode.dir || mode.link || mode.socket) throw new Error('Incorrect directory mode');
  const rows = await flat;
  if (rows.length !== 2) throw new Error('Incorrect flat output');
  // @ts-expect-error Flattened entries omit files.
  rows[0].files;
}

// @ts-expect-error A single string is not an array of directories.
const _badPaths = () => list('project');
// @ts-expect-error The public options take booleans.
const _badFollow = () => list(roots, { followSymlinks: 'false' });
verify();
