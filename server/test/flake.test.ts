import { describe, expect, it } from "vitest";
import { Flake, type Recipe, type Tip, LIMITS, rng, symmetric, baseArm } from "../src/core/flake.js";

const rec = (r: Partial<Recipe>): Recipe => ({
  parentId: "arm", t: 0.45, side: 1, angleDeg: 55, lengthRatio: 0.3, density: 0.5, tip: "plate", seed: 7, ...r,
});

describe("geometry", () => {
  it("base arm is symmetric in 12 copies", () => {
    expect(symmetric(baseArm().segs)).toHaveLength(12 * baseArm().segs.length);
  });

  it("is deterministic in the seed", () => {
    const f = new Flake();
    const a = f.check(rec({ seed: 3 }));
    const b = f.check(rec({ seed: 3 }));
    expect(a).toEqual(b);
  });
});

describe("Flake.check", () => {
  it("base flake has free spots, all of which validate", () => {
    const f = new Flake();
    const spots = f.freeSpots();
    expect(spots.length).toBeGreaterThan(3);
    for (const s of spots) {
      const r = rec({ parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg, lengthRatio: s.maxLengthRatio, density: 0, tip: "needle", seed: 0 });
      expect(f.check(r).ok, JSON.stringify(s)).toBe(true);
    }
  });

  it("accepts a reasonable branch on the arm", () => {
    const f = new Flake();
    expect(f.check(rec({})).ok).toBe(true);
  });

  it("rejects out-of-range params as invalid", () => {
    const f = new Flake();
    const res = f.check(rec({ t: 0.05, angleDeg: 10 }));
    expect(res.ok).toBe(false);
    if (!res.ok && res.code === "invalid") expect(res.errors.map((e) => e.field)).toContain("t");
    else throw new Error("expected invalid");
  });

  it("small angle only for tip extensions", () => {
    const f = new Flake();
    const res = f.check(rec({ t: 0.5, angleDeg: 10 }));
    expect(!res.ok && res.code).toBe("invalid");
    expect(f.check(rec({ t: 1, angleDeg: 0, lengthRatio: 0.3, tip: "needle" })).ok).toBe(true);
  });

  it("rejects unknown parent", () => {
    expect(new Flake().check(rec({ parentId: "b_nope" }))).toEqual({ ok: false, code: "unknown_parent" });
  });

  it("collision is rejected with a hint, and the shortened branch passes", () => {
    const f = new Flake();
    const first = rec({ t: 0.45, angleDeg: 75, lengthRatio: 0.3, tip: "needle", density: 0 });
    expect(f.check(first).ok).toBe(true);
    f.add("b_first", first);
    // Second branch from lower on the arm, flatter and long: crosses the first branch.
    const second = rec({ t: 0.15, angleDeg: 35, lengthRatio: 0.6, tip: "needle", density: 0 });
    const res = f.check(second);
    expect(res.ok).toBe(false);
    expect(!res.ok && res.code).toBe("collision");
    const hint = f.hint(second);
    expect("maxLengthRatio" in hint).toBe(true);
    if ("maxLengthRatio" in hint) {
      expect(hint.maxLengthRatio).toBeLessThan(0.6);
      expect(f.check({ ...second, lengthRatio: hint.maxLengthRatio }).ok).toBe(true);
    }
  });

  it("collision reports the colliding branch", () => {
    const f = new Flake();
    const a = rec({ t: 0.45, angleDeg: 75, lengthRatio: 0.3, tip: "needle", density: 0 });
    f.add("b_a", a);
    const res = f.check(rec({ t: 0.15, angleDeg: 35, lengthRatio: 0.6, tip: "needle", density: 0 }));
    expect(!res.ok && res.code === "collision" && res.with).toContain("b_a");
  });

  it("too long for the radius is rejected with a maxLengthRatio hint", () => {
    const f = new Flake();
    const r = rec({ t: 1, angleDeg: 0, lengthRatio: 0.6, tip: "needle", density: 0 });
    const res = f.check(r);
    expect(!res.ok && res.code).toBe("outside");
    const hint = f.hint(r);
    expect("maxLengthRatio" in hint && f.check({ ...r, lengthRatio: hint.maxLengthRatio }).ok).toBe(true);
  });

  it("radius grows with branches", () => {
    const f = new Flake();
    expect(f.radius()).toBeCloseTo(1.35);
    f.add("b_1", rec({}));
    expect(f.radius()).toBeCloseTo(1.35 * Math.sqrt(1 + 1 / 60));
    expect(f.version).toBe(1);
  });

  it("200 random valid writes in a row do not crash and check is fast", () => {
    const f = new Flake();
    const rand = rng(42);
    const tips: Tip[] = ["needle", "plate", "fern"];
    const times: number[] = [];
    let accepted = 0;
    let attempts = 0;
    while (accepted < 200 && attempts < 3000) {
      attempts++;
      const spots = f.sampleSpots(15, rand);
      expect(spots.length).toBeGreaterThan(0);
      const s = spots[Math.floor(rand() * spots.length)];
      const lo = LIMITS.lengthRatio[0];
      let r: Recipe = {
        parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg,
        lengthRatio: +(lo + rand() * (s.maxLengthRatio - lo)).toFixed(3),
        density: +rand().toFixed(2), tip: tips[Math.floor(rand() * 3)], seed: Math.floor(rand() * 1e6),
      };
      const t0 = performance.now();
      let res = f.check(r);
      times.push(performance.now() - t0);
      if (!res.ok) {
        const hint = f.hint(r);
        if ("maxLengthRatio" in hint) {
          r = { ...r, lengthRatio: hint.maxLengthRatio };
          res = f.check(r);
        }
      }
      if (res.ok) {
        f.add(`b_${accepted}`, r, res.geom);
        accepted++;
      }
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    console.log(`accepted ${accepted}/${attempts}, median check ${median.toFixed(3)} ms, radius ${f.radius().toFixed(2)}`);
    expect(accepted).toBe(200);
    expect(median).toBeLessThan(10);
  }, 60_000);
});
