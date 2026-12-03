// Wordfall shot scenes — deterministic screenshot moments.
//
// ?shot=howto|play|word|over&seed=N
//
// Each scene plays the real rules forward from a fresh world with a fixed
// seed (spawn, pick, submit, shuffle — the same functions the live game
// uses), then paints the result. window.__shotReady is set when the frame is
// final, so a screenshot tool can wait on it.

import {
  createWorld, spawnLetter, selectTile, submitWord, findWord, tileCount, tallestColumn,
} from './state.js';
import { createUi, mount, render } from './render.js';

/** The seed from ?seed=N (falls back to 7). */
function seedFrom(params) {
  const raw = params.get('seed');
  if (raw == null || raw === '') return 7;
  const n = Number(raw);
  return Number.isFinite(n) ? n >>> 0 : 7;
}

/** Rain until the tray holds `target` tiles, but never stack a column past 5. */
function rainUntil(w, target) {
  let guard = 0;
  while (w.status === 'playing' && tileCount(w) < target && tallestColumn(w) < 6 && guard++ < 80) spawnLetter(w);
}

/**
 * Mid-game used by the 'play' and 'word' scenes: the tray has a few stacks,
 * the player's first word is already scored, and they are spelling the next
 * one (k of its letters picked). Returns {w, target, k}.
 */
function scriptMidGame(seed) {
  const w = createWorld(seed, { status: 'playing' });
  rainUntil(w, 24);
  // the first word the player finds
  let f = findWord(w);
  let guard = 0;
  while (!f && w.status === 'playing' && guard++ < 60) { spawnLetter(w); f = findWord(w); }
  if (f) {
    for (const id of f.tileIds) selectTile(w, id);
    submitWord(w);
  }
  // a little more rain
  rainUntil(w, 20);
  // the word being spelled now
  let target = findWord(w);
  guard = 0;
  while (!target && w.status === 'playing' && guard++ < 60) { spawnLetter(w); target = findWord(w); }
  const k = target ? (target.word.length >= 5 ? 3 : 2) : 0;
  for (let i = 0; i < k; i++) selectTile(w, target.tileIds[i]);
  return { w, target, k };
}

/** The 'over' scene: play 8 words, then stop — the rain fills a column. */
function scriptOver(seed) {
  const w = createWorld(seed, { status: 'playing' });
  let played = 0;
  let guard = 0;
  while (w.status === 'playing' && guard++ < 5000) {
    if (played < 8) {
      const f = findWord(w);
      if (f) {
        for (const id of f.tileIds) selectTile(w, id);
        submitWord(w);
        played += 1;
        continue;
      }
    }
    spawnLetter(w);
  }
  // transient feedback is gone by the time the game-over screen settles
  w.lastResult = null;
  return w;
}

/** Build the world a scene shows, by playing the rules forward. */
export function buildSceneWorld(scene, seed) {
  switch (scene) {
    case 'play':
      return scriptMidGame(seed).w;
    case 'word': {
      const { w, target, k } = scriptMidGame(seed);
      if (target) {
        for (let i = k; i < target.tileIds.length; i++) selectTile(w, target.tileIds[i]);
        submitWord(w);
      }
      // fresh rain after the clear, so the board is not left empty
      rainUntil(w, 18);
      return w;
    }
    case 'over':
      return scriptOver(seed);
    case 'howto':
    default:
      return createWorld(seed, { status: 'title' });
  }
}

/**
 * Run a shot scene: build its world, mount, paint twice (second pass settles
 * the diff), then flag the frame as ready.
 */
export function runShot(root, params) {
  const scene = params.get('shot') || 'howto';
  const seed = seedFrom(params);
  const world = buildSceneWorld(scene, seed);
  const ui = createUi();
  ui.shot = true;
  if (scene === 'howto') ui.helpOpen = true;
  document.body.classList.add('shot-mode');
  mount(root);
  render(world, ui);
  render(world, ui);
  window.__shotReady = true;
}
