import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const JSONH = { "Content-Type": "application/json" };
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp({ webDist: "/nonexistent" });
});

const recipe = (r: Record<string, unknown> = {}) => ({
  parentId: "arm", t: 0.45, side: 1, angleDeg: 75, lengthRatio: 0.3, density: 0, tip: "needle", seed: 1, ...r,
});
const post = (body: unknown) =>
  app.request("/api/flakes/f_elves/branches", { method: "POST", headers: JSONH, body: JSON.stringify(body) });

describe("GET /api/flakes/:id", () => {
  it("returns state, version and a sample of free spots", async () => {
    const res = await app.request("/api/flakes/f_elves?sample=15");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.flakeId).toBe("f_elves");
    expect(body.version).toBe(0);
    expect(body.branches[0]).toMatchObject({ id: "arm", parentId: null, author: "platform", from: [0.06, 0], to: [1, 0], depth: 0 });
    expect(body.freeSpots.length).toBeGreaterThan(0);
    expect(body.freeSpots.length).toBeLessThanOrEqual(15);
    expect(body.freeSpots[0]).toHaveProperty("maxLengthRatio");
    expect(body.limits.tips).toEqual(["needle", "plate", "fern"]);
    expect(body.maxRadius).toBeCloseTo(1.35);
  });

  it("404 for unknown flake", async () => {
    const res = await app.request("/api/flakes/f_nope");
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("flake_not_found");
  });
});

describe("POST /api/flakes/:id/branches", () => {
  it("accepts a valid branch, replays idempotently", async () => {
    const body = { base: 0, idempotencyKey: "k1", recipe: recipe() };
    const r1 = await post(body);
    expect(r1.status).toBe(201);
    const b1 = await r1.json();
    expect(b1.branchId).toMatch(/^b_[a-z2-7]{10}$/);
    expect(b1.version).toBe(1);
    expect(b1.url).toContain(`/f/f_elves#${b1.branchId}`);
    const r2 = await post(body);
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual(b1);
    const state = await (await app.request("/api/flakes/f_elves")).json();
    expect(state.version).toBe(1);
  });

  it("collision returns 422 with maxLengthRatio, and the shortened branch passes", async () => {
    expect((await post({ base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const long = recipe({ t: 0.15, angleDeg: 35, lengthRatio: 0.6 });
    const r = await post({ base: 1, idempotencyKey: "b", recipe: long });
    expect(r.status).toBe(422);
    const err = (await r.json()).error;
    expect(err.code).toBe("collision");
    expect(err.hint.maxLengthRatio).toBeLessThan(0.6);
    const ok = await post({ base: 1, idempotencyKey: "c", recipe: { ...long, lengthRatio: err.hint.maxLengthRatio } });
    expect(ok.status).toBe(201);
  });

  it("clash with a branch added after base is a 409 version_conflict", async () => {
    expect((await post({ base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const r = await post({ base: 0, idempotencyKey: "b", recipe: recipe({ t: 0.15, angleDeg: 35, lengthRatio: 0.6 }) });
    expect(r.status).toBe(409);
    const err = (await r.json()).error;
    expect(err.code).toBe("version_conflict");
    expect(err.current.version).toBe(1);
  });

  it("older base without clash is accepted (automatic rebase)", async () => {
    expect((await post({ base: 0, idempotencyKey: "a", recipe: recipe() })).status).toBe(201);
    const r = await post({ base: 0, idempotencyKey: "b", recipe: recipe({ t: 0.9, angleDeg: 55, lengthRatio: 0.12 }) });
    expect(r.status).toBe(201);
    expect((await r.json()).version).toBe(2);
  });

  it("too long for the radius: 422 collision with hint", async () => {
    const r = await post({ base: 0, idempotencyKey: "x", recipe: recipe({ t: 1, angleDeg: 0, lengthRatio: 0.6 }) });
    expect(r.status).toBe(422);
    const err = (await r.json()).error;
    expect(err.code).toBe("collision");
    expect(err.hint.maxLengthRatio).toBeGreaterThan(0);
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
      const r = await post(body);
      expect(r.status, JSON.stringify(body)).toBe(422);
      expect((await r.json()).error.code).toBe("invalid");
    }
  });

  it("rejects bodies over 16 kB", async () => {
    const r = await post({ base: 0, idempotencyKey: "x", recipe: recipe(), pad: "x".repeat(17000) });
    expect(r.status).toBe(413);
  });
});

describe("GET /api/public/flakes/:id", () => {
  it("returns canonical segments with CORS", async () => {
    await post({ base: 0, idempotencyKey: "a", recipe: recipe({ tip: "plate", density: 0.5 }) });
    const res = await app.request("/api/public/flakes/f_elves", { headers: { Origin: "http://localhost:5173" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    const body = await res.json();
    expect(body.version).toBe(1);
    expect(body.owner.name).toBe("Elf Village");
    expect(body.branches[0]).toMatchObject({ id: "arm", author: null, acceptedAt: null });
    expect(body.branches[0].segs[0]).toEqual([0.06, 0, 1, 0, 1, 0]);
    const b = body.branches[1];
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
    expect(md).toContain("curl -s 'https://santasquest.live/api/flakes/f_elves?sample=15'");
    expect(md).not.toMatch(/\{\{[A-Z_]+\}\}/);
  });

  it("browser gets the web app, ?format=md forces Markdown", async () => {
    const dir = mkdtempSync(join(tmpdir(), "webdist-"));
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>SPA</title>");
    const web = createApp({ webDist: dir });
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
