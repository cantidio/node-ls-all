'use strict';

var basename = require('path').basename;

function useColor(requested) {
  var env = process.env;
  if (env.NO_COLOR || env.NODE_DISABLE_COLORS) return false;
  if (requested !== undefined) return requested;
  if (env.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== '0';
  return process.stdout.isTTY && env.TERM !== 'dumb';
}

module.exports = function display(files, spaces, requested) {
  var color = useColor(requested);

  function print(entries, indent) {
    entries.forEach(function (entry) {
      var name = basename(entry.path);
      var style;
      if (color && (entry.mode.dir || entry.mode.exec)) {
        style = entry.mode.dir ? '\x1b[34m' : '\x1b[31m';
        name = style + '\x1b[1m' + name + '\x1b[22m\x1b[39m';
      }
      console.log(indent + name);
      if (entry.files && entry.files.length > 0) print(entry.files, indent + '  ');
    });
  }

  print(files, ' '.repeat(spaces));
};
