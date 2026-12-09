/**
 * Presentation demo: reset the demo instance and fill it with a few hundred simulated bots that go through
 * the real public bot API exactly like brief.md tells a real agent (join -> read flake -> design a branch ->
 * write it -> insert the stop). Every branch passes the real validator; nothing is written to the database
 * directly. Runbook: docs/demo-runbook.md.
 *
 *   npx tsx scripts/demo-seed.ts seed   [--bots 420] [--seed 1] [--concurrency 12]   reset + seed
 *   npx tsx scripts/demo-seed.ts depart                     clock 30 s before Santa's departure
 *   npx tsx scripts/demo-seed.ts arrive [--lead 40]         clock 40 s before Santa reaches the showcase gift
 *   npx tsx scripts/demo-seed.ts now                        clock back to real time
 *   npx tsx scripts/demo-seed.ts urls                       links of the last seed
 *
 * Base URL: --base or DEMO_BASE (default https://demo.santasquest.live). Only the demo host and localhost are
 * accepted, never production. Admin token: DEMO_ADMIN_TOKEN (never printed).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGENTS, CITIES, NICKS, type City, type Region } from "./demo-cities.js";

// ---------- arguments and safety ----------

const argv = process.argv.slice(2);
const cmd = argv[0] && !argv[0].startsWith("--") ? argv[0] : "help";
const opt = (name: string, dflt: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : dflt;
};

const BASE = opt("base", process.env.DEMO_BASE ?? "https://demo.santasquest.live").replace(/\/+$/, "");
const ALLOWED_HOSTS = new Set(["demo.santasquest.live", "localhost", "127.0.0.1", "[::1]"]);
const host = (() => {
  try {
    return new URL(BASE).hostname;
  } catch {
    return "";
  }
})();
if (!ALLOWED_HOSTS.has(host)) {
  console.error(`Refusing ${BASE}: only https://demo.santasquest.live or localhost. Production is never touched.`);
  process.exit(2);
}
const ADMIN = process.env.DEMO_ADMIN_TOKEN ?? "";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "../.demo", `last-seed-${host.replace(/[^a-z0-9.]/gi, "_")}.json`);

const SHOWCASE_NAME = "Dušan";
const SHOWCASE = { city: "Praha", lat: 50.0755, lon: 14.4378 };

// ---------- small helpers ----------

/** mulberry32: the same --seed gives the same people, places and order. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SEED = Number(opt("seed", "1"));
const rand = rng(SEED);
const pick = <T>(xs: T[], r = rand) => xs[Math.floor(r() * xs.length)];
function weighted<T>(items: [T, number][], r = rand): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let x = r() * total;
  for (const [v, w] of items) if ((x -= w) <= 0) return v;
  return items[items.length - 1][0];
}
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;

/** Move a point `m` metres in direction `deg` (0 = north). */
function offset(lat: number, lon: number, m: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  const dLat = (m * Math.cos(rad)) / 111_320;
  const dLon = (m * Math.sin(rad)) / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [lat + dLat, lon + dLon];
}

function haversineKm(a: [number, number], b: [number, number]): number {
  const R = 6371;
  const toR = Math.PI / 180;
  const dLat = (b[0] - a[0]) * toR;
  const dLon = (b[1] - a[1]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---------- HTTP ----------

const stats = { requests: 0, s409: 0, s422: 0, s429: 0, retriesJoin: 0, failedBranches: 0, failedStops: 0, ms: [] as number[] };

async function call(method: string, path: string, body?: unknown, token?: string, admin = false): Promise<{ status: number; body: any; headers: Headers }> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (admin) headers["X-Admin-Token"] = ADMIN;
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    let res: Response;
    try {
      res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(500 * (attempt + 1));
      continue;
    }
    stats.requests++;
    stats.ms.push(performance.now() - t0);
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text.slice(0, 200) };
    }
    if (res.status === 429) {
      stats.s429++;
      await sleep(1000 * Number(res.headers.get("retry-after") ?? 5));
      continue;
    }
    if (res.status >= 500 && attempt < 2) {
      await sleep(800);
      continue;
    }
    return { status: res.status, body: json, headers: res.headers };
  }
}

async function admin(path: string, body: unknown) {
  if (!ADMIN) throw new Error("Set DEMO_ADMIN_TOKEN (the demo service's ADMIN_TOKEN).");
  const r = await call("POST", `/api/admin/${path}`, body, undefined, true);
  if (r.status !== 200) throw new Error(`admin ${path}: ${r.status} ${JSON.stringify(r.body?.error ?? r.body)}`);
  return r.body;
}

async function requireDemo() {
  const r = await call("GET", "/api/public/mission");
  if (r.status !== 200 || r.body?.demo !== true) throw new Error(`${BASE} is not a demo instance (demo flag is not set). Stopping.`);
  return r.body;
}

// ---------- people ----------

interface Person {
  i: number;
  name: string;
  agent: string;
  city: City;
  /** "Address": a point in the city (people do not all live in the centre). */
  home: [number, number];
  /** Index of the inviter in the list, -1 = root invite (Elf Village). */
  parent: number;
}

interface Joined {
  token: string;
  inviteCode: string;
  stopId: string;
  flakeId: string;
  myFlakeUrl: string;
  inviteUrl: string;
  deliveryUrl: string;
  lat: number;
  lon: number;
}

/** Cities weighted by population^0.75 (mid-size places still show up), CZ/SK ×6 for the local audience. */
const CITY_WEIGHTS: [City, number][] = CITIES.map((c) => [c, Math.pow(c[3], 0.75) * (c[4] === "cz" ? 6 : 1)]);

function homeIn(city: City, r = rand): [number, number] {
  // Spread grows with the city: ~1.5 km in a town, ~12 km in a megacity (gaussian-ish, by distance).
  const spreadKm = Math.min(14, 1.2 + 2.2 * Math.sqrt(city[3]));
  const d = spreadKm * 1000 * Math.sqrt(-2 * Math.log(1 - r() * 0.95)) * 0.5;
  return offset(city[1], city[2], d, r() * 360);
}

function nickname(region: Region, used: Map<string, number>, r = rand): string {
  const base = pick(NICKS[region], r);
  // A second "Kuba" gets an initial, like people do in group chats. Every name stays unique.
  let name = base;
  for (let k = 0; used.has(name); k++) name = `${base} ${String.fromCharCode(65 + Math.floor(r() * 26))}.${k > 30 ? k : ""}`;
  used.set(name, 1);
  return name;
}

/**
 * Invite tree: the showcase person (index 0, root invite), most bots on the showcase gift, about 9 % of them
 * invite their own friends (1-12 each, a few go one level deeper), and ~7 % come through the open invite.
 */
function buildPeople(total: number): Person[] {
  const used = new Map<string, number>();
  const people: Person[] = [];
  const add = (parent: number, city?: City): number => {
    const c = city ?? weighted(CITY_WEIGHTS);
    const name = people.length === 0 ? SHOWCASE_NAME : nickname(c[4], used);
    const home: [number, number] = people.length === 0 ? [SHOWCASE.lat, SHOWCASE.lon] : homeIn(c);
    people.push({ i: people.length, name, agent: weighted(AGENTS), city: c, home, parent });
    return people.length - 1;
  };
  add(-1, CITIES.find((c) => c[0] === SHOWCASE.city));
  const rootCount = Math.round(total * 0.07);
  const subCount = Math.round(total * 0.2);
  const directCount = total - 1 - rootCount - subCount;
  for (let k = 0; k < directCount; k++) add(0);
  const direct = people.slice(1).map((p) => p.i);
  // Friends of friends: a few inviters with gifts of various sizes (milestones 1/3/5/10/25 show up).
  const inviters = direct.filter(() => rand() < 0.09);
  let left = subCount;
  while (left > 0) {
    const inviter = pick(inviters.length ? inviters : direct);
    const friends = Math.min(left, 1 + Math.floor(Math.pow(rand(), 2) * 12));
    // A friend often lives nearby: same city half of the time.
    for (let k = 0; k < friends; k++) add(inviter, rand() < 0.5 ? people[inviter].city : undefined);
    left -= friends;
    // Now and then a friend of a friend invites one more level.
    if (rand() < 0.25 && left > 0) {
      const deeper = people.length - 1;
      const n = Math.min(left, 1 + Math.floor(rand() * 4));
      for (let k = 0; k < n; k++) add(deeper);
      left -= n;
    }
  }
  for (let k = 0; k < rootCount; k++) add(-1);
  return people;
}

/** Order of joining: parents always before their friends, otherwise mixed like real sign-ups. */
function joinOrder(people: Person[]): Person[] {
  const keyed = people.map((p) => ({ p, key: p.i === 0 ? -1 : rand() }));
  // A friend joins some time after the inviter: push their key after the parent's.
  const keyOf = new Map<number, number>();
  for (const k of keyed) {
    const parentKey = k.p.parent >= 0 ? (keyOf.get(k.p.parent) ?? 0) : -1;
    k.key = Math.max(k.key, parentKey + 0.01 + rand() * 0.2);
    keyOf.set(k.p.i, k.key);
  }
  return keyed.sort((a, b) => a.key - b.key).map((k) => k.p);
}

// ---------- one bot, following brief.md ----------

async function joinBot(p: Person, invite: string, r: () => number): Promise<Joined> {
  // Step 1: shift the address by up to 100 m in a random direction; a new offset (or new address) if in the sea.
  for (let attempt = 0; attempt < 16; attempt++) {
    // Same address first; then another address in the city; last, near the centre (always on land).
    const home: [number, number] = attempt < 6 ? p.home : attempt < 12 ? homeIn(p.city, r) : offset(p.city[1], p.city[2], 300 + r() * 700, r() * 360);
    const [lat, lon] = offset(home[0], home[1], r() * 100, r() * 360).map(r5) as [number, number];
    const res = await call("POST", "/api/join", { invite, lat, lon, name: p.name, agent: p.agent });
    if (res.status === 201) {
      const b = res.body;
      return {
        token: b.token, inviteCode: b.inviteUrl.split("/i/")[1], stopId: b.stopId, flakeId: b.target.flakeId,
        myFlakeUrl: b.myFlake.url, inviteUrl: b.inviteUrl, deliveryUrl: b.deliveryUrl, lat, lon,
      };
    }
    if (res.status === 422 && res.body?.error?.code === "not_on_land") {
      stats.retriesJoin++;
      continue;
    }
    throw new Error(`join ${p.name}: ${res.status} ${JSON.stringify(res.body?.error)}`);
  }
  throw new Error(`join ${p.name}: no point on land near ${p.city[0]}`);
}

const TIPS: [string, number][] = [["needle", 4], ["plate", 3], ["fern", 3]];
type Spot = { parentId: string; t: number; side: 1 | -1; angleDeg: number; maxLengthRatio: number; extension?: boolean; axis?: boolean };

function design(spot: Spot, r: () => number) {
  const tip = weighted(TIPS, r);
  const share = tip === "needle" ? 0.75 + 0.25 * r() : 0.75 + 0.125 * r();
  return {
    parentId: spot.parentId, t: spot.t, side: spot.side, angleDeg: spot.angleDeg,
    lengthRatio: Math.max(0.12, Math.round(spot.maxLengthRatio * share * 1000) / 1000),
    density: Math.round(r() * 100) / 100, tip, seed: Math.floor(r() * 2 ** 32),
  };
}

function choose(role: string, spots: Spot[], reserved: { parentId: string; t: number; side: number }[], r: () => number): Spot | null {
  if (!spots.length) return null;
  if (role === "extend" && spots[0].axis) return spots[0];
  const taken = (s: Spot) => reserved.some((x) => x.parentId === s.parentId && x.t === s.t && x.side === s.side);
  const free = spots.filter((s) => !taken(s));
  return pick(free.length ? free : spots, r);
}

async function branchBot(j: Joined, tag: string, r: () => number): Promise<boolean> {
  let attempts = 0;
  for (let loop = 0; loop < 30 && attempts < 6; loop++) {
    // Step 3: read the flake.
    const read = await call("GET", `/api/flakes/${j.flakeId}?sample=15`, undefined, j.token);
    if (read.status !== 200) throw new Error(`read ${j.flakeId}: ${read.status}`);
    let role: string = read.body.role;
    let spot = choose(role, read.body.freeSpots, read.body.reserved, r);
    if (!spot) {
      attempts++;
      await sleep(300);
      continue;
    }
    // Step 4: design. Step 5: write, following hints after a 422.
    let recipe = design(spot, r);
    const key = `${tag}-b${loop}`;
    for (let k = 0; k < 6; k++) {
      const res = await call("POST", `/api/flakes/${j.flakeId}/branches`, { base: read.body.version, idempotencyKey: key + "-" + k, recipe }, j.token);
      if (res.status === 201 || res.status === 200) return true;
      const e = res.body?.error ?? {};
      if (res.status === 403) return true; // already has the one branch
      if (res.status === 409) {
        stats.s409++;
        break; // read again, does not count
      }
      stats.s422++;
      attempts++;
      if (attempts >= 6) break;
      const h = e.hint ?? {};
      if (e.code === "wrong_role" && h.freeSpots?.length) {
        role = h.role;
        spot = choose(role, h.freeSpots, [], r)!;
        recipe = design(spot, r);
      } else if (e.code === "collision" && typeof h.maxLengthRatio === "number") recipe = { ...recipe, lengthRatio: h.maxLengthRatio };
      else if (e.code === "collision" && typeof h.angleDeg === "number") recipe = { ...recipe, angleDeg: h.angleDeg };
      else if (e.code === "collision" && h.nearbyFree?.length) recipe = design(pick(h.nearbyFree as Spot[], r), r);
      else break; // invalid or no hint: read again
    }
  }
  return false;
}

async function stopBot(j: Joined, tag: string): Promise<boolean> {
  for (let attempt = 0; attempt < 8; attempt++) {
    // Step 6: the stretch of the route near me, the cheapest pair of consecutive stops.
    const read = await call("GET", `/api/route?near=${j.lat},${j.lon}&k=40`, undefined, j.token);
    if (read.status !== 200) throw new Error(`route: ${read.status}`);
    const rows = (read.body.csv as string).trim().split("\n").slice(1).map((l) => l.split(",")).map(([id, la, lo]) => ({ id, p: [Number(la), Number(lo)] as [number, number] }));
    const me: [number, number] = [j.lat, j.lon];
    let best = { after: rows[0].id, before: rows[1]?.id ?? rows[0].id, d: Infinity };
    for (let i = 0; i + 1 < rows.length; i++) {
      const d = haversineKm(rows[i].p, me) + haversineKm(me, rows[i + 1].p) - haversineKm(rows[i].p, rows[i + 1].p);
      if (d < best.d) best = { after: rows[i].id, before: rows[i + 1].id, d };
    }
    const res = await call("POST", "/api/route/edits", { base: read.body.version, idempotencyKey: `${tag}-s${attempt}`, op: "insert", after: best.after, before: best.before, stop: j.stopId }, j.token);
    if (res.status === 201 || res.status === 200) return true;
    if (res.status === 409) stats.s409++;
    else {
      stats.s422++;
      if (/already/i.test(res.body?.error?.message ?? "")) return true;
    }
  }
  return false;
}

// ---------- commands ----------

async function seed() {
  const total = Number(opt("bots", "420"));
  const concurrency = Number(opt("concurrency", "12"));
  if (!(total >= 10 && total <= 2000)) throw new Error("--bots must be 10-2000");
  await requireDemo();
  const t0 = performance.now();
  const reset = await admin("reset", { confirm: "reset-demo" });
  console.log(`reset ${BASE} (server time ${reset.now})`);

  const people = buildPeople(total);
  const order = joinOrder(people);
  const joined = new Map<number, Promise<Joined>>();
  const resolvers = new Map<number, (j: Joined) => void>();
  for (const p of people) joined.set(p.i, new Promise((res) => resolvers.set(p.i, res)));
  const done: { p: Person; j: Joined; branch: boolean; stop: boolean }[] = [];
  let next = 0;
  let finished = 0;

  const worker = async (w: number) => {
    for (;;) {
      const idx = next++;
      if (idx >= order.length) return;
      const p = order[idx];
      const r = rng(SEED * 100_003 + p.i);
      const invite = p.parent < 0 ? "santa" : (await joined.get(p.parent)!).inviteCode;
      // Think time of a real agent before it joins: a few hundred ms.
      await sleep(50 + r() * 250);
      const j = await joinBot(p, invite, r);
      resolvers.get(p.i)!(j);
      const tag = `demo${SEED}-${p.i}`;
      const branch = await branchBot(j, tag, r);
      const stop = await stopBot(j, tag);
      if (!branch) stats.failedBranches++;
      if (!stop) stats.failedStops++;
      done.push({ p, j, branch, stop });
      if (++finished % 25 === 0 || finished === order.length) {
        console.log(`${finished}/${order.length} bots, ${((performance.now() - t0) / 1000).toFixed(0)} s (worker ${w})`);
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, (_, w) => worker(w)));

  const secs = (performance.now() - t0) / 1000;
  const byP = new Map(done.map((d) => [d.p.i, d]));
  const show = byP.get(0)!;
  const children = (i: number) => done.filter((d) => d.p.parent === i);
  const friends = done
    .filter((d) => d.p.parent >= 0 && children(d.p.i).length > 0)
    .map((d) => ({ name: d.p.name, city: d.p.city[0], friends: children(d.p.i).length, giftUrl: d.j.myFlakeUrl, deliveryUrl: d.j.deliveryUrl }))
    .sort((a, b) => b.friends - a.friends);
  const mission = (await call("GET", "/api/public/mission")).body;
  const showFlake = (await call("GET", `/api/public/flakes/${show.j.myFlakeUrl.split("/f/")[1].split("?")[0]}`)).body;
  stats.ms.sort((a, b) => a - b);
  const summary = {
    base: BASE,
    seededAt: new Date().toISOString(),
    seed: SEED,
    bots: done.length,
    seconds: Math.round(secs),
    counts: mission.counts,
    routeKm: mission.route.lengthKm,
    showcase: {
      name: SHOWCASE_NAME,
      contributions: showFlake.branches.length - 1,
      giftUrl: show.j.myFlakeUrl,
      revealUrl: `${show.j.myFlakeUrl.split("?")[0]}?reveal=1`,
      inviteUrl: show.j.inviteUrl,
      deliveryUrl: show.j.deliveryUrl,
    },
    friends: friends.slice(0, 12),
    elvesBranches: (await call("GET", "/api/public/flakes/f_elves")).body.branches.length - 1,
    stats: {
      requests: stats.requests,
      versionConflicts409: stats.s409,
      rejected422: stats.s422,
      rateLimited429: stats.s429,
      joinNotOnLandRetries: stats.retriesJoin,
      failedBranches: stats.failedBranches,
      failedStops: stats.failedStops,
      p50ms: Math.round(stats.ms[Math.floor(stats.ms.length * 0.5)]),
      p95ms: Math.round(stats.ms[Math.floor(stats.ms.length * 0.95)]),
    },
  };
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  console.log(`saved ${OUT}`);
}

function last(): any {
  try {
    return JSON.parse(readFileSync(OUT, "utf8"));
  } catch {
    throw new Error(`No seed for ${BASE} yet (${OUT}). Run: npx tsx scripts/demo-seed.ts seed`);
  }
}

async function jump(to: Date, label: string) {
  await requireDemo();
  const r = await admin("clock", { jumpTo: to.toISOString() });
  console.log(`${label}: server time now ${r.now}`);
}

async function main() {
  switch (cmd) {
    case "seed":
      return seed();
    case "depart": {
      const m = await requireDemo();
      return jump(new Date(Date.parse(m.departureAt) - 30_000), "30 s before departure");
    }
    case "arrive": {
      const key = last().showcase.deliveryUrl.split("/d/")[1];
      const d = (await call("GET", `/api/public/delivery/${key}`)).body;
      // Open pages re-read the server clock every 10 s, so the lead leaves time for that.
      const lead = Number(opt("lead", "40"));
      return jump(new Date(Date.parse(d.arrivalAt) - lead * 1000), `${lead} s before Santa reaches ${SHOWCASE_NAME} (${d.arrivalAt})`);
    }
    case "now":
      await requireDemo();
      console.log(`clock reset: ${(await admin("clock", { offsetMs: 0 })).now}`);
      return;
    case "urls":
      console.log(JSON.stringify(last(), null, 2));
      return;
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
  }
}

main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
