import { createApp, MISSIONS } from "../src/app.js";
import { openDb } from "../src/platform/db.js";
import { Platform } from "../src/platform/platform.js";
import { roleFor } from "../missions/santa/core/flake.js";

export const JSONH = { "Content-Type": "application/json" };
export const PRAGUE = { lat: 50.0812, lon: 14.4277 };

/** Platform of the most recent makeApp(), so helpers can pin roles. */
let current: Platform | null = null;

export function makeApp(dbPath = ":memory:") {
  const store = new Platform(openDb(dbPath), MISSIONS);
  current = store;
  const app = createApp({ webDist: "/nonexistent", platform: store });
  return { app, store };
}

export type App = ReturnType<typeof makeApp>["app"];

export async function join(app: App, body: Record<string, unknown> = {}) {
  const res = await app.request("https://santasquest.live/api/join", {
    method: "POST",
    headers: JSONH,
    body: JSON.stringify({ invite: "santa", ...PRAGUE, name: "Petr", agent: "test", ...body }),
  });
  return { status: res.status, body: await res.json() };
}

/**
 * Join and return the 201 body. Roles come from the participant id (docs/plan/vlocka.md, 7):
 * by default the participant is pinned to `branch` (as if switched), `role: "extend"` retries until
 * an extender is drawn, `role: "any"` keeps whatever the id gives.
 */
export async function joinOk(app: App, body: Record<string, unknown> = {}, role: "branch" | "extend" | "any" = "branch") {
  for (;;) {
    const r = await join(app, body);
    if (r.status !== 201) throw new Error(`join failed: ${r.status} ${JSON.stringify(r.body)}`);
    const id = r.body.participant.id as string;
    if (role === "branch" && roleFor(id) === "extend") current!.setNotes(id, { switched: true });
    if (role === "extend" && roleFor(id) !== "extend") continue;
    return r.body as JoinBody;
  }
}

type JoinBody = {
    token: string;
    participant: { id: string; name: string };
    target: { flakeId: string; ownerName: string };
    myFlake: { id: string; url: string };
    inviteUrl: string;
    stopId: string;
    deliveryUrl: string;
    departureAt: string;
};

export const auth = (token: string) => ({ ...JSONH, Authorization: `Bearer ${token}` });

export const recipe = (r: Record<string, unknown> = {}) => ({
  parentId: "arm", t: 0.45, side: 1, angleDeg: 75, lengthRatio: 0.3, density: 0, tip: "needle", seed: 1, ...r,
});

export function postBranch(app: App, token: string | null, body: unknown, flakeId = "f_elves") {
  return app.request(`https://santasquest.live/api/flakes/${flakeId}/branches`, {
    method: "POST",
    headers: token ? auth(token) : JSONH,
    body: JSON.stringify(body),
  });
}
