#!/usr/bin/env node

'use strict';

var list = require('./ls-all');
var display = require('./display');

var help = [
  'Usage: ls-all [options] [directory ...]',
  '',
  'List each directory and its entries. With no paths, list the current directory.',
  '',
  '  -r, --recurse         Include subdirectories',
  '  --no-recurse          List only roots and their immediate children',
  '  -f, --flatten         Print basenames without indentation',
  '  --no-flatten          Restore indentation',
  '  --follow-symlinks     Follow links, including targets outside the listed directories',
  '  --no-follow-symlinks  List links without reading their targets (default)',
  '  --color               Request colors even when output is redirected',
  '  --no-color            Disable colors even when FORCE_COLOR is set',
  '  --help                Show this help',
  '  --version             Print the version',
  '',
  'Nonempty NO_COLOR or NODE_DISABLE_COLORS overrides --color.',
  '',
  'Examples:',
  '  ls-all ./src ./tests',
  '  ls-all -rf --follow-symlinks ./src',
  '  ls-all -- -directory',
].join('\n');

function report(error) {
  console.error('ls-all:', error.message);
  process.exitCode = 1;
}

// All options are switches. Do not consume a following directory as a flag value.
function main(args) {
  var paths = [];
  var options = {};
  var i, arg, color;
  for (i = 0; i < args.length; i++) {
    arg = args[i];
    if (arg === '--') {
      paths = paths.concat(args.slice(i + 1));
      break;
    }
    if (arg === '--help') return console.log(help);
    if (arg === '--version') return console.log(require('../package.json').version);
    if (/^-[rf]+$/.test(arg)) {
      if (arg.indexOf('r') !== -1) options.recurse = true;
      if (arg.indexOf('f') !== -1) options.flatten = true;
    } else if (arg === '--recurse' || arg === '--no-recurse') {
      options.recurse = arg === '--recurse';
    } else if (arg === '--flatten' || arg === '--no-flatten') {
      options.flatten = arg === '--flatten';
    } else if (arg === '--follow-symlinks' || arg === '--no-follow-symlinks') {
      options.followSymlinks = arg === '--follow-symlinks';
    } else if (arg === '--no-color' || arg === '--color') {
      color = arg === '--color';
    } else if (arg[0] === '-' && arg.length > 1) {
      console.error('ls-all: unknown option', arg, '(see --help)');
      process.exitCode = 2;
      return;
    } else {
      paths.push(arg);
    }
  }

  list(paths.length ? paths : ['.'], options)
    .then(function (entries) {
      display(entries, 0, color);
    })
    .catch(report);
}

process.stdout.on('error', function (error) {
  if (error.code !== 'EPIPE') report(error);
});

main(process.argv.slice(2));
