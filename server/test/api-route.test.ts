import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/platform/clock.js";
import { type App, auth, joinOk, makeApp, postBranch, recipe } from "./helpers.js";

let app: App;
afterEach(() => clock.setOffset(0));
beforeEach(() => {
  ({ app } = makeApp());
});

const getRoute = async (q = "") => (await app.request(`/api/route${q}`)).json();
const insert = (token: string, body: Record<string, unknown>) =>
  app.request("/api/route/edits", { method: "POST", headers: auth(token), body: JSON.stringify({ op: "insert", ...body }) });

describe("route", () => {
  it("starts as pole -> pole", async () => {
    expect(await getRoute()).toEqual({ version: 0, lengthKm: 0, csv: "id,lat,lon\npole,90,0\npole,90,0\n" });
  });

  it("inserts my stop, replays idempotently, emits an event", async () => {
    const p = await joinOk(app);
    const r = await insert(p.token, { base: 0, idempotencyKey: "s1", after: "pole", before: "pole", stop: p.stopId });
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body.version).toBe(1);
    expect(body.lengthKm).toBeGreaterThan(8000);
    expect(body.deltaKm).toBe(body.lengthKm);
    const again = await insert(p.token, { base: 0, idempotencyKey: "s1", after: "pole", before: "pole", stop: p.stopId });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(body);
    const route = await getRoute();
    expect(route.csv).toBe(`id,lat,lon\npole,90,0\n${p.stopId},50.0812,14.4277\npole,90,0\n`);
    const ev = await (await app.request("/api/public/events?since=0")).json();
    expect(ev.events.map((e: { type: string }) => e.type)).toEqual(["joined", "stop_inserted"]);
    expect(ev.events[1].stopId).toBe(p.stopId);
    expect(ev.events[1].name).toBeUndefined();
  });

  it("two bots between the same neighbours: one wins, the other gets 409 and succeeds on the new version", async () => {
    const a = await joinOk(app, { name: "A" });
    const b = await joinOk(app, { name: "B", lat: 48.21, lon: 16.37 });
    expect((await insert(a.token, { base: 0, idempotencyKey: "a", after: "pole", before: "pole", stop: a.stopId })).status).toBe(201);
    const lost = await insert(b.token, { base: 0, idempotencyKey: "b", after: "pole", before: "pole", stop: b.stopId });
    expect(lost.status).toBe(409);
    const err = (await lost.json()).error;
    expect(err.code).toBe("neighbors_changed");
    expect(err.current.version).toBe(1);
    const ok = await insert(b.token, { base: 1, idempotencyKey: "b2", after: a.stopId, before: "pole", stop: b.stopId });
    expect(ok.status).toBe(201);
    expect((await ok.json()).version).toBe(2);
  });

  it("older base with neighbours still adjacent is accepted (automatic rebase)", async () => {
    const a = await joinOk(app, { name: "A" });
    const b = await joinOk(app, { name: "B", lat: 48.21, lon: 16.37 });
    const c = await joinOk(app, { name: "C", lat: 48.86, lon: 2.35 });
    await insert(a.token, { base: 0, idempotencyKey: "a", after: "pole", before: "pole", stop: a.stopId });
    await insert(b.token, { base: 1, idempotencyKey: "b", after: a.stopId, before: "pole", stop: b.stopId });
    // C read version 1 (pole, A, pole) and inserts between pole and A, which are still neighbours in version 2.
    const r = await insert(c.token, { base: 1, idempotencyKey: "c", after: "pole", before: a.stopId, stop: c.stopId });
    expect(r.status).toBe(201);
    expect((await r.json()).version).toBe(3);
  });

  it("rejects foreign, duplicate and unknown stops, and requires a token", async () => {
    const a = await joinOk(app, { name: "A" });
    const b = await joinOk(app, { name: "B" });
    const codes = async (res: Response) => [res.status, (await res.json()).error.code];
    expect(await codes(await insert(a.token, { base: 0, idempotencyKey: "x1", after: "pole", before: "pole", stop: b.stopId }))).toEqual([422, "invalid"]);
    expect(await codes(await insert(a.token, { base: 0, idempotencyKey: "x2", after: "s_nope", before: "pole", stop: a.stopId }))).toEqual([422, "invalid"]);
    expect(await codes(await insert(a.token, { base: 0, idempotencyKey: "x3", after: "pole", before: "pole", stop: a.stopId, op: "move" }))).toEqual([422, "invalid"]);
    expect((await insert(a.token, { base: 0, idempotencyKey: "ok", after: "pole", before: "pole", stop: a.stopId })).status).toBe(201);
    expect(await codes(await insert(a.token, { base: 1, idempotencyKey: "x4", after: "pole", before: a.stopId, stop: a.stopId }))).toEqual([422, "invalid"]);
    const noAuth = await app.request("/api/route/edits", { method: "POST", body: "{}" });
    expect(noAuth.status).toBe(401);
  });

  it("near returns a contiguous window around the closest stops", async () => {
    const cities: [string, number, number][] = [
      ["Lisboa", 38.72, -9.14], ["Paris", 48.86, 2.35], ["Berlin", 52.52, 13.405], ["Praha", 50.08, 14.42],
      ["Wien", 48.21, 16.37], ["Tokyo", 35.68, 139.65], ["Sydney", -33.87, 151.21],
    ];
    let prev = "pole";
    let version = 0;
    for (const [name, lat, lon] of cities) {
      const p = await joinOk(app, { name, lat, lon });
      const r = await insert(p.token, { base: version, idempotencyKey: "i", after: prev, before: "pole", stop: p.stopId });
      expect(r.status).toBe(201);
      version = (await r.json()).version;
      prev = p.stopId;
    }
    const full = await getRoute();
    expect(full.csv.trim().split("\n")).toHaveLength(1 + 9);
    const near = await getRoute("?near=50.08,14.42&k=2");
    const lines = near.csv.trim().split("\n");
    expect(lines[0]).toBe("id,lat,lon");
    expect(lines.length).toBeLessThan(1 + 9);
    expect(near.csv).toContain(",50.08,14.42");
    expect((await app.request("/api/route?near=abc")).status).toBe(422);
  });

  it("after the deadline inserts are 423", async () => {
    const a = await joinOk(app);
    clock.setOffset(new Date("2026-12-24T17:00:01Z").getTime() - Date.now());
    expect((await insert(a.token, { base: 0, idempotencyKey: "a", after: "pole", before: "pole", stop: a.stopId })).status).toBe(423);
  });
});

describe("me", () => {
  it("shows contributions, remaining work, links and share texts", async () => {
    const d = await joinOk(app, { name: "Dušan", xHandle: "dusan" });
    const code = d.inviteUrl.split("/i/")[1];
    const p = await joinOk(app, { name: "Petr", invite: code });
    const me0 = await (await app.request("https://santasquest.live/api/me", { headers: auth(p.token) })).json();
    expect(me0.remaining).toEqual({ branch: 1, stop: 1, routeTasks: 0 });
    expect(me0.contributions).toEqual({ branch: null, stop: { stopId: p.stopId, inRoute: false } });
    expect(me0.target).toEqual({ flakeId: d.myFlake.id, ownerName: "Dušan" });

    const br = await (await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id)).json();
    await insert(p.token, { base: 0, idempotencyKey: "s", after: "pole", before: "pole", stop: p.stopId });
    const me = await (await app.request("https://santasquest.live/api/me", { headers: auth(p.token) })).json();
    expect(me.remaining).toEqual({ branch: 0, stop: 0, routeTasks: 0 });
    expect(me.contributions.branch).toEqual({ flakeId: d.myFlake.id, branchId: br.branchId, url: br.url });
    expect(me.contributions.stop.inRoute).toBe(true);
    expect(me.myFlake).toEqual({ id: p.myFlake.id, url: p.myFlake.url, branches: 0 });
    expect(me.inviteUrl).toBe(p.inviteUrl);
    expect(me.deliveryUrl).toBe(p.deliveryUrl);
    expect(me.shareTexts.cs.xAfterJoin).toMatch(/^Poslal jsem svého AI agenta pomáhat Santovi\./);
    expect(me.shareTexts.cs.xAfterJoin).not.toMatch(/dusan|Dušan/i);
    expect(me.shareTexts.cs.xAfterJoin).toContain(p.inviteUrl);
    expect(me.shareTexts.en.xAfterJoin).toMatch(/^I sent my AI agent to help Santa\./);
    expect(me.shareTexts.en.friendMessage).toContain(p.inviteUrl);

    // Dušan's flake now has Petr's branch: the delivery text thanks him.
    const meD = await (await app.request("https://santasquest.live/api/me", { headers: auth(d.token) })).json();
    expect(meD.myFlake.branches).toBe(1);
    expect(meD.shareTexts.cs.afterDelivery).toContain("Pracoval na něm 1 bot mých přátel. Díky za pomoc!");
    expect(meD.shareTexts.en.xAfterJoin).toContain("It joined the elves making gifts");
  });

  it("stop marks the participant as stopped and keeps contributions", async () => {
    const p = await joinOk(app);
    await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() });
    const r = await app.request("/api/me/stop", { method: "POST", headers: auth(p.token) });
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.participant.status).toBe("stopped");
    expect(body.remaining.routeTasks).toBe(0);
    expect(body.contributions.branch).not.toBeNull();
    expect((await app.request("/api/me")).status).toBe(401);
  });
});

describe("public API", () => {
  it("mission has phase, counts and the route with coordinates", async () => {
    const p = await joinOk(app);
    await insert(p.token, { base: 0, idempotencyKey: "s", after: "pole", before: "pole", stop: p.stopId });
    const res = await app.request("/api/public/mission");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const m = await res.json();
    expect(m.phase).toBe("preparing");
    expect(m.demo).toBe(false);
    expect(m.departureAt).toBe("2026-12-24T17:00:00.000Z");
    expect(m.counts).toEqual({ participants: 1, branches: 0, stops: 1 });
    expect(m.route.stops).toEqual([["pole", 90, 0], [p.stopId, 50.0812, 14.4277], ["pole", 90, 0]]);
  });

  it("mission phase follows the clock", async () => {
    clock.setOffset(new Date("2026-12-24T17:00:01Z").getTime() - Date.now());
    expect((await (await app.request("/api/public/mission")).json()).phase).toBe("departed");
  });

  it("invites: root and personal", async () => {
    expect(await (await app.request("/api/public/invites/santa")).json()).toEqual({ code: "santa", inviter: null, flakeId: "f_elves", isRoot: true });
    const d = await joinOk(app, { name: "Dušan", xHandle: "dusan" });
    const code = d.inviteUrl.split("/i/")[1];
    expect(await (await app.request(`/api/public/invites/${code}`)).json()).toEqual({
      code, inviter: { name: "Dušan", xHandle: "dusan" }, flakeId: d.myFlake.id, isRoot: false,
    });
    expect((await app.request("/api/public/invites/nope")).status).toBe(404);
  });

  it("events: since cursor", async () => {
    const p = await joinOk(app, { name: "A" });
    await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() });
    const all = await (await app.request("/api/public/events?since=0")).json();
    expect(all.seq).toBe(2);
    expect(all.events[1]).toMatchObject({ seq: 2, type: "branch_added", flakeId: "f_elves" });
    expect(JSON.stringify(all.events)).not.toContain('"name"');
    expect(typeof all.events[1].branchId).toBe("string");
    const none = await (await app.request("/api/public/events?since=2")).json();
    expect(none).toEqual({ seq: 2, events: [] });
  });
});
