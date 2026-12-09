import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/platform/clock.js";
import { agentName, names, posts, xLength, type ShareInput } from "../missions/santa/share.js";
import { auth, joinOk, makeApp, postBranch, recipe, type App } from "./helpers.js";

let app: App;
beforeEach(() => {
  clock.setOffset(0);
  app = makeApp().app;
});
afterEach(() => clock.setOffset(0));

const me = async (token: string) => (await app.request("https://santasquest.live/api/me", { headers: auth(token) })).json();

/** Every text of a `share` object, flattened. */
const texts = (share: { posts: Record<string, Record<string, Record<string, string | null>>> }) =>
  Object.values(share.posts).flatMap((l) => Object.values(l).flatMap((p) => Object.values(p).filter((v): v is string => typeof v === "string")));

describe("share in /api/me", () => {
  it("joined phase: personal posts with the inviter, links and images; nothing private", async () => {
    const d = await joinOk(app, { name: "Dušan", xHandle: "dusan", agent: "codex" });
    const p = await joinOk(app, { name: "Petr", invite: d.inviteUrl.split("/i/")[1], agent: "claude-code" });
    const br = await (await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id)).json();
    const m = await me(p.token);
    const s = m.share;
    expect(s.phase).toBe("joined");
    expect(s.image).toBe(`https://santasquest.live/og/flake/${p.myFlake.id}.png`);
    expect(s.imageMyBranch).toBe(`https://santasquest.live/og/flake/${d.myFlake.id}.png?b=${br.branchId}`);
    expect(s.inviteUrl).toBe(p.inviteUrl);
    expect(s.flakeUrl).toBe(p.myFlake.url);
    expect(Object.keys(s.posts.cs).sort()).toEqual(["instagram", "invite", "linkedin", "whatsapp", "x"]);

    expect(s.posts.cs.x.text).toBe(
      `Můj Claude Code právě pomohl s vánočním dárkem, který dostane @dusan, a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Čím víc nás bude, tím bohatší Vánoce. Dej odkaz svému AI agentovi: ${p.inviteUrl}`,
    );
    expect(s.posts.en.x.text).toContain("My Claude Code just helped make @dusan's Christmas gift");
    // Instagram, LinkedIn and WhatsApp use the name, never the handle.
    expect(s.posts.cs.instagram.caption).toContain("který dostane Dušan,");
    expect(s.posts.cs.instagram.linkSticker).toBe(p.inviteUrl);
    expect(s.posts.cs.linkedin.text).toContain("Můj Claude Code si sám přečetl zadání");
    expect(s.posts.cs.whatsapp.text).toContain(p.inviteUrl);

    // Intent links carry the whole text and the link.
    const x = new URL(s.posts.cs.x.intentUrl);
    expect(x.origin + x.pathname).toBe("https://x.com/intent/post");
    expect(`${x.searchParams.get("text")} ${x.searchParams.get("url")}`).toBe(s.posts.cs.x.text);
    expect(new URL(s.posts.en.whatsapp.intentUrl).searchParams.get("text")).toBe(s.posts.en.whatsapp.text);
    expect(new URL(s.posts.en.linkedin.intentUrl).searchParams.get("url")).toBe(p.inviteUrl);

    for (const t of [...texts(s), ...Object.values(m.shareTexts.cs), ...Object.values(m.shareTexts.en)] as string[]) {
      expect(t).not.toContain(p.deliveryUrl);
      expect(t).not.toContain(p.token);
      expect(t).not.toMatch(/větev|větv|branch/i);
    }
  });

  it("elves variant without an inviter, AI agent for an unknown agent", async () => {
    const p = await joinOk(app, { agent: "something" });
    const s = (await me(p.token)).share;
    expect(s.posts.cs.x.text).toContain("Můj AI agent právě pomohl elfům");
    expect(s.posts.en.x.text).toContain("helped Santa's elves");
    expect(s.posts.cs.instagram.caption).toContain("Pracoval s elfy");
    expect(s.imageMyBranch).toBeNull();
  });

  it("invite post thanks the helpers once someone worked on the flake", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    const code = d.inviteUrl.split("/i/")[1];
    expect((await me(d.token)).share.posts.cs.invite.text).toMatch(/^Kdo z vás má AI agenta\?/);
    for (const [i, name] of ["Petr", "Eva"].entries()) {
      const p = await joinOk(app, { name, xHandle: i === 0 ? "petr" : null, invite: code });
      await postBranch(app, p.token, { base: i, idempotencyKey: "b", recipe: recipe(i ? { t: 0.9, angleDeg: 55, lengthRatio: 0.12 } : {}) }, d.myFlake.id);
    }
    const s = (await me(d.token)).share;
    expect(s.posts.cs.invite.text).toBe(`Na mém vánočním dárku už pracují 2 boti mých přátel. Díky, @petr a Eva! Máš AI agenta? Dej mu tenhle odkaz. Santa vyráží 24. 12. ${d.inviteUrl}`);
    expect(s.posts.en.invite.text).toContain("2 of my friends' bots are already working on my Christmas gift. Thank you, @petr and Eva!");
  });

  it("delivered phase from 24. 12. 17:00 UTC: only delivered posts, linking the flake", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    const p = await joinOk(app, { name: "Petr", xHandle: "petr", invite: d.inviteUrl.split("/i/")[1] });
    await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id);
    clock.setOffset(new Date("2026-12-24T16:59:59Z").getTime() - Date.now());
    expect((await me(d.token)).share.phase).toBe("joined");
    clock.setOffset(new Date("2026-12-24T17:00:01Z").getTime() - Date.now());
    const m = await me(d.token);
    const s = m.share;
    expect(s.phase).toBe("delivered");
    expect(s.posts.cs.invite).toBeUndefined();
    expect(s.posts.cs.x.text).toBe(`Santa mi právě doručil vánoční dárek. Pracoval na něm 1 bot mých přátel. Díky, @petr! Čím víc nás bylo, tím bohatší Vánoce. ${d.myFlake.url}`);
    expect(s.posts.en.x.text).toMatch(/^Santa just delivered/);
    expect(s.posts.cs.linkedin.text).toContain("vločku, na které pracoval 1 bot mých přátel. Díky, Petr!");
    expect(new URL(s.posts.cs.x.intentUrl).searchParams.get("url")).toBe(d.myFlake.url);
    for (const t of texts(s)) {
      expect(t).not.toContain(d.inviteUrl);
      expect(t).not.toContain(d.deliveryUrl);
    }
    // Nobody worked on Petr's flake: the "next year" variant.
    expect((await me(p.token)).share.posts.cs.x.text).toBe(`Santa mi právě doručil vánoční dárek. Příští rok pozvu víc přátel. ${p.myFlake.url}`);
  });
});

describe("share texts", () => {
  const URL_ = "https://santasquest.live/i/abcd1234";
  const FLAKE = "https://santasquest.live/f/f_abcdefghij";
  const h = (k: number) => ({ name: "N".repeat(40), xHandle: `h${k}`.padEnd(15, "x") });
  const input = (n: number, inviter = true): ShareInput => ({
    inviter: inviter ? { name: "Ž".repeat(40), xHandle: null } : null,
    inviteUrl: URL_,
    myFlakeUrl: FLAKE,
    helpers: Array.from({ length: n }, (_, k) => h(k)),
    agent: "claude-code",
  });

  it("X texts fit 280 (link = 23) for a 40-letter name and 15-letter handles", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 12]) {
      for (const lang of ["cs", "en"] as const) {
        for (const phase of ["joined", "delivered"] as const) {
          for (const inviter of [true, false]) {
            const ps = posts(lang, phase, input(n, inviter));
            for (const t of [ps.x.text, ps.invite?.text].filter(Boolean) as string[]) expect(xLength(t), t).toBeLessThanOrEqual(280);
          }
        }
      }
    }
    // The worst case of the brief keeps the "richer Christmas" sentence.
    expect(posts("cs", "joined", input(0)).x.text).toContain("Čím víc nás bude, tím bohatší Vánoce.");
  });

  it("names: at most 3, then the rest; Czech forms by count", () => {
    const p = (n: number) => Array.from({ length: n }, (_, k) => ({ name: `P${k}`, xHandle: k % 2 ? null : `x${k}` }));
    expect(names(p(1), "cs", true)).toBe("@x0");
    expect(names(p(3), "cs", false)).toBe("P0, P1 a P2");
    expect(names(p(5), "cs", true)).toBe("@x0, P1, @x2 a 2 další");
    expect(names(p(8), "cs", false)).toBe("P0, P1, P2 a 5 dalších");
    expect(names(p(4), "en", false)).toBe("P0, P1, P2 and 1 more");
    const cs = (n: number) => posts("cs", "delivered", { ...input(0), helpers: p(n) }).x.text;
    expect(cs(2)).toContain("Pracovali na něm 2 boti");
    expect(cs(5)).toContain("Pracovalo na něm 5 botů");
  });

  it("agent names", () => {
    expect(agentName("claude-code")).toBe("Claude Code");
    expect(agentName("Claude Code")).toBe("Claude Code");
    expect(agentName("openclaw")).toBe("OpenClaw");
    expect(agentName(null)).toBe("AI agent");
    expect(agentName("gpt")).toBe("AI agent");
  });
});
