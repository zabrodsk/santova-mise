/**
 * Snowflake geometry, D6 symmetry, verifier, free spots, roles and hints.
 * Pure code without I/O. Spec: docs/plan/vlocka.md (takes precedence over appendix B of the brief).
 *
 * Canonical geometry lives on one arm (the +x axis). The flake is shown with
 * D6 symmetry: 6 rotations x mirror (y -> -y) = 12 copies.
 */

export type Vec = [number, number];
export type Tip = "needle" | "plate" | "fern";
/** 0 = trunk (stem), 1 = side spike, 2 = tip ornament. */
export type SegKind = 0 | 1 | 2;
export type Role = "extend" | "branch";
export type RejectReason = "collision" | "outside" | "self";

export interface Seg {
  a: Vec;
  b: Vec;
  /** Width relative to the branch stem (1 = stem). */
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
  /** Tip extension (t = 1). */
  extension?: true;
  /** Tip of the main axis of the arm. */
  axis?: true;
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
  /** Extensions of the main axis: angle below this. */
  axisAngle: 15,
  minClearance: 0.012,
  baseRadius: 1.35,
  maxSeed: 2 ** 32 - 1,
};

export const ARM_ID = "arm";
/** Share of participants with the extender role (spec 7). */
export const EXTEND_SHARE = 1 / 3;
const CELL = 0.04;
const EPS = 1e-6;
/** Scales for free-spot probing and hints (spec 8, 9). */
const SPOT_SCALE = [0.12, 0.2, 0.3, 0.45, 0.6];
const EXT_SCALE = [0.2, 0.35, 0.5];
const AXIS_SCALE = [0.35, 0.25, 0.15];
const SPOT_T = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const SPOT_ANGLES = [35, 55, 75];
export const TOP_SPOTS = 80;
export const OFFER_SIZE = 15;
const RADIUS_REFRESH = 1.03;
/**
 * Half-width of the corridor kept free in front of the axis tip, so the axis can always grow.
 * Covers the widest axis extension (plate/fern/spikes of a 0.35 x 0.8 branch) plus clearance.
 */
export const AXIS_CORRIDOR = 0.05;
/** The corridor starts this far behind the tip (more than the largest clearance 0.012). */
const CORRIDOR_BACK = 0.015;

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

/** 32-bit FNV-1a. */
export function fnv1a32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export const hashSeed = fnv1a32;

/** Server-assigned role of a participant (spec 7). */
export function roleFor(participantId: string): Role {
  return fnv1a32(`${participantId}:role`) % Math.round(1 / EXTEND_SHARE) === 0 ? "extend" : "branch";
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

/** Geometry of a recipe attached to `parent` (spec 4). Deterministic in the recipe (incl. seed). */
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
  const rand = rng(fnv1a32(String(r.seed)));
  const segs: Seg[] = [{ a: start, b: end, w: 1, kind: 0 }];
  const n = Math.round(1 + 6 * r.density);
  for (let i = 1; i <= n; i++) {
    const u = 0.5 + (0.5 * i) / (n + 1);
    const at = addv(start, mulv(dir, L * u));
    const sl = L * (0.08 + 0.14 * rand()) * (1.2 - u);
    for (const sd of [1, -1]) segs.push({ a: at, b: addv(at, mulv(dirOf(deg + sd * 60), sl)), w: 0.5, kind: 1 });
  }
  if (r.tip === "needle") segs.push({ a: end, b: addv(end, mulv(dir, L * 0.15)), w: 0.35, kind: 2 });
  if (r.tip === "plate") segs.push(...hexPlate(end, L * 0.13, deg));
  if (r.tip === "fern") {
    for (const sd of [1, -1]) segs.push({ a: end, b: addv(end, mulv(dirOf(deg + sd * 35), L * 0.18)), w: 0.45, kind: 2 });
  }
  return { stem: [start, end], segs, depth: parent.depth + 1 };
}

const onAxis = (b: Branch) => Math.abs(b.stem[0][1]) < EPS && Math.abs(b.stem[1][1]) < EPS && b.stem[1][0] > 0;

// ---------- parameter check ----------

export interface ParamError {
  field: string;
  message: string;
}

/** Range rules (spec 6.1). Assumes types are already correct. */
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
  else if (r.parentId === ARM_ID && r.side !== 1) errs.push({ field: "side", message: "must be 1 on arm (the mirror makes the other side)" });
  if (!LIMITS.tips.includes(r.tip)) errs.push({ field: "tip", message: `must be one of ${LIMITS.tips.join(", ")}` });
  if (!(Number.isInteger(r.seed) && r.seed >= 0 && r.seed <= LIMITS.maxSeed)) errs.push({ field: "seed", message: `must be an integer 0-${LIMITS.maxSeed}` });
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

type Geom = { stem: [Vec, Vec]; segs: Seg[]; depth: number };

export type CheckResult =
  | { ok: true; geom: Geom }
  | { ok: false; code: "invalid"; errors: ParamError[] }
  | { ok: false; code: "unknown_parent" }
  | { ok: false; code: "wrong_role"; role: Role }
  | { ok: false; code: "collision"; reason: RejectReason; with: string[]; maxRadius: number };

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

export type Hint = { maxLengthRatio: number } | { angleDeg: number } | { nearbyFree: FreeSpot[] };

export interface Offer {
  /** Effective role: an extender with nowhere to extend is switched to `branch`. */
  role: Role;
  switched: boolean;
  spots: FreeSpot[];
}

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
   * All known free spots (spec 8, over all parents). Adding geometry only shrinks free space, so a
   * spot is re-verified lazily (one check) when it is about to be offered, and rescanned when it no
   * longer fits. The radius grows, so radius-capped spots are rescanned in 3 % steps.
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

  /** Allowed radius R(n) = 1.35 * sqrt(1 + n/60), n before adding. */
  radius(): number {
    return LIMITS.baseRadius * Math.sqrt(1 + this.count / 60);
  }

  /** Tip of the main axis: the axis branch whose stem reaches the largest x. */
  axisTip(): Branch {
    let tip = this.byId.get(ARM_ID)!;
    for (const b of this.branches) if (onAxis(b) && b.stem[1][0] > tip.stem[1][0]) tip = b;
    return tip;
  }

  /**
   * Extension from a branch of the main axis (parent on the axis, t >= 0.95), at any angle. Spec 7 says
   * angle < 15; a 15° extension from the axis tip also blocks the axis for good (it shares the start
   * point with the straight continuation), so the whole tip of the axis is reserved for extenders.
   */
  isAxisExtension(r: Pick<Recipe, "parentId" | "t" | "angleDeg">): boolean {
    const p = this.byId.get(r.parentId);
    return !!p && onAxis(p) && isExtension(r.t);
  }

  /**
   * Does the recipe fit the role? Extenders must extend, and on the axis only straight on (angle < 15).
   * Branchers must not extend the axis.
   */
  fitsRole(r: Pick<Recipe, "parentId" | "t" | "angleDeg">, role: Role): boolean {
    if (role === "branch") return !this.isAxisExtension(r);
    return isExtension(r.t) && (!this.isAxisExtension(r) || r.angleDeg < LIMITS.axisAngle);
  }

  /** Full check (spec 6). Without `role` the role step is skipped. */
  check(r: Recipe, role?: Role): CheckResult {
    const errors = checkParams(r);
    if (errors.length) return { ok: false, code: "invalid", errors };
    const parent = this.byId.get(r.parentId);
    if (!parent) return { ok: false, code: "unknown_parent" };
    if (role && !this.fitsRole(r, role)) return { ok: false, code: "wrong_role", role };
    return this.checkGeometry(parent, r, true);
  }

  private checkGeometry(parent: Branch, r: Recipe, collectAll: boolean): CheckResult {
    const geom = buildBranch(parent, r);
    const R = this.radius();
    const fail = (reason: RejectReason, w: string[] = []): CheckResult => ({ ok: false, code: "collision", reason, with: w, maxRadius: R });
    // Rotations and mirroring keep the norm, so copy 0 decides the radius.
    for (const s of geom.segs) if (norm(s.a) > R + EPS || norm(s.b) > R + EPS) return fail("outside");

    const L = norm([geom.stem[1][0] - geom.stem[0][0], geom.stem[1][1] - geom.stem[0][1]]);
    const clr = Math.min(LIMITS.minClearance, 0.08 * L);
    const start = geom.stem[0];
    const ext = isExtension(r.t);
    const hits = new Set<string>();

    // Existing geometry is D6-symmetric, so copy 0 of the new branch is enough.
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
          if (hits.has(e.owner)) continue;
          if (e.minX > maxX || e.maxX < minX || e.minY > maxY || e.maxY < minY) continue;
          if (e.owner === parent.id) {
            // (b) Extensions grow through the parent's tip ornament. Their stem also passes the parent's
            // side spikes next to the tip; otherwise one dense extension would block the axis forever.
            if (ext && (e.kind === 2 || (e.kind === 1 && sg.kind === 0))) continue;
            // (a) The new stem may touch the parent stem at the attach point (and must leave it).
            if (sg.kind === 0 && e.kind === 0 && pointSegDist(e.a, e.b, start) < EPS && pointSegDist(e.a, e.b, sg.b) >= clr) continue;
          }
          if (segDist(sg.a, sg.b, e.a, e.b) < clr) {
            hits.add(e.owner);
            if (!collectAll) return fail("collision", [...hits]);
          }
        }
      }
    }
    if (hits.size) return fail("collision", [...hits]);
    // Keep the corridor in front of the axis tip free for the axis (not in spec 6; see AXIS_CORRIDOR).
    if (!this.isAxisExtension(r)) {
      const tip = this.axisTip();
      if (geom.segs.some((sg) => entersCorridor(sg, tip.stem[1][0]))) return fail("collision", [tip.id]);
    }
    if (selfCollides(geom.segs, clr)) return fail("self");
    return { ok: true, geom };
  }

  /** Append a branch whose recipe already passed `check`. Returns the stored branch. */
  add(id: string, r: Recipe, geom?: Geom): Branch {
    const parent = this.byId.get(r.parentId);
    if (!parent) throw new Error(`unknown parent ${r.parentId}`);
    const g = geom ?? buildBranch(parent, r);
    const b: Branch = { id, parentId: r.parentId, recipe: r, stem: g.stem, segs: g.segs, depth: g.depth, version: this.version + 1 };
    this.insert(b);
    this.version = b.version;
    this.addSpotsFor(b);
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

  /** Walk `scale` in order, stop at the first failure; returns the last length that fit (0 = none). */
  private maxFit(parent: Branch, r: Recipe, scale: number[]): { fit: number; byRadius: boolean } {
    let fit = 0;
    for (const lr of scale) {
      const res = this.checkGeometry(parent, { ...r, lengthRatio: lr }, false);
      if (res.ok) fit = lr;
      else return { fit, byRadius: !res.ok && res.code === "collision" && res.reason === "outside" };
    }
    return { fit, byRadius: false };
  }

  private probe(parent: Branch, t: number, side: 1 | -1, angleDeg: number, lengthRatio: number): CheckResult {
    return this.checkGeometry(parent, { parentId: parent.id, t, side, angleDeg, lengthRatio, density: 0, tip: "needle", seed: 0 }, false);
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

  /** Make sure the spot still fits at the current version; rescan if not. Returns false if gone. */
  private verify(e: SpotEntry): boolean {
    if (e.checkedAt === this.version) return e.spot.maxLengthRatio > 0;
    const parent = this.byId.get(e.spot.parentId)!;
    if (this.probe(parent, e.spot.t, e.spot.side, e.spot.angleDeg, e.spot.maxLengthRatio).ok) {
      e.checkedAt = this.version;
      return true;
    }
    this.rescan(e);
    return e.spot.maxLengthRatio > 0;
  }

  private addSpotsFor(p: Branch): void {
    const rand = rng(fnv1a32(`spot:${p.id}`));
    const push = (t: number, side: 1 | -1, angles: number[], scale: number[]) => {
      const spot: FreeSpot = { parentId: p.id, t, side, angleDeg: angles[0], maxLengthRatio: 0 };
      if (t === 1) spot.extension = true;
      const e: SpotEntry = { spot, angles, scale, byRadius: false, checkedAt: -1, k: rand() };
      this.rescan(e);
      if (e.spot.maxLengthRatio > 0) this.spots.push(e);
    };
    // The arm lies on the mirror axis: its side -1 is the mirror image of side +1.
    const sides: (1 | -1)[] = p.id === ARM_ID ? [1] : [1, -1];
    push(1, 1, [0], EXT_SCALE);
    if (p.id !== ARM_ID) for (const side of sides) push(1, side, [15], EXT_SCALE);
    for (const t of SPOT_T) for (const side of sides) push(t, side, SPOT_ANGLES, SPOT_SCALE);
  }

  /** Top free spots for the current version, best first (spec 8.5). Spots are advice; the check decides. */
  freeSpots(): FreeSpot[] {
    if (this.topCache?.version === this.version) return this.topCache.spots;
    const order = (x: SpotEntry, y: SpotEntry) => y.spot.maxLengthRatio - x.spot.maxLengthRatio || x.k - y.k;
    for (;;) {
      this.spots.sort(order);
      const top: FreeSpot[] = [];
      let changed = false;
      for (const e of this.spots) {
        if (top.length >= TOP_SPOTS) break;
        const before = e.spot.maxLengthRatio;
        if (!this.verify(e)) {
          changed = true;
          continue;
        }
        if (e.spot.maxLengthRatio !== before) {
          changed = true;
          continue;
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

  /** The axis tip spot with the longest of 0.35 / 0.25 / 0.15 that passes, or null. */
  axisSpot(): FreeSpot | null {
    const tip = this.axisTip();
    for (const lr of AXIS_SCALE) {
      if (this.probe(tip, 1, 1, 0, lr).ok) return { parentId: tip.id, t: 1, side: 1, angleDeg: 0, maxLengthRatio: lr, extension: true, axis: true };
    }
    return null;
  }

  /**
   * What a bot gets to read (spec 7, 8): extenders get the axis tip and up to 14 more extensions
   * (outermost first); branchers get 15 random spots of the top 80 without axis extensions.
   * An extender with nowhere to extend is switched to `branch`.
   */
  offer(role: Role, rand: () => number = Math.random, size = OFFER_SIZE): Offer {
    if (role === "extend") {
      const spots: FreeSpot[] = [];
      const axis = this.axisSpot();
      if (axis) spots.push(axis);
      const dist = (s: FreeSpot) => {
        const p = this.byId.get(s.parentId)!;
        return norm(addv(p.stem[0], mulv([p.stem[1][0] - p.stem[0][0], p.stem[1][1] - p.stem[0][1]], s.t)));
      };
      // The axis is served by the axis spot; other extensions come from side branches.
      const exts = this.spots.filter((e) => e.spot.extension && !this.isAxisExtension(e.spot));
      exts.sort((x, y) => dist(y.spot) - dist(x.spot));
      for (const e of exts) {
        if (spots.length >= size) break;
        if (this.verify(e)) spots.push(e.spot);
      }
      if (spots.length) return { role, switched: false, spots };
      return { ...this.offer("branch", rand, size), switched: true };
    }
    const pool = this.freeSpots().filter((s) => this.fitsRole(s, "branch"));
    const all = [...pool];
    shuffle(all, rand);
    return { role, switched: false, spots: all.slice(0, size).sort((a, b) => b.maxLengthRatio - a.maxLengthRatio) };
  }

  /** Random sample of `n` spots for a brancher (kept for tests and tools). */
  sampleSpots(n: number, rand: () => number = Math.random): FreeSpot[] {
    return this.offer("branch", rand, n).spots;
  }

  /** Advice after a rejection (spec 9). */
  hint(r: Recipe, reason: RejectReason, role?: Role): Hint {
    const parent = this.byId.get(r.parentId);
    if (parent && (reason === "collision" || reason === "outside")) {
      const { fit } = this.maxFit(parent, r, SPOT_SCALE.filter((x) => x <= r.lengthRatio));
      if (fit) return { maxLengthRatio: fit };
    }
    if (parent && reason === "self") {
      const angles = [...SPOT_ANGLES].sort((a, b) => Math.abs(a - r.angleDeg) - Math.abs(b - r.angleDeg));
      for (const angleDeg of angles) {
        if (angleDeg === r.angleDeg) continue;
        if (this.checkGeometry(parent, { ...r, angleDeg }, false).ok) return { angleDeg };
      }
    }
    return { nearbyFree: this.nearbyFree(r, role) };
  }

  /** Up to 3 spots on the same parent or its parent, closest in t first. */
  private nearbyFree(r: Recipe, role?: Role): FreeSpot[] {
    const grand = this.byId.get(r.parentId)?.parentId ?? null;
    const ok = (s: FreeSpot) => !role || this.fitsRole(s, role);
    const pick = (ids: (string | null)[]) => {
      const out: FreeSpot[] = [];
      const cands = this.spots
        .filter((e) => ids.includes(e.spot.parentId) && ok(e.spot))
        .sort((a, b) => Math.abs(a.spot.t - r.t) - Math.abs(b.spot.t - r.t));
      for (const e of cands) {
        if (out.length >= 3) break;
        if (this.verify(e)) out.push(e.spot);
      }
      return out;
    };
    const local = pick([r.parentId, grand]);
    if (local.length) return local;
    return this.offer(role ?? "branch", Math.random, 3).spots;
  }
}

/** Does a canonical segment come within AXIS_CORRIDOR of the axis beyond x = tip - CORRIDOR_BACK? */
function entersCorridor(sg: { a: Vec; b: Vec }, tipEndX: number): boolean {
  const tipX = tipEndX - CORRIDOR_BACK;
  let [a, b] = sg.a[0] <= sg.b[0] ? [sg.a, sg.b] : [sg.b, sg.a];
  if (b[0] <= tipX) return false;
  if (a[0] < tipX) {
    // Clip to the part in front of the tip.
    const k = (tipX - a[0]) / (b[0] - a[0]);
    a = [tipX, a[1] + k * (b[1] - a[1])];
  }
  if ((a[1] > 0) !== (b[1] > 0) || a[1] === 0 || b[1] === 0) return true;
  return Math.min(Math.abs(a[1]), Math.abs(b[1])) < AXIS_CORRIDOR;
}

/**
 * Collision between the 12 copies of the new branch itself (spec 6.7): segments are deduplicated
 * across copies (both ends to 5 decimals, order-free, -0 -> 0), pairs from the same copy and pairs
 * sharing an endpoint are skipped. Copy 0 against the rest is enough by symmetry.
 */
function selfCollides(segs: Seg[], clr: number): boolean {
  const k5 = (x: number) => {
    const v = Math.round(x * 1e5) / 1e5;
    return (v === 0 ? 0 : v).toFixed(5);
  };
  const key = (a: Vec, b: Vec) => [`${k5(a[0])},${k5(a[1])}`, `${k5(b[0])},${k5(b[1])}`].sort().join("|");
  const seen = new Set<string>();
  const uniq: { a: Vec; b: Vec; copy: number }[] = [];
  TRANSFORMS.forEach((tf, copy) => {
    for (const g of segs) {
      const a = tf(g.a);
      const b = tf(g.b);
      const k = key(a, b);
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push({ a, b, copy });
    }
  });
  const mine = uniq.filter((q) => q.copy === 0);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const q of mine) {
    minX = Math.min(minX, q.a[0], q.b[0]);
    maxX = Math.max(maxX, q.a[0], q.b[0]);
    minY = Math.min(minY, q.a[1], q.b[1]);
    maxY = Math.max(maxY, q.a[1], q.b[1]);
  }
  for (const o of uniq) {
    if (o.copy === 0) continue;
    if (Math.max(o.a[0], o.b[0]) < minX - clr || Math.min(o.a[0], o.b[0]) > maxX + clr) continue;
    if (Math.max(o.a[1], o.b[1]) < minY - clr || Math.min(o.a[1], o.b[1]) > maxY + clr) continue;
    for (const m of mine) {
      if (near(m.a, o.a) || near(m.a, o.b) || near(m.b, o.a) || near(m.b, o.b)) continue;
      if (segDist(m.a, m.b, o.a, o.b) < clr) return true;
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

/** Canonical segments for the public API: [x1, y1, x2, y2, w, kind] with final w = min(3, 6 * stem length) * w (spec 11). */
export function publicSegs(b: Branch): number[][] {
  const stemLen = norm([b.stem[1][0] - b.stem[0][0], b.stem[1][1] - b.stem[0][1]]);
  const scale = Math.min(3, 6 * stemLen);
  return b.segs.map((s) => [r4(s.a[0]), r4(s.a[1]), r4(s.b[0]), r4(s.b[1]), r4(scale * s.w), s.kind]);
}

export function round3(v: Vec): Vec {
  return [Math.round(v[0] * 1000) / 1000, Math.round(v[1] * 1000) / 1000];
}
