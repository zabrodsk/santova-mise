import { Hono } from "hono";
import { cors } from "hono/cors";
import { publicSegs } from "../core/flake.js";
import type { FlakeStore } from "../flakes.js";
import { apiError } from "../http.js";

export function publicApi(deps: { flakes: FlakeStore }): Hono {
  const api = new Hono();
  api.use("*", cors({ origin: "*" }));

  api.get("/flakes/:id", (c) => {
    const rec = deps.flakes.get(c.req.param("id"));
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");
    const f = rec.flake;
    return c.json({
      flakeId: rec.id,
      owner: rec.owner ?? { name: rec.ownerName, xHandle: null },
      version: f.version,
      maxRadius: Math.round(f.radius() * 1000) / 1000,
      branches: f.branches.map((b) => {
        const meta = rec.branchMeta.get(b.id);
        return { id: b.id, author: meta?.author ?? null, acceptedAt: meta?.acceptedAt ?? null, segs: publicSegs(b) };
      }),
    });
  });

  return api;
}
