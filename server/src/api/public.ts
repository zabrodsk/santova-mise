import { Hono } from "hono";
import { cors } from "hono/cors";
import { publicSegs } from "../core/flake.js";
import { apiError } from "../http.js";
import type { Store } from "../store.js";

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

  return api;
}
