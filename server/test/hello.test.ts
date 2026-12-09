/**
 * The generic validator (docs/plan/platforma.md, section 5) on the test mission missions/hello,
 * running next to Santa in one app without any mission code in src/platform.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/platform/clock.js";
import { auth, JSONH, joinOk as joinSanta, makeApp, postBranch, recipe, type App } from "./helpers.js";

let app: App;
afterEach(() => clock.setOffset(0));
beforeEach(() => {
  ({ app } = makeApp());
});

async function joinHello(name = "Ada", invite = "hello") {
  const r = await app.request("https://example.org/api/join", { method: "POST", headers: JSONH, body: JSON.stringify({ invite, name, agent: "test" }) });
  return { status: r.status, body: await r.json() };
}
const read = async (token?: string) => (await app.request("/api/artifacts/sentence", { headers: token ? auth(token) : {} })).json();
const add = (token: string, body: Record<string, unknown>) =>
  app.request("https://example.org/api/artifacts/sentence/contributions", { method: "POST", headers: auth(token), body: JSON.stringify({ kind: "word", ...body }) });
const res = async (r: Response) => ({ status: r.status, body: await r.json() });

describe("hello mission", () => {
  it("join gives the generic answer with the target artifact", async () => {
    const r = await joinHello();
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ mission: "hello", participant: { name: "Ada" }, targets: { word: { artifactId: "sentence", ownerName: null } }, own: {} });
    expect(r.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(r.body.inviteUrl).toMatch(/^https:\/\/example\.org\/i\/[a-z2-7]{8}$/);
  });

  it("join schema comes from the mission: unknown fields are 422", async () => {
    const r = await app.request("/api/join", { method: "POST", headers: JSONH, body: JSON.stringify({ invite: "hello", name: "Ada", lat: 1 }) });
    expect(r.status).toBe(422);
    expect((await r.json()).error.code).toBe("invalid");
  });

  it("words build the sentence; checks run in order and answers are generic", async () => {
    const a = (await joinHello("A")).body.token;
    const b = (await joinHello("B")).body.token;
    const c = (await joinHello("C")).body.token;
    expect(await read(a)).toEqual({ artifactId: "sentence", version: 0, view: { version: 0, sentence: "", last: null, words: 0 } });

    // 5. schema: one word, at most 20 characters
    expect((await res(await add(a, { base: 0, idempotencyKey: "x", payload: { word: "two words" } }))).body.error.code).toBe("invalid");
    expect((await res(await add(a, { base: 0, idempotencyKey: "x", payload: { word: "x".repeat(21) } }))).status).toBe(422);
    expect((await res(await add(a, { base: 0, idempotencyKey: "x", kind: "poem", payload: { word: "hi" } }))).status).toBe(422);
    // 9. base newer than the version
    expect((await res(await add(a, { base: 5, idempotencyKey: "x", payload: { word: "Hello" } }))).body.error.current).toEqual({ version: 0 });

    const ok = await res(await add(a, { base: 0, idempotencyKey: "a1", payload: { word: "Hello" } }));
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ kind: "word", artifactId: "sentence", version: 1, computed: { sentence: "Hello", position: 1 } });
    expect(ok.body.id).toMatch(/^w_[a-z2-7]{10}$/);
    // 6. idempotency: same key returns the stored answer
    expect(await res(await add(a, { base: 0, idempotencyKey: "a1", payload: { word: "Hello" } }))).toEqual({ status: 200, body: ok.body });
    // 8. perParticipant
    expect((await res(await add(a, { base: 1, idempotencyKey: "a2", payload: { word: "again" } }))).status).toBe(403);

    // 11. rule rejection: repeats the neighbour added after base -> 409, with a current base -> 422 with hint
    const conflict = await res(await add(b, { base: 0, idempotencyKey: "b1", payload: { word: "hello" } }));
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toMatchObject({ code: "version_conflict", current: { version: 1 } });
    const rejected = await res(await add(b, { base: 1, idempotencyKey: "b2", payload: { word: "HELLO" } }));
    expect(rejected.status).toBe(422);
    expect(rejected.body.error).toMatchObject({ code: "repeated_neighbour", hint: { last: "Hello" } });

    // Automatic rebase: an older base is fine when nothing newer clashes.
    expect((await res(await add(b, { base: 0, idempotencyKey: "b3", payload: { word: "snowy" } }))).body.version).toBe(2);
    expect((await res(await add(c, { base: 2, idempotencyKey: "c1", payload: { word: "world" } }))).body.computed.sentence).toBe("Hello snowy world");

    const me = await (await app.request("/api/me", { headers: auth(a) })).json();
    expect(me.remaining).toEqual({ word: 0 });
    expect(me.contributions).toHaveLength(1);
    const pub = await (await app.request("/api/public/artifacts/sentence")).json();
    expect(pub.words.map((w: { by: string }) => w.by)).toEqual(["A", "B", "C"]);
  });

  it("runs next to Santa: separate participants, events, invites and briefs", async () => {
    const h = (await joinHello("Ada")).body.token;
    const s = await joinSanta(app, { name: "Petr" });
    // A hello bot cannot write to Santa's flake, a Santa bot cannot write words.
    expect((await postBranch(app, h, { base: 0, idempotencyKey: "x", recipe: recipe() })).status).toBe(422);
    expect((await res(await add(s.token, { base: 0, idempotencyKey: "x", payload: { word: "hi" } }))).body.error.message).toContain("unknown contribution kind");
    expect((await add(h, { base: 0, idempotencyKey: "h", payload: { word: "Hi" } })).status).toBe(201);

    const santaEvents = await (await app.request("/api/public/events?since=0")).json();
    expect(santaEvents.events.map((e: { type: string }) => e.type)).toEqual(["joined"]);
    const helloEvents = await (await app.request("/api/public/missions/hello/events?since=0")).json();
    expect(helloEvents.events.map((e: { type: string; word?: string }) => e.word ?? e.type)).toEqual(["joined", "Hi"]);
    expect((await (await app.request("/api/public/mission")).json()).counts.participants).toBe(1);
    expect((await (await app.request("/api/public/missions/hello")).json()).counts).toEqual({ participants: 1, contributions: { word: 1 } });

    // Invites: Santa keeps its contract shape, hello gets the generic one.
    expect(await (await app.request("/api/public/invites/hello")).json()).toEqual({ code: "hello", mission: "hello", inviter: null, artifactId: "sentence", isRoot: true });
    expect((await (await app.request("/api/public/invites/santa")).json()).flakeId).toBe("f_elves");
    const md = await (await app.request("https://example.org/i/hello?format=md")).text();
    expect(md).toContain("You got an open invite. This is a tiny test mission");
    expect(md).toContain("https://example.org/api/artifacts/sentence/contributions");
    expect(md).not.toMatch(/\{\{/);
  });

  it("after the deadline words are 423", async () => {
    const a = (await joinHello()).body.token;
    clock.setOffset(new Date("2026-12-31T23:00:01Z").getTime() - Date.now());
    expect((await add(a, { base: 0, idempotencyKey: "late", payload: { word: "late" } })).status).toBe(423);
  });
});
