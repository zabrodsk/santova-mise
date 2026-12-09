/**
 * Flake store. B1: in memory only, with the shared Elf Village flake.
 * B2 replaces the persistence with SQLite; the Flake objects stay in memory as a cache.
 */
import { Flake } from "./core/flake.js";

export const ELVES_FLAKE_ID = "f_elves";

export interface Person {
  name: string;
  xHandle: string | null;
}

export interface FlakeRecord {
  id: string;
  /** null = platform (Elf Village). */
  owner: Person | null;
  ownerName: string;
  flake: Flake;
  branchMeta: Map<string, { author: Person | null; acceptedAt: string }>;
}

export class FlakeStore {
  private readonly flakes = new Map<string, FlakeRecord>();

  constructor() {
    this.create(ELVES_FLAKE_ID, null, "Elf Village");
  }

  create(id: string, owner: Person | null, ownerName: string): FlakeRecord {
    const rec: FlakeRecord = { id, owner, ownerName, flake: new Flake(), branchMeta: new Map() };
    this.flakes.set(id, rec);
    return rec;
  }

  get(id: string): FlakeRecord | undefined {
    return this.flakes.get(id);
  }
}
