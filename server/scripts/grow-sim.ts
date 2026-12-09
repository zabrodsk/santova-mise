/**
 * Reference growth (docs/plan/vlocka.md, section 13). Not part of CI.
 * Simulated bots follow sections 7, 8 and 10 and grow a flake to 400 branches.
 * Usage: npx tsx scripts/grow-sim.ts [out.svg] [seed]
 */
import { writeFileSync } from "node:fs";
import { Flake, LIMITS, publicSegs, rng, symmetric, type Recipe, type Role, type Tip } from "../missions/santa/core/flake.js";

const out = process.argv[2] ?? "grow-sim.svg";
const rand = rng(Number(process.argv[3] ?? 1));
const STAGES = [10, 50, 100, 200, 400];
const FIT = 3.4;
const tips: Tip[] = ["needle", "plate", "fern"];

const f = new Flake();
const checks: number[] = [];
const panels: string[] = [];
let attempts = 0;
let conflicts = 0;
let switched = 0;
const t0 = performance.now();

function panel(n: number, i: number, size = 330): string {
  const ppu = size / 2 / FIT;
  const cx = i * size + size / 2;
  const cy = size / 2;
  let lines = "";
  for (const b of f.branches) {
    const segs = publicSegs(b);
    for (const [x1, y1, x2, y2, w] of segs) {
      for (const s of symmetric([{ a: [x1, y1], b: [x2, y2], w, kind: 0 }])) {
        const lw = Math.max(0.35, (0.9 * w * ppu) / 48.5);
        lines += `<line x1="${(cx + s.a[0] * ppu).toFixed(1)}" y1="${(cy - s.a[1] * ppu).toFixed(1)}" x2="${(cx + s.b[0] * ppu).toFixed(1)}" y2="${(cy - s.b[1] * ppu).toFixed(1)}" stroke-width="${lw.toFixed(2)}"/>`;
      }
    }
  }
  return `<g stroke="#cfeaff" stroke-linecap="round" filter="url(#glow)">${lines}</g><text x="${cx}" y="${size - 12}" fill="#9fb6d9" font-family="sans-serif" font-size="14" text-anchor="middle">${n} contributions</text>`;
}

while (f.count < 400 && attempts < 4000) {
  attempts++;
  const role: Role = rand() < 1 / 3 ? "extend" : "branch";
  const offer = f.offer(role, rand);
  if (offer.switched) switched++;
  if (!offer.spots.length) continue;
  // Section 10: extenders take the axis tip if offered; length 75-100 % of max, lower half for plate/fern.
  const s = offer.role === "extend" && offer.spots[0].axis ? offer.spots[0] : offer.spots[Math.floor(rand() * offer.spots.length)];
  const tip = tips[Math.floor(rand() * 3)];
  const share = tip === "needle" ? 0.75 + 0.25 * rand() : 0.75 + 0.125 * rand();
  let r: Recipe = {
    parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg,
    lengthRatio: Math.max(LIMITS.lengthRatio[0], +(s.maxLengthRatio * share).toFixed(3)),
    density: +rand().toFixed(2), tip, seed: Math.floor(rand() * 2 ** 32),
  };
  for (let retry = 0; retry < 5; retry++) {
    const c0 = performance.now();
    const res = f.check(r, offer.role);
    checks.push(performance.now() - c0);
    if (res.ok) {
      f.add(`b_${f.count}`, r, res.geom);
      if (STAGES.includes(f.count)) {
        panels.push(panel(f.count, panels.length));
        const reach = Math.max(...f.branches.flatMap((b) => b.segs.map((g) => Math.hypot(...g.b))));
        console.log(`${f.count} branches: R ${f.radius().toFixed(2)}, reach ${reach.toFixed(2)}, axis ${f.axisTip().stem[1][0].toFixed(2)}, depth ${Math.max(...f.branches.map((b) => b.depth))}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      }
      break;
    }
    if (res.code !== "collision") break;
    conflicts++;
    const hint = f.hint(r, res.reason, offer.role);
    if ("maxLengthRatio" in hint) r = { ...r, lengthRatio: hint.maxLengthRatio };
    else if ("angleDeg" in hint) r = { ...r, angleDeg: hint.angleDeg };
    else if (hint.nearbyFree.length) {
      const n = hint.nearbyFree[0];
      r = { ...r, parentId: n.parentId, t: n.t, side: n.side, angleDeg: n.angleDeg, lengthRatio: n.maxLengthRatio * 0.8 < 0.12 ? 0.12 : +(n.maxLengthRatio * 0.8).toFixed(3) };
    } else break;
  }
}

checks.sort((a, b) => a - b);
const o0 = performance.now();
f.offer("branch"); // first offer after the last write recomputes free spots
const offerMs = performance.now() - o0;
console.log(`done: ${f.count} branches in ${attempts} attempts, ${conflicts} rejections, ${switched} role switches`);
console.log(`check p50 ${checks[Math.floor(checks.length / 2)].toFixed(2)} ms, p95 ${checks[Math.floor(checks.length * 0.95)].toFixed(2)} ms; first offer after the last write: ${offerMs.toFixed(0)} ms`);

const W = 330 * STAGES.length;
writeFileSync(
  out,
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="330" viewBox="0 0 ${W} 330">
<defs><radialGradient id="bg"><stop offset="0" stop-color="#16294d"/><stop offset="1" stop-color="#070d1c"/></radialGradient>
<filter id="glow"><feGaussianBlur stdDeviation="1.2" result="b"/><feFlood flood-color="#7fc4ff"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="100%" height="100%" fill="url(#bg)"/>${panels.join("")}</svg>`,
);
console.log(`sheet: ${out}`);
