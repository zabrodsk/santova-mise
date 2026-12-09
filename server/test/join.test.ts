import { afterEach, describe, expect, it } from "vitest";
import { clock } from "../src/platform/clock.js";
import type { RouteState } from "../missions/santa/rules/route.js";
import { join, joinOk, makeApp, postBranch, recipe } from "./helpers.js";

afterEach(() => clock.setOffset(0));

describe("POST /api/join", () => {
  it("creates participant, own flake, invite, stop and delivery link", async () => {
    const { app, store } = makeApp();
    const r = await joinOk(app, { name: "Petr", xHandle: "@petr_cz" });
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(r.participant.id).toMatch(/^p_[a-z2-7]{10}$/);
    const suffix = r.participant.id.slice(2);
    expect(r.target).toEqual({ flakeId: "f_elves", ownerName: "Elf Village" });
    // The owner's link carries their own invite code (the page shows "your gift" and the invite button).
    expect(r.myFlake).toEqual({ id: `f_${suffix}`, url: `https://santasquest.live/f/f_${suffix}?invite=${r.inviteUrl.split("/i/")[1]}` });
    expect(r.inviteUrl).toMatch(/^https:\/\/santasquest\.live\/i\/[a-z2-7]{8}$/);
    expect(r.stopId).toMatch(/^s_[a-z2-7]{10}$/);
    expect(r.stopId).not.toBe(`s_${suffix}`);
    expect(r.deliveryUrl).toMatch(/^https:\/\/santasquest\.live\/d\/[A-Za-z0-9_-]{22}$/);
    expect(r.departureAt).toBe("2026-12-24T17:00:00.000Z");
    expect(store.participant(r.participant.id)?.xHandle).toBe("petr_cz");
    // Token is stored only as a hash.
    const row = store.db.prepare("SELECT token_hash FROM pf_participants").get() as { token_hash: string };
    expect(row.token_hash).not.toContain(r.token);
    // The stop is not in the route yet.
    expect(store.state<RouteState>("route").stops).toEqual(["pole", "pole"]);
    const ev = store.db.prepare("SELECT type, json_extract(data, '$.name') AS name FROM pf_events").all();
    expect(ev).toEqual([{ type: "joined", name: "Petr" }]);
  });

  it("invited person builds the inviter's flake", async () => {
    const { app } = makeApp();
    const dusan = await joinOk(app, { name: "Dušan" });
    const code = dusan.inviteUrl.split("/i/")[1];
    const petr = await joinOk(app, { name: "Petr", invite: code });
    expect(petr.target).toEqual({ flakeId: dusan.myFlake.id, ownerName: "Dušan" });
    const res = await postBranch(app, petr.token, { base: 0, idempotencyKey: "a", recipe: recipe() }, dusan.myFlake.id);
    expect(res.status).toBe(201);
    // Petr cannot write to the Elf Village.
    const res2 = await postBranch(app, petr.token, { base: 0, idempotencyKey: "b", recipe: recipe() });
    expect(res2.status).toBe(403);
  });

  it("two people at the same address get two stops", async () => {
    const { app } = makeApp();
    const a = await joinOk(app);
    const b = await joinOk(app);
    expect(a.stopId).not.toBe(b.stopId);
  });

  it("unknown invite is 404", async () => {
    const { app } = makeApp();
    const r = await join(app, { invite: "nope1234" });
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe("invite_not_found");
  });

  it("a point in the sea is 422 not_on_land with a retry hint", async () => {
    const { app } = makeApp();
    const r = await join(app, { lat: 50.5, lon: -1.5 });
    expect(r.status).toBe(422);
    expect(r.body.error).toMatchObject({ code: "not_on_land", hint: { retry: "draw a new offset" } });
  });

  it("missing name or bad coordinates are 422 invalid", async () => {
    const { app } = makeApp();
    for (const body of [{ name: "" }, { lat: 91 }, { lon: "x" }, { xHandle: "not a handle!" }]) {
      const r = await join(app, body);
      expect(r.status, JSON.stringify(body)).toBe(422);
      expect(r.body.error.code).toBe("invalid");
    }
  });

  it("after the deadline join and writes are 423 mission_closed", async () => {
    const { app } = makeApp();
    const p = await joinOk(app);
    clock.setOffset(new Date("2026-12-24T17:00:01Z").getTime() - Date.now());
    expect((await join(app)).status).toBe(423);
    const r = await postBranch(app, p.token, { base: 0, idempotencyKey: "a", recipe: recipe() });
    expect(r.status).toBe(423);
  });
});
