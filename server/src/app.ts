import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { clock } from "./clock.js";

const here = dirname(fileURLToPath(import.meta.url));

export interface AppOptions {
  /** Directory with the built web app (web/dist). Missing directory = API only. */
  webDist?: string;
}

export function createApp(opts: AppOptions = {}): Hono {
  const app = new Hono();
  const webDist = resolve(opts.webDist ?? process.env.WEB_DIST ?? join(here, "../../web/dist"));
  const indexPath = join(webDist, "index.html");

  app.get("/health", (c) => c.json({ ok: true, now: clock.now().toISOString() }));

  app.all("/api/*", (c) => c.json({ error: { code: "not_found", message: "Unknown endpoint." } }, 404));

  if (existsSync(indexPath)) {
    // serveStatic resolves root relative to cwd.
    app.use("/*", serveStatic({ root: relative(process.cwd(), webDist) || "." }));
    // SPA fallback: client-side routes (/, /f/:id, /d/:key, /i/:code, /admin) get index.html.
    app.get("*", (c) => c.html(readFileSync(indexPath, "utf8")));
  }

  return app;
}
