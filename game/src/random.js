// Wordfall RNG — mulberry32 seeded PRNG plus helpers.
//
// Every game (and every screenshot scene) draws letters and shuffles only
// through one of these, so a fixed seed reproduces the same world exactly.

/** Mulberry32: returns a function producing floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n) via the rng. */
export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

/** Pick an item by weighted table [[item, weight], ...] via the rng. */
export function pickWeighted(rng, table, total) {
  let roll = rng() * total;
  for (const [item, weight] of table) {
    roll -= weight;
    if (roll < 0) return item;
  }
  return table[table.length - 1][0];
}

/** In-place Fisher-Yates shuffle driven by the rng. */
export function shuffleInPlace(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
