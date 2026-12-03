// Wordfall rules — the whole game state and its transitions.
//
// A world is a plain object; every rule below mutates it and returns a small
// result. Nothing here touches the DOM or the clock: the render layer paints
// the world, the input layer calls these rules, and the shot scenes drive
// them directly with a fixed seed to reproduce a scene exactly.

import {
  COLS, ROWS, MIN_WORD_LEN, MAX_WORD_LEN, WORDS_PER_LEVEL, MAX_LEVEL,
  SHUFFLES_PER_GAME, wordPoints, LETTER_WEIGHTS,
} from './config.js';
import { mulberry32, randInt, pickWeighted, shuffleInPlace } from './random.js';
import { isValidWord, wordsOfLength } from './words.js';

const LETTER_TOTAL = LETTER_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
let TILE_ID = 1;

/** Level for a number of found words: every WORDS_PER_LEVEL words, one up. */
export function levelForWords(wordsFound) {
  return Math.min(MAX_LEVEL, 1 + Math.floor(wordsFound / WORDS_PER_LEVEL));
}

/**
 * Fresh world. status: 'title' (title screen) or 'playing'.
 * The first letter is pre-rolled so the HUD can show the next drop.
 */
export function createWorld(seed, { status = 'title' } = {}) {
  const rng = mulberry32(seed >>> 0);
  const world = {
    seed: seed >>> 0,
    rng,
    columns: Array.from({ length: COLS }, () => []), // per column: [bottom, ..., top]
    tiles: new Map(), // tileId -> tile {id, letter, col}
    nextLetter: '',
    score: 0,
    wordsFound: 0,
    level: 1,
    bestWord: '',
    shufflesLeft: SHUFFLES_PER_GAME,
    status,
    overReason: null, // 'top' — a column reached the ceiling
    selected: [], // tileIds in the order the player picked them
    lastResult: null, // {ok, word, points, reason} of the last submit
    spawnCount: 0,
  };
  world.nextLetter = drawLetter(world);
  return world;
}

/** One new letter from the English frequency table. */
function drawLetter(world) {
  return pickWeighted(world.rng, LETTER_WEIGHTS, LETTER_TOTAL);
}

/** Total tiles resting in the tray. */
export function tileCount(world) {
  let n = 0;
  for (const col of world.columns) n += col.length;
  return n;
}

/** The tile at (col, rowFromTop) or null; rowFromTop 0 is the top row. */
export function tileAt(world, col, rowFromTop) {
  if (col < 0 || col >= COLS || rowFromTop < 0 || rowFromTop >= ROWS) return null;
  const stackIndex = ROWS - 1 - rowFromTop;
  return world.columns[col][stackIndex] ?? null;
}

/**
 * Drop the pre-rolled next letter into a random column; it rests on top of
 * that column's stack. Fills the next-letter slot. A column that reaches the
 * ceiling ends the game. Returns the landed tile, or null when not playing.
 */
export function spawnLetter(world) {
  if (world.status !== 'playing') return null;
  const col = randInt(world.rng, COLS);
  const tile = { id: TILE_ID++, letter: world.nextLetter, col };
  world.columns[col].push(tile);
  world.tiles.set(tile.id, tile);
  world.spawnCount += 1;
  world.nextLetter = drawLetter(world);
  if (world.columns[col].length >= ROWS) gameOver(world, 'top');
  return tile;
}

/** Pick a tile (mouse click or Space on the cursor). False when ignored. */
export function selectTile(world, tileId) {
  if (world.status !== 'playing') return false;
  const tile = world.tiles.get(tileId);
  if (!tile) return false;
  if (world.selected.includes(tileId)) return false;
  if (world.selected.length >= MAX_WORD_LEN) return false;
  world.selected.push(tileId);
  return true;
}

/** Undo the last picked letter (Backspace). Returns the removed tile or null. */
export function deselectLast(world) {
  const id = world.selected.pop();
  return id == null ? null : world.tiles.get(id) ?? null;
}

/** Drop the current selection (Clear button). */
export function clearSelection(world) {
  world.selected = [];
}

/** The word spelled by the current selection, in pick order. */
export function selectionWord(world) {
  return world.selected.map((id) => world.tiles.get(id).letter).join('');
}

/**
 * Submit the selected word (Enter or PLAY).
 * ok  -> tiles removed, score up, maybe level up;
 * not ok -> reason 'short' or 'not-a-word', selection stays for a retry.
 */
export function submitWord(world) {
  if (world.status !== 'playing') return { ok: false, reason: 'not-playing' };
  const word = selectionWord(world);
  if (word.length < MIN_WORD_LEN) {
    world.lastResult = { ok: false, word, points: 0, reason: 'short' };
    return world.lastResult;
  }
  if (!isValidWord(word)) {
    world.lastResult = { ok: false, word, points: 0, reason: 'not-a-word' };
    return world.lastResult;
  }
  // Remove the picked tiles; the rest of each column falls straight down.
  for (const id of world.selected) {
    const tile = world.tiles.get(id);
    const stack = world.columns[tile.col];
    stack.splice(stack.indexOf(tile), 1);
    world.tiles.delete(id);
  }
  const points = wordPoints(word.length);
  world.score += points;
  world.wordsFound += 1;
  if (word.length > world.bestWord.length) world.bestWord = word;
  const before = world.level;
  world.level = levelForWords(world.wordsFound);
  world.selected = [];
  world.lastResult = {
    ok: true, word, points, reason: 'word',
    levelUp: world.level > before,
  };
  return world.lastResult;
}

/**
 * Rearrange every tray tile into the columns (3 per game). The multiset of
 * letters is preserved; the new layout is drawn through the world's rng.
 * Returns true when a shuffle was spent.
 */
export function shuffleTray(world) {
  if (world.status !== 'playing') return false;
  if (world.shufflesLeft <= 0) return false;
  const all = [];
  for (const col of world.columns) all.push(...col);
  if (all.length < 2) return false;
  shuffleInPlace(world.rng, all);
  const base = Math.floor(all.length / COLS);
  const extra = all.length % COLS;
  world.columns = Array.from({ length: COLS }, (_, i) => []);
  let cursor = 0;
  for (let c = 0; c < COLS; c++) {
    const height = base + (c < extra ? 1 : 0);
    for (let r = 0; r < height; r++) {
      const tile = all[cursor++];
      tile.col = c;
      world.columns[c].push(tile);
    }
  }
  world.shufflesLeft -= 1;
  return true;
}

/** End the game. reason: 'top' (a column reached the ceiling). */
export function gameOver(world, reason) {
  world.status = 'over';
  world.overReason = reason;
  world.selected = [];
}

/**
 * Deterministic word finder over the current tray (used by the screenshot
 * scenes and as a reference for what is spellable right now).
 * Longest word first, dictionary order within a length; tiles are assigned
 * column left-to-right, bottom tile first. Returns {word, tileIds} or null.
 */
export function findWord(world) {
  const counts = {};
  for (const col of world.columns) for (const t of col) counts[t.letter] = (counts[t.letter] ?? 0) + 1;
  for (let len = MAX_WORD_LEN; len >= MIN_WORD_LEN; len--) {
    for (const word of wordsOfLength(len)) {
      const need = {};
      for (const ch of word) need[ch] = (need[ch] ?? 0) + 1;
      if (Object.entries(need).some(([ch, n]) => (counts[ch] ?? 0) < n)) continue;
      const used = new Set();
      const tileIds = [];
      let ok = true;
      for (const ch of word) {
        const next = firstFreeTile(world, ch, used);
        if (!next) { ok = false; break; }
        used.add(next.id);
        tileIds.push(next.id);
      }
      if (ok) return { word, tileIds };
    }
  }
  return null;
}

function firstFreeTile(world, letter, used) {
  for (let col = 0; col < COLS; col++) {
    const stack = world.columns[col];
    for (let i = 0; i < stack.length; i++) {
      const tile = stack[i];
      if (tile.letter === letter && !used.has(tile.id)) return tile;
    }
  }
  return null;
}

/** Highest stack in the tray (0 for an empty tray). */
export function tallestColumn(world) {
  return Math.max(0, ...world.columns.map((c) => c.length));
}
