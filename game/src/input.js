// Wordfall input — mouse and keyboard, wired to the rules in state.js.
//
// Mouse: click a tile to pick it; buttons for PLAY, Clear, Shuffle, sound,
// help, start and play-again. Keyboard: arrows move a cursor, SPACE picks the
// tile under it, BACKSPACE erases the last letter, ENTER plays the word,
// H help, M mute, R restart.

import { COLS, ROWS } from './config.js';
import {
  selectTile, deselectLast, clearSelection, submitWord, shuffleTray, tileAt,
} from './state.js';
import { playClick, playSuccess, playError, playLevel, setMuted } from './audio.js';
import { holdMessage, shakeTray, markLevelUp } from './render.js';

/**
 * Attach all input. api bundles the live game hooks:
 *   { root, world, ui, onRestart }
 * onRestart builds and returns a fresh playing world.
 */
export function wireInput(api) {
  const root = api.root;

  // ---- feedback helpers -------------------------------------------------
  const onPick = () => playClick();
  const onSubmit = (result) => {
    if (result.ok) {
      playSuccess();
      holdMessage(api.ui, 1600);
      if (result.levelUp) {
        playLevel();
        markLevelUp(api.world);
        holdMessage(api.ui, 2000);
      }
    } else {
      playError();
      shakeTray(api.ui);
      holdMessage(api.ui, 1200);
    }
  };

  const doSubmit = () => {
    if (api.world.status !== 'playing') return;
    onSubmit(submitWord(api.world));
  };
  const doRestart = () => {
    if (!api.onRestart) return;
    api.world = api.onRestart();
    api.ui.showCursor = false;
    onPick();
  };

  // ---- mouse --------------------------------------------------------------
  root.addEventListener('click', (e) => {
    const tileEl = e.target.closest('.tile');
    if (tileEl && api.world.status === 'playing') {
      if (selectTile(api.world, Number(tileEl.dataset.id))) onPick();
      return;
    }
    if (e.target.closest('.btn-play')) { doSubmit(); onPick(); return; }
    if (e.target.closest('.btn-clear')) { clearSelection(api.world); onPick(); return; }
    if (e.target.closest('.btn-shuffle')) { if (shuffleTray(api.world)) onPick(); return; }
    if (e.target.closest('.btn-mute')) {
      setMuted(!api.ui.muted);
      api.ui.muted = !api.ui.muted;
      return;
    }
    if (e.target.closest('.btn-help')) { api.ui.helpOpen = !api.ui.helpOpen; onPick(); return; }
    if (e.target.closest('.btn-got-it')) { api.ui.helpOpen = false; onPick(); return; }
    if (e.target.closest('.btn-start') || e.target.closest('.btn-again')) { doRestart(); return; }
    if (e.target.closest('.btn-howto')) { api.ui.helpOpen = true; onPick(); return; }
  });

  // ---- keyboard -------------------------------------------------------------
  window.addEventListener('keydown', (e) => {
    const ui = api.ui;
    const world = api.world;

    // global keys work on every screen
    if (e.key === 'h' || e.key === 'H') { ui.helpOpen = !ui.helpOpen; playClick(); return; }
    if (e.key === 'm' || e.key === 'M') {
      setMuted(!ui.muted);
      ui.muted = !ui.muted;
      return;
    }
    if (e.key === 'r' || e.key === 'R') { doRestart(); return; }

    if (world.status === 'title' || world.status === 'over') {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doRestart(); }
      return;
    }
    if (world.status !== 'playing') return;

    const move = (dc, dr) => {
      e.preventDefault();
      ui.showCursor = true;
      ui.cursor.col = Math.min(COLS - 1, Math.max(0, ui.cursor.col + dc));
      ui.cursor.row = Math.min(ROWS - 1, Math.max(0, ui.cursor.row + dr));
    };
    switch (e.key) {
      case 'ArrowLeft': move(-1, 0); return;
      case 'ArrowRight': move(1, 0); return;
      case 'ArrowUp': move(0, -1); return;
      case 'ArrowDown': move(0, 1); return;
      case ' ': {
        e.preventDefault();
        const tile = tileAt(world, ui.cursor.col, ui.cursor.row);
        if (tile && selectTile(world, tile.id)) onPick();
        return;
      }
      case 'Backspace': {
        e.preventDefault();
        if (deselectLast(world)) onPick();
        return;
      }
      case 'Enter': {
        e.preventDefault();
        doSubmit();
        return;
      }
      default:
        return;
    }
  });
}
