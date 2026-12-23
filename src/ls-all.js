'use strict';

var fs = require('fs');
var path = require('path');
var flatten = require('tree-flatten');
var FileMode = require('./mode');

var concurrency = 16;

// Use callback fs APIs to retain the runtime range of the original Promise API.
function read(method, file) {
  return new Promise(function (resolve, reject) {
    method(file, function (error, value) {
      if (error) reject(error);
      else resolve(value);
    });
  });
}

// A trailing slash or '/.' makes lstat follow a directory link. Preserve drive and UNC roots.
function rootName(file) {
  var end = file.length;
  var root = path.parse(file).root;
  function separator(char) {
    return char === '/' || char === path.sep;
  }
  while (end > root.length) {
    if (separator(file[end - 1])) end--;
    else if (file[end - 1] === '.' && separator(file[end - 2])) end--;
    else break;
  }
  return file.slice(0, end);
}

function checkCycle(parent, stats, file) {
  // Only ancestors count. Different links to the same directory have distinct public paths.
  var dir, error;
  for (dir = parent; dir; dir = dir.parent) {
    if (dir.dev === stats.dev && dir.ino === stats.ino) {
      error = new Error('ELOOP: circular directory link, ' + file);
      error.code = 'ELOOP';
      error.path = file;
      throw error;
    }
  }
}

function walk(roots, recurse, follow) {
  return new Promise(function (resolve, reject) {
    var stack = [];
    var active = 0;
    var failed = false;
    if (roots.length) stack.push({ entries: roots, index: 0 });

    function visit(entry, parent) {
      var file = entry.path;
      return read(fs.lstat, parent ? file : rootName(file)).then(function (stats) {
        if (stats.isSymbolicLink() && follow) {
          return read(fs.stat, file).then(function (target) {
            return record(stats, target);
          });
        }
        return record(stats);
      });

      function record(stats, target) {
        var mode = new FileMode(stats, target);
        if (!parent) entry.path = path.join(file);
        entry.mode = mode;
        entry.files = [];
        if (mode.link && !follow) return;
        // Let readdir report the native error for regular files supplied as roots.
        if (parent && (!recurse || !mode.dir)) return;

        var dir = target || stats;
        checkCycle(parent, dir, file);
        return read(fs.readdir, file).then(function (names) {
          if (!names.length) return;
          entry.files = names.map(function (name) {
            return { path: path.join(entry.path, name) };
          });
          stack.push({
            entries: entry.files,
            index: 0,
            parent: parent,
            dev: dir.dev,
            ino: dir.ino,
          });
        });
      }
    }

    function finish() {
      active--;
      schedule();
    }

    function fail(error) {
      failed = true;
      reject(error);
    }

    // Reserve result positions in readdir order. All roots share one limit and
    // only active entries allocate promises, even for very wide directories.
    function schedule() {
      var frame, entry;
      if (failed) return;
      while (stack.length && active < concurrency) {
        frame = stack[stack.length - 1];
        entry = frame.entries[frame.index++];
        if (frame.index === frame.entries.length) stack.pop();
        active++;
        visit(entry, frame.entries === roots ? null : frame).then(finish, fail);
      }
      if (!active) resolve(roots);
    }

    schedule();
  });
}

function flattenRoots(roots) {
  var rows = [];
  var i, j, branch;
  for (i = 0; i < roots.length; i++) {
    branch = flatten(roots[i], 'files');
    for (j = 0; j < branch.length; j++) rows.push(branch[j]);
  }
  return rows;
}

function list(paths, options) {
  return new Promise(function (resolve) {
    if (!Array.isArray(paths)) throw new TypeError('Expected an array of directory paths');
    var roots = [];
    var i;
    for (i = 0; i < paths.length; i++) {
      if (typeof paths[i] !== 'string') throw new TypeError('Expected a string path at index ' + i);
      roots.push({ path: paths[i] });
    }

    function option(key) {
      return options && Object.prototype.hasOwnProperty.call(options, key)
        ? options[key]
        : undefined;
    }
    var follow = option('followSymlinks');
    if (follow !== undefined && typeof follow !== 'boolean') {
      throw new TypeError('Expected followSymlinks to be a boolean');
    }
    var flat = option('flatten');
    var result = walk(roots, option('recurse'), follow === true);
    resolve(flat ? result.then(flattenRoots) : result);
  });
}

module.exports = list;
