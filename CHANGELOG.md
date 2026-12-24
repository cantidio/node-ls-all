# Changelog

## 2.0.0 (2026-12-23)

### Breaking changes

- Listings now treat symbolic links and Windows junctions as leaves by
  default, including dangling links and link roots. This prevents a
  recursive listing from following a link into an unrelated directory.
  For 1.x traversal of trusted trees, set `followSymlinks: true` or use
  `--follow-symlinks`. Callers that open returned paths should check
  `mode.link` as well as `mode.dir` to skip links.
- Removed `build/`. Import the listing function from `ls-all` in CommonJS
  and ES modules. Run the installed `ls-all` command in scripts. The internal
  mode and display helpers are no longer available under their old paths.

### Added

- Added TypeScript declarations for CommonJS and ES module consumers.
  The `flatten` option determines whether entries include `files`.

### Fixed

- Regular files and directories no longer report unrelated link or
  socket flags. Symlinks and junctions retain `link: true`. A followed
  link gets its directory, socket and owner execute flags from its target.
- When following links, ancestor cycles reject with `ELOOP` and missing
  targets normally reject with `ENOENT`. Entries removed mid-scan and
  other filesystem failures now reject the Promise
  instead of throwing from a filesystem callback. Missing arguments and
  invalid paths also reject. Handle these failures with `await` inside
  `try`/`catch` or a Promise rejection handler.
- CLI switches before paths no longer consume the next path. Numeric names
  stay strings. For example, `ls-all -r src` lists `src` instead of falling
  back to the working directory.
- CLI failures now use stderr and exit code 1. Unknown options return 2.
  Use `--` before a dash-prefixed directory. Redirected output is plain by
  default, `NO_COLOR` disables styling and ordinary files use the terminal’s
  default foreground. Basenames and indentation are unchanged.

### Changed

- The CLI displays symbolic links and junctions in cyan when colors are
  enabled, including when following their targets.
- Replaced blocking metadata calls with asynchronous traversal bounded to
  16 outstanding operations per listing. Kept input root order and the
  filesystem’s sibling order.
- Removed `meow` and `colors`. The only runtime dependency is
  `tree-flatten` 1.2.0 or a compatible newer 1.x release.
- Load the library and CLI directly from `src/`. The runtime engine
  policy is unchanged.

## 1.1.0 (2016-03-24)

- Added `flatten` and `-f` for root-first, depth-first listings.
