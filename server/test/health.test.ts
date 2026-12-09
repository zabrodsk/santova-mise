import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("GET /health", () => {
  it("returns ok", async () => {
    const res = await createApp({ webDist: "/nonexistent" }).request("/health");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.now).toBe("string");
  });
});

describe("web/dist serving", () => {
  const dir = mkdtempSync(join(tmpdir(), "webdist-"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>SPA</title>");
  writeFileSync(join(dir, "app.js"), "console.log(1)");
  const app = createApp({ webDist: dir });

  it("serves static files", async () => {
    const res = await app.request("/app.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("console.log");
  });

  it("falls back to index.html for client routes", async () => {
    for (const p of ["/", "/f/f_elves", "/d/abc", "/admin"]) {
      const res = await app.request(p);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("SPA");
    }
  });

  it("unknown /api returns JSON 404, not the SPA", async () => {
    const res = await app.request("/api/nope");
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });
});
