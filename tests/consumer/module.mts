import list, { type Entry, type Options } from 'ls-all';

const [root]: Entry[] = await list(['project'], { recurse: true, followSymlinks: true });
const path: string = root.files[0].files[0].path;
if (!path.endsWith('guide.txt')) throw new Error('Expected nested result');

const rows = await list(['project'], { recurse: true, flatten: true });
const exec: boolean = rows[2].mode.exec;
if (exec || 'files' in rows[2]) throw new Error('Expected a plain file');
// @ts-expect-error A flattened result cannot stand in for a tree.
const _wrong: Entry[] = rows;

async function dynamic(options: Options) {
  const [entry] = await list(['project'], options);
  // @ts-expect-error The runtime flag could have removed files.
  entry.files;
  return 'files' in entry;
}
if (await dynamic({ flatten: true })) throw new Error('Unexpected child list');
if (!(await dynamic({}))) throw new Error('Missing child list');
