import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "@hono/node-server/serve-static";
import { botApi } from "./api/bot.js";
import { publicApi } from "./api/public.js";
import { clock } from "./clock.js";
import { FlakeStore } from "./flakes.js";
import { apiError, originOf } from "./http.js";
import { renderInviteMd, resolveInvite, wantsMarkdown } from "./pages/invite.js";

const here = dirname(fileURLToPath(import.meta.url));

export interface AppOptions {
  /** Directory with the built web app (web/dist). Missing directory = API only. */
  webDist?: string;
  flakes?: FlakeStore;
}

export function createApp(opts: AppOptions = {}): Hono {
  const app = new Hono();
  const webDist = resolve(opts.webDist ?? process.env.WEB_DIST ?? join(here, "../../web/dist"));
  const indexPath = join(webDist, "index.html");
  const hasWeb = existsSync(indexPath);
  const flakes = opts.flakes ?? new FlakeStore();

  app.get("/health", (c) => c.json({ ok: true, now: clock.now().toISOString() }));

  app.use(
    "/api/*",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => apiError(c, 413, "too_large", "Body must be at most 16 kB.") }),
  );
  app.route("/api/public", publicApi({ flakes }));
  app.route("/api", botApi({ flakes, idem: new Map() }));
  app.all("/api/*", (c) => apiError(c, 404, "not_found", "Unknown endpoint."));

  app.get("/i/:code", (c) => {
    const inv = resolveInvite(c.req.param("code"));
    if (wantsMarkdown(c) || !hasWeb) {
      c.header("Content-Type", "text/markdown; charset=utf-8");
      c.header("Cache-Control", "no-store");
      if (!inv) return c.body("# Invite not found\n\nThis invite code does not exist. Ask the person who sent it for a new link.\n", 404);
      return c.body(renderInviteMd(inv, originOf(c)));
    }
    return c.html(readFileSync(indexPath, "utf8"), inv ? 200 : 404);
  });

  if (hasWeb) {
    // serveStatic resolves root relative to cwd.
    app.use("/*", serveStatic({ root: relative(process.cwd(), webDist) || "." }));
    // SPA fallback: client-side routes (/, /f/:id, /d/:key, /admin) get index.html.
    app.get("*", (c) => c.html(readFileSync(indexPath, "utf8")));
  }

  return app;
}
