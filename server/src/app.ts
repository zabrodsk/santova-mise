import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "@hono/node-server/serve-static";
import { botApi } from "./api/bot.js";
import { publicApi } from "./api/public.js";
import { clock } from "./clock.js";
import { LandIndex } from "./core/land.js";
import { openDb } from "./db.js";
import { Store } from "./store.js";
import { apiError, originOf } from "./http.js";
import { injectInviteHtml } from "./pages/html.js";
import { renderInviteMd, resolveInvite, wantsMarkdown } from "./pages/invite.js";
import { RateLimit } from "./ratelimit.js";

const here = dirname(fileURLToPath(import.meta.url));

export interface AppOptions {
  /** Directory with the built web app (web/dist). Missing directory = API only. */
  webDist?: string;
  store?: Store;
  land?: LandIndex;
}

let defaultLand: LandIndex | undefined;
export function loadLand(): LandIndex {
  return (defaultLand ??= LandIndex.fromFile(process.env.LAND_PATH ?? join(here, "../data/ne_10m_land.geojson")));
}

export function createApp(opts: AppOptions = {}): Hono {
  const app = new Hono();
  const webDist = resolve(opts.webDist ?? process.env.WEB_DIST ?? join(here, "../../web/dist"));
  const indexPath = join(webDist, "index.html");
  const hasWeb = existsSync(indexPath);
  const store = opts.store ?? new Store(openDb());
  const land = opts.land ?? loadLand();

  app.onError((err, c) => {
    console.error(`error ${c.req.method} ${c.req.path}:`, err);
    return apiError(c, 500, "internal", "Internal server error.");
  });

  app.get("/health", (c) => c.json({ ok: true, now: clock.now().toISOString() }));

  app.use(
    "/api/*",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => apiError(c, 413, "too_large", "Body must be at most 16 kB.") }),
  );
  // 30 requests per minute per bot token (brief, section 9.2). No limits by IP.
  const limiter = new RateLimit(Number(process.env.RATE_LIMIT_PER_MIN ?? 30), 60_000);
  app.use("/api/*", async (c, next) => {
    const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
    if (m && !c.req.path.startsWith("/api/public/")) {
      const wait = limiter.hit(m[1]);
      if (wait) {
        c.header("Retry-After", String(wait));
        return apiError(c, 429, "rate_limited", `Too many requests. Wait ${wait} s and try again.`, { hint: { retryAfterSec: wait } });
      }
    }
    await next();
  });
  app.route("/api/public", publicApi({ store }));
  app.route("/api", botApi({ store, land }));
  app.all("/api/*", (c) => apiError(c, 404, "not_found", "Unknown endpoint."));

  app.get("/i/:code", (c) => {
    const inv = resolveInvite(store, c.req.param("code"));
    if (wantsMarkdown(c) || !hasWeb) {
      c.header("Content-Type", "text/markdown; charset=utf-8");
      c.header("Cache-Control", "no-store");
      if (!inv) return c.body("# Invite not found\n\nThis invite code does not exist. Ask the person who sent it for a new link.\n", 404);
      return c.body(renderInviteMd(inv, originOf(c)));
    }
    const mdUrl = `${originOf(c)}/i/${encodeURIComponent(c.req.param("code"))}?format=md`;
    return c.html(injectInviteHtml(readFileSync(indexPath, "utf8"), mdUrl), inv ? 200 : 404);
  });

  if (hasWeb) {
    // serveStatic resolves root relative to cwd.
    app.use("/*", serveStatic({ root: relative(process.cwd(), webDist) || "." }));
    // SPA fallback: client-side routes (/, /f/:id, /d/:key, /admin) get index.html.
    app.get("*", (c) => c.html(readFileSync(indexPath, "utf8")));
  }

  return app;
}
