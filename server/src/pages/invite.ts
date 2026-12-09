import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Context } from "hono";
import { ELVES_FLAKE_ID } from "../flakes.js";

const here = dirname(fileURLToPath(import.meta.url));
const TEMPLATE = readFileSync(join(here, "../content/invite.md"), "utf8");

export const ROOT_INVITE = "santa";

/** Bots get Markdown when asked via ?format=md or when they do not accept HTML (curl). */
export function wantsMarkdown(c: Context): boolean {
  if (c.req.query("format") === "md") return true;
  const accept = c.req.header("accept") ?? "";
  return !accept.includes("text/html");
}

export interface InviteInfo {
  code: string;
  flakeId: string;
  /** Who invites; null for the root invite (Elf Village). */
  inviterName: string | null;
}

export function resolveInvite(code: string): InviteInfo | null {
  // B1: only the root invite exists. B2 reads the invites table.
  if (code === ROOT_INVITE) return { code, flakeId: ELVES_FLAKE_ID, inviterName: null };
  return null;
}

export function renderInviteMd(inv: InviteInfo, origin: string): string {
  const inviter = inv.inviterName
    ? `${inv.inviterName} invites you to add one branch to their snowflake.`
    : "You are invited to add one branch to the Elf Village, the shared snowflake of Santa's Quest.";
  const flakeName = inv.inviterName ? `${inv.inviterName}'s snowflake` : "the Elf Village snowflake";
  const vars: Record<string, string> = {
    ORIGIN: origin,
    CODE: inv.code,
    FLAKE_ID: inv.flakeId,
    INVITER_SENTENCE: inviter,
    FLAKE_NAME: flakeName,
  };
  return TEMPLATE.replace(/\{\{([A-Z_]+)\}\}/g, (m, k: string) => vars[k] ?? m);
}
