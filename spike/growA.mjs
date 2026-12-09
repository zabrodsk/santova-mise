// Variant A: the flake may grow outward; radius limit grows with sqrt(contributions).
import { baseFlake, apply, describe, svg, LIMITS, radiusFor } from './flake.mjs';
import { rngF } from './grow.mjs';
import { writeFileSync } from 'node:fs';
const TARGET = +(process.argv[2] || 400), stages = [0, 10, 25, 50, 100, 200, 400, 800, 1000];
const r = rngF(4242); let f = baseFlake(); let n = 0, tries = 0; const t0 = Date.now();
const save = () => { writeFileSync(`out/A2-${String(n).padStart(4, '0')}.json`, JSON.stringify(f)); writeFileSync(`out/A2-${String(n).padStart(4, '0')}.svg`, svg(f, { title: `${n} příspěvků, poloměr ${radiusFor(f).toFixed(2)}`, size: 900, fit: radiusFor(f) })); };
save();
while (n < TARGET && tries < TARGET * 4) {
  tries++;
  const d = describe(f, { sample: 40, seed: tries });
  if (!d.freeSpots.length) continue;
  const rad = (s) => { const b = f.branches.find((x) => x.id === s.parentId); const [a, c] = b.stem; return Math.hypot(a[0] + (c[0] - a[0]) * s.t, a[1] + (c[1] - a[1]) * s.t); };
  const outward = r() < 0.35; // a third of bots like to push the edge outwards
  if (outward) { // extend the main axis (like a real dendrite's primary arm) when there is room in the growing radius
    const axis = f.branches.filter((b) => Math.abs(b.stem[1][1]) < 1e-6 && Math.abs(b.stem[0][1]) < 1e-6).sort((a, b) => b.stem[1][0] - a.stem[1][0])[0];
    let done = false;
    for (const lr of [0.35, 0.25, 0.15]) {
      const p = { parentId: axis.id, t: 1, side: 1, angleDeg: 0, lengthRatio: lr, density: r(), tip: LIMITS.tips[Math.floor(r() * 3)], seed: 'x' + tries };
      const res = apply(f, p, 'a' + (n + 1), 'bot' + (n + 1));
      if (res.ok) { f = res.flake; n++; done = true; break; }
    }
    if (done) { if (stages.includes(n)) { save(); console.log(n, 'radius', radiusFor(f).toFixed(2), 'axis', axis.stem[1][0].toFixed(2), Math.round((Date.now() - t0) / 1000) + 's'); } continue; }
  }
  const pool = outward && d.freeSpots.some((x) => x.extension) && r() < 0.5 ? d.freeSpots.filter((x) => x.extension) : d.freeSpots;
  const spots = pool.sort((a, b) => outward ? rad(b) - rad(a) : b.maxLengthRatio - a.maxLengthRatio).slice(0, 10);
  const s = spots[Math.floor(r() * spots.length)];
  const p = { parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: s.maxLengthRatio * (0.75 + 0.25 * r()), density: r(), tip: LIMITS.tips[Math.floor(r() * 3)], seed: 'a' + tries };
  if (p.lengthRatio < LIMITS.lengthRatio[0]) p.lengthRatio = LIMITS.lengthRatio[0];
  const res = apply(f, p, 'a' + (n + 1), 'bot' + (n + 1));
  if (!res.ok) continue;
  f = res.flake; n++;
  if (stages.includes(n)) { save(); console.log(n, 'radius', radiusFor(f).toFixed(2), 'depth', Math.max(...f.branches.map((b) => b.depth)), Math.round((Date.now() - t0) / 1000) + 's'); }
}
console.log({ n, tries });
