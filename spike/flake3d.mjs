// Spike variant A (real 3D): branches may leave the plane. Symmetry D6h = 6 rotations x mirror(y) x mirror(z) = 24 copies.
export const LIMITS = { t: [0.1, 1.0], angleDeg: [0, 75], elevDeg: [-40, 40], lengthRatio: [0.12, 0.6], density: [0, 1], tips: ['needle', 'plate', 'fern'], minClearance: 0.012, baseRadius: 1.35 };
const rad = (d) => (d * Math.PI) / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const dirAE = (az, el) => [Math.cos(rad(el)) * Math.cos(rad(az)), Math.cos(rad(el)) * Math.sin(rad(az)), Math.sin(rad(el))];
const angles = (v) => { const n = norm(v); return [Math.atan2(v[1], v[0]) * 180 / Math.PI, Math.asin(v[2] / n) * 180 / Math.PI]; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (str) => { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// closest distance between 3D segments
export function segDist(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r); let s, t;
  if (a < 1e-12 && e < 1e-12) return norm(r);
  if (a < 1e-12) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else { const c = dot(d1, r); if (e < 1e-12) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else { const b = dot(d1, d2), den = a * e - b * b; s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); } } }
  return norm(sub(add(p1, mul(d1, s)), add(p2, mul(d2, t))));
}

export const radiusFor = (flake) => LIMITS.baseRadius * Math.sqrt(1 + (flake.branches.length - 1) / 60);

export function baseFlake() {
  const s = [{ a: [0.06, 0, 0], b: [1, 0, 0], w: 1, stem: true }];
  for (const x of [0.35, 0.6, 0.82]) { const l = 0.09 * (1.1 - x); s.push({ a: [x, 0, 0], b: add([x, 0, 0], mul(dirAE(60, 0), l)), w: 0.5 }); }
  s.push(...hexPlate([1, 0, 0], 0.045, 0, 0));
  return { version: 0, branches: [{ id: 'arm', parentId: null, author: 'platform', stem: [[0.06, 0, 0], [1, 0, 0]], depth: 0, segs: s }] };
}
function hexPlate(c, r, az, el) { // plate perpendicular-ish: in the plane spanned by the branch's horizontal normal and up vector
  const out = []; const u = dirAE(az + 90, 0), v = [-Math.sin(rad(el)) * Math.cos(rad(az)), -Math.sin(rad(el)) * Math.sin(rad(az)), Math.cos(rad(el))];
  const P = (i) => add(c, add(mul(u, r * Math.cos(rad(60 * i))), mul(v, r * Math.sin(rad(60 * i)) * 0.35)));
  for (let i = 0; i < 6; i++) out.push({ a: P(i), b: P(i + 1), w: 0.45, tip: true }); return out;
}

export function buildBranch(flake, p) {
  const parent = flake.branches.find((b) => b.id === p.parentId); if (!parent) throw new Error('unknown parent');
  const [s0, s1] = parent.stem; const pv = sub(s1, s0); const plen = norm(pv); const [paz, pel] = angles(pv);
  const start = add(s0, mul(pv, p.t));
  const az = paz + p.side * p.angleDeg, el = Math.max(-80, Math.min(80, pel + p.elevDeg));
  const L = p.t >= 0.95 ? Math.max(plen, 0.8) * p.lengthRatio : plen * p.lengthRatio;
  const d = dirAE(az, el); const end = add(start, mul(d, L)); const r = rng(hash(p.seed ?? JSON.stringify(p)));
  const segs = [{ a: start, b: end, w: 1, stem: true }]; const n = Math.round(1 + p.density * 6);
  for (let i = 1; i <= n; i++) {
    const t = 0.5 + 0.5 * i / (n + 1); const at = add(start, mul(d, L * t)); const sl = L * (0.08 + 0.14 * r()) * (1.2 - t);
    const tilt = (r() - 0.5) * 50; // side spikes fan slightly out of the branch plane -> volume
    for (const sd of [1, -1]) segs.push({ a: at, b: add(at, mul(dirAE(az + sd * 60, el + tilt * sd), sl)), w: 0.5 });
  }
  if (p.tip === 'plate') segs.push(...hexPlate(end, L * 0.13, az, el));
  if (p.tip === 'fern') for (const sd of [1, -1]) segs.push({ a: end, b: add(end, mul(dirAE(az + sd * 35, el + sd * 20), L * 0.18)), w: 0.45, tip: true });
  if (p.tip === 'needle') segs.push({ a: end, b: add(end, mul(d, L * 0.15)), w: 0.35, tip: true });
  return { stem: [start, end], segs, depth: parent.depth + 1 };
}

export function symmetric(segs) {
  const out = [];
  for (let k = 0; k < 6; k++) for (const my of [1, -1]) for (const mz of [1, -1]) {
    const c = Math.cos(rad(60 * k)), s = Math.sin(rad(60 * k));
    const tf = (p) => { const x = p[0], y = p[1] * my; return [x * c - y * s, x * s + y * c, p[2] * mz]; };
    for (const g of segs) out.push({ ...g, a: tf(g.a), b: tf(g.b), copy: k * 4 + (my < 0 ? 2 : 0) + (mz < 0 ? 1 : 0) });
  }
  return out;
}
const CELL = 0.05;
const cellsOf = (a, b, pad) => { const lo = [0, 1, 2].map((i) => Math.floor((Math.min(a[i], b[i]) - pad) / CELL)), hi = [0, 1, 2].map((i) => Math.floor((Math.max(a[i], b[i]) + pad) / CELL)); const out = [];
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) out.push(x + ':' + y + ':' + z); return out; };
export function existingOf(flake) {
  const segs = symmetric(flake.branches.flatMap((b) => b.segs.map((s) => ({ ...s, owner: b.id })))); const grid = new Map();
  for (const e of segs) for (const k of cellsOf(e.a, e.b, 0.02)) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e); }
  return { segs, grid };
}
export function validate(flake, p, cache) {
  const inR = (v, [a, b]) => typeof v === 'number' && v >= a && v <= b;
  for (const k of ['t', 'angleDeg', 'elevDeg', 'lengthRatio', 'density']) if (!inR(p[k], LIMITS[k])) return { ok: false, reason: 'params:' + k };
  if (!LIMITS.tips.includes(p.tip) || (p.side !== 1 && p.side !== -1)) return { ok: false, reason: 'params' };
  if (p.angleDeg < 25 && p.t < 0.95) return { ok: false, reason: 'params:angle' };
  if (p.parentId === 'arm' && p.side !== 1) return { ok: false, reason: 'params:side' };
  let g; try { g = buildBranch(flake, p); } catch { return { ok: false, reason: 'parent' }; }
  const mine = symmetric(g.segs); const R = radiusFor(flake);
  if (mine.some((s) => norm(s.a) > R || norm(s.b) > R)) return { ok: false, reason: 'outside' };
  const existing = cache || existingOf(flake); const clr = Math.min(LIMITS.minClearance, 0.08 * norm(sub(g.stem[1], g.stem[0])));
  const onParent = (pt, e) => segDist(pt, pt, e.a, e.b) < 1e-6;
  for (const sg of mine.filter((m) => m.copy === 0)) {
    const cand = new Set(); for (const k of cellsOf(sg.a, sg.b, clr)) for (const e of existing.grid.get(k) || []) cand.add(e);
    for (const e of cand) {
      if (p.t >= 0.95 && e.owner === p.parentId && e.tip) continue;
      if (sg.stem && e.stem && e.owner === p.parentId && onParent(sg.a, e)) continue;
      if (segDist(sg.a, sg.b, e.a, e.b) < clr) return { ok: false, reason: 'collision', with: e.owner };
    }
  }
  // self collisions between copies; copies that coincide (branch lies on a mirror plane) are deduplicated
  const key = (q) => [q.a, q.b].map((v) => v.map((x) => x.toFixed(5)).join(',')).sort().join('|');
  const seen = new Map(); for (const q of mine) { const k = q.copy + '#'; } const uniq = []; const byKey = new Set();
  const copyKeys = new Map(); for (const q of mine) { if (!copyKeys.has(q.copy)) copyKeys.set(q.copy, []); copyKeys.get(q.copy).push(key(q)); }
  const sig = new Map(); for (const [c, ks] of copyKeys) { const s = ks.sort().join(';'); if (!byKey.has(s)) { byKey.add(s); sig.set(c, true); } }
  const selfSet = mine.filter((q) => sig.has(q.copy));
  for (let i = 0; i < selfSet.length; i++) for (let j = i + 1; j < selfSet.length; j++) {
    const A = selfSet[i], B = selfSet[j]; if (A.copy === B.copy) continue;
    if (norm(sub(A.a, B.a)) < 1e-6) continue; // fan-out from a shared point on a mirror plane
    if (Math.abs(A.a[0] - B.a[0]) > 0.4 || Math.abs(A.a[1] - B.a[1]) > 0.4) continue;
    if (segDist(A.a, A.b, B.a, B.b) < clr) return { ok: false, reason: 'self-collision' };
  }
  return { ok: true, geom: g };
}
export function apply(flake, p, id, author, cache) {
  const v = validate(flake, p, cache); if (!v.ok) return v;
  return { ok: true, flake: { version: flake.version + 1, branches: [...flake.branches, { id, parentId: p.parentId, author, proposal: p, stem: v.geom.stem, segs: v.geom.segs, depth: v.geom.depth }] } };
}
