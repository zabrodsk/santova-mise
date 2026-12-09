/**
 * Santa's route: a closed tour that starts and ends at the North Pole.
 * Great-circle (haversine) distances, no road routing. Pure code without I/O.
 */

export const POLE_ID = "pole";
export const POLE: [number, number] = [90, 0];
const EARTH_RADIUS_KM = 6371.0088;

export type LatLon = [number, number];

export function haversineKm(a: LatLon, b: LatLon): number {
  const toRad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toRad;
  const dLon = (b[1] - a[1]) * toRad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Length of the route in order (the list already ends at the pole, so no wrap-around). */
export function routeLengthKm(ids: string[], pos: (id: string) => LatLon): number {
  let sum = 0;
  for (let i = 1; i < ids.length; i++) sum += haversineKm(pos(ids[i - 1]), pos(ids[i]));
  return sum;
}

/** Index i such that ids[i] = after and ids[i + 1] = before, or -1. */
export function findEdge(ids: string[], after: string, before: string): number {
  for (let i = 0; i + 1 < ids.length; i++) if (ids[i] === after && ids[i + 1] === before) return i;
  return -1;
}

/** Extra km when inserting `stop` between a and b. */
export function insertionDeltaKm(a: LatLon, b: LatLon, stop: LatLon): number {
  return haversineKm(a, stop) + haversineKm(stop, b) - haversineKm(a, b);
}

/**
 * Contiguous slice [from, to] of the route order that contains the k stops nearest to `point`.
 * Every consecutive pair in the slice is an edge of the route, so a bot can insert inside it.
 */
export function nearWindow(ids: string[], pos: (id: string) => LatLon, point: LatLon, k: number): { from: number; to: number } {
  if (ids.length <= k) return { from: 0, to: ids.length - 1 };
  const nearest = ids
    .map((id, i) => ({ i, d: haversineKm(pos(id), point) }))
    .sort((x, y) => x.d - y.d)
    .slice(0, Math.max(1, k));
  let from = Math.min(...nearest.map((n) => n.i));
  let to = Math.max(...nearest.map((n) => n.i));
  // Always include at least one neighbour on each side so the slice has edges to insert into.
  from = Math.max(0, from - 1);
  to = Math.min(ids.length - 1, to + 1);
  return { from, to };
}

export function toCsv(ids: string[], pos: (id: string) => LatLon): string {
  const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
  return `id,lat,lon\n${ids.map((id) => `${id},${r5(pos(id)[0])},${r5(pos(id)[1])}`).join("\n")}\n`;
}
