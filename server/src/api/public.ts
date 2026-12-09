import { Hono } from "hono";
import { cors } from "hono/cors";
import { publicSegs } from "../core/flake.js";
import { apiError } from "../http.js";
import { clock } from "../clock.js";
import { config } from "../config.js";
import { ROOT_INVITE, type Store } from "../store.js";

export function publicApi({ store }: { store: Store }): Hono {
  const api = new Hono();
  api.use("*", cors({ origin: "*" }));

  api.get("/flakes/:id", (c) => {
    const rec = store.flake(c.req.param("id"));
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");
    const f = rec.flake;
    return c.json({
      flakeId: rec.id,
      owner: store.person(rec.ownerId) ?? { name: store.ownerName(rec), xHandle: null },
      version: f.version,
      maxRadius: Math.round(f.radius() * 1000) / 1000,
      branches: f.branches.map((b) => {
        const meta = rec.meta.get(b.id);
        return { id: b.id, author: store.person(meta?.authorId ?? null), acceptedAt: meta?.acceptedAt ?? null, segs: publicSegs(b) };
      }),
    });
  });

  api.get("/mission", (c) => {
    const r = store.route();
    return c.json({
      phase: store.phase(),
      now: clock.now().toISOString(),
      departureAt: config.departureAt.toISOString(),
      demo: config.demo,
      counts: store.counts(),
      route: {
        version: r.version,
        lengthKm: Math.round(r.lengthKm * 10) / 10,
        stops: r.stops.map((id) => {
          const [lat, lon] = store.stopPos(id);
          return [id, lat, lon];
        }),
      },
    });
  });

  api.get("/invites/:code", (c) => {
    const inv = store.invite(c.req.param("code"));
    if (!inv) return apiError(c, 404, "invite_not_found", "Unknown invite code.");
    return c.json({ code: inv.code, inviter: store.person(inv.ownerId), flakeId: inv.flakeId, isRoot: inv.code === ROOT_INVITE });
  });

  api.get("/events", (c) => {
    const since = Math.max(0, Number(c.req.query("since") ?? 0) || 0);
    return c.json(store.events(since));
  });

  return api;
}
