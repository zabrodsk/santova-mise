import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { serveStatic } from "@hono/node-server/serve-static";
import { agentLinks, homeHtml, homeWantsMarkdown, llmsFullTxt, llmsTxt, robotsTxt, sitemapXml } from "./platform/agents.js";
import { adminApi, deliveryApi, platformApi, publicPlatformApi, rateLimit, renderBrief, wantsMarkdown } from "./platform/api.js";
import { clock } from "./platform/clock.js";
import { openDb } from "./platform/db.js";
import { apiError, originOf } from "./platform/http.js";
import { injectHead, injectInviteHtml } from "./platform/html.js";
import { ogTags, renderPng } from "./platform/og.js";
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
  app.route("/api/public/delivery", deliveryApi(pf));
  app.route("/api/public", publicPlatformApi(pf));
  app.route("/api/admin", adminApi(pf));
  app.route("/api", platformApi(pf));
  app.all("/api/*", (c) => apiError(c, 404, "not_found", "Unknown endpoint."));

  // Preview images for link cards: /og/<type>/<id>.png (e.g. ?b=<item> to highlight).
  app.get("/og/:type/:file", (c) => {
    const id = c.req.param("file").replace(/\.png$/, "");
    const a = pf.artifact(id);
    const png = a && a.type === c.req.param("type") ? renderPng(pf, id, c.req.query() as Record<string, string>, originOf(c)) : null;
    if (!png) return apiError(c, 404, "not_found", "No preview image for this artifact.");
    c.header("Content-Type", "image/png");
    c.header("Cache-Control", "public, max-age=300");
    return c.body(new Uint8Array(png));
  });

  /** Card language: Czech when the client prefers it (crawlers usually send nothing: English). */
  const cardLang = (c: Context): "cs" | "en" => (/^\s*cs\b/i.test(c.req.header("accept-language") ?? "") ? "cs" : "en");

  /** Card tags for a page that shows an artifact with a preview image; `invite` titles it "{name} invites you". */
  const cardFor = (artifactId: string | null, pageUrl: string, origin: string, lang: "cs" | "en", invite = false): string => {
    const a = artifactId ? pf.artifact(artifactId) : undefined;
    if (!a || !pf.mission(a.mission).artifacts[a.type].module.image) return "";
    const m = pf.mission(a.mission);
    const title = m.json.title[lang] ?? m.json.title.en;
    // Never a person's name (Dušan, 9. 12.): a person's artifact is "a friend's"; shared ones keep their title.
    const who = a.ownerId
      ? invite
        ? lang === "cs" ? "Přítel tě zve" : "A friend invites you"
        : lang === "cs" ? "Vánoční dárek přítele" : "A friend's Christmas gift"
      : pf.ownerName(a);
    return ogTags({
      title: who ? `${who} · ${title}` : title,
      description: m.json.description?.[lang] ?? m.json.description?.en ?? title,
      image: `${origin}/og/${a.type}/${a.id}.png${lang === "en" ? "" : `?lang=${lang}`}`,
      url: pageUrl,
    });
  };

  // Entry points for AI agents and crawlers (the files exist with or without the web app).
  const text = (c: Context, body: string, type = "text/plain") => {
    c.header("Content-Type", `${type}; charset=utf-8`);
    c.header("Cache-Control", "public, max-age=300");
    return c.body(body);
  };
  app.get("/llms.txt", (c) => text(c, llmsTxt(pf, originOf(c))));
  app.get("/llms-full.txt", (c) => text(c, llmsFullTxt(pf, originOf(c))));
  app.get("/robots.txt", (c) => text(c, robotsTxt(originOf(c))));
  app.get("/sitemap.xml", (c) => text(c, sitemapXml(originOf(c)), "application/xml"));

  // Home page: Markdown for agents, the web app (with a link card and a pointer for agents) for browsers.
  app.get("/", (c, next) => {
    c.header("Vary", "Accept, Accept-Language, User-Agent");
    if (homeWantsMarkdown(c) || !hasWeb) return text(c, llmsTxt(pf, originOf(c)), homeWantsMarkdown(c) ? "text/markdown" : "text/plain");
    const home = homeHtml(pf, originOf(c), cardLang(c));
    if (!home) return next();
    c.header("Link", agentLinks(originOf(c), home.mdUrl));
    return c.html(injectHead(readFileSync(indexPath, "utf8"), home.head).replace(/<div id="root">/, `<div id="root">\n      ${home.hint}`));
  });

  // Invite link: `/i/<code>` (Markdown by Accept or ?format=md) and `/i/<code>.md` (always Markdown).
  app.get("/i/:code", (c) => {
    const raw = c.req.param("code");
    const code = raw.replace(/\.md$/, "");
    const md = renderBrief(pf, code, originOf(c));
    if (raw !== code || wantsMarkdown(c) || !hasWeb) {
      c.header("Content-Type", "text/markdown; charset=utf-8");
      c.header("Cache-Control", "no-store");
      if (md === null) return c.body("# Invite not found\n\nThis invite code does not exist. Ask the person who sent it for a new link.\n", 404);
      return c.body(md);
    }
    const mdUrl = `${originOf(c)}/i/${encodeURIComponent(code)}?format=md`;
    const inv = pf.invite(code);
    const card = inv ? cardFor(pf.inviteTarget(inv), `${originOf(c)}/i/${inv.code}`, originOf(c), cardLang(c), !!inv.ownerId) : "";
    c.header("Vary", "Accept-Language");
    c.header("Link", agentLinks(originOf(c), mdUrl));
    return c.html(injectInviteHtml(readFileSync(indexPath, "utf8"), mdUrl, card), md === null ? 404 : 200);
  });

  // Public pages of artifacts (mission.json "url": "/x/{id}") get card tags; the web app renders them.
  if (hasWeb) {
    for (const m of pf.missions.values()) {
      for (const [type, a] of Object.entries(m.json.artifacts)) {
        if (!a.url?.includes("{id}") || !m.artifacts[type].module.image) continue;
        app.get(a.url.replace("{id}", ":id"), (c, next) => {
          const art = pf.artifact(c.req.param("id") ?? "");
          if (!art || art.type !== type) return next();
          return c.html(injectHead(readFileSync(indexPath, "utf8"), cardFor(art.id, `${originOf(c)}${c.req.path}`, originOf(c), cardLang(c))));
        });
      }
    }
  }

  if (hasWeb) {
    // serveStatic resolves root relative to cwd.
    app.use("/*", serveStatic({ root: relative(process.cwd(), webDist) || "." }));
    // SPA fallback: client-side routes get index.html.
    app.get("*", (c) => c.html(readFileSync(indexPath, "utf8")));
  }

  return app;
}
