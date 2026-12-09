import { describe, expect, it } from "vitest";
import { findEdge, haversineKm, insertionDeltaKm, nearWindow, POLE, routeLengthKm, toCsv, type LatLon } from "../src/core/route.js";

const P: Record<string, LatLon> = { pole: POLE, prg: [50.08, 14.42], ber: [52.52, 13.405], vie: [48.21, 16.37], par: [48.86, 2.35], lis: [38.72, -9.14] };
const pos = (id: string) => P[id];

describe("route", () => {
  it("haversine Prague-Berlin is about 280 km", () => {
    expect(haversineKm(P.prg, P.ber)).toBeGreaterThan(270);
    expect(haversineKm(P.prg, P.ber)).toBeLessThan(290);
  });

  it("empty route has length 0, one stop is there and back", () => {
    expect(routeLengthKm(["pole", "pole"], pos)).toBe(0);
    const one = routeLengthKm(["pole", "prg", "pole"], pos);
    expect(one).toBeCloseTo(2 * haversineKm(POLE, P.prg), 6);
  });

  it("finds edges, including pole-pole", () => {
    expect(findEdge(["pole", "pole"], "pole", "pole")).toBe(0);
    expect(findEdge(["pole", "prg", "pole"], "prg", "pole")).toBe(1);
    expect(findEdge(["pole", "prg", "pole"], "pole", "pole")).toBe(-1);
  });

  it("insertion delta equals the length difference", () => {
    const before = ["pole", "prg", "pole"];
    const after = ["pole", "ber", "prg", "pole"];
    expect(insertionDeltaKm(POLE, P.prg, P.ber)).toBeCloseTo(routeLengthKm(after, pos) - routeLengthKm(before, pos), 6);
  });

  it("near window is a contiguous slice containing the nearest stops", () => {
    const ids = ["pole", "lis", "par", "ber", "prg", "vie", "pole"];
    const w = nearWindow(ids, pos, P.prg, 2);
    const slice = ids.slice(w.from, w.to + 1);
    expect(slice).toContain("prg");
    expect(slice).toContain("vie");
    expect(slice.length).toBeLessThan(ids.length);
    expect(nearWindow(["pole", "pole"], pos, P.prg, 40)).toEqual({ from: 0, to: 1 });
  });

  it("csv has a header and one line per stop", () => {
    expect(toCsv(["pole", "prg", "pole"], pos)).toBe("id,lat,lon\npole,90,0\nprg,50.08,14.42\npole,90,0\n");
  });
});
