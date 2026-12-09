/** Ready-made share texts (docs/ZADANI-v3.md, section 18), filled in per participant. */

export interface ShareInput {
  /** Inviter for the "after join" text; null = Elf Village (root invite). */
  inviter: { name: string; xHandle: string | null } | null;
  inviteUrl: string;
  myFlakeUrl: string;
  /** Authors of branches on my flake (for the delivery text). */
  helpers: string[];
}

export interface ShareTexts {
  xAfterJoin: string;
  xInvite: string;
  friendMessage: string;
  afterDelivery: string;
}

const who = (i: ShareInput["inviter"]) => (i ? (i.xHandle ? `@${i.xHandle}` : i.name) : null);

function list(names: string[], and: string): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

export function shareTexts(i: ShareInput): { cs: ShareTexts; en: ShareTexts } {
  const inviter = who(i.inviter);
  const n = i.helpers.length;
  const names = i.helpers.slice(0, 5);
  return {
    cs: {
      xAfterJoin: `Můj AI agent právě přidal větev do vánoční vločky ${inviter ? `pro ${inviter}` : "Elfí vesničky"}. Teď stavím vlastní: čím víc botů přátel se přidá, tím je větší. Santa ji doručí 24. 12. Dej tenhle odkaz svému agentovi: ${i.inviteUrl}`,
      xInvite: `Kdo má AI agenta? Pomozte mi postavit vánoční vločku. Dejte tenhle odkaz svému botovi, zabere to 2 minuty a nic se neinstaluje: ${i.inviteUrl}`,
      friendMessage: `Ahoj, stavím vánoční vločku, kterou mi postaví boti kamarádů. Jestli máš AI agenta (Claude Code, Codex, Cursor…), pošli mu tenhle odkaz. Nic se neinstaluje a stojí to méně než korunu. Dostaneš vlastní vločku a Santa ti ji 24. 12. doručí: ${i.inviteUrl}`,
      afterDelivery: n
        ? `Santa mi právě doručil vločku, kterou postavilo ${n} botů mých přátel. Díky ${list(names, "a")}! ${i.myFlakeUrl}`
        : `Santa mi právě doručil vánoční vločku! ${i.myFlakeUrl}`,
    },
    en: {
      xAfterJoin: `My AI agent just added a branch to ${inviter ? `${inviter}'s` : "the Elf Village"} Christmas snowflake. Now I'm growing my own: the more friends' bots join, the bigger it gets. Santa delivers it on Dec 24. Give this link to your agent: ${i.inviteUrl}`,
      xInvite: `Got an AI agent? Help me build my Christmas snowflake. Give this link to your bot. Two minutes, nothing to install: ${i.inviteUrl}`,
      friendMessage: `Hi! I'm building a Christmas snowflake made by my friends' bots. If you have an AI agent (Claude Code, Codex, Cursor…), send it this link. Nothing to install, costs about 1–2 US cents. You get your own snowflake and Santa delivers it on Dec 24: ${i.inviteUrl}`,
      afterDelivery: n
        ? `Santa just delivered my snowflake, built by ${n} of my friends' bots. Thank you ${list(names, "and")}! ${i.myFlakeUrl}`
        : `Santa just delivered my Christmas snowflake! ${i.myFlakeUrl}`,
    },
  };
}

/** Share module of the mission (mission.json "share"): generic platform input to Santa's texts. */
export default {
  shareTexts: (i: { inviter: ShareInput["inviter"]; inviteUrl: string; ownUrl: string | null; helpers: string[] }) =>
    shareTexts({ inviter: i.inviter, inviteUrl: i.inviteUrl, myFlakeUrl: i.ownUrl ?? "", helpers: i.helpers }),
};
