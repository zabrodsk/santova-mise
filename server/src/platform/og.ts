/** Preview images for link cards: an artifact's SVG (from its rule module) rendered to PNG with resvg. */
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { clock } from "./clock.js";
import type { Platform } from "./platform.js";

const MAX_CACHE = 200;
const cache = new Map<string, Buffer>();

/** Forget all rendered images (demo reset: ids and versions start again). */
export function clearPngCache(): void {
  cache.clear();
}

/** PNG of an artifact, cached per version and query. Null when the artifact or its image does not exist. */
export function renderPng(pf: Platform, artifactId: string, query: Record<string, string>, origin: string): Buffer | null {
  const a = pf.artifact(artifactId);
  if (!a) return null;
  // The image may change at delivery (e.g. a wrapped gift is revealed): the phase is part of the key.
  const at = pf.mission(a.mission).deliveryAt;
  const delivered = at ? clock.now() >= at : false;
  const key = `${artifactId}@${a.version}?${new URLSearchParams(query).toString()}|${origin}|${delivered}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const img = pf.image(artifactId, query, origin);
  if (!img) return null;
  const fonts = (img.mission.json.fonts ?? []).map((f) => join(img.mission.dir, f));
  const png = new Resvg(img.svg, { font: { fontFiles: fonts, loadSystemFonts: false, defaultFontFamily: "Inter" } }).render().asPng();
  cache.set(key, png);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
  return png;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Open Graph / X card tags for a page that shows an artifact. */
export function ogTags(o: { title: string; description: string; image: string; url: string }): string {
  return [
    `<meta property="og:title" content="${esc(o.title)}" />`,
    `<meta property="og:description" content="${esc(o.description)}" />`,
    `<meta property="og:image" content="${esc(o.image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:url" content="${esc(o.url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${esc(o.image)}" />`,
  ].join("\n    ");
}
