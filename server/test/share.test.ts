import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clock } from "../src/platform/clock.js";
import { agentName, joinedPost, posts, shareTexts, xLength, type ShareInput } from "../missions/santa/share.js";
import { auth, joinOk, makeApp, postBranch, recipe, type App } from "./helpers.js";

let app: App;
beforeEach(() => {
  clock.setOffset(0);
  app = makeApp().app;
});
afterEach(() => clock.setOffset(0));

const plain = (j: { myFlake: { id: string } }) => `https://santasquest.live/f/${j.myFlake.id}`;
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
    // Public posts use the plain URL; the owner's own link carries their invite code.
    expect(p.myFlake.url).toBe(`https://santasquest.live/f/${p.myFlake.id}?invite=${p.inviteUrl.split("/i/")[1]}`);
    expect(s.flakeUrl).toBe(`https://santasquest.live/f/${p.myFlake.id}`);
    expect(m.myFlake.url).toBe(p.myFlake.url);
    expect(Object.keys(s.posts.cs).sort()).toEqual(["instagram", "invite", "linkedin", "whatsapp", "x"]);

    const csPost = `Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅
Chceš, aby přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám:
${p.inviteUrl}
Santa vyráží 24. 12. v 18:00.`;
    expect(s.posts.cs.x.text).toBe(csPost);
    expect(s.posts.cs.linkedin.text).toBe(csPost);
    expect(s.posts.cs.whatsapp.text).toBe(csPost);
    expect(m.shareTexts.cs.xAfterJoin).toBe(csPost);
    expect(m.shareTexts.cs.friendMessage).toBe(csPost);
    expect(s.posts.en.x.text).toBe(`I sent my AI agent to help Santa. It joined the elves making gifts and planned Santa's stop at my place. 🎅
Want him to visit you too? Give this link to your AI agent, it handles the rest:
${p.inviteUrl}
Santa leaves on Dec 24 at 6 pm.`);
    // Instagram: no link in the caption, the link goes on the story sticker.
    expect(s.posts.cs.instagram.caption).toBe(csPost.replace(`${p.inviteUrl}\n`, ""));
    expect(s.posts.cs.instagram.linkSticker).toBe(p.inviteUrl);

    // Intent links carry the whole text and the link (a link inside the text stays in it).
    const x = new URL(s.posts.cs.x.intentUrl);
    expect(x.origin + x.pathname).toBe("https://x.com/intent/post");
    expect(x.searchParams.get("text")).toBe(s.posts.cs.x.text);
    expect(new URL(s.posts.en.whatsapp.intentUrl).searchParams.get("text")).toBe(s.posts.en.whatsapp.text);
    expect(new URL(s.posts.en.linkedin.intentUrl).searchParams.get("url")).toBe(p.inviteUrl);

    for (const t of [...texts(s), ...Object.values(m.shareTexts.cs), ...Object.values(m.shareTexts.en)] as string[]) {
      expect(t).not.toContain(p.deliveryUrl);
      expect(t).not.toContain(p.token);
      expect(t).not.toMatch(/větev|větv|branch/i);
      // Never the inviter's name, never "make a gift for me".
      expect(t).not.toMatch(/dušan|@dusan/i);
      expect(t).not.toMatch(/pro mě|for me/i);
    }
  });

  it("the joined post is the same with or without an inviter", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    const a = (await me((await joinOk(app, { invite: d.inviteUrl.split("/i/")[1] })).token)).share;
    const e = (await me((await joinOk(app)).token)).share;
    expect(a.posts.cs.x.text.replace(a.inviteUrl, "")).toBe(e.posts.cs.x.text.replace(e.inviteUrl, ""));
    expect(e.imageMyBranch).toBeNull();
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
    expect(s.posts.cs.invite.text).toBe(`Na mém vánočním dárku už pracují 2 boti mých přátel. Máš AI agenta? Dej mu tenhle odkaz. Santa vyráží 24. 12. ${d.inviteUrl}`);
    expect(s.posts.en.invite.text).toBe(`2 of my friends' bots are already working on my Christmas gift. Got an AI agent? Give it this link. Santa sets off on 24 December. ${d.inviteUrl}`);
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
    expect(s.posts.cs.x.text).toBe(`Santa mi právě doručil vánoční dárek. Pracoval na něm 1 bot mých přátel. Díky za pomoc! Čím víc nás bylo, tím bohatší Vánoce. ${plain(d)}`);
    expect(s.posts.en.x.text).toMatch(/^Santa just delivered/);
    expect(s.posts.cs.linkedin.text).toContain("vločku, na které pracoval 1 bot mých přátel. Díky za pomoc!");
    expect(new URL(s.posts.cs.x.intentUrl).searchParams.get("url")).toBe(plain(d));
    for (const t of texts(s)) {
      expect(t).not.toContain(d.inviteUrl);
      expect(t).not.toContain(d.deliveryUrl);
    }
    // Nobody worked on Petr's flake: the "next year" variant.
    expect((await me(p.token)).share.posts.cs.x.text).toBe(`Santa mi právě doručil vánoční dárek. Příští rok pozvu víc přátel. ${plain(p)}`);
  });
});

describe("the gift is a surprise until 24 December", () => {
  const SNOW = /snowflake|vločk/i;

  it("human-facing parts of the brief never say snowflake", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    for (const code of ["santa", d.inviteUrl.split("/i/")[1]]) {
      const md = await (await app.request(`https://santasquest.live/i/${code}?format=md`)).text();
      // What the bot says to its human: section 1 (the first paragraph), the quoted templates, the fallback posts.
      const section1 = md.split("## 1. What this is")[1].split("\n\n")[1];
      const quotes = md.split("\n").filter((l) => l.startsWith("> "));
      const fallback = [...md.matchAll(/```text\n([\s\S]*?)```/g)].map((m) => m[1]);
      expect(quotes.length).toBeGreaterThanOrEqual(3);
      expect(fallback).toHaveLength(2);
      for (const t of [section1, ...quotes, ...fallback]) expect(t, t).not.toMatch(SNOW);
      expect(md).toContain("**The gift is a surprise.**");
    }
    const md = await (await app.request(`https://santasquest.live/i/${d.inviteUrl.split("/i/")[1]}?format=md`)).text();
    expect(md).not.toContain("Dušan");
    expect(md).toContain("I'd help make your friend's Christmas gift");
    expect(md).toContain("Done! I helped make your friend's Christmas gift. See your part of the gift:");
    expect(md).toContain("You now have your own gift:");
    expect(md).toContain("peek inside with a magnifying glass on the page");
  });

  it("/api/me tells the bot how the gift grows (milestones 1, 3, 5, 10, 25)", async () => {
    const d = await joinOk(app, { name: "Dušan" });
    expect((await me(d.token)).gift).toEqual({ contributors: 0, milestones: [1, 3, 5, 10, 25], nextMilestone: 1, toNext: 1 });
    const p = await joinOk(app, { invite: d.inviteUrl.split("/i/")[1] });
    await postBranch(app, p.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id);
    expect((await me(d.token)).gift).toMatchObject({ contributors: 1, nextMilestone: 3, toNext: 2 });
    const { giftSize } = await import("../missions/santa/present.js");
    expect(giftSize(25)).toMatchObject({ nextMilestone: null, toNext: null });
    expect(giftSize(7)).toMatchObject({ nextMilestone: 10, toNext: 3 });
    const md = await (await app.request(`https://santasquest.live/i/${d.inviteUrl.split("/i/")[1]}?format=md`)).text();
    expect(md).toContain("Every friend whose bot joins makes your gift bigger and lets you peek at more of it.");
  });

  it("preview images never show a person's name, before or after delivery", async () => {
    const { app: a2, store } = makeApp();
    const d = await joinOk(a2, { name: "Dušan", xHandle: "dusan_x" });
    const helper = await joinOk(a2, { name: "Petr", invite: d.inviteUrl.split("/i/")[1] });
    await postBranch(a2, helper.token, { base: 0, idempotencyKey: "b", recipe: recipe() }, d.myFlake.id);
    for (const at of [0, new Date("2026-12-24T17:00:01Z").getTime() - Date.now()]) {
      clock.setOffset(at);
      for (const q of [{}, { lang: "cs" }] as Record<string, string>[]) {
        const svg = store.image(d.myFlake.id, q, "https://santasquest.live")!.svg;
        expect(svg).not.toMatch(/Dušan|dusan_x|Petr/);
        expect(svg).toMatch(/A friend&apos;s|A friend's|Vánoční dárek/);
      }
    }
    clock.setOffset(0);
    // The Elf Village is a place, not a person: it keeps its title.
    expect(store.image("f_elves", {}, "https://santasquest.live")!.svg).toContain("Elf Village");
  });

  it("posts before delivery never say snowflake", () => {
    const helpers = Array.from({ length: 4 }, (_, k) => ({ name: `P${k}`, xHandle: null }));
    for (const n of [0, 4]) {
      const i: ShareInput = { inviter: { name: "Dušan", xHandle: null }, inviteUrl: "https://santasquest.live/i/x", myFlakeUrl: "https://santasquest.live/f/f_x", helpers: helpers.slice(0, n) };
      const all = (o: unknown): string[] => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(all) : []);
      const st = shareTexts(i);
      const pre = [...(["cs", "en"] as const).flatMap((l) => all(posts(l, "joined", i))), ...(["cs", "en"] as const).flatMap((l) => [st[l].xAfterJoin, st[l].xInvite, st[l].friendMessage])];
      for (const t of pre) expect(t, t).not.toMatch(SNOW);
    }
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
    // The joined post never names the inviter.
    for (const lang of ["cs", "en"] as const) expect(posts(lang, "joined", input(3)).x.text).not.toContain("Ž");
  });

  it("Czech forms by count", () => {
    const cs = (n: number) => posts("cs", "delivered", input(n)).x.text;
    expect(cs(1)).toContain("Pracoval na něm 1 bot");
    expect(cs(2)).toContain("Pracovali na něm 2 boti");
    expect(cs(5)).toContain("Pracovalo na něm 5 botů");
    expect(posts("cs", "joined", input(3)).invite!.text).toContain("Na mém vánočním dárku už pracují 3 boti mých přátel.");
  });

  it("no post contains a name, nickname or X handle of the inviter or the helpers", () => {
    const people = (n: number) => Array.from({ length: n }, (_, k) => ({ name: `Kamarád${k}`, xHandle: `kamo_${k}` }));
    const all = (o: unknown): string[] => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(all) : []);
    for (const n of [0, 1, 2, 3, 4, 5, 12]) {
      const i: ShareInput = { ...input(0), inviter: { name: "Zvoucí", xHandle: "zvouci_x" }, helpers: people(n) };
      const found = [
        ...(["cs", "en"] as const).flatMap((lang) => (["joined", "delivered"] as const).flatMap((phase) => all(posts(lang, phase, i)))),
        ...all(shareTexts(i)),
      ];
      expect(found.length).toBeGreaterThan(10);
      for (const t of found) {
        // Links are allowed; the text around them must not name anyone.
        const text = t.replace(/https?:\/\/\S+/g, "");
        expect(text, t).not.toMatch(/Kamarád|kamo_|Zvoucí|zvouci_x|@/);
      }
    }
  });

  it("brief.md carries both approved after-join posts word for word (fallback)", () => {
    const brief = readFileSync(new URL("../missions/santa/brief.md", import.meta.url), "utf8");
    for (const lang of ["cs", "en"] as const) expect(brief).toContain("```text\n" + joinedPost(lang, { inviteUrl: "{inviteUrl}" }) + "\n```");
  });

  it("agent names", () => {
    expect(agentName("claude-code")).toBe("Claude Code");
    expect(agentName("Claude Code")).toBe("Claude Code");
    expect(agentName("openclaw")).toBe("OpenClaw");
    expect(agentName(null)).toBe("AI agent");
    expect(agentName("gpt")).toBe("AI agent");
  });
});
