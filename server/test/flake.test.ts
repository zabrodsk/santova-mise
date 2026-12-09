import { describe, expect, it } from "vitest";
import { buildBranch, baseArm, Flake, LIMITS, publicSegs, rng, roleFor, symmetric, type Recipe, type Role, type Tip } from "../src/core/flake.js";

const rec = (r: Partial<Recipe>): Recipe => ({
  parentId: "arm", t: 0.45, side: 1, angleDeg: 55, lengthRatio: 0.3, density: 0.5, tip: "plate", seed: 7, ...r,
});
const axis = (r: Partial<Recipe> = {}) => rec({ t: 1, angleDeg: 0, density: 0, tip: "needle", seed: 0, ...r });
const reason = (res: ReturnType<Flake["check"]>) => (!res.ok && res.code === "collision" ? res.reason : !res.ok ? res.code : "ok");

describe("geometry (spec 2, 4)", () => {
  it("base arm is symmetric in 12 copies", () => {
    expect(symmetric(baseArm().segs)).toHaveLength(12 * baseArm().segs.length);
  });

  it("same recipe gives bit-identical segments", () => {
    const arm = baseArm();
    expect(buildBranch(arm, rec({ seed: 3 }))).toEqual(buildBranch(arm, rec({ seed: 3 })));
    expect(buildBranch(arm, rec({ seed: 3 }))).not.toEqual(buildBranch(arm, rec({ seed: 4 })));
  });

  it("public w is the final width min(3, 6 * stem length) * w", () => {
    const armSegs = publicSegs(baseArm());
    expect(armSegs[0]).toEqual([0.06, 0, 1, 0, 3, 0]);
    expect(armSegs[1][4]).toBe(1.5);
    const g = buildBranch(baseArm(), rec({ lengthRatio: 0.2 })); // stem 0.188
    const b = { id: "b", parentId: "arm", recipe: null, ...g, version: 1 };
    expect(publicSegs(b)[0][4]).toBeCloseTo(6 * 0.94 * 0.2, 3);
  });
});

describe("verifier (spec 6, 13)", () => {
  it("base flake: R(0) = 1.35, offer is not empty, arm has only side 1", () => {
    const f = new Flake();
    expect(f.radius()).toBe(1.35);
    expect(f.freeSpots().length).toBeGreaterThan(3);
    for (const s of f.freeSpots()) if (s.parentId === "arm") expect(s.side).toBe(1);
    const res = f.check(rec({ side: -1 }));
    expect(!res.ok && res.code === "invalid" && res.errors.map((e) => e.field)).toEqual(["side"]);
  });

  it("every offered spot validates", () => {
    const f = new Flake();
    for (const s of f.freeSpots()) {
      expect(f.check(rec({ ...s, lengthRatio: s.maxLengthRatio, density: 0, tip: "needle", seed: 0 })).ok, JSON.stringify(s)).toBe(true);
    }
  });

  it("ranges: angleDeg 10 with t 0.5 is invalid, with t 1 passes; seed range", () => {
    const f = new Flake();
    expect(reason(f.check(rec({ t: 0.5, angleDeg: 10 })))).toBe("invalid");
    expect(f.check(rec({ t: 1, angleDeg: 10, lengthRatio: 0.2, tip: "needle", density: 0 })).ok).toBe(true);
    expect(reason(f.check(rec({ seed: -1 })))).toBe("invalid");
    expect(reason(f.check(rec({ seed: 2 ** 32 })))).toBe("invalid");
    expect(reason(f.check(rec({ parentId: "b_nope" })))).toBe("unknown_parent");
  });

  it("axis extension on the base flake: 0.3 passes, 0.35 is outside", () => {
    const f = new Flake();
    expect(f.check(axis({ lengthRatio: 0.3 })).ok).toBe(true);
    expect(reason(f.check(axis({ lengthRatio: 0.35 })))).toBe("outside");
  });

  it("plate, fern and needle on the axis do not collide with themselves", () => {
    const f = new Flake();
    for (const tip of ["plate", "fern", "needle"] as Tip[]) expect(f.check(axis({ lengthRatio: 0.3, tip })).ok, tip).toBe(true);
    expect(f.check(axis({ lengthRatio: 0.3, tip: "plate", density: 1, seed: 9 })).ok).toBe(true);
  });

  it("collision is rejected with maxLengthRatio, and the shortened branch passes", () => {
    const f = new Flake();
    const first = rec({ t: 0.45, angleDeg: 75, lengthRatio: 0.3, tip: "needle", density: 0 });
    expect(f.check(first).ok).toBe(true);
    f.add("b_first", first);
    const second = rec({ t: 0.15, angleDeg: 35, lengthRatio: 0.6, tip: "needle", density: 0 });
    const res = f.check(second);
    expect(reason(res)).toBe("collision");
    expect(!res.ok && res.code === "collision" && res.with).toContain("b_first");
    const hint = f.hint(second, "collision");
    expect("maxLengthRatio" in hint && [0.12, 0.2, 0.3, 0.45]).toContain("maxLengthRatio" in hint ? hint.maxLengthRatio : -1);
    if ("maxLengthRatio" in hint) expect(f.check({ ...second, lengthRatio: hint.maxLengthRatio }).ok).toBe(true);
  });

  it("the same spot twice: the second is rejected", () => {
    const f = new Flake();
    const r = rec({ t: 0.6, angleDeg: 55, lengthRatio: 0.3 });
    f.add("b1", r);
    expect(reason(f.check(r))).toBe("collision");
  });

  it("crossing its own mirror copy is self, with an angle or nearby hint", () => {
    const f = new Flake();
    f.add("b1", rec({ t: 0.45, angleDeg: 55, lengthRatio: 0.3, tip: "needle", density: 0, seed: 0 }));
    const r = rec({ parentId: "b1", t: 0.5, side: 1, angleDeg: 75, lengthRatio: 0.6, tip: "needle", density: 0, seed: 0 });
    expect(reason(f.check(r))).toBe("self");
    const hint = f.hint(r, "self");
    expect("angleDeg" in hint || "nearbyFree" in hint).toBe(true);
    if ("angleDeg" in hint) expect(f.check({ ...r, angleDeg: hint.angleDeg }).ok).toBe(true);
  });

  it("radius grows with branches", () => {
    const f = new Flake();
    f.add("b_1", rec({}));
    expect(f.radius()).toBeCloseTo(1.35 * Math.sqrt(1 + 1 / 60));
    expect(f.version).toBe(1);
  });
});

describe("roles (spec 7)", () => {
  it("about a third of participants extend", () => {
    let ext = 0;
    for (let i = 0; i < 3000; i++) if (roleFor(`p_${Math.random().toString(36).slice(2, 12)}`) === "extend") ext++;
    expect(Math.abs(ext / 3000 - 1 / 3)).toBeLessThan(0.03);
  });

  it("extender gets the axis tip first, then extensions only", () => {
    const f = new Flake();
    const o = f.offer("extend");
    expect(o.role).toBe("extend");
    expect(o.spots[0]).toEqual({ parentId: "arm", t: 1, side: 1, angleDeg: 0, maxLengthRatio: 0.25, extension: true, axis: true });
    for (const s of o.spots) expect(s.t).toBe(1);
  });

  it("brancher is never offered an axis extension", () => {
    const f = new Flake();
    for (let i = 0; i < 20; i++) for (const s of f.offer("branch").spots) expect(f.isAxisExtension(s)).toBe(false);
  });

  it("brancher on the axis tip and extender with t 0.5 are wrong_role", () => {
    const f = new Flake();
    expect(reason(f.check(axis({ lengthRatio: 0.2 }), "branch"))).toBe("wrong_role");
    expect(reason(f.check(rec({ t: 0.5 }), "extend"))).toBe("wrong_role");
    expect(f.check(axis({ lengthRatio: 0.2 }), "extend").ok).toBe(true);
    // Side-branch extensions are fine for branchers.
    f.add("b1", rec({ t: 0.45, angleDeg: 55, lengthRatio: 0.3, tip: "needle", density: 0 }));
    expect(f.check(rec({ parentId: "b1", t: 1, side: 1, angleDeg: 15, lengthRatio: 0.12, tip: "needle", density: 0 }), "branch").ok).toBe(true);
  });

  it("extender with an exhausted axis is switched to branch", () => {
    const f = new Flake();
    f.add("b_axis", axis({ lengthRatio: 0.3 }));
    expect(f.axisTip().id).toBe("b_axis");
    const o = f.offer("extend");
    expect(o.switched).toBe(true);
    expect(o.role).toBe("branch");
    expect(o.spots.length).toBeGreaterThan(0);
  });
});

describe("growth", () => {
  it("200 writes with a third of extenders: no stall, axis grows, check is fast", () => {
    const f = new Flake();
    const rand = rng(42);
    const tips: Tip[] = ["needle", "plate", "fern"];
    const times: number[] = [];
    let accepted = 0;
    let attempts = 0;
    while (accepted < 200 && attempts < 2000) {
      attempts++;
      const role: Role = rand() < 1 / 3 ? "extend" : "branch";
      const offer = f.offer(role, rand);
      expect(offer.spots.length).toBeGreaterThan(0);
      const s = offer.role === "extend" && offer.spots[0].axis ? offer.spots[0] : offer.spots[Math.floor(rand() * offer.spots.length)];
      const tip = tips[Math.floor(rand() * 3)];
      const share = tip === "needle" ? 0.75 + rand() * 0.25 : 0.75 + rand() * 0.125;
      let r: Recipe = {
        parentId: s.parentId, t: s.t, side: s.side, angleDeg: s.angleDeg,
        lengthRatio: Math.max(LIMITS.lengthRatio[0], +(s.maxLengthRatio * share).toFixed(3)),
        density: +rand().toFixed(2), tip, seed: Math.floor(rand() * 1e6),
      };
      const t0 = performance.now();
      let res = f.check(r, offer.role);
      times.push(performance.now() - t0);
      if (!res.ok && res.code === "collision") {
        const hint = f.hint(r, res.reason, offer.role);
        if ("maxLengthRatio" in hint) r = { ...r, lengthRatio: hint.maxLengthRatio };
        else if ("angleDeg" in hint) r = { ...r, angleDeg: hint.angleDeg };
        res = f.check(r, offer.role);
      }
      if (res.ok) {
        f.add(`b_${accepted}`, r, res.geom);
        accepted++;
      }
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    const reach = Math.max(...f.branches.map((b) => Math.hypot(...b.stem[1])));
    console.log(`accepted ${accepted}/${attempts}, p95 check ${p95.toFixed(2)} ms, reach ${reach.toFixed(2)}, R ${f.radius().toFixed(2)}, axis tip x ${f.axisTip().stem[1][0].toFixed(2)}`);
    expect(accepted).toBe(200);
    expect(p95).toBeLessThan(5);
    expect(f.axisTip().stem[1][0]).toBeGreaterThan(1.8);
  }, 60_000);
});
