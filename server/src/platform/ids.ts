import { createHash, randomBytes } from "node:crypto";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** Random base32 string (lowercase RFC 4648 alphabet). */
export function base32(n: number): string {
  const bytes = randomBytes(n);
  let out = "";
  for (let i = 0; i < n; i++) out += ALPHABET[bytes[i] & 31];
  return out;
}

/** Random id with a prefix, e.g. newId("c_") = "c_k3m…" (10 base32 chars). */
export const newId = (prefix: string) => `${prefix}${base32(10)}`;
export const newParticipantSuffix = () => base32(10);
export const newInviteCode = () => base32(8);
/** 32 random bytes, base64url. Only its SHA-256 is stored. */
export const newToken = () => randomBytes(32).toString("base64url");
/** 22 chars, secret, only inside deliveryUrl. */
export const newDeliveryKey = () => randomBytes(16).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** FNV-1a 32-bit hash: deterministic seeds for rules. */
export function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
