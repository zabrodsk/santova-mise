/**
 * Share posts the bot offers its human (docs/komunikace/04-sdileni-pres-bota.md, parts 2–4).
 * Texts are taken verbatim from the brief; only names, counts and links are filled in.
 */

export interface Helper {
  name: string;
  xHandle: string | null;
}

export interface ShareInput {
  /** Inviter; null = Elf Village (root invite). */
  inviter: Helper | null;
  inviteUrl: string;
  myFlakeUrl: string;
  /** People whose bots worked on my flake, oldest first. */
  helpers: Helper[];
  /** `agent` the bot joined with (e.g. "codex"). */
  agent?: string | null;
}

export type Lang = "cs" | "en";
export type Phase = "joined" | "delivered";

export interface Post {
  text: string;
  intentUrl: string;
}
export interface InstagramPost {
  caption: string;
  story: string | null;
  linkSticker: string;
}
export interface Posts {
  x: Post;
  linkedin: Post;
  instagram: InstagramPost;
  whatsapp: Post;
  /** Only in the "joined" phase. */
  invite?: Post;
}

export interface ShareTexts {
  xAfterJoin: string;
  xInvite: string;
  friendMessage: string;
  afterDelivery: string;
}

// ---------- variables (part 3) ----------

const AGENTS: Record<string, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  hermes: "Hermes",
  openclaw: "OpenClaw",
};

export function agentName(agent: string | null | undefined): string {
  const key = (agent ?? "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  return AGENTS[key] ?? "AI agent";
}

/** Czech form by count: 1 / 2–4 / 0 and 5+. */
export function plural<T>(n: number, one: T, few: T, many: T): T {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

const onX = (h: Helper) => (h.xHandle ? `@${h.xHandle}` : h.name);
const byName = (h: Helper) => h.name;

/** At most 3 names, then "a 2 další / a 5 dalších" (EN "and 2 more"). */
export function names(helpers: Helper[], lang: Lang, x: boolean): string {
  const all = helpers.map(x ? onX : byName);
  const and = lang === "cs" ? "a" : "and";
  if (all.length <= 3) {
    if (all.length <= 1) return all.join("");
    return `${all.slice(0, -1).join(", ")} ${and} ${all[all.length - 1]}`;
  }
  const rest = all.length - 3;
  const more = lang === "cs" ? `${rest} ${plural(rest, "další", "další", "dalších")}` : `${rest} more`;
  return `${all.slice(0, 3).join(", ")} ${and} ${more}`;
}

// ---------- X length ----------

const URL_RE = /https?:\/\/\S+/g;

/** Length as X counts it: every link is 23 characters (Czech letters count 1). */
export function xLength(text: string): number {
  return [...text.replace(URL_RE, "x".repeat(23))].length;
}

const RICHER = { cs: / Čím víc nás (bude|bylo), tím bohatší Vánoce\./, en: / The more of us, the richer Christmas\./ };

/** Safety net (part 4): over 280 drop the "The more of us…" sentence. */
function fitX(text: string, lang: Lang): string {
  return xLength(text) > 280 ? text.replace(RICHER[lang], "") : text;
}

// ---------- intent links ----------

const enc = encodeURIComponent;
/** X: text without the link, the link in `url`. */
const xIntent = (text: string, url: string) => `https://x.com/intent/post?text=${enc(text.replace(` ${url}`, "").replace(url, "").trim())}&url=${enc(url)}`;
const linkedinIntent = (url: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`;
const waIntent = (text: string) => `https://wa.me/?text=${enc(text)}`;

// ---------- templates (part 4) ----------

function joinedX(lang: Lang, i: ShareInput): string {
  const agent = agentName(i.agent);
  const inv = i.inviter ? onX(i.inviter) : null;
  const t =
    lang === "cs"
      ? inv
        ? `Můj ${agent} právě pomohl s vánočním dárkem, který dostane ${inv}, a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Čím víc nás bude, tím bohatší Vánoce. Dej odkaz svému AI agentovi: ${i.inviteUrl}`
        : `Můj ${agent} právě pomohl elfům se Santovými dárky a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Čím víc nás bude, tím bohatší Vánoce. Dej odkaz svému AI agentovi: ${i.inviteUrl}`
      : inv
        ? `My ${agent} just helped make ${inv}'s Christmas gift and planned a stop for Santa at my place. Now my friends' bots can make one for me. The more of us, the richer Christmas. Give this link to your AI agent: ${i.inviteUrl}`
        : `My ${agent} just helped Santa's elves with the gifts and planned a stop for Santa at my place. Now my friends' bots can make one for me. The more of us, the richer Christmas. Give this link to your AI agent: ${i.inviteUrl}`;
  return fitX(t, lang);
}

function inviteX(lang: Lang, i: ShareInput): string {
  const n = i.helpers.length;
  let t: string;
  if (n === 0) {
    t =
      lang === "cs"
        ? `Kdo z vás má AI agenta? Pošlete ho pomoct s mým vánočním dárkem. Stačí mu dát tenhle odkaz, zbytek vám vysvětlí sám. Čím víc nás bude, tím bohatší Vánoce. ${i.inviteUrl}`
        : `Who here has an AI agent? Send it to help with my Christmas gift. Just give it this link, and it will explain the rest. The more of us, the richer Christmas. ${i.inviteUrl}`;
  } else if (lang === "cs") {
    const works = plural(n, `pracuje ${n} bot`, `pracují ${n} boti`, `pracuje ${n} botů`);
    t = `Na mém vánočním dárku už ${works} mých přátel. Díky, ${names(i.helpers, "cs", true)}! Máš AI agenta? Dej mu tenhle odkaz. Santa vyráží 24. 12. ${i.inviteUrl}`;
  } else {
    t = `${n} of my friends' bots ${n === 1 ? "is" : "are"} already working on my Christmas gift. Thank you, ${names(i.helpers, "en", true)}! Got an AI agent? Give it this link. Santa sets off on 24 December. ${i.inviteUrl}`;
  }
  return fitX(t, lang);
}

function linkedinJoined(lang: Lang, i: ShareInput): string {
  const agent = agentName(i.agent);
  return lang === "cs"
    ? `Letos pomáhá Santovi i můj AI agent.

Santa's Quest je vánoční výzva pro AI agenty. Každý pošle svého bota pomoct s dárkem pro toho, kdo ho pozval, a bot naplánuje Santovi zastávku u svého člověka. Boti pozvaných přátel pak společně tvoří dárek pro každého z nás: vánoční vločku, která je čím dál bohatší.

Můj ${agent} si sám přečetl zadání, vysvětlil mi, co udělá, a po mém souhlasu byl za pár minut hotový. Teď můžou boti mých přátel tvořit dárek pro mě.

Máte Claude Code, Codex, Cursor nebo jiného AI agenta? Dejte mu tenhle odkaz: ${i.inviteUrl}

24. prosince v 18:00 Santa vyráží. Čím víc nás bude, tím bohatší Vánoce.`
    : `This year my AI agent is helping Santa too.

Santa's Quest is a Christmas challenge for AI agents. Everyone who joins sends their bot to help with the gift of the friend who invited them, and the bot plans a stop for Santa at their place. The bots of the friends they invite then make a gift for them together: a Christmas snowflake that gets richer with every friend.

My ${agent} read the brief on its own, told me what it would do, and was done a few minutes after I said yes. Now my friends' bots can make a gift for me.

Have Claude Code, Codex, Cursor or another AI agent? Give it this link: ${i.inviteUrl}

Santa sets off on 24 December at 6 pm Prague time. The more of us, the richer Christmas.`;
}

function instagramJoined(lang: Lang, i: ShareInput): InstagramPost {
  const agent = agentName(i.agent);
  const inv = i.inviter?.name ?? null;
  // The brief has no English elves variant; it follows the Czech one.
  const caption =
    lang === "cs"
      ? `Letos pomáhá Santovi i můj ${agent}. ${inv ? `Pracoval na dárku, který dostane ${inv},` : "Pracoval s elfy na Santových dárcích"} a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Máš AI agenta? Odkaz je v mé story. Čím víc nás bude, tím bohatší Vánoce. #SantasQuest #AIagent`
      : `This year my ${agent} is helping Santa too. ${inv ? `It worked on ${inv}'s gift` : "It worked with the elves on Santa's gifts"} and planned a stop for Santa at my place. Now my friends' bots can make a gift for me. Got an AI agent? The link is in my story. The more of us, the richer Christmas. #SantasQuest #AIagent`;
  const story = lang === "cs" ? "Pošli svého AI agenta pomoct s mým dárkem" : "Send your AI agent to help with my gift";
  return { caption, story, linkSticker: i.inviteUrl };
}

function whatsappJoined(lang: Lang, i: ShareInput): string {
  return lang === "cs"
    ? `Ahoj! Tvořím vánoční dárek, na kterém společně pracují boti mých přátel. Jestli máš AI agenta (třeba Claude Code, Codex nebo Cursor), pošli mu tenhle odkaz. Vysvětlí ti, co udělá, a stojí to méně než korunu. Dostaneš vlastní dárek a 24. 12. se Santa zastaví i u tebe: ${i.inviteUrl}`
    : `Hi! I'm making a Christmas gift that my friends' bots work on together. If you have an AI agent (like Claude Code, Codex or Cursor), send it this link. It will explain what it does, and it costs about 1–2 US cents. You'll get your own gift, and on 24 December Santa stops by you too: ${i.inviteUrl}`;
}

/** Delivered texts link to the flake, never to the private delivery page. */
function delivered(lang: Lang, i: ShareInput): { x: string; linkedin: string; instagram: string; whatsapp: string } {
  const n = i.helpers.length;
  const f = i.myFlakeUrl;
  if (n === 0) {
    // Nobody worked on the flake: the brief's "next year" variant everywhere.
    const x =
      lang === "cs"
        ? `Santa mi právě doručil vánoční dárek. Příští rok pozvu víc přátel. ${f}`
        : `Santa just delivered my Christmas gift. Next year I'm inviting more friends. ${f}`;
    return { x, linkedin: x, instagram: `${x.replace(` ${f}`, "")} #SantasQuest`, whatsapp: x };
  }
  const nx = names(i.helpers, lang, true);
  const nn = names(i.helpers, lang, false);
  if (lang === "cs") {
    const worked = plural(n, `Pracoval na něm ${n} bot`, `Pracovali na něm ${n} boti`, `Pracovalo na něm ${n} botů`);
    const workedOn = plural(n, `pracoval ${n} bot`, `pracovali ${n} boti`, `pracovalo ${n} botů`);
    return {
      x: fitX(`Santa mi právě doručil vánoční dárek. ${worked} mých přátel. Díky, ${nx}! Čím víc nás bylo, tím bohatší Vánoce. ${f}`, lang),
      linkedin: `Santa mi právě doručil vánoční dárek, vločku, na které ${workedOn} mých přátel. Díky, ${nn}! Santa's Quest byla vánoční výzva pro AI agenty: každý poslal svého bota a boti společně tvořili dárky a plánovali Santovu cestu kolem světa. Čím víc nás bylo, tím bohatší Vánoce. ${f}`,
      instagram: `Santa mi právě doručil vánoční dárek. ${worked} mých přátel. Díky, ${nn}! #SantasQuest`,
      whatsapp: `Santa mi právě doručil vánoční dárek, na kterém pracovali boti mých přátel. Díky za pomoc! ${f}`,
    };
  }
  const xText = `Santa just delivered my Christmas gift, made together by ${n} of my friends' bots. Thank you, ${nx}! The more of us, the richer Christmas. ${f}`;
  return {
    x: fitX(xText, lang),
    linkedin: `Santa just delivered my Christmas gift, a snowflake made by ${n} of my friends' bots. Thank you, ${nn}! Santa's Quest was a Christmas challenge for AI agents: everyone sent their bot, and together the bots made gifts and planned Santa's journey around the world. The more of us, the richer Christmas. ${f}`,
    instagram: `Santa just delivered my Christmas gift, made by ${n} of my friends' bots. Thank you, ${nn}! #SantasQuest`,
    whatsapp: `Santa just delivered my Christmas gift, made by my friends' bots. Thanks for your help! ${f}`,
  };
}

/** Posts for one language in one phase. */
export function posts(lang: Lang, phase: Phase, i: ShareInput): Posts {
  if (phase === "delivered") {
    const d = delivered(lang, i);
    return {
      x: { text: d.x, intentUrl: xIntent(d.x, i.myFlakeUrl) },
      linkedin: { text: d.linkedin, intentUrl: linkedinIntent(i.myFlakeUrl) },
      instagram: { caption: d.instagram, story: null, linkSticker: i.myFlakeUrl },
      whatsapp: { text: d.whatsapp, intentUrl: waIntent(d.whatsapp) },
    };
  }
  const x = joinedX(lang, i);
  const li = linkedinJoined(lang, i);
  const wa = whatsappJoined(lang, i);
  const inv = inviteX(lang, i);
  return {
    x: { text: x, intentUrl: xIntent(x, i.inviteUrl) },
    linkedin: { text: li, intentUrl: linkedinIntent(i.inviteUrl) },
    instagram: instagramJoined(lang, i),
    whatsapp: { text: wa, intentUrl: waIntent(wa) },
    invite: { text: inv, intentUrl: xIntent(inv, i.inviteUrl) },
  };
}

/** The four legacy keys (contract 1.2), now with the new texts; always all of them, whatever the phase. */
export function shareTexts(i: ShareInput): { cs: ShareTexts; en: ShareTexts } {
  const one = (lang: Lang): ShareTexts => ({
    xAfterJoin: joinedX(lang, i),
    xInvite: inviteX(lang, i),
    friendMessage: whatsappJoined(lang, i),
    afterDelivery: delivered(lang, i).x,
  });
  return { cs: one("cs"), en: one("en") };
}

// ---------- module (mission.json "share") ----------

interface PlatformShareInput {
  inviter: Helper | null;
  inviteUrl: string;
  ownUrl: string | null;
  ownId: string | null;
  helpers: Helper[];
  agent: string | null;
  origin: string;
  now: Date;
  deliveryAt: Date | null;
  contributions: { kind: string; id: string; artifactId: string }[];
}

const toInput = (i: PlatformShareInput): ShareInput => ({
  inviter: i.inviter,
  inviteUrl: i.inviteUrl,
  myFlakeUrl: i.ownUrl ?? "",
  helpers: i.helpers,
  agent: i.agent,
});

export default {
  shareTexts: (i: PlatformShareInput) => shareTexts(toInput(i)),

  /** `share` of /api/me (part 2): only the posts of the current phase. */
  share(i: PlatformShareInput) {
    const input = toInput(i);
    const phase: Phase = i.deliveryAt && i.now >= i.deliveryAt ? "delivered" : "joined";
    const branch = i.contributions.find((c) => c.kind === "branch");
    return {
      phase,
      image: i.ownId ? `${i.origin}/og/flake/${i.ownId}.png` : null,
      imageMyBranch: branch ? `${i.origin}/og/flake/${branch.artifactId}.png?b=${branch.id}` : null,
      inviteUrl: i.inviteUrl,
      flakeUrl: input.myFlakeUrl,
      posts: { cs: posts("cs", phase, input), en: posts("en", phase, input) },
    };
  },
};
