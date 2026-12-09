// Spike: snowflake made of branches that bots attach onto existing branches.
// Pure, deterministic. Canonical geometry lives on one arm; the flake shows it with D6 symmetry (6 rotations x mirror).

export const LIMITS = {
  lengthRatio: [0.12, 0.6],   // branch length relative to its parent stem
  angleDeg: [0, 75],          // angle away from the parent direction (<25 only for tip extensions, t>=0.95)
  t: [0.1, 1.0],              // attach position along the parent stem (1.0 = extend from the tip)
  density: [0, 1],            // side spikes along the stem
  tips: ['needle', 'plate', 'fern'],
  minClearance: 0.012,        // minimum gap to any existing geometry
  maxRadius: 1.35,            // base radius; grows with contributions (variant A)
  growth: true,
};

// ---------- small math ----------
const rad = (d) => (d * Math.PI) / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const dirOf = (deg) => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const len = (a) => Math.hypot(a[0], a[1]);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function rng(seed) { // mulberry32
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function hashSeed(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

function segDist(p1, p2, q1, q2) {
  const d = (a, b, c) => { // point c to segment ab
    const ab = [b[0] - a[0], b[1] - a[1]]; const ac = [c[0] - a[0], c[1] - a[1]];
    const L = ab[0] ** 2 + ab[1] ** 2; const t = L ? Math.max(0, Math.min(1, (ac[0] * ab[0] + ac[1] * ab[1]) / L)) : 0;
    return Math.hypot(a[0] + ab[0] * t - c[0], a[1] + ab[1] * t - c[1]);
  };
  const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  if (o(p1, p2, q1) * o(p1, p2, q2) < 0 && o(q1, q2, p1) * o(q1, q2, p2) < 0) return 0;
  return Math.min(d(p1, p2, q1), d(p1, p2, q2), d(q1, q2, p1), d(q1, q2, p2));
}

// ---------- flake state ----------
// branch = { id, parentId, t, side, angleDeg, lengthRatio, density, tip, author, version }
export function baseFlake() {
  return { version: 0, branches: [{ id: 'arm', parentId: null, author: 'platform', stem: [[0.06, 0], [1, 0]], depth: 0, segs: armSegs() }] };
}
function armSegs() { // base gift: a plain arm with a few small spikes and a plate tip
  const s = [{ a: [0.06, 0], b: [1, 0], w: 1, stem: true }];
  for (const x of [0.35, 0.6, 0.82]) { const l = 0.09 * (1.1 - x); s.push({ a: [x, 0], b: add([x, 0], mul(dirOf(60), l)), w: 0.5 }); }
  s.push(...hexPlate([1, 0], 0.045, 0));
  return s;
}
function hexPlate(c, r, rot) {
  const out = []; for (let i = 0; i < 6; i++) { const a = add(c, mul(dirOf(rot + i * 60), r)), b = add(c, mul(dirOf(rot + (i + 1) * 60), r)); out.push({ a, b, w: 0.45, plate: true, tip: true }); } return out;
}

// Build geometry of a proposed branch on top of a flake. Returns { stem, segs, depth } or throws.
export function buildBranch(flake, p) {
  const parent = flake.branches.find((b) => b.id === p.parentId);
  if (!parent) throw new Error('unknown parent');
  const [s0, s1] = parent.stem;
  const pdir = Math.atan2(s1[1] - s0[1], s1[0] - s0[0]) * 180 / Math.PI;
  const plen = len([s1[0] - s0[0], s1[1] - s0[1]]);
  const start = add(s0, mul([s1[0] - s0[0], s1[1] - s0[1]], p.t));
  const deg = pdir + p.side * p.angleDeg;
  // tip extensions are sized against the flake scale (not the shrinking parent) so the flake can actually grow outward
  const L = p.t >= 0.95 ? Math.max(plen, 0.8) * p.lengthRatio : plen * p.lengthRatio;
  const end = add(start, mul(dirOf(deg), L));
  const r = rng(hashSeed(p.seed ?? JSON.stringify(p)));
  const segs = [{ a: start, b: end, w: 1, stem: true }];
  const n = Math.round(1 + p.density * 6);
  for (let i = 1; i <= n; i++) {
    const t = 0.5 + 0.5 * i / (n + 1); const at = add(start, mul(dirOf(deg), L * t));
    const sl = L * (0.08 + 0.14 * r()) * (1.2 - t);
    for (const sd of [1, -1]) segs.push({ a: at, b: add(at, mul(dirOf(deg + sd * 60), sl)), w: 0.5 });
  }
  if (p.tip === 'plate') segs.push(...hexPlate(end, L * 0.13, deg));
  if (p.tip === 'fern') for (const sd of [1, -1]) { const b = add(end, mul(dirOf(deg + sd * 35), L * 0.18)); segs.push({ a: end, b, w: 0.45, tip: true }); }
  if (p.tip === 'needle') segs.push({ a: end, b: add(end, mul(dirOf(deg), L * 0.15)), w: 0.35, tip: true });
  return { stem: [start, end], segs, depth: parent.depth + 1 };
}

// D6 copies of a canonical segment list
export function symmetric(segs) {
  const out = [];
  for (let k = 0; k < 6; k++) for (const m of [1, -1]) {
    const c = Math.cos(rad(60 * k)), s = Math.sin(rad(60 * k));
    const tf = (p) => { const x = p[0], y = p[1] * m; return [x * c - y * s, x * s + y * c]; };
    for (const g of segs) out.push({ ...g, a: tf(g.a), b: tf(g.b), copy: k * 2 + (m < 0 ? 1 : 0) });
  }
  return out;
}

// Validation of a proposal against a given flake state. Cheap: O(new segs x existing segs).
const CELL = 0.04;
export function radiusFor(flake) { const n = flake.branches.length - 1; return LIMITS.growth ? LIMITS.maxRadius * Math.sqrt(1 + n / 60) : LIMITS.maxRadius; }
export function existingOf(flake) {
  const segs = symmetric(flake.branches.flatMap((b) => b.segs.map((s) => ({ ...s, owner: b.id }))));
  const grid = new Map();
  for (const e of segs) for (const k of cellsOf(e.a, e.b, 0.02)) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e); }
  return { segs, grid };
}
function cellsOf(a, b, pad) {
  const out = []; const x0 = Math.floor((Math.min(a[0], b[0]) - pad) / CELL), x1 = Math.floor((Math.max(a[0], b[0]) + pad) / CELL);
  const y0 = Math.floor((Math.min(a[1], b[1]) - pad) / CELL), y1 = Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push(x + ':' + y); return out;
}
export function validate(flake, p, cache) {
  const errs = [];
  const inR = (v, [a, b]) => typeof v === 'number' && v >= a && v <= b;
  if (!inR(p.t, LIMITS.t)) errs.push('t');
  if (!inR(p.angleDeg, LIMITS.angleDeg)) errs.push('angleDeg');
  if (p.angleDeg < 25 && p.t < 0.95) errs.push('small angle only for tip extension');
  if (!inR(p.lengthRatio, LIMITS.lengthRatio)) errs.push('lengthRatio');
  if (!inR(p.density, LIMITS.density)) errs.push('density');
  if (!LIMITS.tips.includes(p.tip)) errs.push('tip');
  if (p.side !== 1 && p.side !== -1) errs.push('side');
  if (p.parentId === 'arm' && p.side !== 1) errs.push('arm side must be +1 (mirror makes the other side)');
  if (errs.length) return { ok: false, reason: 'params', detail: errs };
  let g; try { g = buildBranch(flake, p); } catch (e) { return { ok: false, reason: 'parent', detail: e.message }; }
  const mine = symmetric(g.segs);
  const R = radiusFor(flake);
  if (mine.some((s) => len(s.a) > R || len(s.b) > R)) return { ok: false, reason: 'outside' };
  const existing = cache || existingOf(flake);
  const L = dist2(g.stem[0], g.stem[1]);
  const clr = Math.min(LIMITS.minClearance, 0.08 * L);
  // existing geometry is D6-symmetric, so checking copy 0 of the new branch is enough
  for (const sg of mine.filter((m) => m.copy === 0)) {
    const cand = new Set(); for (const k of cellsOf(sg.a, sg.b, clr)) for (const e of existing.grid.get(k) || []) cand.add(e);
    for (const e of cand) {
      // the new stem may touch the parent stem it grows from (same symmetric copy)
      if (p.t >= 0.95 && e.owner === p.parentId && e.tip) continue; // extensions grow through the parent's tip ornament
      if (sg.stem && e.stem && e.owner === p.parentId && segDist(sg.a, sg.a, e.a, e.b) < 1e-6) continue;
      if (Math.min(e.a[0], e.b[0]) > Math.max(sg.a[0], sg.b[0]) + clr || Math.max(e.a[0], e.b[0]) < Math.min(sg.a[0], sg.b[0]) - clr || Math.min(e.a[1], e.b[1]) > Math.max(sg.a[1], sg.b[1]) + clr || Math.max(e.a[1], e.b[1]) < Math.min(sg.a[1], sg.b[1]) - clr) continue;
      if (segDist(sg.a, sg.b, e.a, e.b) < clr) return { ok: false, reason: 'collision', with: e.owner };
    }
  }
  // self-collision between symmetric copies of the new branch.
  // A branch lying on a mirror axis is its own mirror image: drop those duplicate copies first.
  const key = (q) => [q.a, q.b].map((v) => v.map((x) => x.toFixed(5)).join(',')).sort().join('|');
  const copy0 = new Set(mine.filter((q) => q.copy === 0).map(key));
  const onAxis = mine.filter((q) => q.copy === 1).every((q) => copy0.has(key(q)));
  const selfSet = onAxis ? mine.filter((q) => q.copy % 2 === 0) : mine;
  for (let i = 0; i < selfSet.length; i++) for (let j = i + 1; j < selfSet.length; j++) {
    const mine_i = selfSet[i], mine_j = selfSet[j];
    if (mine_i.copy === mine_j.copy) continue;
    const same = (u, v) => Math.hypot(u.a[0] - v.a[0], u.a[1] - v.a[1]) < 1e-6 && Math.hypot(u.b[0] - v.b[0], u.b[1] - v.b[1]) < 1e-6;
    if (same(mine_i, mine_j)) continue; // on-axis mirror copies coincide
    if (Math.hypot(mine_i.a[0] - mine_j.a[0], mine_i.a[1] - mine_j.a[1]) < 1e-6) continue;
    if (segDist(mine_i.a, mine_i.b, mine_j.a, mine_j.b) < clr) return { ok: false, reason: 'self-collision' };
  }
  return { ok: true, geom: g };
}

export function apply(flake, p, id, author) {
  const v = validate(flake, p);
  if (!v.ok) return { ok: false, ...v };
  const b = { id, parentId: p.parentId, author, proposal: p, stem: v.geom.stem, segs: v.geom.segs, depth: v.geom.depth, version: flake.version + 1 };
  return { ok: true, flake: { version: flake.version + 1, branches: [...flake.branches, b] } };
}

// What a bot gets to read: branches + free attach spots with how much room there is.
export function describe(flake, { sample = 0, seed = 1 } = {}) {
  const existing = existingOf(flake);
  const spots = [];
  let pool = flake.branches;
  if (sample && pool.length > sample) { let x = seed; const rr = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); pool = [...pool].sort(() => rr() - 0.5).slice(0, sample); }
  for (const b of pool) {
    // tip extension probe
    for (const angleDeg of [0, 15]) for (const side of b.id === 'arm' ? [1] : [1, -1]) {
      if (b.id === 'arm' && angleDeg) continue;
      let ok = 0; for (const lr of [0.2, 0.35, 0.5]) { const v = validate(flake, { parentId: b.id, t: 1, side, angleDeg, lengthRatio: lr, density: 0, tip: 'needle', seed: 'probe' }, existing); if (v.ok) ok = lr; else break; }
      if (ok) spots.push({ parentId: b.id, t: 1, side, maxLengthRatio: ok, angleDeg, extension: true });
    }
    for (const t of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9]) for (const side of b.id === 'arm' ? [1] : [1, -1]) {
      // room = longest probe (as lengthRatio) that does not hit anything, best of a few angles
      let best = 0, bestAngle = null;
      for (const angleDeg of [35, 55, 75]) {
        let ok = 0;
        for (const lr of [0.12, 0.2, 0.3, 0.45, 0.6]) {
          const v = validate(flake, { parentId: b.id, t, side, angleDeg, lengthRatio: lr, density: 0, tip: 'needle', seed: 'probe' }, existing);
          if (v.ok) ok = lr; else break;
        }
        if (ok > best) { best = ok; bestAngle = angleDeg; }
      }
      if (best) spots.push({ parentId: b.id, t, side, maxLengthRatio: best, angleDeg: bestAngle });
    }
  }
  return {
    version: flake.version,
    branches: flake.branches.map((b) => ({ id: b.id, parentId: b.parentId, depth: b.depth, author: b.author, from: b.stem[0].map((x) => +x.toFixed(3)), to: b.stem[1].map((x) => +x.toFixed(3)) })),
    freeSpots: spots,
    maxRadius: +radiusFor(flake).toFixed(3),
  };
}

// ---------- SVG render ----------
export function svg(flake, { size = 900, highlight = null, title = '', fit = 1.45 } = {}) {
  const S = size / 2 / (fit * 1.05);
  const T = (p) => `${(size / 2 + p[0] * S).toFixed(1)},${(size / 2 - p[1] * S).toFixed(1)}`;
  let lines = '';
  for (const b of flake.branches) {
    const hl = highlight && (b.author === highlight || b.id === highlight);
    const segs = symmetric(b.segs);
    const width = Math.max(0.6, (4.2 - b.depth * 0.9) * 1.45 / fit);
    for (const s of segs) {
      lines += `<line x1="${T(s.a).split(',')[0]}" y1="${T(s.a).split(',')[1]}" x2="${T(s.b).split(',')[0]}" y2="${T(s.b).split(',')[1]}" stroke="${hl ? '#ffd166' : 'url(#ice)'}" stroke-width="${(width * s.w).toFixed(2)}" stroke-linecap="round"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<defs><radialGradient id="bg"><stop offset="0" stop-color="#16294d"/><stop offset="1" stop-color="#070d1c"/></radialGradient>
<linearGradient id="ice" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${size}" y2="${size}"><stop offset="0" stop-color="#e8f6ff"/><stop offset="1" stop-color="#8fd3ff"/></linearGradient>
<filter id="glow"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="100%" height="100%" fill="url(#bg)"/><g filter="url(#glow)">${lines}</g>
<text x="16" y="${size - 16}" fill="#9fb6d9" font-family="sans-serif" font-size="16">${title}</text></svg>`;
}
