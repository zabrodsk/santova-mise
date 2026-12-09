import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "@hono/node-server/serve-static";
import { platformApi, publicPlatformApi, rateLimit, renderBrief, wantsMarkdown } from "./platform/api.js";
import { clock } from "./platform/clock.js";
import { openDb } from "./platform/db.js";
import { apiError, originOf } from "./platform/http.js";
import { injectInviteHtml } from "./platform/html.js";
import { loadMissions, type Mission } from "./platform/mission.js";
import { Platform } from "./platform/platform.js";

const here = dirname(fileURLToPath(import.meta.url));

/** Missions in server/missions (or MISSIONS_DIR), optionally only those listed in MISSIONS=a,b. */
export const MISSIONS: Mission[] = await loadMissions(
  resolve(process.env.MISSIONS_DIR ?? join(here, "../missions")),
  process.env.MISSIONS ? process.env.MISSIONS.split(",").map((s) => s.trim()) : undefined,
);

export interface AppOptions {
  /** Directory with the built web app (web/dist). Missing directory = API only. */
  webDist?: string;
  platform?: Platform;
}

export function createApp(opts: AppOptions = {}): Hono {
  const app = new Hono();
  const webDist = resolve(opts.webDist ?? process.env.WEB_DIST ?? join(here, "../../web/dist"));
  const indexPath = join(webDist, "index.html");
  const hasWeb = existsSync(indexPath);
  const pf = opts.platform ?? new Platform(openDb(), MISSIONS);

  app.onError((err, c) => {
    console.error(`error ${c.req.method} ${c.req.path}:`, err);
    return apiError(c, 500, "internal", "Internal server error.");
  });

  app.get("/health", (c) => c.json({ ok: true, now: clock.now().toISOString(), missions: [...pf.missions.keys()] }));

  app.use(
    "/api/*",
    bodyLimit({ maxSize: 16 * 1024, onError: (c) => apiError(c, 413, "too_large", "Body must be at most 16 kB.") }),
  );
  app.use("/api/*", rateLimit(pf));
  // Mission URL aliases first, then the generic API.
  for (const m of pf.missions.values()) if (m.present?.aliases) app.route("/api", m.present.aliases(pf) as Hono);
  app.route("/api/public", publicPlatformApi(pf));
  app.route("/api", platformApi(pf));
  app.all("/api/*", (c) => apiError(c, 404, "not_found", "Unknown endpoint."));

  app.get("/i/:code", (c) => {
    const md = renderBrief(pf, c.req.param("code"), originOf(c));
    if (wantsMarkdown(c) || !hasWeb) {
      c.header("Content-Type", "text/markdown; charset=utf-8");
      c.header("Cache-Control", "no-store");
      if (md === null) return c.body("# Invite not found\n\nThis invite code does not exist. Ask the person who sent it for a new link.\n", 404);
      return c.body(md);
    }
    const mdUrl = `${originOf(c)}/i/${encodeURIComponent(c.req.param("code"))}?format=md`;
    return c.html(injectInviteHtml(readFileSync(indexPath, "utf8"), mdUrl), md === null ? 404 : 200);
  });

  if (hasWeb) {
    // serveStatic resolves root relative to cwd.
    app.use("/*", serveStatic({ root: relative(process.cwd(), webDist) || "." }));
    // SPA fallback: client-side routes get index.html.
    app.get("*", (c) => c.html(readFileSync(indexPath, "utf8")));
  }

  return app;
}
