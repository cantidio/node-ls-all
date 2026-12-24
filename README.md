# ls-all

[![npm version](https://img.shields.io/npm/v/ls-all)](https://www.npmjs.com/package/ls-all)
[![Monthly npm downloads](https://img.shields.io/npm/dm/ls-all)](https://api.npmjs.org/downloads/point/last-month/ls-all)

List files and directories as a nested tree or a flat array. Pass one or
more roots and get a Promise for the entries, including the roots themselves.

Use Node’s [`fs.readdir`](https://nodejs.org/api/fs.html#fspromisesreaddirpath-options)
when you only need names or directory entries. Use `ls-all` when you want
the hierarchy, paths and file modes together, or the same traversal in a CLI.

## Install

```sh
npm install ls-all
```

## Migrating from 1.x

Version 2 lists symbolic links and Windows junctions without following them.
If you rely on 1.x traversal and trust the targets, set `followSymlinks: true`
or pass `--follow-symlinks`. This can include files outside the requested roots.

The `build/` directory is gone. Import the listing function with
`require('ls-all')` or `import list from 'ls-all'` in place of an
`ls-all/build/...` path. Run the installed `ls-all` command in scripts.

## Quick start with CommonJS

Suppose `project` contains `docs/guide.txt`. The examples use a regular
file and searchable directories on POSIX.

```js
const list = require('ls-all');

list(['./project'], { recurse: true }).then(entries => {
  console.log(JSON.stringify(entries));
});
```

Each entry has a `files` array, including leaves. Here is the result with
whitespace added.

```json
[
  {
    "path": "project",
    "mode": { "exec": true, "dir": true, "link": false, "socket": false },
    "files": [
      {
        "path": "project/docs",
        "mode": { "exec": true, "dir": true, "link": false, "socket": false },
        "files": [
          {
            "path": "project/docs/guide.txt",
            "mode": { "exec": false, "dir": false, "link": false, "socket": false },
            "files": []
          }
        ]
      }
    ]
  }
]
```

## ES modules

```mjs
import list from 'ls-all';

const rows = await list(['project'], { recurse: true, flatten: true });
console.log(JSON.stringify(rows));
```

Flat entries omit `files` and retain their paths.

```json
[
  { "path": "project", "mode": { "exec": true, "dir": true, "link": false, "socket": false } },
  { "path": "project/docs", "mode": { "exec": true, "dir": true, "link": false, "socket": false } },
  { "path": "project/docs/guide.txt", "mode": { "exec": false, "dir": false, "link": false, "socket": false } }
]
```

## TypeScript

```ts
import list from 'ls-all';

const rows = await list(['project'], { recurse: true, flatten: true });
const files: string[] = rows
  .filter(row => !row.mode.dir && !row.mode.link)
  .map(row => row.path);
console.log(JSON.stringify(files));
```

Use `import list = require('ls-all')` in TypeScript CommonJS modules.
The declarations expose `list.Options`, `list.FileMode`, `list.Entry` and
`list.FlatEntry`. Literal options infer the result shape. For a dynamic
`flatten` flag, check `'files' in entry` before accessing children.

## API

### `list(paths, options?)`

Pass an array of directory path strings. The Promise resolves to an array
in input order. An empty input resolves to `[]`. Repeated roots produce
independent entries. Hidden names are included.

| Option | Default | Behavior |
| --- | --- | --- |
| `recurse` | `false` | Visit subdirectories. Otherwise list each root and its immediate children. |
| `flatten` | `false` | Return entries in depth-first preorder, with each root first. This flag alone does not enable recursion. |
| `followSymlinks` | `false` | Read link targets and allow traversal through directory links and Windows junctions. |

Paths use Node’s native separators. Relative paths stay relative, a
leading `./` is normalized away and absolute paths stay absolute. Siblings
keep the order returned by the filesystem. Sorting and case sensitivity
depend on the platform.

### File modes

| Field | Meaning |
| --- | --- |
| `exec` | Owner execute bit (`0o100`), which means search permission on a directory. Group and other bits do not count. |
| `dir` | The entry or its followed target is a directory. |
| `link` | The entry itself is a symbolic link or junction, even when followed. |
| `socket` | The entry or its followed target is a socket. |

On Windows, `exec` reflects the bits Node reports. It cannot tell you
whether a program will run. Other types, including named pipes, keep the
same four fields.

### Links and errors

By default, links are leaves with `mode.link` set to `true` and `mode.dir`
set to `false`. They have their own permissions and no children. This also
applies to dangling links and links passed directly as roots.

**Opening a returned path can still follow a link.** To avoid link targets
when reading or copying files, leave traversal disabled and skip entries
with `mode.link`. Use trusted root paths. The OS can resolve links in
intermediate path components, and files can change during a scan.

With `followSymlinks: true`, each link keeps its own path and uses the
target’s permissions and type. Recursive listings can leave the supplied
roots. A recursive link to an ancestor rejects with `ELOOP`. A dangling
target normally rejects with `ENOENT`.

Use `try`/`catch` around `await list(...)` or handle the returned Promise
with `.catch()`. A missing path, a file used as a directory, insufficient
permissions or a disappearing entry rejects the whole listing. Filesystem
errors retain their native `code` and `path` where available. Invalid paths
or a non-boolean `followSymlinks` reject with a type error.

## CLI

Install globally with `npm install --global ls-all`. The examples assume
a second directory named `empty`.

```sh
ls-all
ls-all ./project ./empty
ls-all -r ./project
ls-all --recurse --flatten ./project
ls-all -rf --follow-symlinks ./project
ls-all --help
ls-all --version
```

| Option | Behavior |
| --- | --- |
| `-r`, `--recurse` | Descend into directories. |
| `--no-recurse` | List only roots and their immediate children. |
| `-f`, `--flatten` | Remove indentation. |
| `--no-flatten` | Restore indentation. |
| `--follow-symlinks` | Follow links, including targets outside the listed directories. |
| `--no-follow-symlinks` | Print links without following them (default). |
| `--color`, `--no-color` | Request or disable terminal colors. |
| `--help`, `--version` | Print usage or the installed version. |
| `--` | Treat the remaining arguments as paths, including names starting with a dash. |

With no paths the CLI lists `.`. It prints basenames, including each root,
with two spaces per level. Flattening preserves duplicate basenames. Use
the API when you need to distinguish files by path.

Output goes to stdout. Errors go to stderr. Exit codes are 0 for success,
1 for filesystem or output failure and 2 for unknown options. Redirected
output is plain unless colors are requested.

With colors enabled, links appear cyan even when followed. Directories
appear blue and executable files red. A nonempty `NO_COLOR` or
`NODE_DISABLE_COLORS` disables styling even with `--color`. Explicit color
flags take precedence over `FORCE_COLOR`.

## Development

Use a current Node.js LTS release. CI targets Node 22, 24 and 26 on Linux
and Node 26 on macOS and Windows. The package has no declared runtime minimum.

```sh
npm ci
npm run lint
npm test
npm run coverage
npm run test:package
npm run test:performance
```

Edit `src/ls-all.js` and its adjacent declarations directly. The CLI is
`src/cli.js`. No compilation is required. The package test installs a local
tarball and runs JavaScript, TypeScript, CLI and README examples.

Traversal limits each call to 16 outstanding filesystem operations. It
collects the tree in memory before flattening with
[tree-flatten](https://github.com/cantidio/node-tree-flatten). The performance
check verifies order and operation counts against npm 1.1.0. In local
4,000-file tests, asynchronous traversal reduced event-loop pauses but
used more heap. Total scan time varied and was sometimes slower than 1.1.0.
Run `npm run benchmark` for local medians across seven filesystem fixtures.

## License

[MIT](https://github.com/cantidio/node-ls-all/blob/master/LICENSE) © 2016 Cantidio Fontes
