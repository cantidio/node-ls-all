#!/usr/bin/env node

'use strict';

var meow = require('meow');
var list = require('../lib/list');
var display = require('../lib/display');

var cli = meow(
  {
    help: [
      '',
      '  Usage',
      '    $ ls-all [options] ...folders',
      '',
      '    Options',
      '    -f, --flatten',
      '    -r, --recurse',
      '',
      '  Examples',
      '    $ ls-all ./folder-1 ./folder-2',
      '      folder-1:',
      '        file-1',
      '        file-2',
      '',
    ].join('\n'),
  },
  {
    alias: {
      r: 'recurse',
      f: 'flatten',
    },
    default: {
      r: false,
      f: false,
    },
  }
);

if (cli.input.length === 0) {
  cli.input.push('.');
}

list(cli.input, cli.flags)
  .then(function (files) {
    display(files, 0);
  })
  .catch(function (err) {
    console.log('Error', err.message);
  });
