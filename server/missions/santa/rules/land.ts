/** Join rule: the (shifted) home point must be on land. Lakes count as land. */
import { LandIndex } from "../core/land.js";
import type { JoinRule } from "../../../src/platform/types.js";

const ASSET = "data/ne_10m_land.geojson";
const cache = new WeakMap<object, LandIndex>();

function landOf(assets: Record<string, unknown>): LandIndex {
  const geo = assets[ASSET] as { features: never[] };
  let idx = cache.get(geo);
  if (!idx) cache.set(geo, (idx = new LandIndex(geo)));
  return idx;
}

export const onLand: JoinRule = (ctx, data) =>
  landOf(ctx.assets).isLand(data.lat as number, data.lon as number)
    ? { ok: true }
    : { ok: false, code: "not_on_land", message: "This point is in the sea. Draw a new random offset (0-100 m) and try again.", hint: { retry: "draw a new offset" } };
