/** B5: close at the deadline, edition, delivery with arrivalAt, demo controls, preview images. */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as pjoin } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp, MISSIONS } from "../src/app.js";
import { clock } from "../src/platform/clock.js";
import { openDb } from "../src/platform/db.js";
import { Platform } from "../src/platform/platform.js";
import { arrivalAt } from "../missions/santa/present.js";
import { auth, JSONH, joinOk, makeApp, postBranch, recipe, type App } from "./helpers.js";

let app: App;
const env = { ...process.env };
afterEach(() => {
  clock.setOffset(0);
  process.env = { ...env };
});
beforeEach(() => {
  ({ app } = makeApp());
});

const insert = (token: string, body: Record<string, unknown>) =>
  app.request("/api/route/edits", { method: "POST", headers: auth(token), body: JSON.stringify({ op: "insert", ...body }) });
const delivery = async (url: string) => {
  const r = await app.request(`/api/public/delivery/${url.split("/d/")[1]}`);
  return { status: r.status, body: await r.json() };
};
const phase = async () => (await (await app.request("/api/public/mission")).json()).phase;
const admin = (path: string, body: unknown, token = "demo-secret") =>
  app.request(`/api/admin/${path}`, { method: "POST", headers: { ...JSONH, "X-Admin-Token": token }, body: JSON.stringify(body) });

describe("delivery", () => {
  it("unknown key is 404", async () => {
    expect((await app.request("/api/public/delivery/nope")).status).toBe(404);
  });

  it("before the close: live flake, my stop, the route and arrivalAt", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    const p = await joinOk(app, { name: "Petr", invite: d.inviteUrl.split("/i/")[1], lat: 48.21, lon: 16.37 });
    await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id);
    await insert(d.token, { base: 0, idempotencyKey: "s", after: "pole", before: "pole", stop: d.stopId });
    const r = await delivery(d.deliveryUrl);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ participant: { name: "Dušan" }, phase: "preparing", departureAt: "2026-12-24T17:00:00.000Z", stop: { id: d.stopId, lat: 50.0812, lon: 14.4277 } });
    expect(r.body.edition.flakeId).toBe(d.myFlake.id);
    expect(r.body.edition.branches.map((b: { author: { name: string } | null }) => b.author?.name ?? null)).toEqual([null, null]);
    expect(JSON.stringify(r.body)).not.toContain("Petr");
    expect(r.body.route.stops).toHaveLength(3);
    // Prague -> pole is half of pole -> Prague -> pole: Santa arrives after 6 of 12 hours.
    expect(r.body.arrivalAt).toBe("2026-12-24T23:00:00.000Z");
    // Not in the route (Petr did not insert): at the end of the trip.
    expect((await delivery(p.deliveryUrl)).body.arrivalAt).toBe("2026-12-25T05:00:00.000Z");
  });

  it("arrivalAt is proportional to the distance flown", () => {
    const route = { version: 2, lengthKm: 0, stops: [["pole", 90, 0], ["a", 0, 0], ["b", -90, 0], ["pole", 90, 0]] as [string, number, number][] };
    const dep = new Date("2026-12-24T17:00:00Z");
    // pole -> equator 10 000 km, -> south pole 10 000 km, -> pole 20 000 km.
    expect(arrivalAt(route, "a", dep, 4 * 3600_000)).toBe("2026-12-24T18:00:00.000Z");
    expect(arrivalAt(route, "b", dep, 4 * 3600_000)).toBe("2026-12-24T19:00:00.000Z");
  });
});

describe("close and edition", () => {
  it("jump to 16:59:30: 30 s later the phase is departed, writes are 423 and delivery returns the edition", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    const p = await joinOk(app, { name: "Petr", invite: d.inviteUrl.split("/i/")[1] });
    clock.setOffset(new Date("2026-12-24T16:59:30Z").getTime() - Date.now());
    expect(await phase()).toBe("preparing");
    expect((await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id)).status).toBe(201);
    clock.setOffset(clock.getOffset() + 30_000);
    expect(await phase()).toBe("departed");
    expect((await postBranch(app, d.token, { base: 0, idempotencyKey: "late", recipe: recipe() })).status).toBe(423);
    const r = await delivery(d.deliveryUrl);
    expect(r.body.phase).toBe("departed");
    expect(r.body.edition.version).toBe(1);
    expect(r.body.edition.branches).toHaveLength(2);
  });
});

describe("demo controls", () => {
  it("are 404 without DEMO_MODE and 403 with a wrong token", async () => {
    delete process.env.DEMO_MODE;
    expect((await admin("freeze", {})).status).toBe(404);
    process.env.DEMO_MODE = "1";
    process.env.ADMIN_TOKEN = "demo-secret";
    expect((await admin("freeze", {}, "wrong")).status).toBe(403);
    delete process.env.ADMIN_TOKEN;
    expect((await admin("freeze", {}, "")).status).toBe(403);
  });

  it("clock jump, freeze now, and back in time reopens the mission", async () => {
    process.env.DEMO_MODE = "1";
    process.env.ADMIN_TOKEN = "demo-secret";
    const p = await joinOk(app, { name: "Petr" });
    const j = await (await admin("clock", { jumpTo: "2026-12-24T16:00:00Z" })).json();
    expect(Date.parse(j.now)).toBeGreaterThanOrEqual(Date.parse("2026-12-24T16:00:00Z"));
    expect((await admin("clock", { nope: 1 })).status).toBe(422);

    const f = await (await admin("freeze", {})).json();
    expect(f.editions.map((e: { mission: string }) => e.mission).sort()).toEqual(["hello", "santa"]);
    expect(await phase()).toBe("frozen");
    expect((await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() })).status).toBe(423);
    expect((await delivery(p.deliveryUrl)).body.phase).toBe("frozen");

    await admin("clock", { offsetMs: 0 });
    expect(await phase()).toBe("preparing");
    expect((await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() })).status).toBe(201);
  });

  it("reset empties the demo and seeds it again", async () => {
    process.env.DEMO_MODE = "1";
    process.env.ADMIN_TOKEN = "demo-secret";
    const p = await joinOk(app, { name: "Petr" });
    await admin("clock", { jumpTo: "2026-12-24T16:00:00Z" });
    await admin("freeze", {});
    expect((await admin("reset", {})).status).toBe(422);
    const r = await admin("reset", { confirm: "reset-demo" });
    expect(r.status).toBe(200);
    expect(await phase()).toBe("preparing");
    const m = await (await app.request("/api/public/mission")).json();
    expect(m.counts).toEqual({ participants: 0, branches: 0, stops: 0 });
    expect((await app.request("/api/me", { headers: auth(p.token) })).status).toBe(401);
    expect((await app.request("/api/public/flakes/f_elves")).status).toBe(200);
    // Seeded again: the root invite works and the route is fresh.
    const q = await joinOk(app, { name: "Jana" });
    expect((await insert(q.token, { base: 0, idempotencyKey: "s", after: "pole", before: "pole", stop: q.stopId })).status).toBe(201);
  });

  it("the freeze survives a restart", async () => {
    process.env.DEMO_MODE = "1";
    process.env.ADMIN_TOKEN = "demo-secret";
    const path = pjoin(mkdtempSync(pjoin(tmpdir(), "santa-db-")), "t.db");
    const a = makeApp(path);
    app = a.app;
    await admin("freeze", { mission: "santa" });
    a.store.db.close();
    app = makeApp(path).app;
    expect(await phase()).toBe("frozen");
  });
});

describe("preview images", () => {
  it("PNG 1200 x 630 for a flake, 404 for unknown", async () => {
    const r = await app.request("/og/flake/f_elves.png?b=arm");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    const png = new Uint8Array(await r.arrayBuffer());
    const view = new DataView(png.buffer);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([1200, 630]);
    expect((await app.request("/og/flake/f_nope.png")).status).toBe(404);
    expect((await app.request("/og/route/route.png")).status).toBe(404);
  });

  it("the gift is wrapped until departure: public flake fields and a different card after 24. 12. 17:00 UTC", async () => {
    const pub = async () => (await app.request("/api/public/flakes/f_elves")).json();
    const before = await pub();
    expect(before).toMatchObject({ revealed: false, revealAt: "2026-12-24T17:00:00Z", contributors: 0 });
    expect(Array.isArray(before.branches)).toBe(true);
    const png = async () => Buffer.from(await (await app.request("/og/flake/f_elves.png")).arrayBuffer()).toString("base64");
    const wrapped = await png();
    clock.setOffset(new Date("2026-12-24T17:00:01Z").getTime() - Date.now());
    expect((await pub()).revealed).toBe(true);
    const full = await png();
    expect(full).not.toBe(wrapped);
    clock.setOffset(0);
    expect(await png()).toBe(wrapped);
  });

  it("flake and invite pages carry og:image", async () => {
    const dir = mkdtempSync(pjoin(tmpdir(), "webdist-"));
    writeFileSync(pjoin(dir, "index.html"), '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>');
    const web = createApp({ webDist: dir, platform: new Platform(openDb(":memory:"), MISSIONS) });
    const page = await (await web.request("https://santasquest.live/f/f_elves", { headers: { Accept: "text/html" } })).text();
    expect(page).toContain('<meta property="og:image" content="https://santasquest.live/og/flake/f_elves.png" />');
    expect(page).toContain("Elf Village · Santa&#39;s Quest".replace("&#39;", "'"));
    const invite = await (await web.request("https://santasquest.live/i/santa", { headers: { Accept: "text/html" } })).text();
    expect(invite).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(invite).toContain("/og/flake/f_elves.png");
    // A person's invite: "{name} invites you", Czech by Accept-Language (title, description, image).
    const pf = new Platform(openDb(":memory:"), MISSIONS);
    const web2 = createApp({ webDist: dir, platform: pf });
    const j = await (await web2.request("https://santasquest.live/api/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invite: "santa", lat: 50.08, lon: 14.42, name: "Dušan" }) })).json();
    const en = await (await web2.request(j.inviteUrl, { headers: { Accept: "text/html" } })).text();
    expect(en).toContain('content="A friend invites you · Santa');
    expect(en).not.toContain("Dušan");
    const cs = await web2.request(j.inviteUrl, { headers: { Accept: "text/html", "Accept-Language": "cs-CZ,cs;q=0.9,en;q=0.8" } });
    expect(cs.headers.get("vary")).toContain("Accept-Language");
    const csHtml = await cs.text();
    expect(csHtml).toContain('content="Přítel tě zve · Santova mise"');
    expect(csHtml).not.toContain("Dušan");
    const page2 = await (await web2.request(`https://santasquest.live/f/${j.myFlake.id}`, { headers: { Accept: "text/html" } })).text();
    expect(page2).toContain('content="A friend\'s Christmas gift · Santa');
    expect(page2).not.toContain("Dušan");
    expect(csHtml).toContain("Pošli svého AI agenta pomáhat Santovi.");
    expect(csHtml).toContain(`/og/flake/${j.myFlake.id}.png?lang=cs`);
    expect((await web2.request(`/og/flake/${j.myFlake.id}.png?lang=cs`)).status).toBe(200);
    // Unknown flake: plain SPA page.
    expect(await (await web.request("https://santasquest.live/f/f_nope")).text()).not.toContain("og:image");
  });
});
