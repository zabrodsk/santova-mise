import { createHash, randomBytes } from "node:crypto";

const ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";

/** Random base32 string (lowercase RFC 4648 alphabet). */
export function base32(n: number): string {
  const bytes = randomBytes(n);
  let out = "";
  for (let i = 0; i < n; i++) out += ALPHABET[bytes[i] & 31];
  return out;
}

export const newBranchId = () => `b_${base32(10)}`;
export const newParticipantSuffix = () => base32(10);
export const newInviteCode = () => base32(8);
/** 32 random bytes, base64url. Only its SHA-256 is stored. */
export const newToken = () => randomBytes(32).toString("base64url");
/** 22 chars, secret, only inside deliveryUrl. */
export const newDeliveryKey = () => randomBytes(16).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
