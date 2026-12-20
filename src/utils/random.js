'use strict';

const randomEmoji = require('random-unicode-emoji');

/**
 * Random integer in [min, max] — BOTH bounds inclusive.
 * (Fixed the old off-by-one bug that excluded `max`.)
 */
function randomID(min, max) {
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Returns a single random emoji string. */
function pickEmoji() {
  return randomEmoji.random({ count: 1 });
}

module.exports = { randomID, pickEmoji };