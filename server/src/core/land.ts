/**
 * Land check against Natural Earth 1:10m land polygons (offline).
 * Planar point-in-polygon in lon/lat with even-odd rule (holes included).
 * Index: polygon bounding boxes, and per ring the edges bucketed by 1° latitude bands,
 * so a ray cast only looks at edges that span the point's latitude.
 */
import { readFileSync } from "node:fs";

interface Ring {
  xs: Float64Array;
  ys: Float64Array;
  /** band (floor(lat)) -> edge start indices */
  bands: Map<number, number[]>;
}

interface Poly {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  rings: Ring[];
}

type Position = number[];
interface Geometry {
  type: string;
  coordinates: Position[][] | Position[][][];
}

function buildRing(coords: Position[]): Ring {
  const n = coords.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = coords[i][0];
    ys[i] = coords[i][1];
  }
  const bands = new Map<number, number[]>();
  for (let i = 0; i < n - 1; i++) {
    const lo = Math.floor(Math.min(ys[i], ys[i + 1]));
    const hi = Math.floor(Math.max(ys[i], ys[i + 1]));
    for (let b = lo; b <= hi; b++) {
      let list = bands.get(b);
      if (!list) bands.set(b, (list = []));
      list.push(i);
    }
  }
  return { xs, ys, bands };
}

function ringContains(r: Ring, x: number, y: number): boolean {
  const edges = r.bands.get(Math.floor(y));
  if (!edges) return false;
  let inside = false;
  for (const i of edges) {
    const x1 = r.xs[i];
    const y1 = r.ys[i];
    const x2 = r.xs[i + 1];
    const y2 = r.ys[i + 1];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

export class LandIndex {
  private readonly polys: Poly[] = [];

  constructor(geojson: { features: { geometry: Geometry }[] }) {
    for (const f of geojson.features) {
      const g = f.geometry;
      const polygons = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as Position[][][];
      for (const p of polygons) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const [x, y] of p[0]) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
        this.polys.push({ minX, maxX, minY, maxY, rings: p.map(buildRing) });
      }
    }
  }

  static fromFile(path: string): LandIndex {
    return new LandIndex(JSON.parse(readFileSync(path, "utf8")));
  }

  isLand(lat: number, lon: number): boolean {
    for (const p of this.polys) {
      if (lon < p.minX || lon > p.maxX || lat < p.minY || lat > p.maxY) continue;
      // Even-odd over outer ring and holes.
      let inside = false;
      for (const r of p.rings) if (ringContains(r, lon, lat)) inside = !inside;
      if (inside) return true;
    }
    return false;
  }
}
