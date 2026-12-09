import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as pjoin } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp, MISSIONS } from "../src/app.js";
import { openDb } from "../src/platform/db.js";
import { Platform } from "../src/platform/platform.js";
import type { FlakeState } from "../missions/santa/rules/flake.js";
import { type App, joinOk, postBranch, recipe } from "./helpers.js";
import { makeApp } from "./helpers.js";

let app: App;
let store: Platform;
let tokens: string[];

beforeEach(async () => {
  ({ app, store } = makeApp());
  tokens = [];
  for (let i = 0; i < 4; i++) tokens.push((await joinOk(app, { name: `Bot${i}` })).token);
});

describe("GET /api/flakes/:id", () => {
  it("returns state, version and a sample of free spots", async () => {
    const res = await app.request("/api/flakes/f_elves?sample=15");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.flakeId).toBe("f_elves");
    expect(body.ownerName).toBe("Elf Village");
    expect(body.version).toBe(0);
    expect(body.branches[0]).toMatchObject({ id: "arm", parentId: null, author: "platform", from: [0.06, 0], to: [1, 0], depth: 0 });
    expect(body.freeSpots.length).toBeGreaterThan(0);
    expect(body.freeSpots.length).toBeLessThanOrEqual(15);
    expect(body.limits.tips).toEqual(["needle", "plate", "fern"]);
    expect(body.maxRadius).toBeCloseTo(1.35);
  });

  it("spots read by one bot show up as reserved for another", async () => {
    // The bare base flake has ~7 spots; take 2 each so both can get different ones.
    const a = await (await app.request("/api/flakes/f_elves?sample=2", { headers: { Authorization: `Bearer ${tokens[0]}` } })).json();
    expect(a.reserved).toEqual([]);
    const b = await (await app.request("/api/flakes/f_elves?sample=2", { headers: { Authorization: `Bearer ${tokens[1]}` } })).json();
    expect(b.reserved.length).toBe(2);
    expect(new Date(b.reserved[0].until).getTime()).toBeGreaterThan(Date.now());
    // Spots A is working on move to the end of B's offer (spec 8.6).
    const key = (s: { parentId: string; t: number; side: number }) => `${s.parentId}|${s.t}|${s.side}`;
    const aKeys = new Set(a.freeSpots.map(key));
    const flags = b.freeSpots.map((s: never) => aKeys.has(key(s)));
    expect(flags).toEqual([...flags].sort((x: boolean, y: boolean) => Number(x) - Number(y)));
  });

  it("404 for unknown flake", async () => {
    const res = await app.request("/api/flakes/f_nope");
    expect(res.status).toBe(404);
  });
});

describe("roles", () => {
  it("brancher reads role branch and no axis extension; extender reads the axis tip first", async () => {
    const b = await (await app.request("/api/flakes/f_elves", { headers: { Authorization: `Bearer ${tokens[0]}` } })).json();
    expect(b.role).toBe("branch");
    for (const s of b.freeSpots) expect(s.parentId === "arm" && s.t === 1).toBe(false);
    const ext = await joinOk(app, { name: "Ext" }, "extend");
    const e = await (await app.request("/api/flakes/f_elves", { headers: { Authorization: `Bearer ${ext.token}` } })).json();
    expect(e.role).toBe("extend");
    expect(e.freeSpots[0]).toEqual({ parentId: "arm", t: 1, side: 1, angleDeg: 0, maxLengthRatio: 0.25, extension: true, axis: true });
  });

  it("same participant and version get the same offer", async () => {
    for (let i = 0; i < 3; i++) await postBranch(app, tokens[i + 1], { base: 0, idempotencyKey: "s", recipe: recipe({ t: [0.3, 0.6, 0.9][i], angleDeg: 55, lengthRatio: 0.12 }) });
    const read = async () => (await (await app.request("/api/flakes/f_elves?sample=15", { headers: { Authorization: `Bearer ${tokens[0]}` } })).json()).freeSpots;
    expect(await read()).toEqual(await read());
  });

  it("wrong role is 422 wrong_role with the right offer", async () => {
    const r = await postBranch(app, tokens[0], { base: 0, idempotencyKey: "w", recipe: recipe({ t: 1, angleDeg: 0, lengthRatio: 0.2 }) });
    expect(r.status).toBe(422);
    const err = (await r.json()).error;
    expect(err.code).toBe("wrong_role");
    expect(err.hint.role).toBe("branch");
    expect(err.hint.freeSpots.length).toBeGreaterThan(0);
    const ext = await joinOk(app, { name: "Ext" }, "extend");
    const r2 = await postBranch(app, ext.token, { base: 0, idempotencyKey: "w", recipe: recipe({ t: 0.5 }) });
    const err2 = (await r2.json()).error;
    expect(err2.code).toBe("wrong_role");
    expect(err2.hint.role).toBe("extend");
    expect(err2.hint.freeSpots[0].axis).toBe(true);
    const ok = await postBranch(app, ext.token, { base: 0, idempotencyKey: "w2", recipe: recipe({ t: 1, angleDeg: 0, lengthRatio: 0.25, tip: "plate", density: 0.5 }) });
    expect(ok.status).toBe(201);
  });

  it("an extender with no room is switched to branch and can write a side branch", async () => {
    const ext1 = await joinOk(app, { name: "E1" }, "extend");
    expect((await postBranch(app, ext1.token, { base: 0, idempotencyKey: "a", recipe: recipe({ t: 1, angleDeg: 0, lengthRatio: 0.3 }) })).status).toBe(201);
    const ext2 = await joinOk(app, { name: "E2" }, "extend");
    const e = await (await app.request("/api/flakes/f_elves", { headers: { Authorization: `Bearer ${ext2.token}` } })).json();
    expect(e.role).toBe("branch");
    const ok = await postBranch(app, ext2.token, { base: 1, idempotencyKey: "b", recipe: recipe({ t: 0.6, angleDeg: 55, lengthRatio: 0.2 }) });
    expect(ok.status).toBe(201);
  });
});

describe("POST /api/flakes/:id/branches", () => {
  it("requires a token", async () => {
    const r = await postBranch(app, null, { base: 0, idempotencyKey: "k", recipe: recipe() });
    expect(r.status).toBe(401);
    expect((await r.json()).error.code).toBe("unauthorized");
  });

  it("accepts a valid branch, replays idempotently, records the author", async () => {
    const body = { base: 0, idempotencyKey: "k1", recipe: recipe() };
    const r1 = await postBranch(app, tokens[0], body);
    expect(r1.status).toBe(201);
    const b1 = await r1.json();
    expect(b1.branchId).toMatch(/^b_[a-z2-7]{10}$/);
    expect(b1.version).toBe(1);
    expect(b1.url).toBe(`https://santasquest.live/f/f_elves#${b1.branchId}`);
    const r2 = await postBranch(app, tokens[0], body);
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual(b1);
    const state = await (await app.request("/api/flakes/f_elves")).json();
    expect(state.version).toBe(1);
    expect(state.branches[1].author).toBe("Bot0");
  });

  it("one branch per participant", async () => {
    expect((await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const r = await postBranch(app, tokens[0], { base: 1, idempotencyKey: "b", recipe: recipe({ t: 0.9, angleDeg: 55, lengthRatio: 0.12 }) });
    expect(r.status).toBe(403);
    expect((await r.json()).error.code).toBe("not_allowed");
  });

  it("only on the target flake of the invite", async () => {
    const other = await joinOk(app, { name: "Other" });
    const r = await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() }, other.myFlake.id);
    expect(r.status).toBe(403);
  });

  it("collision returns 422 with maxLengthRatio, and the shortened branch passes", async () => {
    expect((await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const long = recipe({ t: 0.15, angleDeg: 35, lengthRatio: 0.6 });
    const r = await postBranch(app, tokens[1], { base: 1, idempotencyKey: "b", recipe: long });
    expect(r.status).toBe(422);
    const err = (await r.json()).error;
    expect(err.code).toBe("collision");
    expect(err.hint.maxLengthRatio).toBeLessThan(0.6);
    const ok = await postBranch(app, tokens[1], { base: 1, idempotencyKey: "c", recipe: { ...long, lengthRatio: err.hint.maxLengthRatio } });
    expect(ok.status).toBe(201);
  });

  it("clash with a branch added after base is a 409 version_conflict", async () => {
    expect((await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const r = await postBranch(app, tokens[1], { base: 0, idempotencyKey: "b", recipe: recipe({ t: 0.15, angleDeg: 35, lengthRatio: 0.6 }) });
    expect(r.status).toBe(409);
    const err = (await r.json()).error;
    expect(err.code).toBe("version_conflict");
    expect(err.current.version).toBe(1);
  });

  it("older base without clash is accepted (automatic rebase)", async () => {
    expect((await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const r = await postBranch(app, tokens[1], { base: 0, idempotencyKey: "b", recipe: recipe({ t: 0.9, angleDeg: 55, lengthRatio: 0.12 }) });
    expect(r.status).toBe(201);
    expect((await r.json()).version).toBe(2);
  });

  it("too long for the radius: 422 collision, reason outside, with hint", async () => {
    const ext = await joinOk(app, { name: "Ext" }, "extend");
    const r = await postBranch(app, ext.token, { base: 0, idempotencyKey: "x", recipe: recipe({ t: 1, angleDeg: 0, lengthRatio: 0.6 }) });
    expect(r.status).toBe(422);
    const err = (await r.json()).error;
    expect(err.code).toBe("collision");
    expect(err.reason).toBe("outside");
    expect(err.hint.maxLengthRatio).toBe(0.3);
  });

  it("collision carries reason and the colliding branch id", async () => {
    const a = await (await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe() })).json();
    const r = await postBranch(app, tokens[1], { base: 1, idempotencyKey: "b", recipe: recipe({ t: 0.15, angleDeg: 35, lengthRatio: 0.6 }) });
    const err = (await r.json()).error;
    expect(err).toMatchObject({ code: "collision", reason: "collision", with: a.branchId });
  });

  it("out-of-range or malformed fields are 422 invalid", async () => {
    for (const body of [
      { base: 0, idempotencyKey: "x", recipe: recipe({ t: 0.05 }) },
      { base: 0, idempotencyKey: "x", recipe: recipe({ angleDeg: 10 }) },
      { base: 0, idempotencyKey: "x", recipe: recipe({ tip: "star" }) },
      { base: 0, idempotencyKey: "x", recipe: recipe({ parentId: "b_missing" }) },
      { base: 5, idempotencyKey: "x", recipe: recipe() },
      { base: 0, recipe: recipe() },
    ]) {
      const r = await postBranch(app, tokens[0], body);
      expect(r.status, JSON.stringify(body)).toBe(422);
      expect((await r.json()).error.code).toBe("invalid");
    }
  });

  it("rejects bodies over 16 kB", async () => {
    const r = await postBranch(app, tokens[0], { base: 0, idempotencyKey: "x", recipe: recipe(), pad: "x".repeat(17000) });
    expect(r.status).toBe(413);
  });

  it("20 parallel writes on one flake: no lost write, versions are sequential", async () => {
    // Grow the flake first so there is room for many bots (sequential, like the first visitors).
    const rec = store.state<FlakeState>("f_elves");
    for (let i = 0; rec.flake.version < 25 && i < 200; i++) {
      const s = rec.flake.sampleSpots(1)[0];
      const r = { parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: Math.max(0.12, s.maxLengthRatio * 0.7), density: 0.3, tip: "needle" as const, seed: i };
      const res = rec.flake.check(r);
      if (res.ok) store.contributeAsSystem("f_elves", "branch", r, `b_seed${i}`);
    }
    const v0 = rec.flake.version;
    const toks: string[] = [];
    for (let i = 0; i < 20; i++) toks.push((await joinOk(app, { name: `P${i}` })).token);
    const state = await (await app.request("/api/flakes/f_elves?sample=80")).json();
    const spots = state.freeSpots;
    const results = await Promise.all(
      toks.map((tok, i) => {
        const s = spots[i % spots.length];
        const r = { parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: Math.max(0.12, s.maxLengthRatio * 0.8), density: 0.5, tip: "plate", seed: i };
        return Promise.resolve(postBranch(app, tok, { base: state.version, idempotencyKey: `par-${i}`, recipe: r })).then(async (res: Response) => ({ status: res.status, body: await res.json() }));
      }),
    );
    const accepted = results.filter((r) => r.status === 201);
    for (const r of results) expect([201, 409, 422]).toContain(r.status);
    console.log(`parallel: ${results.map((r) => r.status).join(" ")}`);
    expect(accepted.length).toBeGreaterThan(5);
    const versions = accepted.map((r) => r.body.version).sort((a, b) => a - b);
    expect(versions).toEqual(versions.map((_, i) => v0 + i + 1));
    const after = await (await app.request("/api/flakes/f_elves")).json();
    expect(after.version).toBe(v0 + accepted.length);
    expect(after.branches.length).toBe(v0 + accepted.length + 1);
    const n = (store.db.prepare("SELECT COUNT(*) AS n FROM pf_contributions WHERE artifact_id = 'f_elves' AND result = 'accepted'").get() as { n: number }).n;
    expect(n).toBe(v0 + accepted.length);
  });
});

describe("persistence", () => {
  it("flakes survive a restart with the same geometry", async () => {
    const path = pjoin(mkdtempSync(pjoin(tmpdir(), "santa-db-")), "t.db");
    const a = makeApp(path);
    const p = await joinOk(a.app, { name: "Persist" });
    expect((await postBranch(a.app, p.token, { base: 0, idempotencyKey: "a", recipe: recipe({ tip: "plate", density: 0.5 }) })).status).toBe(201);
    const before = await (await a.app.request("/api/public/flakes/f_elves")).json();
    a.store.db.close();

    const b = makeApp(path);
    const after = await (await b.app.request("/api/public/flakes/f_elves")).json();
    expect(after).toEqual(before);
    // Token still works and the limit still holds.
    const r = await postBranch(b.app, p.token, { base: 1, idempotencyKey: "b", recipe: recipe({ t: 0.9, angleDeg: 55, lengthRatio: 0.12 }) });
    expect(r.status).toBe(403);
    b.store.db.close();
  });
});

describe("GET /api/public/flakes/:id", () => {
  it("returns canonical segments, authors and CORS", async () => {
    await postBranch(app, tokens[0], { base: 0, idempotencyKey: "a", recipe: recipe({ tip: "plate", density: 0.5 }) });
    const res = await app.request("/api/public/flakes/f_elves", { headers: { Origin: "http://localhost:5173" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const body = await res.json();
    expect(body.version).toBe(1);
    expect(body.owner).toEqual({ name: "Elf Village", xHandle: null });
    expect(body.branches[0]).toMatchObject({ id: "arm", author: null, acceptedAt: null });
    expect(body.branches[0].segs[0]).toEqual([0.06, 0, 1, 0, 3, 0]);
    const b = body.branches[1];
    // No names of people in public data: contributed branches keep an author object without a name.
    expect(b.author).toEqual({ name: null, xHandle: null });
    expect(typeof b.acceptedAt).toBe("string");
    for (const s of b.segs) {
      expect(s).toHaveLength(6);
      expect([0, 1, 2]).toContain(s[5]);
    }
  });
});

describe("GET /i/:code", () => {
  it("curl (no text/html in Accept) gets Markdown with the real origin", async () => {
    const res = await app.request("https://santasquest.live/i/santa", { headers: { Accept: "*/*" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/markdown");
    const md = await res.text();
    expect(md).toContain("Elf Village");
    expect(md).toContain("https://santasquest.live/api/");
    expect(md).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it("personal invite never names the inviter: \"a friend\"", async () => {
    const p = await joinOk(app, { name: "Dušan", xHandle: "dusan_x" });
    const code = p.inviteUrl.split("/i/")[1];
    const md = await (await app.request(`/i/${code}?format=md`)).text();
    expect(md).not.toMatch(/Dušan|dusan_x/);
    expect(md).toContain("A friend invites you to help make their Christmas gift.");
    expect(md).toContain("I'd help make your friend's Christmas gift");
    expect(md).toContain("Done! I helped make your friend's Christmas gift.");
    expect(md).toContain("**No names.**");
  });

  it("browser gets the web app, ?format=md forces Markdown", async () => {
    const dir = mkdtempSync(pjoin(tmpdir(), "webdist-"));
    writeFileSync(pjoin(dir, "index.html"), "<!doctype html><title>SPA</title>");
    const web = createApp({ webDist: dir, platform: new Platform(openDb(":memory:"), MISSIONS) });
    const html = await web.request("/i/santa", { headers: { Accept: "text/html,application/xhtml+xml" } });
    expect(await html.text()).toContain("SPA");
    const md = await web.request("/i/santa?format=md", { headers: { Accept: "text/html" } });
    expect(md.headers.get("content-type")).toContain("text/markdown");
  });

  it("unknown code is 404", async () => {
    const res = await app.request("/i/zzzzzzzz?format=md");
    expect(res.status).toBe(404);
  });
});
