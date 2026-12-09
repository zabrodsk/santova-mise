// Grow a real-3D flake with heuristic bots: random spot + random elevation, worker-side shrink-to-fit, some bots extend the main axis.
import { baseFlake, apply, existingOf, radiusFor, LIMITS } from './flake3d.mjs';
import { writeFileSync } from 'node:fs';
const TARGET = +(process.argv[2] || 400), stages = [0, 10, 25, 50, 100, 200, 400, 1000];
let s = 99; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
let f = baseFlake(), n = 0, tries = 0; const t0 = Date.now(); const vt = [];
const save = () => writeFileSync(`out/D3-${String(n).padStart(4, '0')}.json`, JSON.stringify(f));
save();
while (n < TARGET && tries < TARGET * 30) {
  tries++; const cache = existingOf(f);
  let p;
  if (r() < 0.3) { // push the main axis outward
    const axis = f.branches.filter((b) => b.stem.every((q) => Math.abs(q[1]) < 1e-6 && Math.abs(q[2]) < 1e-6)).sort((a, b) => b.stem[1][0] - a.stem[1][0])[0];
    p = { parentId: axis.id, t: 1, side: 1, angleDeg: 0, elevDeg: 0, lengthRatio: 0.35 };
  } else {
    const b = f.branches[Math.floor(r() * f.branches.length)];
    p = { parentId: b.id, t: +(0.15 + r() * 0.75).toFixed(2), side: b.id === 'arm' ? 1 : (r() < 0.5 ? 1 : -1), angleDeg: 30 + r() * 45, elevDeg: (r() - 0.5) * 70, lengthRatio: 0.6 };
  }
  p = { ...p, density: r(), tip: LIMITS.tips[Math.floor(r() * 3)], seed: 'd' + tries };
  let res; const t1 = performance.now();
  for (let lr = p.lengthRatio; lr >= LIMITS.lengthRatio[0] - 1e-9; lr -= 0.08) { res = apply(f, { ...p, lengthRatio: +Math.max(LIMITS.lengthRatio[0], lr).toFixed(2) }, 'd' + (n + 1), 'bot' + (n + 1), cache); if (res.ok) break; }
  vt.push(performance.now() - t1);
  if (!res.ok) continue;
  f = res.flake; n++;
  if (stages.includes(n)) { save(); console.log(n, 'radius limit', radiusFor(f).toFixed(2), Math.round((Date.now() - t0) / 1000) + 's'); }
}
vt.sort((a, b) => a - b);
console.log({ n, tries, workerSideTryMsMedian: +vt[vt.length >> 1].toFixed(1) });
