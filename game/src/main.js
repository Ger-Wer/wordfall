// Wordfall — entry point.
//
// Live mode: title screen, then a requestAnimationFrame loop that drops a
// letter every spawnIntervalMs(level) and repaints the world each frame.
// Shot mode (?shot=howto|play|word|over&seed=N): no loop — build the scene
// deterministically and paint it once for the screenshot tool.

import { spawnIntervalMs } from './config.js';
import { createWorld, spawnLetter } from './state.js';
import { createUi, mount, render } from './render.js';
import { wireInput } from './input.js';
import { playOver } from './audio.js';
import { runShot } from './shots.js';

const params = new URLSearchParams(location.search);
const root = document.getElementById('app');

if (params.get('shot')) {
  runShot(root, params);
} else {
  startLive(root, params);
}

/** A fresh, non-repeating seed for live games. */
function randomSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}

function startLive(root, params) {
  const rawSeed = params.get('seed');
  const fixedSeed = rawSeed != null && rawSeed !== '' && Number.isFinite(Number(rawSeed))
    ? Number(rawSeed) >>> 0
    : null;
  const seed = fixedSeed ?? randomSeed();
  const ui = createUi();
  const api = { root, ui, world: createWorld(seed, { status: 'title' }) };
  api.onRestart = () => {
    ui.overAt = 0;
    overSounded = false;
    lastSpawn = performance.now();
    // ?seed=N makes the whole run replayable; otherwise a fresh random world
    return createWorld(fixedSeed ?? randomSeed(), { status: 'playing' });
  };
  mount(root);
  wireInput(api);

  let overSounded = false;
  let lastSpawn = performance.now();

  const loop = () => {
    if (api.world.status === 'playing') {
      const now = performance.now();
      if (now - lastSpawn >= spawnIntervalMs(api.world.level)) {
        lastSpawn = now;
        spawnLetter(api.world);
      }
    }
    if (api.world.status === 'over') {
      if (!ui.overAt) ui.overAt = Date.now();
      if (!overSounded) {
        overSounded = true;
        playOver();
      }
    }
    render(api.world, ui);
    requestAnimationFrame(loop);
  };
  render(api.world, ui);
  requestAnimationFrame(loop);
}
