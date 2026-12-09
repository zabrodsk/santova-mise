import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LandIndex } from "../src/core/land.js";

const land = LandIndex.fromFile(join(import.meta.dirname, "../data/ne_10m_land.geojson"));

describe("land check", () => {
  it("cities are on land", () => {
    for (const [lat, lon, name] of [
      [50.0812, 14.4277, "Praha"], [51.5072, -0.1276, "London"], [40.7128, -74.006, "New York"],
      [-33.8688, 151.2093, "Sydney"], [35.6762, 139.6503, "Tokyo"], [-23.5505, -46.6333, "São Paulo"],
      [64.1466, -21.9426, "Reykjavík"], [-1.2921, 36.8219, "Nairobi"], [-77.85, 166.67, "McMurdo"],
    ] as [number, number, string][]) {
      expect(land.isLand(lat, lon), name).toBe(true);
    }
  });

  // Note: ne_10m_land does not cut out lakes, so lakes count as land.
  it("seas are not land", () => {
    for (const [lat, lon, name] of [
      [50.5, -1.5, "English Channel"], [0, -30, "Atlantic"], [-40, -120, "Pacific"], [43, 5, "Mediterranean"],
      [89.9, 0, "North Pole"],
    ] as [number, number, string][]) {
      expect(land.isLand(lat, lon), name).toBe(false);
    }
  });

  it("is fast", () => {
    const t0 = performance.now();
    for (let i = 0; i < 1000; i++) land.isLand(-60 + Math.random() * 130, -180 + Math.random() * 360);
    const per = (performance.now() - t0) / 1000;
    expect(per).toBeLessThan(5);
  });
});
