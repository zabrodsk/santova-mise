/**
 * Snowflake geometry, D6 symmetry, collision check, free spots and hints.
 * Pure code without I/O. Algorithm per docs/ZADANI-v3.md, appendix B.
 *
 * Canonical geometry lives on one arm (the +x axis). The flake is shown with
 * D6 symmetry: 6 rotations x mirror (y -> -y) = 12 copies.
 */

export type Vec = [number, number];
export type Tip = "needle" | "plate" | "fern";
/** 0 = trunk (stem), 1 = side spike, 2 = tip ornament. */
export type SegKind = 0 | 1 | 2;

export interface Seg {
  a: Vec;
  b: Vec;
  /** Relative stroke width. */
  w: number;
  kind: SegKind;
}

export interface Recipe {
  parentId: string;
  t: number;
  side: 1 | -1;
  angleDeg: number;
  lengthRatio: number;
  density: number;
  tip: Tip;
  seed: number;
}

export interface Branch {
  id: string;
  parentId: string | null;
  recipe: Recipe | null;
  stem: [Vec, Vec];
  segs: Seg[];
  depth: number;
  /** Flake version in which the branch was accepted (arm = 0). */
  version: number;
}

export interface FreeSpot {
  parentId: string;
  t: number;
  side: 1 | -1;
  angleDeg: number;
  maxLengthRatio: number;
}

export const LIMITS = {
  t: [0.1, 1] as const,
  angleDeg: [0, 75] as const,
  lengthRatio: [0.12, 0.6] as const,
  density: [0, 1] as const,
  tips: ["needle", "plate", "fern"] as Tip[],
  /** Angles below this are only allowed for tip extensions. */
  minSideAngle: 25,
  /** t at or above this is a tip extension. */
  extensionT: 0.95,
  minClearance: 0.012,
  baseRadius: 1.35,
};

export const ARM_ID = "arm";
const CELL = 0.04;
const EPS = 1e-6;
/** Fine scale for collision hints. */
const HINT_SCALE = [0.12, 0.15, 0.18, 0.21, 0.24, 0.27, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6];
/** Coarse scales for free-spot probing (appendix B). */
const SPOT_SCALE = [0.12, 0.2, 0.3, 0.45, 0.6];
const EXT_SCALE = [0.2, 0.35, 0.5];
const SPOT_T = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const SPOT_ANGLES = [35, 55, 75];
const EXT_ANGLES = [0, 15];
export const TOP_SPOTS = 80;
const RADIUS_REFRESH = 1.03;

// ---------- math ----------

const rad = (d: number) => (d * Math.PI) / 180;
const dirOf = (deg: number): Vec => [Math.cos(rad(deg)), Math.sin(rad(deg))];
const addv = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const mulv = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s];
const norm = (a: Vec) => Math.hypot(a[0], a[1]);
const near = (a: Vec, b: Vec) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;

/** mulberry32 */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pointSegDist(a: Vec, b: Vec, c: Vec): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const L = abx * abx + aby * aby;
  const t = L ? Math.max(0, Math.min(1, ((c[0] - a[0]) * abx + (c[1] - a[1]) * aby) / L)) : 0;
  return Math.hypot(a[0] + abx * t - c[0], a[1] + aby * t - c[1]);
}

const orient = (a: Vec, b: Vec, c: Vec) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

export function segDist(p1: Vec, p2: Vec, q1: Vec, q2: Vec): number {
  if (orient(p1, p2, q1) * orient(p1, p2, q2) < 0 && orient(q1, q2, p1) * orient(q1, q2, p2) < 0) return 0;
  return Math.min(pointSegDist(p1, p2, q1), pointSegDist(p1, p2, q2), pointSegDist(q1, q2, p1), pointSegDist(q1, q2, p2));
}

/** The 12 D6 transforms: copy index = 2k + (mirrored ? 1 : 0). */
const TRANSFORMS: ((p: Vec) => Vec)[] = [];
for (let k = 0; k < 6; k++) {
  for (const m of [1, -1]) {
    const c = Math.cos(rad(60 * k));
    const s = Math.sin(rad(60 * k));
    TRANSFORMS.push((p) => {
      const x = p[0];
      const y = p[1] * m;
      return [x * c - y * s, x * s + y * c];
    });
  }
}

export function symmetric(segs: Seg[]): (Seg & { copy: number })[] {
  const out: (Seg & { copy: number })[] = [];
  TRANSFORMS.forEach((tf, copy) => {
    for (const g of segs) out.push({ ...g, a: tf(g.a), b: tf(g.b), copy });
  });
  return out;
}

// ---------- geometry ----------

function hexPlate(c: Vec, r: number, rot: number): Seg[] {
  const out: Seg[] = [];
  for (let i = 0; i < 6; i++) {
    out.push({ a: addv(c, mulv(dirOf(rot + i * 60), r)), b: addv(c, mulv(dirOf(rot + (i + 1) * 60), r)), w: 0.45, kind: 2 });
  }
  return out;
}

export function baseArm(): Branch {
  const segs: Seg[] = [{ a: [0.06, 0], b: [1, 0], w: 1, kind: 0 }];
  for (const x of [0.35, 0.6, 0.82]) {
    const l = 0.09 * (1.1 - x);
    segs.push({ a: [x, 0], b: addv([x, 0], mulv(dirOf(60), l)), w: 0.5, kind: 1 });
  }
  segs.push(...hexPlate([1, 0], 0.045, 0));
  return { id: ARM_ID, parentId: null, recipe: null, stem: [[0.06, 0], [1, 0]], segs, depth: 0, version: 0 };
}

export const isExtension = (t: number) => t >= LIMITS.extensionT;

/** Geometry of a recipe attached to `parent`. Deterministic in the recipe (incl. seed). */
export function buildBranch(parent: Branch, r: Recipe): { stem: [Vec, Vec]; segs: Seg[]; depth: number } {
  const [s0, s1] = parent.stem;
  const pv: Vec = [s1[0] - s0[0], s1[1] - s0[1]];
  const pdir = (Math.atan2(pv[1], pv[0]) * 180) / Math.PI;
  const plen = norm(pv);
  const start = addv(s0, mulv(pv, r.t));
  const deg = pdir + r.side * r.angleDeg;
  const L = (isExtension(r.t) ? Math.max(plen, 0.8) : plen) * r.lengthRatio;
  const dir = dirOf(deg);
  const end = addv(start, mulv(dir, L));
  const rand = rng(hashSeed(`${r.seed}`));
  const segs: Seg[] = [{ a: start, b: end, w: 1, kind: 0 }];
  const n = Math.round(1 + 6 * r.density);
  for (let i = 1; i <= n; i++) {
    const pos = 0.5 + (0.5 * i) / (n + 1);
    const at = addv(start, mulv(dir, L * pos));
    const sl = L * (0.08 + 0.14 * rand()) * (1.2 - pos);
    for (const sd of [1, -1]) segs.push({ a: at, b: addv(at, mulv(dirOf(deg + sd * 60), sl)), w: 0.5, kind: 1 });
  }
  if (r.tip === "plate") segs.push(...hexPlate(end, L * 0.13, deg));
  if (r.tip === "fern") {
    for (const sd of [1, -1]) segs.push({ a: end, b: addv(end, mulv(dirOf(deg + sd * 35), L * 0.18)), w: 0.45, kind: 2 });
  }
  if (r.tip === "needle") segs.push({ a: end, b: addv(end, mulv(dir, L * 0.15)), w: 0.35, kind: 2 });
  return { stem: [start, end], segs, depth: parent.depth + 1 };
}

// ---------- parameter check ----------

export interface ParamError {
  field: string;
  message: string;
}

/** Range rules that zod alone cannot express. Assumes types are already correct. */
export function checkParams(r: Recipe): ParamError[] {
  const errs: ParamError[] = [];
  const range = (field: keyof Recipe, [lo, hi]: readonly [number, number]) => {
    const v = r[field] as number;
    if (!(Number.isFinite(v) && v >= lo && v <= hi)) errs.push({ field, message: `must be between ${lo} and ${hi}` });
  };
  range("t", LIMITS.t);
  range("angleDeg", LIMITS.angleDeg);
  range("lengthRatio", LIMITS.lengthRatio);
  range("density", LIMITS.density);
  if (r.side !== 1 && r.side !== -1) errs.push({ field: "side", message: "must be 1 or -1" });
  if (!LIMITS.tips.includes(r.tip)) errs.push({ field: "tip", message: `must be one of ${LIMITS.tips.join(", ")}` });
  if (!Number.isInteger(r.seed)) errs.push({ field: "seed", message: "must be an integer" });
  if (r.angleDeg < LIMITS.minSideAngle && !isExtension(r.t)) {
    errs.push({ field: "angleDeg", message: `below ${LIMITS.minSideAngle} is allowed only for tip extensions (t >= ${LIMITS.extensionT})` });
  }
  return errs;
}

// ---------- flake ----------

interface IndexedSeg {
  a: Vec;
  b: Vec;
  kind: SegKind;
  owner: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export type CheckResult =
  | { ok: true; geom: { stem: [Vec, Vec]; segs: Seg[]; depth: number } }
  | { ok: false; code: "unknown_parent" }
  | { ok: false; code: "invalid"; errors: ParamError[] }
  | { ok: false; code: "outside"; maxRadius: number }
  | { ok: false; code: "collision"; with: string[] };

interface SpotEntry {
  spot: FreeSpot;
  angles: number[];
  scale: number[];
  /** The last scan stopped at the radius limit. */
  byRadius: boolean;
  /** Version at which the spot was last verified. */
  checkedAt: number;
  /** Fixed random tie-break. */
  k: number;
}

export type Hint = { maxLengthRatio: number } | { nearbyFree: FreeSpot[] };

/**
 * A flake state with a spatial index over all 12 copies of all branches.
 * Mutable: `add` appends a branch and bumps `version`. Accepted branches never change.
 */
export class Flake {
  readonly branches: Branch[] = [];
  private readonly byId = new Map<string, Branch>();
  private readonly grid = new Map<number, IndexedSeg[]>();
  version = 0;
  /**
   * All known free spots. Adding geometry only shrinks free space, so a spot is re-verified lazily
   * (one check) when it reaches the top list, and rescanned only when it no longer fits.
   */
  private spots: SpotEntry[] = [];
  private spotsRadius = 0;
  private topCache: { version: number; spots: FreeSpot[] } | null = null;

  constructor(branches: Branch[] = [baseArm()]) {
    for (const b of branches) this.insert(b);
    this.version = Math.max(0, ...branches.map((b) => b.version));
    this.spotsRadius = this.radius();
    for (const b of branches) this.addSpotsFor(b);
  }

  get(id: string): Branch | undefined {
    return this.byId.get(id);
  }

  /** Number of contributed branches (without the arm). */
  get count(): number {
    return this.branches.length - 1;
  }

  /** Allowed radius: 1.35 * sqrt(1 + n/60). */
  radius(): number {
    return LIMITS.baseRadius * Math.sqrt(1 + this.count / 60);
  }

  /** Full check of a recipe against the current state. */
  check(r: Recipe, opts: { collectAll?: boolean } = {}): CheckResult {
    const errors = checkParams(r);
    if (errors.length) return { ok: false, code: "invalid", errors };
    const parent = this.byId.get(r.parentId);
    if (!parent) return { ok: false, code: "unknown_parent" };
    return this.checkGeometry(parent, r, opts.collectAll ?? true);
  }

  private checkGeometry(parent: Branch, r: Recipe, collectAll: boolean): CheckResult {
    const geom = buildBranch(parent, r);
    const R = this.radius();
    // Rotations and mirroring keep the norm, so copy 0 decides the radius.
    for (const s of geom.segs) {
      if (norm(s.a) > R + EPS || norm(s.b) > R + EPS) return { ok: false, code: "outside", maxRadius: R };
    }
    const L = norm([geom.stem[1][0] - geom.stem[0][0], geom.stem[1][1] - geom.stem[0][1]]);
    const clr = Math.min(LIMITS.minClearance, 0.08 * L);
    const start = geom.stem[0];
    const ext = isExtension(r.t);
    const hits = new Set<string>();

    // Existing geometry is D6-symmetric, so checking copy 0 of the new branch is enough.
    for (const sg of geom.segs) {
      const minX = Math.min(sg.a[0], sg.b[0]) - clr;
      const maxX = Math.max(sg.a[0], sg.b[0]) + clr;
      const minY = Math.min(sg.a[1], sg.b[1]) - clr;
      const maxY = Math.max(sg.a[1], sg.b[1]) + clr;
      const seen = new Set<IndexedSeg>();
      for (const key of cellKeys(minX, maxX, minY, maxY)) {
        const bucket = this.grid.get(key);
        if (!bucket) continue;
        for (const e of bucket) {
          if (seen.has(e)) continue;
          seen.add(e);
          if (hits.has(e.owner) && collectAll) continue;
          if (e.minX > maxX || e.maxX < minX || e.minY > maxY || e.maxY < minY) continue;
          // Extensions grow through the parent's tip ornament.
          if (ext && e.owner === parent.id && e.kind === 2) continue;
          if (sg.kind === 0 && e.kind === 0 && pointSegDist(e.a, e.b, start) < EPS) {
            // The new stem may touch the parent stem where it attaches, and a sibling stem that
            // starts at the very same point. It must leave the contact point, not run along it.
            const contact = e.owner === parent.id || (near(e.a, start) && this.byId.get(e.owner)?.parentId === parent.id);
            if (contact && pointSegDist(e.a, e.b, sg.b) >= clr && (e.owner === parent.id || pointSegDist(sg.a, sg.b, e.b) >= clr)) continue;
          }
          if (segDist(sg.a, sg.b, e.a, e.b) < clr) {
            hits.add(e.owner);
            if (!collectAll) return { ok: false, code: "collision", with: [...hits] };
          }
        }
      }
    }
    if (hits.size) return { ok: false, code: "collision", with: [...hits] };
    if (selfCollides(geom.segs, clr)) return { ok: false, code: "collision", with: ["self"] };
    return { ok: true, geom };
  }

  /** Append a branch whose recipe already passed `check`. Returns the stored branch. */
  add(id: string, r: Recipe, geom?: { stem: [Vec, Vec]; segs: Seg[]; depth: number }): Branch {
    const parent = this.byId.get(r.parentId);
    if (!parent) throw new Error(`unknown parent ${r.parentId}`);
    const g = geom ?? buildBranch(parent, r);
    const b: Branch = { id, parentId: r.parentId, recipe: r, stem: g.stem, segs: g.segs, depth: g.depth, version: this.version + 1 };
    this.insert(b);
    this.version = b.version;
    this.addSpotsFor(b);
    // The radius grows with every branch; spots capped by it get longer. Refresh in 3 % steps.
    if (this.radius() > this.spotsRadius * RADIUS_REFRESH) {
      this.spotsRadius = this.radius();
      for (const e of this.spots) if (e.byRadius) this.rescan(e);
      this.spots = this.spots.filter((e) => e.spot.maxLengthRatio > 0);
    }
    return b;
  }

  private insert(b: Branch): void {
    if (this.byId.has(b.id)) throw new Error(`duplicate branch ${b.id}`);
    this.branches.push(b);
    this.byId.set(b.id, b);
    for (const s of symmetric(b.segs)) {
      const e: IndexedSeg = {
        a: s.a,
        b: s.b,
        kind: s.kind,
        owner: b.id,
        minX: Math.min(s.a[0], s.b[0]),
        maxX: Math.max(s.a[0], s.b[0]),
        minY: Math.min(s.a[1], s.b[1]),
        maxY: Math.max(s.a[1], s.b[1]),
      };
      for (const key of cellKeys(e.minX - 0.02, e.maxX + 0.02, e.minY - 0.02, e.maxY + 0.02)) {
        let bucket = this.grid.get(key);
        if (!bucket) this.grid.set(key, (bucket = []));
        bucket.push(e);
      }
    }
  }

  /** Largest lengthRatio from `scale` that fits (0 = none), and whether the radius stopped it. */
  private maxFit(parent: Branch, r: Recipe, scale: number[]): { fit: number; byRadius: boolean } {
    let fit = 0;
    for (const lr of scale) {
      const res = this.checkGeometry(parent, { ...r, lengthRatio: lr }, false);
      if (res.ok) fit = lr;
      else return { fit, byRadius: res.code === "outside" };
    }
    return { fit, byRadius: false };
  }

  /** Probe one spot: best angle and the largest length that fits. */
  private rescan(e: SpotEntry): void {
    const parent = this.byId.get(e.spot.parentId)!;
    let best = 0;
    let bestAngle = e.angles[0];
    let byRadius = false;
    for (const angleDeg of e.angles) {
      const r: Recipe = { parentId: parent.id, t: e.spot.t, side: e.spot.side, angleDeg, lengthRatio: e.scale[0], density: 0, tip: "needle", seed: 0 };
      const res = this.maxFit(parent, r, e.scale);
      if (res.byRadius) byRadius = true;
      if (res.fit > best) {
        best = res.fit;
        bestAngle = angleDeg;
      }
    }
    e.spot = { ...e.spot, angleDeg: bestAngle, maxLengthRatio: best };
    e.byRadius = byRadius;
    e.checkedAt = this.version;
  }

  private addSpotsFor(p: Branch): void {
    const rand = rng(hashSeed(`spot:${p.id}`));
    const push = (t: number, side: 1 | -1, angles: number[], scale: number[]) => {
      const e: SpotEntry = { spot: { parentId: p.id, t, side, angleDeg: angles[0], maxLengthRatio: 0 }, angles, scale, byRadius: false, checkedAt: -1, k: rand() };
      this.rescan(e);
      if (e.spot.maxLengthRatio > 0) this.spots.push(e);
    };
    // The arm lies on the mirror axis: its side -1 is the mirror image of side +1.
    const sides: (1 | -1)[] = p.id === ARM_ID ? [1] : [1, -1];
    push(1, 1, [0], EXT_SCALE);
    if (p.id !== ARM_ID) for (const side of sides) push(1, side, [15], EXT_SCALE);
    for (const t of SPOT_T) for (const side of sides) push(t, side, SPOT_ANGLES, SPOT_SCALE);
  }

  /** Top free spots for the current version, best first. Spots are advice; the check decides. */
  freeSpots(): FreeSpot[] {
    if (this.topCache?.version === this.version) return this.topCache.spots;
    const order = (x: SpotEntry, y: SpotEntry) => y.spot.maxLengthRatio - x.spot.maxLengthRatio || x.k - y.k;
    for (;;) {
      this.spots.sort(order);
      const top: FreeSpot[] = [];
      let changed = false;
      for (const e of this.spots) {
        if (top.length >= TOP_SPOTS) break;
        if (e.checkedAt < this.version) {
          const parent = this.byId.get(e.spot.parentId)!;
          const r: Recipe = { ...e.spot, lengthRatio: e.spot.maxLengthRatio, density: 0, tip: "needle", seed: 0 };
          if (this.checkGeometry(parent, r, false).ok) {
            e.checkedAt = this.version;
          } else {
            this.rescan(e);
            changed = true;
            continue;
          }
        }
        top.push(e.spot);
      }
      if (changed) {
        this.spots = this.spots.filter((e) => e.spot.maxLengthRatio > 0);
        continue;
      }
      this.topCache = { version: this.version, spots: top };
      return top;
    }
  }

  /** The top list in random order; different per call. */
  shuffledSpots(rand: () => number = Math.random): FreeSpot[] {
    const all = [...this.freeSpots()];
    shuffle(all, rand);
    return all;
  }

  /** Random sample of `n` spots from the top list, best first; different per call. */
  sampleSpots(n: number, rand: () => number = Math.random): FreeSpot[] {
    return this.shuffledSpots(rand)
      .slice(0, n)
      .sort((a, b) => b.maxLengthRatio - a.maxLengthRatio);
  }

  /** Advice after a collision / out-of-radius rejection. */
  hint(r: Recipe): Hint {
    const parent = this.byId.get(r.parentId);
    if (parent) {
      const { fit } = this.maxFit(parent, r, HINT_SCALE.filter((x) => x < r.lengthRatio));
      if (fit) return { maxLengthRatio: fit };
    }
    const spots = this.freeSpots();
    const sameParent = spots
      .filter((s) => s.parentId === r.parentId)
      .sort((a, b) => Math.abs(a.t - r.t) - Math.abs(b.t - r.t));
    const nearby = (sameParent.length ? sameParent : spots).slice(0, 3);
    return { nearbyFree: nearby };
  }
}

/** Collision between the 12 copies of the new branch itself. */
function selfCollides(segs: Seg[], clr: number): boolean {
  const copies: { a: Vec; b: Vec }[][] = TRANSFORMS.map((tf) => segs.map((g) => ({ a: tf(g.a), b: tf(g.b) })));
  const box = (list: { a: Vec; b: Vec }[]) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const q of list) {
      minX = Math.min(minX, q.a[0], q.b[0]);
      maxX = Math.max(maxX, q.a[0], q.b[0]);
      minY = Math.min(minY, q.a[1], q.b[1]);
      maxY = Math.max(maxY, q.a[1], q.b[1]);
    }
    return { minX, maxX, minY, maxY };
  };
  const mine = copies[0];
  // A branch lying on a mirror axis coincides with its mirror copy: skip those duplicates.
  const same = (x: { a: Vec; b: Vec }, y: { a: Vec; b: Vec }) => (near(x.a, y.a) && near(x.b, y.b)) || (near(x.a, y.b) && near(x.b, y.a));
  const onAxis = copies[1].every((q) => mine.some((m) => same(m, q)));
  const b0 = box(mine);
  // Copy 0 against every other copy is enough: symmetry covers all other pairs.
  for (let c = 1; c < copies.length; c++) {
    if (onAxis && c % 2 === 1) continue;
    const other = copies[c];
    const bc = box(other);
    if (bc.minX > b0.maxX + clr || bc.maxX < b0.minX - clr || bc.minY > b0.maxY + clr || bc.maxY < b0.minY - clr) continue;
    for (const m of mine) {
      for (const o of other) {
        if (same(m, o)) continue;
        if (near(m.a, o.a)) continue; // copies meeting at a shared attach point (e.g. on an axis)
        if (segDist(m.a, m.b, o.a, o.b) < clr) return true;
      }
    }
  }
  return false;
}

function cellKeys(minX: number, maxX: number, minY: number, maxY: number): number[] {
  const x0 = Math.floor(minX / CELL);
  const x1 = Math.floor(maxX / CELL);
  const y0 = Math.floor(minY / CELL);
  const y1 = Math.floor(maxY / CELL);
  const out: number[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push((x + 4096) * 8192 + (y + 4096));
  return out;
}

function shuffle<T>(arr: T[], rand: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

// ---------- output shapes ----------

const r4 = (x: number) => Math.round(x * 10000) / 10000;

/** Canonical segments for the public API: [x1, y1, x2, y2, w, kind]. */
export function publicSegs(b: Branch): number[][] {
  return b.segs.map((s) => [r4(s.a[0]), r4(s.a[1]), r4(s.b[0]), r4(s.b[1]), s.w, s.kind]);
}

export function round3(v: Vec): Vec {
  return [Math.round(v[0] * 1000) / 1000, Math.round(v[1] * 1000) / 1000];
}
