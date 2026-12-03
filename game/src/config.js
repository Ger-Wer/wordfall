// Wordfall tuning — every gameplay constant in one place.

// Board: 7 columns x 9 rows. Row 0 is the top; tiles stack from the bottom up.
export const COLS = 7;
export const ROWS = 9;

// Words
export const MIN_WORD_LEN = 3;
export const MAX_WORD_LEN = 7;

// A new level (faster rain) every WORDS_PER_LEVEL found words.
export const WORDS_PER_LEVEL = 4;
export const MAX_LEVEL = 9;

// Shuffles available per game.
export const SHUFFLES_PER_GAME = 3;

// Scoring: 10 points per letter, plus a 10-point bonus per letter above 4.
//   3 -> 30, 4 -> 40, 5 -> 60, 6 -> 80, 7 -> 100
export function wordPoints(len) {
  return len * 10 + Math.max(0, len - 4) * 10;
}

// Rain timing by level (milliseconds). Spawn = delay between new letters,
// fall = how long a tile takes to drop from above the tray to its rest row.
export function spawnIntervalMs(level) {
  return Math.max(650, 1800 - (level - 1) * 190);
}
export function fallDurationMs(level) {
  return Math.max(260, 620 - (level - 1) * 40);
}

// Letter frequencies of English (approximate, per 1000 letters), so the rain
// feels like a word soup rather than uniform noise.
export const LETTER_WEIGHTS = [
  ['e', 127], ['t', 91], ['a', 82], ['o', 75], ['i', 70], ['n', 70], ['s', 63], ['r', 60],
  ['h', 61], ['d', 43], ['l', 40], ['c', 24], ['u', 28], ['m', 24], ['w', 15], ['g', 20],
  ['y', 20], ['p', 20], ['b', 15], ['v', 10], ['k', 8], ['j', 2], ['x', 2], ['q', 1], ['z', 1],
];

// Keyboard cursor starts in the middle of the tray.
export const CURSOR_START = { col: 3, row: 4 };
