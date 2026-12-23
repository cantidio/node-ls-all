'use strict';

module.exports = function FileMode(stats, target) {
  // Keep the numeric constructor used by callers of ls-all/build/lib/mode.
  var type;
  if (typeof stats === 'number') {
    type = stats & 61440; // S_IFMT
    this.exec = Boolean(stats & 64);
    this.dir = type === 16384;
    this.link = type === 40960;
    this.socket = type === 49152;
    return;
  }

  var effective = target || stats;
  this.exec = Boolean(effective.mode & 64); // S_IXUSR, including directory search permission.
  this.dir = effective.isDirectory();
  this.link = stats.isSymbolicLink();
  this.socket = effective.isSocket();
};
