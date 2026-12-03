// Wordfall renderer — builds the DOM once, then paints the world each frame.
//
// render(world, ui) is a diff: it creates, moves and removes tile elements to
// match the columns, updates HUD / tray / message and the overlay screens.
// In shot mode (ui.shot) everything is painted instantly and transient effects
// (shake, pop, level flash) are skipped so a screenshot is deterministic.

import { COLS, ROWS, MAX_WORD_LEN, CURSOR_START, fallDurationMs } from './config.js';
import { tileCount } from './state.js';

export const CELL = 48; // px — keep in sync with --cell in style.css
export const GAP = 6;   // px
const STEP = CELL + GAP;

/** Visual-only state (not part of the game rules). */
export function createUi() {
  return {
    muted: false,
    helpOpen: false,
    cursor: { col: CURSOR_START.col, row: CURSOR_START.row },
    showCursor: false,
    msgUntil: 0, // feedback message visible while now < this (live only)
    overAt: 0, // when the game ended (live): the over screen lags this by 700 ms
    shot: false, // true in ?shot= mode: instant, deterministic paint
  };
}

let els = {}; // built nodes, keyed by id
const tileEls = new Map(); // tileId -> element
const dying = new Set(); // tile elements mid-pop-out (live only)

const h = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
};

/** Build the whole static DOM under <div id="app">. Called once. */
export function mount(root) {
  root.innerHTML = '';
  const app = h('div', 'app');

  // ---- HUD -------------------------------------------------------------
  const hud = h('header', 'hud');
  const scoreBox = h('div', 'hud-box hud-score', '');
  scoreBox.append(h('span', 'hud-label', 'Score'), h('span', 'hud-value', '0'));
  const levelBox = h('div', 'hud-box', '');
  levelBox.append(h('span', 'hud-label', 'Level'), h('span', 'hud-value', '1'));
  const wordsBox = h('div', 'hud-box', '');
  wordsBox.append(h('span', 'hud-label', 'Words'), h('span', 'hud-value', '0'));
  const bestBox = h('div', 'hud-box hud-best', '');
  bestBox.append(h('span', 'hud-label', 'Best'), h('span', 'hud-value', '—'));
  const nextBox = h('div', 'hud-box', '');
  nextBox.append(h('span', 'hud-label', 'Next'), h('span', 'hud-value', '·'));
  const btnShuffle = h('button', 'btn btn-shuffle', 'Shuffle ×3');
  const btnMute = h('button', 'btn btn-mute', 'Mute');
  const btnHelp = h('button', 'btn btn-help', '?');
  hud.append(scoreBox, levelBox, wordsBox, bestBox, nextBox, btnShuffle, btnMute, btnHelp);

  // ---- Board -----------------------------------------------------------
  const boardWrap = h('div', 'board-wrap');
  const board = h('div', 'board');
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const cell = h('div', 'cell');
      cell.dataset.col = col;
      cell.dataset.row = row;
      cell.style.left = col * STEP + 'px';
      cell.style.top = row * STEP + 'px';
      board.append(cell);
    }
  }
  const cursorEl = h('div', 'cursor');
  board.append(cursorEl);
  boardWrap.append(board);
  const msg = h('div', 'msg-line');

  // ---- Word tray ---------------------------------------------------------
  const trayBar = h('footer', 'tray-bar');
  const tray = h('div', 'tray');
  for (let i = 0; i < MAX_WORD_LEN; i++) tray.append(h('div', 'slot', ''));
  const btnPlay = h('button', 'btn btn-play', 'PLAY');
  const btnClear = h('button', 'btn btn-clear', 'Clear');
  trayBar.append(tray, btnPlay, btnClear);

  // ---- Title screen ------------------------------------------------------
  const title = h('div', 'screen screen-title');
  const logo = h('h1', 'logo', 'WORDFALL');
  const tagline = h('p', 'tagline', 'Letters rain down. Spell them before the tower topples.');
  const titleBtns = h('div', 'btn-row');
  const btnHowTo = h('button', 'btn btn-big btn-howto', 'How to play');
  const btnStart = h('button', 'btn btn-big btn-accent btn-start', 'Start game');
  titleBtns.append(btnHowTo, btnStart);
  title.append(logo, tagline, titleBtns);

  // ---- Game over screen ---------------------------------------------------
  const over = h('div', 'screen screen-over');
  over.append(
    h('h1', 'over-title', 'GAME OVER'),
    h('p', 'over-reason', 'A column reached the top.'),
  );
  const stats = h('div', 'stats');
  const stat = (label, id) => {
    const box = h('div', 'stat');
    box.append(h('span', 'stat-label', label), h('span', 'stat-value', ''));
    box.dataset.stat = id;
    return box;
  };
  stats.append(stat('Final score', 'score'), stat('Best word', 'best'), stat('Words found', 'words'), stat('Level', 'level'));
  const btnAgain = h('button', 'btn btn-big btn-accent btn-again', 'Play again');
  over.append(stats, btnAgain);

  // ---- How-to panel --------------------------------------------------------
  const panel = h('div', 'panel-wrap');
  const panelBox = h('div', 'panel');
  panelBox.append(h('h2', 'panel-title', 'HOW TO PLAY'));
  const sec = (titleText, lines) => {
    const div = h('div', 'panel-sec');
    div.append(h('h3', 'panel-h', titleText));
    for (const line of lines) div.append(h('p', 'panel-line', line));
    return div;
  };
  panelBox.append(
    sec('The twist', [
      'Letters fall from the top into seven columns and stack up like a tower.',
      'Pick tiles to spell an English word — the order you pick is the word.',
      'Cleared tiles vanish and everything above crashes down.',
      'If any column reaches the top, the game ends.',
    ]),
    sec('Rules', [
      'Words are 3–7 letters, any common English word.',
      'Every 4th word raises the level — the rain falls faster.',
      'Shuffle rearranges the tray. You get 3 per game.',
      'Points: 10 per letter, +10 bonus per letter above 4.',
    ]),
    sec('Controls', [
      'Mouse: click tiles to pick letters, PLAY to submit the word.',
      'Keys: arrows move the cursor, SPACE picks the letter under it.',
      'BACKSPACE erases the last letter, ENTER plays the word.',
      'H help · M sound · R restart',
    ]),
  );
  const btnGotIt = h('button', 'btn btn-big btn-accent btn-got-it', 'Got it');
  panelBox.append(btnGotIt);
  panel.append(panelBox);

  app.append(hud, boardWrap, msg, trayBar, title, over, panel);
  root.append(app);

  els = {
    app, hud, board, boardWrap, msg, tray, cursorEl,
    score: scoreBox.querySelector('.hud-value'),
    level: levelBox.querySelector('.hud-value'),
    levelBox,
    words: wordsBox.querySelector('.hud-value'),
    best: bestBox.querySelector('.hud-value'),
    next: nextBox.querySelector('.hud-value'),
    btnShuffle, btnMute, btnHelp, btnPlay, btnClear,
    title, over, panel, btnAgain,
  };
}

function setMessage(world) {
  const r = world.lastResult;
  if (!r) { els.msg.textContent = ''; els.msg.className = 'msg-line'; return; }
  if (r.ok) {
    els.msg.textContent = `+${r.points}  ${r.word.toUpperCase()}!`;
    els.msg.className = 'msg-line ok';
  } else if (r.reason === 'short') {
    els.msg.textContent = 'NEEDS 3+ LETTERS';
    els.msg.className = 'msg-line bad';
  } else {
    els.msg.textContent = 'NOT A WORD';
    els.msg.className = 'msg-line bad';
  }
}

/** Paint the world. Safe to call every frame. */
export function render(world, ui) {
  const now = Date.now();

  // HUD
  els.score.textContent = String(world.score);
  els.level.textContent = String(world.level);
  els.words.textContent = String(world.wordsFound);
  els.best.textContent = world.bestWord ? world.bestWord.toUpperCase() : '—';
  els.next.textContent = world.nextLetter;
  els.btnShuffle.textContent = `Shuffle ×${world.shufflesLeft}`;
  els.btnShuffle.disabled = world.status !== 'playing' || world.shufflesLeft <= 0 || tileCount(world) < 2;
  els.btnMute.textContent = ui.muted ? 'Unmute' : 'Mute';
  els.btnMute.classList.toggle('muted', ui.muted);

  // Board cells: danger tint when a column is near the ceiling
  for (const cell of els.board.querySelectorAll('.cell')) {
    const height = world.columns[Number(cell.dataset.col)].length;
    cell.classList.toggle('danger', height >= ROWS - 2);
  }

  // Tiles: add, move, select, remove
  const alive = new Set();
  const fallMs = fallDurationMs(world.level);
  for (let col = 0; col < COLS; col++) {
    const stack = world.columns[col];
    for (let i = 0; i < stack.length; i++) {
      const tile = stack[i];
      alive.add(tile.id);
      let el = tileEls.get(tile.id);
      if (!el) {
        el = h('div', 'tile');
        el.dataset.id = tile.id;
        el.append(h('span', 'tile-letter', tile.letter));
        els.board.append(el);
        tileEls.set(tile.id, el);
        if (ui.shot) {
          el.style.transition = 'none'; // screenshots: tiles land instantly
        } else {
          // fall in from above the tray at the current level's speed
          el.style.transition = 'none';
          el.style.top = -2 * STEP + 'px';
          el.offsetHeight; // reflow, so the fall starts from above
          el.style.transition = `top ${fallMs}ms linear`;
          el.style.top = (ROWS - 1 - i) * STEP + 'px';
        }
      } else {
        // gravity: tiles left in place settle down with a short hop
        if (!ui.shot) el.style.transition = 'top 160ms ease-out';
      }
      el.style.left = col * STEP + 'px';
      el.style.top = (ROWS - 1 - i) * STEP + 'px';
      el.querySelector('.tile-letter').textContent = tile.letter;
      el.classList.toggle('sel', world.selected.includes(tile.id));
    }
  }
  for (const [id, el] of tileEls) {
    if (alive.has(id) || dying.has(id)) continue;
    tileEls.delete(id);
    if (ui.shot) { el.remove(); continue; }
    dying.add(el);
    el.classList.add('pop');
    setTimeout(() => { el.remove(); dying.delete(el); }, 220);
  }

  // Cursor
  if (ui.showCursor && world.status === 'playing') {
    els.cursorEl.style.display = 'block';
    els.cursorEl.style.left = ui.cursor.col * STEP + 'px';
    els.cursorEl.style.top = ui.cursor.row * STEP + 'px';
  } else {
    els.cursorEl.style.display = 'none';
  }

  // Tray
  const word = world.selected;
  const slots = els.tray.children;
  for (let i = 0; i < slots.length; i++) {
    const id = i < word.length ? world.selected[i] : null;
    slots[i].textContent = id != null ? world.tiles.get(id).letter : '';
    slots[i].classList.toggle('filled', id != null);
  }
  els.btnPlay.disabled = world.status !== 'playing' || word.length < 3;
  els.btnClear.disabled = world.status !== 'playing' || word.length === 0;

  // Feedback message
  if (world.lastResult && (ui.shot || now < ui.msgUntil)) setMessage(world);
  else { els.msg.textContent = ''; els.msg.className = 'msg-line'; }

  // Level-up flash (live only)
  els.levelBox.classList.toggle('levelup', !ui.shot && world.lastResult?.levelUp && now - world._levelUpAt < 1400);

  // Screens
  els.title.classList.toggle('hidden', world.status !== 'title');
  const overVisible = world.status === 'over' && (ui.shot || Date.now() - ui.overAt >= 700);
  els.over.classList.toggle('hidden', !overVisible);
  if (world.status === 'over') {
    const set = (id, value) => {
      const box = els.over.querySelector(`[data-stat="${id}"]`);
      box.querySelector('.stat-value').textContent = value;
    };
    set('score', String(world.score));
    set('best', world.bestWord ? world.bestWord.toUpperCase() : '—');
    set('words', String(world.wordsFound));
    set('level', String(world.level));
  }
  els.panel.classList.toggle('hidden', !ui.helpOpen);
}

/** Live: keep the last result on screen for a while. */
export function holdMessage(ui, ms) {
  ui.msgUntil = Date.now() + ms;
}

/** Live: mark the moment of a level-up (for the HUD flash). */
export function markLevelUp(world) {
  world._levelUpAt = Date.now();
}

/** Live: shake the tray on a rejected word. */
export function shakeTray(ui) {
  if (ui.shot) return;
  els.tray.classList.remove('shake');
  els.tray.offsetHeight;
  els.tray.classList.add('shake');
  setTimeout(() => els.tray.classList.remove('shake'), 450);
}
