import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createApp, MISSIONS } from "../src/app.js";
import { openDb } from "../src/platform/db.js";
import { Platform } from "../src/platform/platform.js";

const O = "https://santasquest.live";

function webApp() {
  const dir = mkdtempSync(join(tmpdir(), "webdist-"));
  writeFileSync(join(dir, "index.html"), '<!doctype html><html><head><title>x</title></head><body><div id="root"><p>generic</p></div></body></html>');
  return createApp({ webDist: dir, platform: new Platform(openDb(":memory:"), MISSIONS) });
}

describe("entry points for AI agents", () => {
  it("/llms.txt points to the root brief and explains how to read the site", async () => {
    const res = await webApp().request(`${O}/llms.txt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const body = await res.text();
    expect(body).toMatch(/^# Santa's Quest\n\n> /);
    expect(body).toContain(`(${O}/i/santa?format=md)`);
    expect(body).toContain(`${O}/llms-full.txt`);
  });

  it("/llms-full.txt is the root brief itself", async () => {
    const app = webApp();
    const full = await (await app.request(`${O}/llms-full.txt`)).text();
    const brief = await (await app.request(`${O}/i/santa?format=md`)).text();
    expect(full).toContain(brief.trim().slice(0, 200));
    expect(full).toContain(`${O}/api/join`);
  });

  it("home page: Markdown for agents, HTML with a pointer for browsers and link crawlers", async () => {
    const app = webApp();
    const agents: Record<string, string>[] = [{ Accept: "text/markdown" }, { Accept: "*/*", "User-Agent": "curl/8.7.1" }, { Accept: "text/plain, */*" }];
    for (const headers of agents) {
      const res = await app.request(`${O}/`, { headers });
      expect(res.headers.get("content-type")).toMatch(/text\/(markdown|plain)/);
      expect(await res.text()).toContain("# Santa's Quest");
    }
    expect(await (await app.request(`${O}/?format=md`, { headers: { Accept: "text/html" } })).text()).toContain("# Santa's Quest");

    // a browser, and a link-preview crawler that sends no HTML preference
    const humans: Record<string, string>[] = [{ Accept: "text/html,application/xhtml+xml" }, { Accept: "*/*", "User-Agent": "facebookexternalhit/1.1" }];
    for (const headers of humans) {
      const res = await app.request(`${O}/`, { headers });
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("link")).toContain(`<${O}/i/santa?format=md>; rel="alternate"; type="text/markdown"`);
      const html = await res.text();
      expect(html).toContain(`<div id="root">\n      <p>AI agent? Read the instructions at <a href="${O}/i/santa?format=md">`);
      expect(html).toContain(`<link rel="alternate" type="text/markdown" href="${O}/i/santa?format=md" />`);
      expect(html).toContain(`<meta property="og:image" content="${O}/og-home.png" />`);
      expect(html).toContain(`<link rel="canonical" href="${O}/" />`);
      expect(html).toContain("application/ld+json");
    }
  });

  it("/i/<code>.md is always Markdown, and the HTML invite carries a Link header", async () => {
    const app = webApp();
    const md = await app.request(`${O}/i/santa.md`, { headers: { Accept: "text/html" } });
    expect(md.headers.get("content-type")).toContain("text/markdown");
    expect(await md.text()).toContain("# Santa's Quest");
    expect((await app.request(`${O}/i/zzzzzzzz.md`)).status).toBe(404);
    const html = await app.request(`${O}/i/santa`, { headers: { Accept: "text/html" } });
    expect(html.headers.get("link")).toContain(`<${O}/i/santa?format=md>; rel="alternate"`);
  });

  it("robots.txt and sitemap.xml name this origin", async () => {
    const app = webApp();
    const robots = await (await app.request(`${O}/robots.txt`)).text();
    expect(robots).toContain("Allow: /");
    expect(robots).toContain(`Sitemap: ${O}/sitemap.xml`);
    expect(robots).toContain(`${O}/llms.txt`);
    const map = await app.request(`${O}/sitemap.xml`);
    expect(map.headers.get("content-type")).toContain("application/xml");
    expect(await map.text()).toContain(`<loc>${O}/</loc>`);
  });
});
