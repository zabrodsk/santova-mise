/**
 * Persistence and domain operations. SQLite is the source of truth; Flake objects are an
 * in-memory cache rebuilt from the branches table at startup (geometry is deterministic).
 * All handlers run synchronously between check and commit, so a write is atomic per process.
 */
import { Flake, type Branch, type Recipe, type Seg, type Vec } from "./core/flake.js";
import type { DB } from "./db.js";
import { clock } from "./clock.js";
import { config } from "./config.js";
import { findEdge, insertionDeltaKm, POLE as POLE_POS, routeLengthKm, type LatLon } from "./core/route.js";
import { base32, hashToken, newDeliveryKey, newInviteCode, newParticipantSuffix, newToken } from "./ids.js";

export const ELVES_FLAKE_ID = "f_elves";
export const ELVES_NAME = "Elf Village";
export const ROOT_INVITE = "santa";
export const POLE = "pole";

export interface Person {
  name: string;
  xHandle: string | null;
}

export interface Participant {
  id: string;
  name: string;
  xHandle: string | null;
  agent: string | null;
  inviteCode: string;
  invitedBy: string | null;
  targetFlakeId: string;
  flakeId: string;
  ownInviteCode: string;
  stopId: string;
  lat: number;
  lon: number;
  deliveryKey: string;
  status: "active" | "stopped";
  routeTasksLeft: number;
  createdAt: string;
  /** Extender switched to brancher because the axis had no room. */
  roleSwitched: boolean;
}

export interface FlakeRecord {
  id: string;
  ownerId: string | null;
  flake: Flake;
  /** branch id -> author + time */
  meta: Map<string, { authorId: string | null; acceptedAt: string }>;
}

export interface Invite {
  code: string;
  ownerId: string | null;
  flakeId: string;
}

export interface EditRow {
  participantId: string;
  key: string;
  work: string;
  op: string;
  base: number | null;
  result: "accepted" | "conflict" | "rejected";
  reason?: string | null;
  status: number;
  response?: unknown;
}

const nowIso = () => clock.now().toISOString();

function rowToParticipant(r: Record<string, unknown>): Participant {
  return {
    id: r.id as string,
    name: r.name as string,
    xHandle: (r.x_handle as string) ?? null,
    agent: (r.agent as string) ?? null,
    inviteCode: r.invite_code as string,
    invitedBy: (r.invited_by as string) ?? null,
    targetFlakeId: r.target_flake_id as string,
    flakeId: r.flake_id as string,
    ownInviteCode: r.own_invite_code as string,
    stopId: r.stop_id as string,
    lat: r.lat as number,
    lon: r.lon as number,
    deliveryKey: r.delivery_key as string,
    status: r.status as "active" | "stopped",
    routeTasksLeft: r.route_tasks_left as number,
    createdAt: r.created_at as string,
    roleSwitched: !!r.role_switched,
  };
}

export class Store {
  private readonly flakes = new Map<string, FlakeRecord>();
  private readonly people = new Map<string, Participant>();
  private readonly byStop = new Map<string, Participant>();

  constructor(readonly db: DB) {
    this.seed();
    this.load();
  }

  private seed(): void {
    const db = this.db;
    db.transaction(() => {
      db.prepare("INSERT OR IGNORE INTO flakes (id, owner_id, version) VALUES (?, NULL, 0)").run(ELVES_FLAKE_ID);
      db.prepare("INSERT OR IGNORE INTO invites (code, owner_id, flake_id) VALUES (?, NULL, ?)").run(ROOT_INVITE, ELVES_FLAKE_ID);
      db.prepare("INSERT OR IGNORE INTO route (id, version, stops, length_km) VALUES (1, 0, ?, 0)").run(JSON.stringify([POLE, POLE]));
      db.prepare("INSERT OR IGNORE INTO clock (id, offset_ms) VALUES (1, 0)").run();
    })();
  }

  private load(): void {
    for (const r of this.db.prepare("SELECT * FROM participants").all() as Record<string, unknown>[]) {
      const p = rowToParticipant(r);
      this.people.set(p.id, p);
      this.byStop.set(p.stopId, p);
    }
    const flakes = this.db.prepare("SELECT id, owner_id FROM flakes").all() as { id: string; owner_id: string | null }[];
    for (const f of flakes) this.flakes.set(f.id, { id: f.id, ownerId: f.owner_id, flake: new Flake(), meta: new Map() });
    const rows = this.db
      .prepare("SELECT id, flake_id, recipe, author_id, accepted_at FROM branches ORDER BY flake_id, version")
      .all() as { id: string; flake_id: string; recipe: string; author_id: string | null; accepted_at: string }[];
    for (const b of rows) {
      const rec = this.flakes.get(b.flake_id);
      if (!rec) continue;
      rec.flake.add(b.id, JSON.parse(b.recipe) as Recipe);
      rec.meta.set(b.id, { authorId: b.author_id, acceptedAt: b.accepted_at });
    }
  }

  // ---------- participants ----------

  participant(id: string): Participant | undefined {
    return this.people.get(id);
  }

  participantByToken(token: string): Participant | undefined {
    const row = this.db.prepare("SELECT id FROM participants WHERE token_hash = ?").get(hashToken(token)) as { id: string } | undefined;
    return row ? this.people.get(row.id) : undefined;
  }

  participantByDeliveryKey(key: string): Participant | undefined {
    const row = this.db.prepare("SELECT id FROM participants WHERE delivery_key = ?").get(key) as { id: string } | undefined;
    return row ? this.people.get(row.id) : undefined;
  }

  person(id: string | null): Person | null {
    if (!id) return null;
    const p = this.people.get(id);
    return p ? { name: p.name, xHandle: p.xHandle } : null;
  }

  invite(code: string): Invite | undefined {
    const r = this.db.prepare("SELECT code, owner_id, flake_id FROM invites WHERE code = ?").get(code) as
      | { code: string; owner_id: string | null; flake_id: string }
      | undefined;
    return r ? { code: r.code, ownerId: r.owner_id, flakeId: r.flake_id } : undefined;
  }

  /** Creates participant, own flake, own invite and stop (not yet in the route). */
  join(input: { invite: Invite; lat: number; lon: number; name: string; xHandle: string | null; agent: string | null }): {
    participant: Participant;
    token: string;
  } {
    const suffix = newParticipantSuffix();
    const token = newToken();
    const at = nowIso();
    const p: Participant = {
      id: `p_${suffix}`,
      name: input.name,
      xHandle: input.xHandle,
      agent: input.agent,
      inviteCode: input.invite.code,
      invitedBy: input.invite.ownerId,
      targetFlakeId: input.invite.flakeId,
      flakeId: `f_${suffix}`,
      ownInviteCode: newInviteCode(),
      // Random and unrelated to the participant id: public stops must not link to flakes (brief, section 8).
      stopId: `s_${base32(10)}`,
      lat: input.lat,
      lon: input.lon,
      deliveryKey: newDeliveryKey(),
      status: "active",
      routeTasksLeft: 3,
      createdAt: at,
      roleSwitched: false,
    };
    const db = this.db;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO participants (id, token_hash, name, x_handle, agent, invite_code, invited_by, target_flake_id, flake_id,
           own_invite_code, stop_id, lat, lon, delivery_key, status, route_tasks_left, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(p.id, hashToken(token), p.name, p.xHandle, p.agent, p.inviteCode, p.invitedBy, p.targetFlakeId, p.flakeId,
        p.ownInviteCode, p.stopId, p.lat, p.lon, p.deliveryKey, p.status, p.routeTasksLeft, p.createdAt);
      db.prepare("INSERT INTO flakes (id, owner_id, version) VALUES (?, ?, 0)").run(p.flakeId, p.id);
      db.prepare("INSERT INTO invites (code, owner_id, flake_id) VALUES (?, ?, ?)").run(p.ownInviteCode, p.id, p.flakeId);
      this.event("joined", { name: p.name });
    })();
    this.people.set(p.id, p);
    this.byStop.set(p.stopId, p);
    this.flakes.set(p.flakeId, { id: p.flakeId, ownerId: p.id, flake: new Flake(), meta: new Map() });
    return { participant: p, token };
  }

  setStatus(id: string, status: "active" | "stopped"): void {
    this.db.prepare("UPDATE participants SET status = ? WHERE id = ?").run(status, id);
    const p = this.people.get(id);
    if (p) p.status = status;
  }

  switchRole(id: string): void {
    this.db.prepare("UPDATE participants SET role_switched = 1 WHERE id = ?").run(id);
    const p = this.people.get(id);
    if (p) p.roleSwitched = true;
  }

  counts(): { participants: number; branches: number; stops: number } {
    const n = (sql: string) => (this.db.prepare(sql).get() as { n: number }).n;
    return {
      participants: this.people.size,
      branches: n("SELECT COUNT(*) AS n FROM branches"),
      stops: Math.max(0, this.route().stops.length - 2),
    };
  }

  // ---------- flakes ----------

  flake(id: string): FlakeRecord | undefined {
    return this.flakes.get(id);
  }

  ownerName(rec: FlakeRecord): string {
    return rec.ownerId ? (this.people.get(rec.ownerId)?.name ?? "unknown") : ELVES_NAME;
  }

  branchOf(participantId: string): { flakeId: string; branchId: string } | undefined {
    const r = this.db.prepare("SELECT id, flake_id FROM branches WHERE author_id = ? LIMIT 1").get(participantId) as
      | { id: string; flake_id: string }
      | undefined;
    return r ? { flakeId: r.flake_id, branchId: r.id } : undefined;
  }

  /** Persist an accepted branch (already checked) with its edit and event, then update the cache. */
  addBranch(
    rec: FlakeRecord,
    branchId: string,
    recipe: Recipe,
    geom: { stem: [Vec, Vec]; segs: Seg[]; depth: number },
    author: Participant | null,
    edit: { key: string; base: number; response: (version: number) => unknown },
  ): { branch: Branch; response: unknown } {
    const version = rec.flake.version + 1;
    const at = nowIso();
    const response = edit.response(version);
    const db = this.db;
    db.transaction(() => {
      db.prepare("INSERT INTO branches (id, flake_id, parent_id, recipe, author_id, version, accepted_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(branchId, rec.id, recipe.parentId, JSON.stringify(recipe), author?.id ?? null, version, at);
      db.prepare("UPDATE flakes SET version = ? WHERE id = ?").run(version, rec.id);
      if (author) {
        this.recordEdit({ participantId: author.id, key: edit.key, work: rec.id, op: "branch", base: edit.base, result: "accepted", status: 201, response });
      }
      this.event("branch_added", { flakeId: rec.id, branchId, name: author?.name ?? null });
    })();
    const branch = rec.flake.add(branchId, recipe, geom);
    rec.meta.set(branchId, { authorId: author?.id ?? null, acceptedAt: at });
    return { branch, response };
  }

  // ---------- edits & events ----------

  /** Stored response of an accepted write with the same idempotency key. */
  acceptedEdit(participantId: string, key: string): { status: number; response: unknown } | undefined {
    const r = this.db
      .prepare("SELECT status, response FROM edits WHERE participant_id = ? AND idempotency_key = ? AND result = 'accepted'")
      .get(participantId, key) as { status: number; response: string } | undefined;
    return r ? { status: r.status, response: JSON.parse(r.response) } : undefined;
  }

  recordEdit(e: EditRow): void {
    this.db
      .prepare(
        `INSERT INTO edits (participant_id, idempotency_key, work, op, base, result, reason, status, response, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(e.participantId, e.key, e.work, e.op, e.base, e.result, e.reason ?? null, e.status,
        e.response === undefined ? null : JSON.stringify(e.response), nowIso());
  }

  event(type: "joined" | "branch_added" | "stop_inserted", f: { flakeId?: string; branchId?: string; stopId?: string; name?: string | null }): void {
    this.db
      .prepare("INSERT INTO events (type, at, flake_id, branch_id, stop_id, name) VALUES (?, ?, ?, ?, ?, ?)")
      .run(type, nowIso(), f.flakeId ?? null, f.branchId ?? null, f.stopId ?? null, f.name ?? null);
  }

  // ---------- route ----------

  route(): { version: number; stops: string[]; lengthKm: number } {
    const r = this.db.prepare("SELECT version, stops, length_km FROM route WHERE id = 1").get() as {
      version: number;
      stops: string;
      length_km: number;
    };
    return { version: r.version, stops: JSON.parse(r.stops), lengthKm: r.length_km };
  }

  /** Participant owning a stop id. */
  stopOwner(stopId: string): Participant | undefined {
    return this.byStop.get(stopId);
  }

  stopPos = (id: string): LatLon => {
    if (id === POLE) return POLE_POS;
    const p = this.stopOwner(id);
    if (!p) throw new Error(`unknown stop ${id}`);
    return [p.lat, p.lon];
  };

  /** Insert `stop` between the neighbours at `edgeIndex` (already verified) in one transaction. */
  insertStop(me: Participant, edgeIndex: number, edit: { key: string; base: number }): { version: number; lengthKm: number; deltaKm: number } {
    const cur = this.route();
    const stops = [...cur.stops.slice(0, edgeIndex + 1), me.stopId, ...cur.stops.slice(edgeIndex + 1)];
    const deltaKm = insertionDeltaKm(this.stopPos(cur.stops[edgeIndex]), this.stopPos(cur.stops[edgeIndex + 1]), [me.lat, me.lon]);
    const lengthKm = routeLengthKm(stops, this.stopPos);
    const version = cur.version + 1;
    const r1 = (x: number) => Math.round(x * 10) / 10;
    const response = { version, lengthKm: r1(lengthKm), deltaKm: r1(deltaKm) };
    const db = this.db;
    db.transaction(() => {
      db.prepare("UPDATE route SET version = ?, stops = ?, length_km = ? WHERE id = 1").run(version, JSON.stringify(stops), lengthKm);
      this.recordEdit({ participantId: me.id, key: edit.key, work: "route", op: "insert", base: edit.base, result: "accepted", reason: `deltaKm=${r1(deltaKm)}`, status: 201, response });
      this.event("stop_inserted", { stopId: me.stopId });
    })();
    return response;
  }

  // ---------- mission ----------

  phase(now = clock.now()): "preparing" | "frozen" | "departed" {
    if (now.getTime() >= config.departureAt.getTime()) return "departed";
    if (now.getTime() >= config.freezeAt.getTime()) return "frozen";
    return "preparing";
  }

  events(since: number, limit = 500): { seq: number; events: Record<string, unknown>[] } {
    const rows = this.db
      .prepare("SELECT seq, type, at, flake_id, branch_id, stop_id, name FROM events WHERE seq > ? ORDER BY seq LIMIT ?")
      .all(since, limit) as { seq: number; type: string; at: string; flake_id: string | null; branch_id: string | null; stop_id: string | null; name: string | null }[];
    const last = (this.db.prepare("SELECT COALESCE(MAX(seq), 0) AS s FROM events").get() as { s: number }).s;
    const events = rows.map((r) => {
      const e: Record<string, unknown> = { seq: r.seq, type: r.type, at: r.at };
      if (r.flake_id) e.flakeId = r.flake_id;
      if (r.branch_id) e.branchId = r.branch_id;
      if (r.stop_id) e.stopId = r.stop_id;
      if (r.name) e.name = r.name;
      return e;
    });
    // No news: echo `since`, but never beyond the last event (e.g. after a database reset).
    return { seq: rows.length ? rows[rows.length - 1].seq : Math.max(0, Math.min(since, last)), events };
  }

  /** Names of the authors of branches on a flake (for share texts). */
  flakeAuthors(flakeId: string): string[] {
    const rec = this.flakes.get(flakeId);
    if (!rec) return [];
    return [...rec.meta.values()].map((m) => this.person(m.authorId)?.name).filter((n): n is string => !!n);
  }
}
