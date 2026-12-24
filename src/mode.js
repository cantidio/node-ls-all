'use strict';

module.exports = function FileMode(stats, target) {
  var effective = target || stats;
  this.exec = Boolean(effective.mode & 64); // S_IXUSR, including directory search permission.
  this.dir = effective.isDirectory();
  this.link = stats.isSymbolicLink();
  this.socket = effective.isSocket();
};
