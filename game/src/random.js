// A tiny seeded random generator (mulberry32) so screenshot poses and
// item rolls can be made repeatable with ?seed=N.

export function createRandom(seed) {
  let a = (seed >>> 0) || 0x9e3779b9; // seed 0 would stick at zero
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(lo, hi) { return lo + this.next() * (hi - lo); },
    pick(list) { return list[Math.floor(this.next() * list.length)]; },
  };
}
