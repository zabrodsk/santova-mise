import { Hono } from "hono";
import { z } from "zod";
import { LIMITS, round3, type Recipe } from "../core/flake.js";
import type { FlakeStore } from "../flakes.js";
import { apiError, logWrite, originOf } from "../http.js";
import { newBranchId } from "../ids.js";

const recipeSchema = z.object({
  parentId: z.string().min(1).max(32),
  t: z.number(),
  side: z.union([z.literal(1), z.literal(-1)]),
  angleDeg: z.number(),
  lengthRatio: z.number(),
  density: z.number(),
  tip: z.enum(["needle", "plate", "fern"]),
  seed: z.number().int().default(0),
});

const branchBody = z.object({
  base: z.number().int().min(0),
  idempotencyKey: z.string().min(1).max(64),
  recipe: recipeSchema,
});

function zodMessage(err: z.ZodError): string {
  return err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
}

export interface BotDeps {
  flakes: FlakeStore;
  /** Idempotency: `${who}:${key}` -> stored success response. B2 moves this to the `edits` table. */
  idem: Map<string, { status: number; body: unknown }>;
}

export function botApi(deps: BotDeps): Hono {
  const api = new Hono();

  api.get("/flakes/:id", (c) => {
    const rec = deps.flakes.get(c.req.param("id"));
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");
    const sample = Math.max(1, Math.min(80, Number(c.req.query("sample") ?? 15) || 15));
    const f = rec.flake;
    return c.json({
      flakeId: rec.id,
      ownerName: rec.ownerName,
      version: f.version,
      maxRadius: Math.round(f.radius() * 1000) / 1000,
      branches: f.branches.map((b) => ({
        id: b.id,
        parentId: b.parentId,
        author: b.parentId === null ? "platform" : (rec.branchMeta.get(b.id)?.author?.name ?? "anonymous"),
        from: round3(b.stem[0]),
        to: round3(b.stem[1]),
        depth: b.depth,
      })),
      freeSpots: f.sampleSpots(sample),
      reserved: [],
      limits: {
        t: LIMITS.t,
        angleDeg: LIMITS.angleDeg,
        lengthRatio: LIMITS.lengthRatio,
        density: LIMITS.density,
        tips: LIMITS.tips,
      },
    });
  });

  api.post("/flakes/:id/branches", async (c) => {
    const t0 = performance.now();
    const flakeId = c.req.param("id");
    const rec = deps.flakes.get(flakeId);
    if (!rec) return apiError(c, 404, "flake_not_found", "Unknown flake id.");

    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return apiError(c, 422, "invalid", "Body must be JSON.");
    }
    const parsed = branchBody.safeParse(raw);
    if (!parsed.success) return apiError(c, 422, "invalid", zodMessage(parsed.error));
    const { base, idempotencyKey } = parsed.data;
    const recipe = parsed.data.recipe as Recipe;
    // B1: no auth yet; B2 keys this by participant.
    const who = "anon";
    const idemKey = `${who}:${idempotencyKey}`;
    const log = (result: string | number, extra: Record<string, unknown> = {}) =>
      logWrite({ op: "branch", flake: flakeId, who, key: idempotencyKey, base, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });

    const prior = deps.idem.get(idemKey);
    if (prior) {
      log(200, { replay: true });
      return c.json(prior.body as object, 200);
    }

    const f = rec.flake;
    if (base > f.version) {
      log("invalid_base");
      return apiError(c, 422, "invalid", `base ${base} is newer than the current version ${f.version}.`, { current: { version: f.version } });
    }
    const res = f.check(recipe);
    if (!res.ok) {
      if (res.code === "unknown_parent") {
        log("unknown_parent");
        return apiError(c, 422, "invalid", `recipe.parentId: no branch "${recipe.parentId}" in this flake.`);
      }
      if (res.code === "invalid") {
        log("invalid");
        return apiError(c, 422, "invalid", res.errors.map((e) => `recipe.${e.field}: ${e.message}`).join("; "));
      }
      if (res.code === "collision") {
        // A clash with a branch accepted after `base` is a version conflict: re-read and propose again.
        const newer = res.with.filter((id) => (f.get(id)?.version ?? 0) > base);
        if (newer.length) {
          log(409, { with: newer });
          return apiError(c, 409, "version_conflict", "Your branch hits a branch added after your base version. Re-read the flake and propose again.", {
            current: { version: f.version },
          });
        }
      }
      const hint = f.hint(recipe);
      const message =
        res.code === "outside"
          ? `Branch reaches beyond the allowed radius ${res.maxRadius.toFixed(3)}.`
          : "Branch hits existing geometry (including its 12 symmetric copies).";
      log(422, { code: res.code, hint });
      return apiError(c, 422, "collision", message, { hint, current: { version: f.version } });
    }

    const branchId = newBranchId();
    f.add(branchId, recipe, res.geom);
    rec.branchMeta.set(branchId, { author: null, acceptedAt: new Date().toISOString() });
    const body = { branchId, version: f.version, url: `${originOf(c)}/f/${flakeId}#${branchId}` };
    deps.idem.set(idemKey, { status: 201, body });
    log(201, { branch: branchId, version: f.version, rebase: base < f.version - 1 });
    return c.json(body, 201);
  });

  return api;
}
