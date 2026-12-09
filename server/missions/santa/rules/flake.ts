/**
 * The snowflake as an artifact (docs/plan/vlocka.md). Contribution "branch": one recipe, checked by the
 * geometry engine in ../core/flake.ts. Roles (section 7), offer (8) and hints (9) are decided here.
 */
import type { ApplyResult, ArtifactModule, Ctx, Person, ViewResult } from "../../../src/platform/types.js";
import { Flake, LIMITS, publicSegs, rng, roleFor, round3, type FreeSpot, type Recipe, type Role } from "../core/flake.js";

interface Meta {
  author: Person | null;
  acceptedAt: string;
}

export interface FlakeState {
  flake: Flake;
  /** branch id -> author and time */
  meta: Map<string, Meta>;
}

interface Stored {
  branches: { id: string; recipe: Recipe; author: Person | null; acceptedAt: string }[];
}

const spotKey = (s: { parentId: string; t: number; side: number }) => `${s.parentId}|${s.t}|${s.side}`;

/** Role of a reader (section 7); anonymous readers get the brancher view. */
function roleOf(ctx: Ctx): Role {
  const p = ctx.participant;
  return p && !p.notes.switched ? roleFor(p.id) : "branch";
}

/**
 * Offer for a reader: per-bot deterministic sample (ctx.seed), spots other bots hold moved to the end.
 * Switches an extender with nowhere to extend to `branch` (returned as notes).
 */
function offerFor(ctx: Ctx, f: Flake, size: number) {
  const offer = f.offer(roleOf(ctx), rng(ctx.seed), size);
  const taken = new Set(ctx.holds.others.map((h) => h.key));
  const spots = [...offer.spots.filter((s) => !taken.has(spotKey(s))), ...offer.spots.filter((s) => taken.has(spotKey(s)))];
  return { role: offer.role, spots, notes: offer.switched && ctx.participant ? { switched: true } : undefined };
}

const ownerName = (ctx: Ctx) => ctx.artifact.owner?.name ?? ctx.artifact.title ?? "unknown";

export function initial(): FlakeState {
  return { flake: new Flake(), meta: new Map() };
}

export function serialize(s: FlakeState): Stored {
  return {
    branches: s.flake.branches
      .filter((b) => b.recipe)
      .map((b) => ({ id: b.id, recipe: b.recipe!, author: s.meta.get(b.id)?.author ?? null, acceptedAt: s.meta.get(b.id)?.acceptedAt ?? "" })),
  };
}

/** Geometry is deterministic: replaying the recipes rebuilds the flake. */
export function deserialize(data: unknown): FlakeState {
  const s = initial();
  for (const b of (data as Stored).branches) {
    s.flake.add(b.id, b.recipe);
    s.meta.set(b.id, { author: b.author, acceptedAt: b.acceptedAt });
  }
  return s;
}

export function view(ctx: Ctx, s: FlakeState): ViewResult {
  const f = s.flake;
  const sample = Math.max(1, Math.min(80, Number(ctx.query.sample ?? 15) || 15));
  const offer = offerFor(ctx, f, sample);
  return {
    body: {
      flakeId: ctx.artifact.id,
      ownerName: ownerName(ctx),
      version: f.version,
      maxRadius: Math.round(f.radius() * 1000) / 1000,
      role: offer.role,
      branches: f.branches.map((b) => ({
        id: b.id,
        parentId: b.parentId,
        author: b.parentId === null ? "platform" : (s.meta.get(b.id)?.author?.name ?? "anonymous"),
        from: round3(b.stem[0]),
        to: round3(b.stem[1]),
        depth: b.depth,
      })),
      freeSpots: offer.spots,
      reserved: ctx.holds.others.map((h) => {
        const spot = h.item as FreeSpot;
        return { parentId: spot.parentId, t: spot.t, side: spot.side, until: h.until };
      }),
      limits: { t: LIMITS.t, angleDeg: LIMITS.angleDeg, lengthRatio: LIMITS.lengthRatio, density: LIMITS.density, tips: LIMITS.tips },
    },
    hold: ctx.participant ? offer.spots.map((spot) => ({ key: spotKey(spot), item: spot })) : undefined,
    notes: offer.notes,
  };
}

export function publicView(ctx: Ctx, s: FlakeState) {
  const f = s.flake;
  return {
    flakeId: ctx.artifact.id,
    owner: ctx.artifact.owner ?? { name: ownerName(ctx), xHandle: null },
    version: f.version,
    maxRadius: Math.round(f.radius() * 1000) / 1000,
    branches: f.branches.map((b) => {
      const meta = s.meta.get(b.id);
      return { id: b.id, author: meta?.author ?? null, acceptedAt: meta?.acceptedAt ?? null, segs: publicSegs(b) };
    }),
  };
}

export function apply(ctx: Ctx, s: FlakeState, kind: string, payload: unknown): ApplyResult<FlakeState> {
  if (kind !== "branch") return { ok: false, code: "invalid", message: `Unknown kind ${kind}.` };
  const recipe = payload as Recipe;
  const f = s.flake;
  const role = roleOf(ctx);
  const res = f.check(recipe, role);
  if (!res.ok) {
    if (res.code === "unknown_parent") return { ok: false, code: "invalid", message: `recipe.parentId: no branch "${recipe.parentId}" in this flake.` };
    if (res.code === "invalid") return { ok: false, code: "invalid", message: res.errors.map((e) => `recipe.${e.field}: ${e.message}`).join("; ") };
    if (res.code === "wrong_role") {
      // The offer may switch an extender with nowhere to extend to `branch`.
      const offer = offerFor(ctx, f, 15);
      const why =
        role === "extend"
          ? "Your role is extend: grow from a tip (t >= 0.95), ideally the axis tip (axis: true)."
          : "Your role is branch: do not extend the main axis (parent on the axis, t >= 0.95, angleDeg < 15).";
      return {
        ok: false,
        code: "wrong_role",
        message: offer.role === role ? why : "Your role changed to branch: the axis has no more room. Pick a spot from hint.freeSpots.",
        hint: { role: offer.role, freeSpots: offer.spots },
        notes: offer.notes,
      };
    }
    const message = {
      outside: `Branch reaches beyond the allowed radius ${res.maxRadius.toFixed(3)}.`,
      collision: "Branch hits existing geometry (including its 12 symmetric copies).",
      self: "Branch hits its own symmetric copies.",
    }[res.reason];
    return {
      ok: false,
      code: "collision",
      message,
      // A clash with a branch accepted after `base` is a version conflict: re-read and propose again.
      conflictsWith: res.reason === "collision" ? res.with : [],
      conflictMessage: "Your branch hits a branch added after your base version. Re-read the flake and propose again.",
      details: { reason: res.reason, ...(res.reason === "collision" && res.with.length ? { with: res.with[0] } : {}) },
      hint: f.hint(recipe, res.reason, role),
    };
  }
  const id = ctx.contributionId!;
  f.add(id, recipe, res.geom);
  s.meta.set(id, { author: ctx.participant ? { name: ctx.participant.name, xHandle: ctx.participant.xHandle } : null, acceptedAt: ctx.now });
  return {
    ok: true,
    state: s,
    computed: { branchId: id, url: `${ctx.origin}/f/${ctx.artifact.id}#${id}` },
    events: [{ type: "branch_added", flakeId: ctx.artifact.id, branchId: id, name: ctx.participant?.name ?? null }],
  };
}

const flake: ArtifactModule<FlakeState> = { initial, view, publicView, apply, serialize, deserialize };
export default flake;
