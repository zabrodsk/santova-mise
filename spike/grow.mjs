// Point 1: grow flakes with heuristic bots and render stages.
import { baseFlake, apply, describe, svg, LIMITS } from './flake.mjs';
import { writeFileSync } from 'node:fs';
export function heuristicProposal(flake, r) {
  const d = describe(flake);
  if (!d.freeSpots.length) return null;
  // prefer roomy spots, a bit of randomness
  const spots = d.freeSpots.sort((a, b) => b.maxLengthRatio - a.maxLengthRatio).slice(0, 12);
  const s = spots[Math.floor(r() * spots.length)];
  return { parentId: s.parentId, t: s.t, side: s.side, angleDeg: Math.min(75, Math.max(25, s.angleDeg + (r() - 0.5) * 16)),
    lengthRatio: Math.max(LIMITS.lengthRatio[0], s.maxLengthRatio * (0.7 + 0.3 * r())),
    density: r(), tip: LIMITS.tips[Math.floor(r() * 3)] };
}
export function rngF(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
if (process.argv[1].endsWith('grow.mjs')) {
  const r = rngF(42); let f = baseFlake(); const stages = [0, 1, 3, 10, 25, 50, 100, 200]; let tries = 0, rejected = 0;
  writeFileSync('out/stage-000.svg', svg(f, { title: 'základ od platformy' }));
  let n = 0; const t0 = Date.now();
  while (n < 200 && tries < 3000) {
    tries++; const p = heuristicProposal(f, r); if (!p) break;
    const res = apply(f, { ...p, seed: 'b' + n }, 'b' + (n + 1), 'bot' + (n + 1));
    if (!res.ok) { rejected++; continue; }
    f = res.flake; n++;
    if (stages.includes(n)) writeFileSync(`out/stage-${String(n).padStart(3, '0')}.svg`, svg(f, { title: `${n} příspěvků`, highlight: n === 25 ? 'bot7' : null }));
  }
  const depth = Math.max(...f.branches.map((b) => b.depth));
  console.log({ accepted: n, tries, rejected, maxDepth: depth, ms: Date.now() - t0, freeSpotsLeft: describe(f).freeSpots.length });
  writeFileSync('out/flake-100.json', JSON.stringify(f));
}
