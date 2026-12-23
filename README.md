# LS-ALL

[![npm version](https://img.shields.io/npm/v/ls-all)](https://www.npmjs.com/package/ls-all)
[![Monthly npm downloads](https://img.shields.io/npm/dm/ls-all)](https://api.npmjs.org/downloads/point/last-month/ls-all)

A simplistic deep file listing module for node (ls -Rla)

## Install
```
  npm install --save ls-all
```
## Usage
### CLI
```
  ls-all --help
```
```
  Usage
    $ ls-all [options] ...folders

    Options
    -f, --flatten
    -r, --recurse

  Examples
    $ ls-all ./folder-1 ./folder-2
      folder-1:
        file-1
        file-2
```
List all files in a dir. Recursive optional. Flatten optional.

### API
#### list(paths, [options])
Returns a promise with an array of files.

##### options
Type: object
* recurse: true|false
* flatten: true|false

### Examples
```js
const list = require('ls-all');
list([
  './src',
  './tests'
], { recurse: true }).then((files)=>{
  console.log('files');
  console.log(JSON.stringify(files,null,2));
});
```
Logs the file tree of the given paths.

## Development

Use a current Node.js LTS release for development. The package has no
declared minimum Node.js version.

```sh
npm ci
npm run lint
npm test
npm run coverage
```

Edit the CommonJS files in `build/` directly. This preserves the paths
published in 1.1.0 without a compilation step. The tests exercise the
local library and CLI alongside the published version using temporary
directories. Run `npm run format` to apply Biome formatting.

## License
MIT
