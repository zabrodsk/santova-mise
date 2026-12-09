/**
 * Santa's route as an artifact: a closed tour from the North Pole and back (docs/ZADANI-v3.md, sections 8-9).
 * Contribution "stop": insert my stop between two neighbours. Geometry is in ../core/route.ts.
 */
import type { ApplyResult, ArtifactModule, Ctx, JoinRule } from "../../../src/platform/types.js";
import { findEdge, insertionDeltaKm, nearWindow, POLE, POLE_ID, routeLengthKm, toCsv, type LatLon } from "../core/route.js";

export interface RouteState {
  /** Stop ids in driving order, starts and ends with "pole". */
  stops: string[];
  pos: Record<string, LatLon>;
  /** Stop id -> id of the contribution that inserted it. */
  by: Record<string, string>;
}

interface StopPayload {
  op: "insert";
  after: string;
  before: string;
  stop: string;
}

/** Join rule: a public stop id, random and unrelated to the participant id (brief, section 8). */
export const assignStop: JoinRule = (ctx) => ({ ok: true, data: { stopId: ctx.newId("s_") } });

const posOf = (s: RouteState) => (id: string): LatLon => (id === POLE_ID ? POLE : s.pos[id]);
const r1 = (x: number) => Math.round(x * 10) / 10;

export const initial = (): RouteState => ({ stops: [POLE_ID, POLE_ID], pos: {}, by: {} });

export function view(ctx: Ctx, s: RouteState) {
  let ids = s.stops;
  const near = ctx.query.near;
  if (near) {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(near);
    const lat = m ? Number(m[1]) : NaN;
    const lon = m ? Number(m[2]) : NaN;
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return { error: { status: 422 as const, code: "invalid", message: "near must be lat,lon, e.g. near=50.08,14.42" } };
    const k = Math.max(2, Math.min(500, Number(ctx.query.k ?? 40) || 40));
    const w = nearWindow(ids, posOf(s), [lat, lon], k);
    ids = ids.slice(w.from, w.to + 1);
  }
  return { body: { version: ctx.artifact.version, lengthKm: r1(routeLengthKm(s.stops, posOf(s))), csv: toCsv(ids, posOf(s)) } };
}

export function publicView(ctx: Ctx, s: RouteState) {
  return {
    version: ctx.artifact.version,
    lengthKm: r1(routeLengthKm(s.stops, posOf(s))),
    stops: s.stops.map((id) => [id, ...posOf(s)(id)]),
  };
}

export function apply(ctx: Ctx, s: RouteState, kind: string, payload: unknown): ApplyResult<RouteState> {
  if (kind !== "stop") return { ok: false, code: "invalid", message: `Unknown kind ${kind}.` };
  const { after, before, stop } = payload as StopPayload;
  const me = ctx.participant;
  const mine = me?.data.stopId as string | undefined;
  const invalid = (message: string, extra: Partial<ApplyResult<RouteState> & { ok: false }> = {}) => ({ ok: false as const, code: "invalid", message, ...extra });
  if (!me || stop !== mine) return invalid(`You can only insert your own stop (${mine}).`);
  if (s.stops.includes(stop)) return invalid(`Your stop ${stop} is already in the route.`);
  for (const id of [after, before]) if (id !== POLE_ID && !s.stops.includes(id)) return invalid(`"${id}" is not in the current route.`);
  const edge = findEdge(s.stops, after, before);
  if (edge < 0) {
    // Stops inserted between A and B since the bot read the route make this a version conflict.
    const i = s.stops.indexOf(after);
    const j = i < 0 ? -1 : s.stops.indexOf(before, i + 1);
    const between = j > i ? s.stops.slice(i + 1, j).map((id) => s.by[id]).filter(Boolean) : [];
    return invalid(`${after} and ${before} are not neighbours in version ${ctx.artifact.version}. Pick two consecutive lines of the CSV.`, {
      conflictsWith: between,
      conflictMessage: `${after} and ${before} are no longer neighbours. Read the route again and insert by the new version.`,
    });
  }
  const at: LatLon = [me.data.lat as number, me.data.lon as number];
  const next: RouteState = {
    stops: [...s.stops.slice(0, edge + 1), stop, ...s.stops.slice(edge + 1)],
    pos: { ...s.pos, [stop]: at },
    by: { ...s.by, [stop]: ctx.contributionId! },
  };
  const deltaKm = insertionDeltaKm(posOf(s)(after), posOf(s)(before), at);
  return {
    ok: true,
    state: next,
    computed: { lengthKm: r1(routeLengthKm(next.stops, posOf(next))), deltaKm: r1(deltaKm) },
    events: [{ type: "stop_inserted", stopId: stop }],
  };
}

const route: ArtifactModule<RouteState> = { initial, view, publicView, apply };
export default route;
