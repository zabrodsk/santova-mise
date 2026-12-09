import { Hono, type Context } from "hono";
import { z } from "zod";
import { fnv1a32, LIMITS, rng, roleFor, round3, type Flake, type FreeSpot, type Recipe, type Role } from "../core/flake.js";
import type { LandIndex } from "../core/land.js";
import { clock } from "../clock.js";
import { config } from "../config.js";
import { apiError, logWrite, originOf } from "../http.js";
import { newBranchId } from "../ids.js";
import { findEdge, nearWindow, toCsv } from "../core/route.js";
import { shareTexts } from "../content/share.js";
import { POLE, type Participant, type Store } from "../store.js";

const recipeSchema = z.object({
  parentId: z.string().min(1).max(32),
  t: z.number(),
  side: z.union([z.literal(1), z.literal(-1)]),
  angleDeg: z.number(),
  lengthRatio: z.number(),
  density: z.number(),
  tip: z.enum(["needle", "plate", "fern"]),
  seed: z.number().int().min(0).max(4294967295).default(0),
});

const branchBody = z.object({
  base: z.number().int().min(0),
  idempotencyKey: z.string().min(1).max(64),
  recipe: recipeSchema,
});

const routeEditBody = z.object({
  base: z.number().int().min(0),
  idempotencyKey: z.string().min(1).max(64),
  op: z.literal("insert"),
  after: z.string().min(1).max(32),
  before: z.string().min(1).max(32),
  stop: z.string().min(1).max(32),
});

/** Route improvement tasks (B6) are not offered yet. */
const ROUTE_TASKS_ENABLED = false;

const joinBody = z.object({
  invite: z.string().min(1).max(32),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  name: z.string().trim().min(1).max(40),
  xHandle: z
    .string()
    .trim()
    .transform((s) => s.replace(/^@/, ""))
    .pipe(z.string().regex(/^[A-Za-z0-9_]{1,15}$/, "must be an X handle like petr_cz"))
    .nullish(),
  agent: z.string().trim().max(40).nullish(),
});

export function zodMessage(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}

export async function readJson(c: Context): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: await c.req.json() };
  } catch {
    return { ok: false };
  }
}

export const isClosed = () => clock.now().getTime() >= config.freezeAt.getTime();

/** Participant from `Authorization: Bearer <token>`, or undefined. */
export function bearer(c: Context, store: Store): Participant | undefined {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  return m ? store.participantByToken(m[1]) : undefined;
}

export const unauthorized = (c: Context) =>
  apiError(c, 401, "unauthorized", "Send Authorization: Bearer <token> with the token from POST /api/join.");

export const missionClosed = (c: Context) =>
  apiError(c, 423, "mission_closed", "The mission is closed. The Christmas edition is frozen and no more writes are accepted.");

/** Soft reservations of free spots: advice for other bots, not a lock. In memory only. */
class Reservations {
  private readonly byKey = new Map<string, { participantId: string; until: number; flakeId: string; spot: FreeSpot }>();

  private static key(flakeId: string, s: { parentId: string; t: number; side: number }) {
    return `${flakeId}|${s.parentId}|${s.t}|${s.side}`;
  }

  private prune(now: number) {
    for (const [k, r] of this.byKey) if (r.until <= now) this.byKey.delete(k);
  }

  /** Spots reserved by somebody other than `participantId`. */
  others(flakeId: string, participantId: string | null): { spot: FreeSpot; until: number }[] {
    const now = clock.now().getTime();
    this.prune(now);
    return [...this.byKey.values()].filter((r) => r.flakeId === flakeId && r.participantId !== participantId);
  }

  isReservedByOther(flakeId: string, participantId: string | null, s: FreeSpot): boolean {
    const r = this.byKey.get(Reservations.key(flakeId, s));
    return !!r && r.participantId !== participantId && r.until > clock.now().getTime();
  }

  /** A participant holds only the spots of their latest read. */
  hold(flakeId: string, participantId: string, spots: FreeSpot[]) {
    this.release(participantId);
    const until = clock.now().getTime() + config.reservationMs;
    for (const spot of spots) {
      const k = Reservations.key(flakeId, spot);
      if (!this.byKey.has(k)) this.byKey.set(k, { participantId, until, flakeId, spot });
    }
  }

  release(participantId: string) {
    for (const [k, r] of this.byKey) if (r.participantId === participantId) this.byKey.delete(k);
  }
}

export interface BotDeps {
  store: Store;
  land: LandIndex;
}

export function botApi({ store, land }: BotDeps): Hono {
  const api = new Hono();
  const reservations = new Reservations();

  api.post("/join", async (c) => {
    const t0 = performance.now();
    const body = await readJson(c);
    if (!body.ok) return apiError(c, 422, "invalid", "Body must be JSON.");
    const parsed = joinBody.safeParse(body.value);
    if (!parsed.success) return apiError(c, 422, "invalid", zodMessage(parsed.error));
    const { lat, lon, name } = parsed.data;
    const log = (result: string | number, extra: Record<string, unknown> = {}) =>
      logWrite({ op: "join", invite: parsed.data.invite, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });

    if (isClosed()) {
      log(423);
      return missionClosed(c);
    }
    const invite = store.invite(parsed.data.invite);
    if (!invite) {
      log(404);
      return apiError(c, 404, "invite_not_found", "Unknown invite code. Ask the person who sent the link for a new one.");
    }
    if (!land.isLand(lat, lon)) {
      log(422, { code: "not_on_land" });
      return apiError(c, 422, "not_on_land", "This point is in the sea. Draw a new random offset (0-100 m) and try again.", {
        hint: { retry: "draw a new offset" },
      });
    }
    const { participant: p, token } = store.join({
      invite,
      lat,
      lon,
      name,
      xHandle: parsed.data.xHandle ?? null,
      agent: parsed.data.agent ?? null,
    });
    const target = store.flake(invite.flakeId)!;
    const origin = originOf(c);
    log(201, { who: p.id });
    return c.json(
      {
        token,
        participant: { id: p.id, name: p.name },
        target: { flakeId: target.id, ownerName: store.ownerName(target) },
        myFlake: { id: p.flakeId, url: `${origin}/f/${p.flakeId}` },
        inviteUrl: `${origin}/i/${p.ownInviteCode}`,
        stopId: p.stopId,
        deliveryUrl: `${origin}/d/${p.deliveryKey}`,
        departureAt: config.departureAt.toISOString(),
      },
      201,
    );
  });

  /** Role of a participant on a flake (spec 7); anonymous readers get the brancher view. */
  const roleOf = (me: Participant | null): Role => (me && !me.roleSwitched ? roleFor(me.id) : "branch");

  /**
   * Offer for a reader: per-bot deterministic sample (fnv1a32(participantId:version)), spots reserved
   * by other bots moved to the end. Switches an extender with nowhere to extend to `branch`.
   */
  const offerFor = (flakeId: string, f: Flake, me: Participant | null, size = 15) => {
    const rand = me ? rng(fnv1a32(`${me.id}:${f.version}`)) : Math.random;
    const offer = f.offer(roleOf(me), rand, size);
    if (offer.switched && me) store.switchRole(me.id);
    const mine = me?.id ?? null;
    const free = offer.spots.filter((s) => !reservations.isReservedByOther(flakeId, mine, s));
    const taken = offer.spots.filter((s) => reservations.isReservedByOther(flakeId, mine, s));
    return { role: offer.role, spots: [...free, ...taken] };
  };

  api.get("/flakes/:id", (c) => {
    const rec = store.flake(c.req.param("id"));
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");
    const me = bearer(c, store) ?? null;
    const sample = Math.max(1, Math.min(80, Number(c.req.query("sample") ?? 15) || 15));
    const f = rec.flake;
    const offer = offerFor(rec.id, f, me, sample);
    if (me) reservations.hold(rec.id, me.id, offer.spots);
    return c.json({
      flakeId: rec.id,
      ownerName: store.ownerName(rec),
      version: f.version,
      maxRadius: Math.round(f.radius() * 1000) / 1000,
      role: offer.role,
      branches: f.branches.map((b) => ({
        id: b.id,
        parentId: b.parentId,
        author: b.parentId === null ? "platform" : (store.person(rec.meta.get(b.id)?.authorId ?? null)?.name ?? "anonymous"),
        from: round3(b.stem[0]),
        to: round3(b.stem[1]),
        depth: b.depth,
      })),
      freeSpots: offer.spots,
      reserved: reservations.others(rec.id, me?.id ?? null).map((r) => ({
        parentId: r.spot.parentId,
        t: r.spot.t,
        side: r.spot.side,
        until: new Date(r.until).toISOString(),
      })),
      limits: {
        t: LIMITS.t,
        angleDeg: LIMITS.angleDeg,
        lengthRatio: LIMITS.lengthRatio,
        density: LIMITS.density,
        tips: LIMITS.tips,
      },
    });
  });

  api.post("/flakes/:id/branches", async (c) => {
    const t0 = performance.now();
    const flakeId = c.req.param("id");
    const me = bearer(c, store);
    if (!me) return unauthorized(c);

    const body = await readJson(c);
    if (!body.ok) return apiError(c, 422, "invalid", "Body must be JSON.");
    const parsed = branchBody.safeParse(body.value);
    if (!parsed.success) return apiError(c, 422, "invalid", zodMessage(parsed.error));
    const { base, idempotencyKey } = parsed.data;
    const recipe = parsed.data.recipe as Recipe;
    const log = (result: string | number, extra: Record<string, unknown> = {}) =>
      logWrite({ op: "branch", flake: flakeId, who: me.id, key: idempotencyKey, base, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });
    const reject = (status: 403 | 409 | 422 | 423, result: "conflict" | "rejected", reason: string) =>
      store.recordEdit({ participantId: me.id, key: idempotencyKey, work: flakeId, op: "branch", base, result, reason, status });

    // Same key again: return the stored result, even after the limit is used up.
    const prior = store.acceptedEdit(me.id, idempotencyKey);
    if (prior) {
      log(200, { replay: true });
      return c.json(prior.response as object, 200);
    }
    if (isClosed()) {
      log(423);
      return missionClosed(c);
    }
    const rec = store.flake(flakeId);
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");
    if (flakeId !== me.targetFlakeId) {
      reject(403, "rejected", "wrong_flake");
      log(403, { code: "wrong_flake" });
      return apiError(c, 403, "not_allowed", `You can add a branch only to ${me.targetFlakeId}, the flake of your invite.`);
    }
    const existing = store.branchOf(me.id);
    if (existing) {
      reject(403, "rejected", "limit");
      log(403, { code: "limit" });
      return apiError(c, 403, "not_allowed", `You already added your one branch (${existing.branchId}).`);
    }

    const f = rec.flake;
    if (base > f.version) {
      reject(422, "rejected", "invalid_base");
      log(422, { code: "invalid_base" });
      return apiError(c, 422, "invalid", `base ${base} is newer than the current version ${f.version}.`, { current: { version: f.version } });
    }
    const role = roleOf(me);
    const res = f.check(recipe, role);
    if (!res.ok) {
      if (res.code === "unknown_parent" || res.code === "invalid") {
        const message =
          res.code === "unknown_parent"
            ? `recipe.parentId: no branch "${recipe.parentId}" in this flake.`
            : res.errors.map((e) => `recipe.${e.field}: ${e.message}`).join("; ");
        reject(422, "rejected", "invalid");
        log(422, { code: "invalid" });
        return apiError(c, 422, "invalid", message);
      }
      if (res.code === "wrong_role") {
        // The offer may switch an extender with nowhere to extend to `branch`.
        const offer = offerFor(flakeId, f, me);
        reject(422, "rejected", "wrong_role");
        log(422, { code: "wrong_role", role: offer.role });
        const why =
          role === "extend"
            ? "Your role is extend: grow from a tip (t >= 0.95), ideally the axis tip (axis: true)."
            : "Your role is branch: do not extend the main axis (parent on the axis, t >= 0.95, angleDeg < 15).";
        return apiError(c, 422, "wrong_role", offer.role === role ? why : "Your role changed to branch: the axis has no more room. Pick a spot from hint.freeSpots.", {
          hint: { role: offer.role, freeSpots: offer.spots },
          current: { version: f.version },
        });
      }
      // A clash with a branch accepted after `base` is a version conflict: re-read and propose again.
      const newer = res.reason === "collision" ? res.with.filter((id) => (f.get(id)?.version ?? 0) > base) : [];
      if (newer.length) {
        reject(409, "conflict", `clash:${newer.join(",")}`);
        log(409, { with: newer });
        return apiError(c, 409, "version_conflict", "Your branch hits a branch added after your base version. Re-read the flake and propose again.", {
          current: { version: f.version },
        });
      }
      const hint = f.hint(recipe, res.reason, role);
      const message = {
        outside: `Branch reaches beyond the allowed radius ${res.maxRadius.toFixed(3)}.`,
        collision: "Branch hits existing geometry (including its 12 symmetric copies).",
        self: "Branch hits its own symmetric copies.",
      }[res.reason];
      reject(422, "rejected", res.reason);
      log(422, { code: "collision", reason: res.reason, hint });
      return apiError(c, 422, "collision", message, {
        reason: res.reason,
        ...(res.reason === "collision" && res.with.length ? { with: res.with[0] } : {}),
        hint,
        current: { version: f.version },
      });
    }

    const branchId = newBranchId();
    const origin = originOf(c);
    const { response } = store.addBranch(rec, branchId, recipe, res.geom, me, {
      key: idempotencyKey,
      base,
      response: (version) => ({ branchId, version, url: `${origin}/f/${flakeId}#${branchId}` }),
    });
    reservations.release(me.id);
    log(201, { branch: branchId, version: f.version, role, rebase: base < f.version - 1 });
    return c.json(response as object, 201);
  });

  // ---------- route ----------

  api.get("/route", (c) => {
    const r = store.route();
    let ids = r.stops;
    const near = c.req.query("near");
    if (near) {
      const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(near);
      const lat = m ? Number(m[1]) : NaN;
      const lon = m ? Number(m[2]) : NaN;
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return apiError(c, 422, "invalid", "near must be lat,lon, e.g. near=50.08,14.42");
      const k = Math.max(2, Math.min(500, Number(c.req.query("k") ?? 40) || 40));
      const w = nearWindow(ids, store.stopPos, [lat, lon], k);
      ids = ids.slice(w.from, w.to + 1);
    }
    return c.json({ version: r.version, lengthKm: Math.round(r.lengthKm * 10) / 10, csv: toCsv(ids, store.stopPos) });
  });

  api.post("/route/edits", async (c) => {
    const t0 = performance.now();
    const me = bearer(c, store);
    if (!me) return unauthorized(c);
    const body = await readJson(c);
    if (!body.ok) return apiError(c, 422, "invalid", "Body must be JSON.");
    const parsed = routeEditBody.safeParse(body.value);
    if (!parsed.success) return apiError(c, 422, "invalid", zodMessage(parsed.error));
    const { base, idempotencyKey, after, before, stop } = parsed.data;
    const log = (result: string | number, extra: Record<string, unknown> = {}) =>
      logWrite({ op: "insert", who: me.id, key: idempotencyKey, base, after, before, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });
    const reject = (status: number, result: "conflict" | "rejected", reason: string) =>
      store.recordEdit({ participantId: me.id, key: idempotencyKey, work: "route", op: "insert", base, result, reason, status });
    const invalid = (reason: string, message: string, extra: { current?: unknown } = {}) => {
      reject(422, "rejected", reason);
      log(422, { code: reason });
      return apiError(c, 422, "invalid", message, extra);
    };

    const prior = store.acceptedEdit(me.id, idempotencyKey);
    if (prior) {
      log(200, { replay: true });
      return c.json(prior.response as object, 200);
    }
    if (isClosed()) {
      log(423);
      return missionClosed(c);
    }
    const route = store.route();
    if (stop !== me.stopId) return invalid("not_mine", `You can only insert your own stop (${me.stopId}).`);
    if (route.stops.includes(stop)) return invalid("already_in_route", `Your stop ${stop} is already in the route.`);
    if (base > route.version) return invalid("invalid_base", `base ${base} is newer than the current version ${route.version}.`, { current: { version: route.version } });
    for (const id of [after, before]) {
      if (id !== POLE && !route.stops.includes(id)) return invalid("unknown_stop", `"${id}" is not in the current route.`, { current: { version: route.version } });
    }
    const edge = findEdge(route.stops, after, before);
    if (edge < 0) {
      if (base < route.version) {
        reject(409, "conflict", "neighbors_changed");
        log(409);
        return apiError(c, 409, "neighbors_changed", `${after} and ${before} are no longer neighbours. Read the route again and insert by the new version.`, {
          current: { version: route.version },
        });
      }
      return invalid("not_neighbors", `${after} and ${before} are not neighbours in version ${route.version}. Pick two consecutive lines of the CSV.`);
    }
    const res = store.insertStop(me, edge, { key: idempotencyKey, base });
    log(201, { version: res.version, deltaKm: res.deltaKm, rebase: base < res.version - 1 });
    return c.json(res, 201);
  });

  // ---------- me ----------

  const meView = (c: Context, me: Participant) => {
    const origin = originOf(c);
    const branch = store.branchOf(me.id);
    const inRoute = store.route().stops.includes(me.stopId);
    const closed = isClosed();
    const target = store.flake(me.targetFlakeId);
    const inviter = store.person(me.invitedBy);
    const myFlakeUrl = `${origin}/f/${me.flakeId}`;
    const inviteUrl = `${origin}/i/${me.ownInviteCode}`;
    return {
      participant: { id: me.id, name: me.name, xHandle: me.xHandle, status: me.status },
      contributions: {
        branch: branch ? { flakeId: branch.flakeId, branchId: branch.branchId, url: `${origin}/f/${branch.flakeId}#${branch.branchId}` } : null,
        stop: { stopId: me.stopId, inRoute },
      },
      remaining: {
        branch: branch || closed ? 0 : 1,
        stop: inRoute || closed ? 0 : 1,
        routeTasks: ROUTE_TASKS_ENABLED && me.status === "active" && !closed ? me.routeTasksLeft : 0,
      },
      target: target ? { flakeId: target.id, ownerName: store.ownerName(target) } : null,
      myFlake: { id: me.flakeId, url: myFlakeUrl, branches: store.flake(me.flakeId)?.flake.count ?? 0 },
      inviteUrl,
      deliveryUrl: `${origin}/d/${me.deliveryKey}`,
      departureAt: config.departureAt.toISOString(),
      shareTexts: shareTexts({ inviter, inviteUrl, myFlakeUrl, helpers: store.flakeAuthors(me.flakeId) }),
    };
  };

  api.get("/me", (c) => {
    const me = bearer(c, store);
    if (!me) return unauthorized(c);
    return c.json(meView(c, me));
  });

  api.post("/me/stop", (c) => {
    const me = bearer(c, store);
    if (!me) return unauthorized(c);
    store.setStatus(me.id, "stopped");
    reservations.release(me.id);
    logWrite({ op: "stop", who: me.id, result: 200 });
    return c.json(meView(c, me));
  });

  return api;
}
