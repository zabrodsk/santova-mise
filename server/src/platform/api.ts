/** Generic HTTP API of the platform (docs/plan/platforma.md, section 5) and the brief page. */
import { createHash, timingSafeEqual } from "node:crypto";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { clock } from "./clock.js";
import { clearPngCache } from "./og.js";
import { apiError, originOf } from "./http.js";
import type { Mission } from "./mission.js";
import { err, type Out, type Platform } from "./platform.js";
import { RateLimit } from "./ratelimit.js";
import type { ParticipantInfo } from "./types.js";

export const send = (c: Context, out: Out) => c.json(out.body as object, out.status as ContentfulStatusCode);

export async function readJson(c: Context): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    return { ok: true, value: await c.req.json() };
  } catch {
    return { ok: false };
  }
}

export const notJson = (): Out => err(422, "invalid", "Body must be JSON.");

/** Participant from `Authorization: Bearer <token>`, or undefined. */
export function bearer(c: Context, pf: Platform): ParticipantInfo | undefined {
  const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
  return m ? pf.participantByToken(m[1]) : undefined;
}

export const unauthorized = (): Out => err(401, "unauthorized", "Send Authorization: Bearer <token> with the token from POST /api/join.");

/** Requests per minute per bot token, from the mission's limits. No limits by IP. Public reads are free. */
export function rateLimit(pf: Platform): MiddlewareHandler {
  const limiters = new Map<string, RateLimit>();
  const override = process.env.RATE_LIMIT_PER_MIN ? Number(process.env.RATE_LIMIT_PER_MIN) : undefined;
  return async (c, next) => {
    const m = /^Bearer\s+(\S+)$/i.exec(c.req.header("authorization") ?? "");
    const p = m && !c.req.path.startsWith("/api/public/") ? pf.participantByToken(m[1]) : undefined;
    if (p) {
      let limiter = limiters.get(p.mission);
      if (!limiter) limiters.set(p.mission, (limiter = new RateLimit(override ?? pf.mission(p.mission).limits.requestsPerMinute, 60_000)));
      const wait = limiter.hit(m![1]);
      if (wait) {
        c.header("Retry-After", String(wait));
        return apiError(c, 429, "rate_limited", `Too many requests. Wait ${wait} s and try again.`, { hint: { retryAfterSec: wait } });
      }
    }
    await next();
  };
}

/** Body size from the mission's limits (the app also has a global cap). */
function bodyTooLarge(c: Context, m: Mission): Out | null {
  const len = Number(c.req.header("content-length") ?? 0);
  return len > m.limits.maxBodyBytes ? err(413, "too_large", `Body must be at most ${m.limits.maxBodyBytes} bytes.`) : null;
}

const query = (c: Context) => Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => typeof v === "string")) as Record<string, string>;

export function platformApi(pf: Platform): Hono {
  const api = new Hono();

  api.post("/join", async (c) => {
    const body = await readJson(c);
    if (!body.ok) return send(c, notJson());
    return send(c, pf.join(body.value, originOf(c)));
  });

  api.get("/me", (c) => {
    const me = bearer(c, pf);
    return me ? c.json(pf.meBody(me, originOf(c)) as object) : send(c, unauthorized());
  });

  api.post("/me/stop", (c) => {
    const me = bearer(c, pf);
    if (!me) return send(c, unauthorized());
    pf.setStatus(me.id, "stopped");
    return c.json(pf.meBody(me, originOf(c)) as object);
  });

  api.get("/artifacts/:id", (c) => {
    const me = bearer(c, pf) ?? null;
    const out = pf.read(c.req.param("id"), me, query(c), originOf(c));
    if (out.status !== 200) return send(c, out);
    return c.json({ artifactId: c.req.param("id"), version: out.version, view: out.body });
  });

  api.post("/artifacts/:id/contributions", async (c) => {
    const me = bearer(c, pf);
    if (!me) return send(c, unauthorized());
    const big = bodyTooLarge(c, pf.mission(me.mission));
    if (big) return send(c, big);
    const body = await readJson(c);
    if (!body.ok) return send(c, notJson());
    const b = (body.value ?? {}) as Record<string, unknown>;
    return send(c, pf.contribute(me, c.req.param("id"), { kind: String(b.kind ?? ""), base: b.base, idempotencyKey: b.idempotencyKey, payload: b.payload }, { origin: originOf(c) }));
  });

  api.get("/tasks", (c) => {
    const me = bearer(c, pf);
    return me ? c.json({ tasks: pf.tasks(me) }) : send(c, unauthorized());
  });

  api.post("/tasks/:id", async (c) => {
    const me = bearer(c, pf);
    if (!me) return send(c, unauthorized());
    const task = pf.tasks(me).find((t) => t.id === c.req.param("id"));
    if (!task) return send(c, err(404, "task_not_found", "No open task with this id for you. Read GET /api/tasks."));
    const body = await readJson(c);
    if (!body.ok) return send(c, notJson());
    const b = (body.value ?? {}) as Record<string, unknown>;
    return send(c, pf.contribute(me, task.artifactId, { kind: task.kind, base: b.base, idempotencyKey: b.idempotencyKey, payload: b.payload }, { origin: originOf(c), taskId: task.id }));
  });

  return api;
}

export function publicPlatformApi(pf: Platform): Hono {
  const api = new Hono();
  api.use("*", cors({ origin: "*" }));

  api.get("/artifacts/:id", (c) => send(c, pf.publicRead(c.req.param("id"), originOf(c))));

  api.get("/missions/:id", (c) => {
    const m = pf.missions.get(c.req.param("id"));
    if (!m) return send(c, err(404, "mission_not_found", "Unknown mission id."));
    return c.json({
      id: m.id,
      title: m.json.title,
      now: clock.now().toISOString(),
      deadline: m.deadline.toISOString(),
      deliveryAt: m.deliveryAt?.toISOString() ?? null,
      closed: pf.isClosed(m),
      counts: {
        participants: pf.participantCount(m.id),
        contributions: Object.fromEntries(Object.keys(m.json.contributions).map((k) => [k, pf.contributionCount(m.id, { kind: k })])),
      },
    });
  });

  api.get("/missions/:id/events", (c) => {
    if (!pf.missions.has(c.req.param("id"))) return send(c, err(404, "mission_not_found", "Unknown mission id."));
    const since = Math.max(0, Number(c.req.query("since") ?? 0) || 0);
    return c.json(pf.events(c.req.param("id"), since));
  });

  api.get("/invites/:code", (c) => {
    const inv = pf.invite(c.req.param("code"));
    if (!inv) return send(c, err(404, "invite_not_found", "Unknown invite code."));
    return c.json({ code: inv.code, mission: inv.mission, inviter: pf.person(inv.ownerId), artifactId: pf.inviteTarget(inv), isRoot: !inv.ownerId });
  });

  return api;
}

/** Bots get Markdown when asked via ?format=md or when they do not accept HTML (curl). */
export function wantsMarkdown(c: Context): boolean {
  if (c.req.query("format") === "md") return true;
  const accept = c.req.header("accept") ?? "";
  return !accept.includes("text/html");
}

/**
 * The mission brief for an invite: `{{NAME}}` placeholders. Built in: ORIGIN, CODE, TARGET (artifact the
 * invite leads to), INVITER (name or empty), `inviter.name`, `inviteUrl`. `briefVars` in mission.json add
 * more, either a template or variants for an invite with an inviter (`invited`) and without (`root`).
 */
export function renderBrief(pf: Platform, code: string, origin: string): string | null {
  const inv = pf.invite(code);
  if (!inv) return null;
  const m = pf.mission(inv.mission);
  const inviter = pf.person(inv.ownerId)?.name ?? null;
  const vars: Record<string, string> = {
    ORIGIN: origin,
    CODE: code,
    TARGET: pf.inviteTarget(inv) ?? "",
    INVITER: inviter ?? "",
    "inviter.name": inviter ?? "",
    inviteUrl: `${origin}/i/${code}`,
  };
  const fill = (s: string) => s.replace(/\{\{([A-Za-z_.]+)\}\}/g, (all, k: string) => vars[k] ?? all);
  for (const [k, v] of Object.entries(m.json.briefVars ?? {})) vars[k] = fill(typeof v === "string" ? v : inviter ? v.invited : v.root);
  return fill(m.brief);
}

// ---------- delivery, demo controls ----------

/** GET /api/public/delivery/:key (no token: the key itself is the secret). */
export function deliveryApi(pf: Platform): Hono {
  const api = new Hono();
  api.use("*", cors({ origin: "*" }));
  api.get("/:key", (c) => {
    c.header("Cache-Control", "no-store");
    return send(c, pf.delivery(c.req.param("key")));
  });
  return api;
}

/**
 * Demo controls, only with DEMO_MODE=1 and an ADMIN_TOKEN in the environment, sent as X-Admin-Token.
 * POST /clock { offsetMs } or { jumpTo: ISO }, POST /freeze { mission? } (all missions by default),
 * POST /reset { confirm: "reset-demo" }: empty database, clock back to real time (server/scripts/demo-seed.ts).
 */
export function adminApi(pf: Platform): Hono {
  const api = new Hono();
  api.use("*", async (c, next) => {
    if (process.env.DEMO_MODE !== "1") return apiError(c, 404, "not_found", "Unknown endpoint.");
    const want = process.env.ADMIN_TOKEN ?? "";
    const got = c.req.header("x-admin-token") ?? "";
    const a = createHash("sha256").update(got).digest();
    const b = createHash("sha256").update(want).digest();
    if (!want || !timingSafeEqual(a, b)) return apiError(c, 403, "forbidden", "Send X-Admin-Token with the demo admin token.");
    await next();
  });

  api.post("/clock", async (c) => {
    const body = await readJson(c);
    const b = (body.ok ? body.value : {}) as { offsetMs?: unknown; jumpTo?: unknown };
    if (typeof b.jumpTo === "string" && !Number.isNaN(Date.parse(b.jumpTo))) clock.setOffset(Date.parse(b.jumpTo) - Date.now());
    else if (typeof b.offsetMs === "number" && Number.isFinite(b.offsetMs)) clock.setOffset(b.offsetMs);
    else return apiError(c, 422, "invalid", 'Send { "offsetMs": <number> } or { "jumpTo": "<ISO time>" }.');
    pf.clockChanged();
    console.log(`admin clock offsetMs=${clock.getOffset()} now=${clock.now().toISOString()}`);
    return c.json({ now: clock.now().toISOString(), offsetMs: clock.getOffset() });
  });

  api.post("/freeze", async (c) => {
    const body = await readJson(c);
    const id = body.ok ? (body.value as { mission?: unknown })?.mission : undefined;
    const missions = typeof id === "string" ? [pf.missions.get(id)].filter((m) => !!m) : [...pf.missions.values()];
    if (!missions.length) return apiError(c, 404, "mission_not_found", "Unknown mission id.");
    const editions = missions.map((m) => {
      const e = pf.freeze(m);
      console.log(`admin freeze mission=${m.id} edition=${e.createdAt}`);
      return { mission: m.id, createdAt: e.createdAt, artifacts: Object.keys(e.artifacts).length };
    });
    return c.json({ now: clock.now().toISOString(), editions });
  });

  api.post("/reset", async (c) => {
    const body = await readJson(c);
    if (!body.ok || (body.value as { confirm?: unknown })?.confirm !== "reset-demo") {
      return apiError(c, 422, "invalid", 'Send { "confirm": "reset-demo" }. This deletes all demo data.');
    }
    clock.setOffset(0);
    pf.reset();
    clearPngCache();
    console.log("admin reset: demo database emptied, clock offset 0");
    return c.json({ now: clock.now().toISOString(), participants: 0 });
  });

  return api;
}
