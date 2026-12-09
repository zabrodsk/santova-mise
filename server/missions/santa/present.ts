/**
 * Santa's HTTP presentation: the answers of /api/join and /api/me in the shape of contract 1.2, and the
 * mission's URLs (/api/flakes/..., /api/route/..., /api/public/...) as thin aliases of the generic API.
 */
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { bearer, notJson, readJson, send, unauthorized } from "../../src/platform/api.js";
import { clock } from "../../src/platform/clock.js";
import { originOf } from "../../src/platform/http.js";
import type { Out, Platform } from "../../src/platform/platform.js";
import type { DeliveryView, JoinView, MeView, ParticipantInfo } from "../../src/platform/types.js";
import { haversineKm, type LatLon } from "./core/route.js";
import missionJson from "./mission.json" with { type: "json" };

const MISSION = "santa";
const ROUTE_ID = "route";

/**
 * The owner's link to their own gift carries their invite code, so the page shows "your gift" and the
 * copy-invite button. Public posts keep the plain URL (share.flakeUrl).
 */
export const ownerUrl = (url: string, p: ParticipantInfo) => `${url}?invite=${encodeURIComponent(p.ownInviteCode)}`;

export function join(v: JoinView, p: ParticipantInfo) {
  return {
    token: v.token,
    participant: v.participant,
    target: v.targets.branch ? { flakeId: v.targets.branch.artifactId, ownerName: v.targets.branch.ownerName } : null,
    myFlake: { ...v.own.flake, url: ownerUrl(v.own.flake.url, p) },
    inviteUrl: v.inviteUrl,
    stopId: p.data.stopId,
    deliveryUrl: v.deliveryUrl,
    departureAt: v.deliveryAt,
  };
}

/** Sizes of the wrapped gift on the web: it grows at these numbers of friends' bots. */
export const GIFT_MILESTONES = [1, 3, 5, 10, 25];

export function giftSize(contributors: number) {
  const next = GIFT_MILESTONES.find((m) => m > contributors) ?? null;
  return { contributors, milestones: GIFT_MILESTONES, nextMilestone: next, toNext: next === null ? null : next - contributors };
}

export function me(v: MeView, p: ParticipantInfo) {
  const branch = v.contributions.find((c) => c.kind === "branch");
  const inRoute = v.contributions.some((c) => c.kind === "stop");
  return {
    participant: v.participant,
    contributions: {
      branch: branch ? { flakeId: branch.artifactId, branchId: branch.id, url: branch.computed.url } : null,
      stop: { stopId: p.data.stopId, inRoute },
    },
    remaining: {
      branch: v.remaining.branch ?? 0,
      stop: inRoute || v.closed ? 0 : 1,
      // Route improvement tasks (B6) are not offered yet.
      routeTasks: 0,
    },
    target: v.targets.branch ? { flakeId: v.targets.branch.artifactId, ownerName: v.targets.branch.ownerName } : null,
    myFlake: { id: v.own.flake.id, url: ownerUrl(v.own.flake.url, p), branches: v.own.flake.contributions },
    gift: giftSize(v.own.flake.contributions),
    inviteUrl: v.inviteUrl,
    deliveryUrl: v.deliveryUrl,
    departureAt: v.deliveryAt,
    shareTexts: v.shareTexts,
    share: v.share,
  };
}

/** Santa flies the whole route in TRIP_HOURS (default from mission.json), at a constant speed. */
const tripMs = () => Number(process.env.TRIP_HOURS ?? missionJson.delivery.tripHours) * 3600_000;

type PublicRoute = { version: number; lengthKm: number; stops: [string, number, number][] };

/** Time Santa reaches `stopId`: departure + trip × (km flown to the stop / route length). Not in the route: at the end. */
export function arrivalAt(route: PublicRoute, stopId: string, departure: Date, trip = tripMs()): string {
  let total = 0;
  let at: number | null = null;
  for (let i = 0; i < route.stops.length; i++) {
    if (i > 0) total += haversineKm(route.stops[i - 1].slice(1) as LatLon, route.stops[i].slice(1) as LatLon);
    if (route.stops[i][0] === stopId) at = total;
  }
  const share = at === null || total === 0 ? 1 : at / total;
  return new Date(departure.getTime() + Math.round(trip * share)).toISOString();
}

/** Contract 1.2: { participant, phase, departureAt, edition, stop, route, arrivalAt }. Before the close: live views. */
export function delivery(v: DeliveryView, p: ParticipantInfo) {
  const departure = new Date(v.deliveryAt ?? v.closedAt);
  const now = clock.now();
  const route = v.views[ROUTE_ID].view as PublicRoute;
  const stopId = p.data.stopId as string;
  return {
    participant: v.participant,
    phase: now >= departure ? "departed" : v.closed ? "frozen" : "preparing",
    departureAt: departure.toISOString(),
    edition: v.views[v.own.flake].view,
    stop: { id: stopId, lat: p.data.lat, lon: p.data.lon },
    route,
    arrivalAt: arrivalAt(route, stopId, departure),
  };
}

/** Accepted contribution in the old shape: computed fields plus the new version. */
const legacyAccepted = (out: Out): Out => {
  if (out.status !== 200 && out.status !== 201) return out;
  const b = out.body as { version: number; computed: Record<string, unknown> };
  return { status: out.status, body: { ...b.computed, version: b.version } };
};

const flakeNotFound = (out: Out): Out =>
  out.status === 404 ? { status: 404, body: { error: { code: "flake_not_found", message: "Unknown flake id." } } } : out;

export function aliases(platformHandle: unknown) {
  const pf = platformHandle as Platform;
  const api = new Hono();
  const isFlake = (id: string) => {
    const a = pf.artifact(id);
    return !!a && a.mission === MISSION && a.type === "flake";
  };
  const query = (c: Context) => c.req.query() as Record<string, string>;

  api.get("/flakes/:id", (c) => {
    const id = c.req.param("id");
    if (!isFlake(id)) return send(c, flakeNotFound({ status: 404, body: null }));
    return send(c, pf.read(id, bearer(c, pf) ?? null, query(c), originOf(c)));
  });

  api.post("/flakes/:id/branches", async (c) => {
    const me = bearer(c, pf);
    if (!me) return send(c, unauthorized());
    const body = await readJson(c);
    if (!body.ok) return send(c, notJson());
    const b = (body.value ?? {}) as Record<string, unknown>;
    const out = pf.contribute(me, c.req.param("id"), { kind: "branch", base: b.base, idempotencyKey: b.idempotencyKey, payload: b.recipe }, { origin: originOf(c), payloadName: "recipe" });
    return send(c, flakeNotFound(legacyAccepted(out)));
  });

  api.get("/route", (c) => send(c, pf.read(ROUTE_ID, bearer(c, pf) ?? null, query(c), originOf(c))));

  api.post("/route/edits", async (c) => {
    const me = bearer(c, pf);
    if (!me) return send(c, unauthorized());
    const body = await readJson(c);
    if (!body.ok) return send(c, notJson());
    const { base, idempotencyKey, ...payload } = (body.value ?? {}) as Record<string, unknown>;
    return send(c, legacyAccepted(pf.contribute(me, ROUTE_ID, { kind: "stop", base, idempotencyKey, payload }, { origin: originOf(c) })));
  });

  // ---------- public, for the web ----------

  api.use("/public/*", cors({ origin: "*" }));

  api.get("/public/flakes/:id", (c) => {
    const id = c.req.param("id");
    return send(c, isFlake(id) ? pf.publicRead(id, originOf(c)) : flakeNotFound({ status: 404, body: null }));
  });

  api.get("/public/mission", (c) => {
    const m = pf.mission(MISSION);
    const now = clock.now();
    const departureAt = m.deliveryAt ?? m.deadline;
    // After the close the route is the one of the edition.
    const edition = pf.edition(m);
    const route = (edition?.artifacts[ROUTE_ID]?.view ?? pf.publicRead(ROUTE_ID, originOf(c)).body) as PublicRoute;
    return c.json({
      phase: now >= departureAt ? "departed" : pf.isClosed(m) ? "frozen" : "preparing",
      now: now.toISOString(),
      departureAt: departureAt.toISOString(),
      demo: process.env.DEMO_MODE === "1",
      counts: { participants: pf.participantCount(MISSION), branches: pf.contributionCount(MISSION, { kind: "branch" }), stops: route.stops.length - 2 },
      route,
    });
  });

  api.get("/public/invites/:code", async (c, next) => {
    const inv = pf.invite(c.req.param("code"));
    // Invites of other missions: the generic endpoint answers.
    if (inv && inv.mission !== MISSION) {
      await next();
      return;
    }
    if (!inv) return send(c, { status: 404, body: { error: { code: "invite_not_found", message: "Unknown invite code." } } });
    return c.json({ code: inv.code, inviter: pf.person(inv.ownerId), flakeId: pf.inviteTarget(inv), isRoot: !inv.ownerId });
  });

  api.get("/public/events", (c) => {
    const since = Math.max(0, Number(c.req.query("since") ?? 0) || 0);
    // No names of people in public data; older events may still carry one.
    const out = pf.events(MISSION, since);
    return c.json({ ...out, events: out.events.map(({ name: _n, xHandle: _x, ...e }) => e) });
  });

  return api;
}
