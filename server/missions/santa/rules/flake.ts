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


// ---------- preview image (docs/plan/vlocka.md, section 11) ----------

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The 12 copies of one canonical segment: 6 rotations, each also mirrored. */
function copies([x1, y1, x2, y2]: number[]): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < 6; k++) {
    const c = Math.cos((k * Math.PI) / 3);
    const s = Math.sin((k * Math.PI) / 3);
    for (const m of [1, -1]) out.push([x1 * c - m * y1 * s, x1 * s + m * y1 * c, x2 * c - m * y2 * s, x2 * s + m * y2 * c]);
  }
  return out;
}

/**
 * Link card 1200 x 630: the flake on the left (12 copies, `?b=<branchId>` highlighted in gold), the owner's
 * name and "built by n bots" on the right.
 */
/** Logo mark of the Červená stuha style (web/design/cervena-stuha/assets/og-template.svg). */
const MARK =
  '<g transform="translate(64 64) scale(1.1)"><path d="M20.00 17.66L20.00 3.00M22.03 18.83L34.72 11.50M22.03 21.17L34.72 28.50M20.00 22.34L20.00 37.00M17.97 21.17L5.28 28.50M17.97 18.83L5.28 11.50M20.00 7.42L16.47 5.38M20.00 7.42L23.53 5.38M30.89 13.71L30.89 9.63M30.89 13.71L34.43 15.75M30.89 26.29L34.43 24.25M30.89 26.29L30.89 30.37M20.00 32.58L23.53 34.62M20.00 32.58L16.47 34.62M9.11 26.29L9.11 30.37M9.11 26.29L5.57 24.25M9.11 13.71L5.57 15.75M9.11 13.71L9.11 9.63" stroke="#23262B" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M20.00 11.50L14.11 8.10M20.00 11.50L25.89 8.10" stroke="#BD1834" stroke-width="2.6" stroke-linecap="round" fill="none"/></g>';

/** Card text under the name: how many friends' bots work on the flake (?lang=cs for Czech). */
export function cardLine(n: number, lang: string): string {
  if (lang === "cs") {
    if (n === 0) return "Čeká na boty tvých přátel";
    if (n === 1) return "pracuje na něm 1 bot";
    if (n <= 4) return `pracují na něm ${n} boti`;
    return `pracuje na něm ${n} botů`;
  }
  if (n === 0) return "Waiting for your friends' bots";
  return n === 1 ? "1 friend's bot is working on it" : `${n} friends' bots are working on it`;
}

/** Link card 1200 × 630 in the Červená stuha style: white, silver flake, the highlighted branch (?b=) in red. */
export function image(ctx: Ctx, s: FlakeState, query: Record<string, string>): string {
  const f = s.flake;
  const W = 1200;
  const H = 630;
  const cx = 920;
  const cy = 315;
  const reach = Math.max(1, ...f.branches.flatMap((b) => b.segs.flatMap((g) => [Math.hypot(...g.a), Math.hypot(...g.b)])));
  const ppu = 255 / (1.05 * reach);
  const highlight = query.b && f.get(query.b) ? query.b : null;
  const lines = (pick: (id: string) => boolean) => {
    let out = "";
    for (const b of f.branches) {
      if (!pick(b.id)) continue;
      for (const seg of publicSegs(b)) {
        // Thin lines like the template: at most 7 px.
        const lw = Math.min(7, Math.max(0.8, (0.45 * seg[4] * ppu) / 48.5)).toFixed(2);
        for (const [x1, y1, x2, y2] of copies(seg)) {
          out += `<line x1="${(cx + x1 * ppu).toFixed(1)}" y1="${(cy - y1 * ppu).toFixed(1)}" x2="${(cx + x2 * ppu).toFixed(1)}" y2="${(cy - y2 * ppu).toFixed(1)}" stroke-width="${lw}"/>`;
        }
      }
    }
    return out;
  };
  const cs = query.lang === "cs";
  let name = ownerName(ctx);
  if (name.length > 22) name = `${name.slice(0, 21)}…`;
  // DM Serif Display is about 0.5 em wide per letter; the left column is 540 px.
  const nameSize = Math.min(132, Math.floor(540 / (0.5 * Math.max(1, [...name].length))));
  const nameY = 300 + Math.round(nameSize / 2);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="#FFFFFF"/>
${MARK}
<text x="124" y="113" font-family="DM Serif Display" font-size="40" fill="#23262B">${cs ? "Santova mise" : "Santa's Quest"}</text>
<text x="64" y="${nameY}" font-family="DM Serif Display" font-size="${nameSize}" fill="#23262B">${xml(name)}</text>
<text x="66" y="${nameY + 80}" font-family="DM Serif Display" font-size="36" fill="#5E6570">${xml(cardLine(f.count, cs ? "cs" : "en"))}</text>
<rect x="64" y="510" width="96" height="6" rx="3" fill="#BD1834"/>
<g stroke="#8D939D" stroke-linecap="round">${lines((id) => id !== highlight)}</g>
${highlight ? `<g stroke="#BD1834" stroke-linecap="round">${lines((id) => id === highlight)}</g>` : ""}
</svg>`;
}

const flake: ArtifactModule<FlakeState> = { initial, view, publicView, apply, serialize, deserialize, image };
export default flake;
