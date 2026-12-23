'use strict';

var modeMap = {
  exec: 64, // S_IXUSR
  dir: 16384, // S_IFDIR
  link: 40960, // S_IFLNK
  socket: 49152, // S_IFSOCK
};

module.exports = function FileMode(mode) {
  if (!(this instanceof FileMode)) {
    throw new TypeError('Cannot call a class as a function');
  }

  Object.keys(modeMap).forEach(function (key) {
    this[key] = Boolean(mode & modeMap[key]);
  }, this);
};
