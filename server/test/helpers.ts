import { createApp } from "../src/app.js";
import { openDb } from "../src/db.js";
import { Store } from "../src/store.js";

export const JSONH = { "Content-Type": "application/json" };
export const PRAGUE = { lat: 50.0812, lon: 14.4277 };

export function makeApp(dbPath = ":memory:") {
  const store = new Store(openDb(dbPath));
  const app = createApp({ webDist: "/nonexistent", store });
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

export async function joinOk(app: App, body: Record<string, unknown> = {}) {
  const r = await join(app, body);
  if (r.status !== 201) throw new Error(`join failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body as {
    token: string;
    participant: { id: string; name: string };
    target: { flakeId: string; ownerName: string };
    myFlake: { id: string; url: string };
    inviteUrl: string;
    stopId: string;
    deliveryUrl: string;
    departureAt: string;
  };
}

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
