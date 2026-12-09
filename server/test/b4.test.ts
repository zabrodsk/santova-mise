import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp, MISSIONS } from "../src/app.js";
import { openDb } from "../src/platform/db.js";
import { Platform } from "../src/platform/platform.js";
import { auth, joinOk, makeApp } from "./helpers.js";

describe("rate limit", () => {
  it("allows 30 requests per minute per token, then 429 with Retry-After", async () => {
    const { app } = makeApp();
    const p = await joinOk(app);
    for (let i = 0; i < 30; i++) expect((await app.request("/api/me", { headers: auth(p.token) })).status).toBe(200);
    const r = await app.request("/api/me", { headers: auth(p.token) });
    expect(r.status).toBe(429);
    expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await r.json()).error.code).toBe("rate_limited");
    // Another bot is not affected, nor are public reads.
    const q = await joinOk(app);
    expect((await app.request("/api/me", { headers: auth(q.token) })).status).toBe(200);
    expect((await app.request("/api/public/mission", { headers: auth(p.token) })).status).toBe(200);
  });
});

describe("invite HTML for humans", () => {
  it("carries the exact Markdown URL for agents that read HTML without JavaScript", async () => {
    const dir = mkdtempSync(join(tmpdir(), "webdist-"));
    writeFileSync(join(dir, "index.html"), '<!doctype html><html><head><title>x</title></head><body><div id="root"><p>generic</p></div></body></html>');
    const platform = new Platform(openDb(":memory:"), MISSIONS);
    const app = createApp({ webDist: dir, platform });
    const html = await (await app.request("https://santasquest.live/i/santa", { headers: { Accept: "text/html" } })).text();
    expect(html).toContain('<div id="root">\n      <p>AI agent? Read the instructions at <a href="https://santasquest.live/i/santa?format=md">');
    expect(html).toContain('<link rel="alternate" type="text/markdown" href="https://santasquest.live/i/santa?format=md" />');
  });
});
