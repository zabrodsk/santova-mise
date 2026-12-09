/**
 * Generic platform: participants, invites, versioned artifacts, contributions, events, tasks and soft
 * holds. Mission logic lives only in the rule modules of missions/<id>/. SQLite is the source of
 * truth; artifact states are cached in memory. Every write runs synchronously between the rule check
 * and the commit, so it is atomic per process.
 */
import { randomBytes } from "node:crypto";
import { clock } from "./clock.js";
import type { DB } from "./db.js";
import { hash32, hashToken, newDeliveryKey, newId, newInviteCode, newParticipantSuffix, newToken } from "./ids.js";
import { logWrite } from "./http.js";
import { schemaMessage, type Mission } from "./mission.js";
import type {
  ArtifactModule,
  ContributionInfo,
  Ctx,
  DeliveryView,
  Edition,
  EventOut,
  Hold,
  JoinView,
  MeView,
  ParticipantInfo,
  Person,
  ShareInput,
  TaskOffer,
} from "./types.js";

/** Result of a platform operation, ready to be sent as JSON. */
export interface Out {
  status: number;
  body: unknown;
}

export const err = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): Out => ({
  status,
  body: { error: { code, message, ...extra } },
});

interface ArtifactRec {
  id: string;
  mission: string;
  type: string;
  ownerId: string | null;
  title: string | null;
  version: number;
  state: unknown;
}

interface HoldRec extends Hold {
  participantId: string;
  artifactId: string;
}

export interface ContributionInput {
  kind: string;
  base: unknown;
  idempotencyKey: unknown;
  payload: unknown;
}

export interface ContributeOptions {
  origin: string;
  /** Name of the payload field in error messages (default "payload"). */
  payloadName?: string;
  taskId?: string;
}

const nowIso = () => clock.now().toISOString();
const randomSeed = () => randomBytes(4).readUInt32LE(0);
const parse = (s: string | null) => (s === null ? null : JSON.parse(s));

function rowToParticipant(r: Record<string, unknown>): ParticipantInfo {
  return {
    id: r.id as string,
    mission: r.mission as string,
    name: r.name as string,
    xHandle: (r.x_handle as string) ?? null,
    agent: (r.agent as string) ?? null,
    inviteCode: r.invite_code as string,
    invitedBy: (r.invited_by as string) ?? null,
    ownInviteCode: r.own_invite_code as string,
    deliveryKey: r.delivery_key as string,
    status: r.status as "active" | "stopped",
    data: JSON.parse(r.data as string),
    notes: JSON.parse(r.notes as string),
    createdAt: r.created_at as string,
  };
}

export class Platform {
  readonly missions = new Map<string, Mission>();
  private readonly people = new Map<string, ParticipantInfo>();
  private readonly artifacts = new Map<string, ArtifactRec>();
  private readonly holds = new Map<string, HoldRec>();
  private readonly frozen = new Map<string, Date>();

  constructor(
    readonly db: DB,
    missions: Mission[],
  ) {
    for (const m of missions) this.missions.set(m.id, m);
    for (const r of db.prepare("SELECT * FROM pf_participants").all() as Record<string, unknown>[]) {
      const p = rowToParticipant(r);
      this.people.set(p.id, p);
    }
    for (const r of db.prepare("SELECT id, frozen_at FROM pf_missions WHERE frozen_at IS NOT NULL").all() as { id: string; frozen_at: string }[]) {
      this.frozen.set(r.id, new Date(r.frozen_at));
    }
    for (const m of missions) this.seed(m);
  }

  // ---------- missions ----------

  mission(id: string): Mission {
    const m = this.missions.get(id);
    if (!m) throw new Error(`unknown mission ${id}`);
    return m;
  }

  /** Writes close at the deadline, or earlier after a freeze (demo). */
  closedAt(m: Mission): Date {
    const frozen = this.frozen.get(m.id);
    return frozen && frozen < m.deadline ? frozen : m.deadline;
  }

  isClosed(m: Mission): boolean {
    return clock.now().getTime() >= this.closedAt(m).getTime();
  }

  // ---------- editions (freeze) ----------

  /** Close writes now and create the edition. */
  freeze(m: Mission): Edition {
    if (!this.isClosed(m)) {
      const at = clock.now();
      this.db.prepare("INSERT INTO pf_missions (id, frozen_at) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET frozen_at = excluded.frozen_at").run(m.id, at.toISOString());
      this.frozen.set(m.id, at);
    }
    return this.edition(m)!;
  }

  /**
   * The edition of a closed mission: public views of all its artifacts, created on first use after the
   * close (writes are closed, so the state equals the state at the close). Null while the mission is open.
   */
  edition(m: Mission): Edition | null {
    if (!this.isClosed(m)) return null;
    const row = this.db.prepare("SELECT created_at, manifest FROM pf_editions WHERE mission = ?").get(m.id) as { created_at: string; manifest: string } | undefined;
    if (row) return { mission: m.id, createdAt: row.created_at, artifacts: JSON.parse(row.manifest) };
    const ids = this.db.prepare("SELECT id FROM pf_artifacts WHERE mission = ? ORDER BY rowid").all(m.id) as { id: string }[];
    const artifacts: Edition["artifacts"] = {};
    for (const { id } of ids) {
      const a = this.artifact(id)!;
      artifacts[id] = { type: a.type, version: a.version, view: this.module(a).publicView(this.ctx(a, null), a.state) };
    }
    const createdAt = this.closedAt(m).toISOString();
    this.db.prepare("INSERT INTO pf_editions (mission, created_at, manifest) VALUES (?, ?, ?)").run(m.id, createdAt, JSON.stringify(artifacts));
    return { mission: m.id, createdAt, artifacts };
  }

  /**
   * After the clock moved (demo only): a freeze or an edition from the "future" did not happen yet.
   */
  clockChanged(): void {
    const now = clock.now();
    for (const m of this.missions.values()) {
      const frozen = this.frozen.get(m.id);
      if (frozen && now < frozen) {
        this.db.prepare("UPDATE pf_missions SET frozen_at = NULL WHERE id = ?").run(m.id);
        this.frozen.delete(m.id);
      }
      if (!this.isClosed(m)) this.db.prepare("DELETE FROM pf_editions WHERE mission = ?").run(m.id);
    }
  }

  /**
   * Demo only: delete every participant, invite, artifact, contribution, event, task, freeze and edition,
   * then seed the missions again (root invites, shared artifacts). The schema stays.
   */
  reset(): void {
    const db = this.db;
    db.transaction(() => {
      for (const t of ["pf_contributions", "pf_tasks", "pf_events", "pf_artifacts", "pf_invites", "pf_participants", "pf_editions", "pf_missions"]) db.exec(`DELETE FROM ${t}`);
    })();
    this.people.clear();
    this.artifacts.clear();
    this.holds.clear();
    this.frozen.clear();
    for (const m of this.missions.values()) this.seed(m);
  }

  // ---------- delivery ----------

  delivery(key: string): Out {
    const p = this.participantByDeliveryKey(key);
    if (!p) return err(404, "delivery_not_found", "Unknown delivery link.");
    const m = this.mission(p.mission);
    const edition = this.edition(m);
    const own = this.ownArtifacts(p);
    const singletons = Object.entries(m.json.artifacts)
      .filter(([, a]) => a.scope === "singleton")
      .map(([type, a]) => a.id ?? type);
    const views: DeliveryView["views"] = {};
    for (const id of [...Object.values(own), ...singletons]) {
      if (edition?.artifacts[id]) views[id] = edition.artifacts[id];
      else {
        const a = this.artifact(id);
        if (a) views[id] = { type: a.type, version: a.version, view: this.module(a).publicView(this.ctx(a, null), a.state) };
      }
    }
    const view: DeliveryView = {
      participant: { name: p.name },
      mission: m.id,
      closed: this.isClosed(m),
      closedAt: this.closedAt(m).toISOString(),
      deliveryAt: m.deliveryAt?.toISOString() ?? null,
      fromEdition: !!edition,
      views,
      own,
    };
    return { status: 200, body: m.present?.delivery ? m.present.delivery(view, p) : view };
  }

  // ---------- preview images ----------

  /** SVG preview of an artifact from its module, or null when the module has none. */
  image(artifactId: string, query: Record<string, string>, origin = ""): { svg: string; version: number; mission: Mission } | null {
    const a = this.artifact(artifactId);
    if (!a) return null;
    const mod = this.module(a);
    if (!mod.image) return null;
    return { svg: mod.image(this.ctx(a, null, { query }, origin), a.state, query), version: a.version, mission: this.mission(a.mission) };
  }

  private module(a: { mission: string; type: string }): ArtifactModule {
    return this.mission(a.mission).artifacts[a.type].module;
  }

  /** Root invite and artifacts that exist without participants. */
  private seed(m: Mission): void {
    const db = this.db;
    db.prepare("INSERT OR IGNORE INTO pf_invites (code, mission, owner_id) VALUES (?, ?, NULL)").run(m.json.rootInvite, m.id);
    for (const [type, a] of Object.entries(m.json.artifacts)) {
      const ids = a.scope === "singleton" ? [{ id: a.id ?? type, title: null as string | null }] : (a.extra ?? []).map((e) => ({ id: e.id, title: e.title }));
      for (const { id, title } of ids) {
        if (!db.prepare("SELECT 1 FROM pf_artifacts WHERE id = ?").get(id)) this.createArtifact(m, type, id, null, title);
      }
    }
  }

  private createArtifact(m: Mission, type: string, id: string, ownerId: string | null, title: string | null): void {
    const mod = m.artifacts[type].module;
    const rec: ArtifactRec = { id, mission: m.id, type, ownerId, title, version: 0, state: null };
    rec.state = mod.initial(this.ctx(rec, null), id);
    this.db
      .prepare("INSERT INTO pf_artifacts (id, mission, type, owner_id, title, version, state) VALUES (?, ?, ?, ?, ?, 0, ?)")
      .run(id, m.id, type, ownerId, title, JSON.stringify(mod.serialize ? mod.serialize(rec.state) : rec.state));
    this.artifacts.set(id, rec);
  }

  artifact(id: string): ArtifactRec | undefined {
    const cached = this.artifacts.get(id);
    if (cached) return cached;
    const r = this.db.prepare("SELECT * FROM pf_artifacts WHERE id = ?").get(id) as Record<string, unknown> | undefined;
    if (!r || !this.missions.has(r.mission as string)) return undefined;
    const rec: ArtifactRec = {
      id,
      mission: r.mission as string,
      type: r.type as string,
      ownerId: (r.owner_id as string) ?? null,
      title: (r.title as string) ?? null,
      version: r.version as number,
      state: null,
    };
    const mod = this.module(rec);
    const data = JSON.parse(r.state as string);
    rec.state = mod.deserialize ? mod.deserialize(data) : data;
    this.artifacts.set(id, rec);
    return rec;
  }

  /** Current state of an artifact as the rule module keeps it (for tests and tools). */
  state<S>(artifactId: string): S {
    return this.artifact(artifactId)!.state as S;
  }

  artifactUrl(origin: string, a: { mission: string; type: string; id: string }): string {
    const tpl = this.mission(a.mission).json.artifacts[a.type].url ?? "/a/{id}";
    return origin + tpl.replace("{id}", a.id);
  }

  /** Artifacts owned by a participant, per type. */
  ownArtifacts(p: ParticipantInfo): Record<string, string> {
    const rows = this.db.prepare("SELECT id, type FROM pf_artifacts WHERE owner_id = ?").all(p.id) as { id: string; type: string }[];
    return Object.fromEntries(rows.map((r) => [r.type, r.id]));
  }

  ownerName(a: ArtifactRec): string | null {
    return a.ownerId ? (this.people.get(a.ownerId)?.name ?? null) : a.title;
  }

  /** The artifact a participant may contribute `kind` to. */
  targetOf(p: ParticipantInfo, kind: string): string | null {
    const m = this.mission(p.mission);
    const c = m.json.contributions[kind];
    if (!c) return null;
    const a = m.json.artifacts[c.artifact];
    if (c.target === "singleton") return a.id ?? c.artifact;
    const owner = c.target === "self" ? p : p.invitedBy ? this.people.get(p.invitedBy) : undefined;
    if (!owner) return a.extra?.[0]?.id ?? null;
    const row = this.db.prepare("SELECT id FROM pf_artifacts WHERE owner_id = ? AND type = ?").get(owner.id, c.artifact) as { id: string } | undefined;
    return row?.id ?? null;
  }

  // ---------- participants ----------

  participant(id: string): ParticipantInfo | undefined {
    return this.people.get(id);
  }

  participantByToken(token: string): ParticipantInfo | undefined {
    const row = this.db.prepare("SELECT id FROM pf_participants WHERE token_hash = ?").get(hashToken(token)) as { id: string } | undefined;
    return row ? this.people.get(row.id) : undefined;
  }

  participantByDeliveryKey(key: string): ParticipantInfo | undefined {
    const row = this.db.prepare("SELECT id FROM pf_participants WHERE delivery_key = ?").get(key) as { id: string } | undefined;
    return row ? this.people.get(row.id) : undefined;
  }

  person = (id: string | null): Person | null => {
    const p = id ? this.people.get(id) : undefined;
    return p ? { name: p.name, xHandle: p.xHandle } : null;
  };

  participantCount(mission: string): number {
    let n = 0;
    for (const p of this.people.values()) if (p.mission === mission) n++;
    return n;
  }

  invite(code: string): { code: string; mission: string; ownerId: string | null } | undefined {
    const r = this.db.prepare("SELECT code, mission, owner_id FROM pf_invites WHERE code = ?").get(code) as
      | { code: string; mission: string; owner_id: string | null }
      | undefined;
    return r && this.missions.has(r.mission) ? { code: r.code, mission: r.mission, ownerId: r.owner_id } : undefined;
  }

  /**
   * Artifact an invite leads to: for the first contribution kind that goes to the inviter, the inviter's
   * artifact (root invite: `extra[0]`); otherwise the artifact of the first singleton kind.
   */
  inviteTarget(inv: { mission: string; ownerId: string | null }): string | null {
    const m = this.mission(inv.mission);
    const kinds = Object.values(m.json.contributions);
    const kind = kinds.find((c) => c.target === "inviter");
    if (!kind) {
      const single = kinds.find((c) => c.target === "singleton");
      return single ? (m.json.artifacts[single.artifact].id ?? single.artifact) : null;
    }
    if (!inv.ownerId) return m.json.artifacts[kind.artifact].extra?.[0]?.id ?? null;
    const row = this.db.prepare("SELECT id FROM pf_artifacts WHERE owner_id = ? AND type = ?").get(inv.ownerId, kind.artifact) as { id: string } | undefined;
    return row?.id ?? null;
  }

  setNotes(participantId: string, notes: Record<string, unknown>): void {
    const p = this.people.get(participantId);
    if (!p) return;
    p.notes = { ...p.notes, ...notes };
    this.db.prepare("UPDATE pf_participants SET notes = ? WHERE id = ?").run(JSON.stringify(p.notes), p.id);
  }

  setStatus(participantId: string, status: "active" | "stopped"): void {
    this.db.prepare("UPDATE pf_participants SET status = ? WHERE id = ?").run(status, participantId);
    const p = this.people.get(participantId);
    if (p) p.status = status;
    this.release(participantId);
  }

  join(body: unknown, origin: string): Out & { participant?: ParticipantInfo; view?: JoinView } {
    const t0 = performance.now();
    if (!body || typeof body !== "object" || Array.isArray(body)) return err(422, "invalid", "Body must be a JSON object.");
    const input: Record<string, unknown> = { ...(body as Record<string, unknown>) };
    if (typeof input.invite !== "string" || !input.invite) return err(422, "invalid", "invite: must be the invite code from the link.");
    const inv = this.invite(input.invite);
    const log = (result: number, extra: Record<string, unknown> = {}) =>
      logWrite({ op: "join", invite: input.invite, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });
    if (!inv) {
      log(404);
      return err(404, "invite_not_found", "Unknown invite code. Ask the person who sent the link for a new one.");
    }
    const m = this.mission(inv.mission);
    for (const f of ["name", "agent", "xHandle"]) if (typeof input[f] === "string") input[f] = (input[f] as string).trim();
    if (typeof input.xHandle === "string") input.xHandle = input.xHandle.replace(/^@/, "");
    if (!m.join.validate(input)) return err(422, "invalid", schemaMessage(m.join.validate.errors, "body"));
    if (this.isClosed(m)) {
      log(423);
      return missionClosed();
    }
    const { invite: _i, name, xHandle, agent, ...rest } = input;
    let data: Record<string, unknown> = rest;
    const jctx = { now: nowIso(), assets: m.assets, seed: randomSeed(), newId };
    for (const rule of m.join.rules) {
      const r = rule(jctx, data);
      if (!r.ok) {
        log(422, { code: r.code });
        return err(422, r.code, r.message, r.hint === undefined ? {} : { hint: r.hint });
      }
      data = { ...data, ...r.data };
    }

    const suffix = newParticipantSuffix();
    const token = newToken();
    const p: ParticipantInfo = {
      id: `p_${suffix}`,
      mission: m.id,
      name: name as string,
      xHandle: (xHandle as string) || null,
      agent: (agent as string) || null,
      inviteCode: inv.code,
      invitedBy: inv.ownerId,
      ownInviteCode: newInviteCode(),
      deliveryKey: newDeliveryKey(),
      status: "active",
      data,
      notes: {},
      createdAt: nowIso(),
    };
    const db = this.db;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO pf_participants (id, mission, token_hash, name, x_handle, agent, invite_code, invited_by, own_invite_code,
           delivery_key, status, data, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?)`,
      ).run(p.id, m.id, hashToken(token), p.name, p.xHandle, p.agent, p.inviteCode, p.invitedBy, p.ownInviteCode,
        p.deliveryKey, p.status, JSON.stringify(p.data), p.createdAt);
      db.prepare("INSERT INTO pf_invites (code, mission, owner_id) VALUES (?, ?, ?)").run(p.ownInviteCode, m.id, p.id);
      this.people.set(p.id, p);
      for (const [type, a] of Object.entries(m.json.artifacts)) {
        if (a.scope === "perParticipant") this.createArtifact(m, type, `${a.idPrefix ?? `${type}_`}${suffix}`, p.id, null);
      }
      this.event(m.id, { type: "joined", name: p.name });
    })();
    log(201, { who: p.id });
    const view: JoinView = {
      token,
      participant: { id: p.id, name: p.name },
      mission: m.id,
      targets: this.targets(p),
      own: Object.fromEntries(
        Object.entries(this.ownArtifacts(p)).map(([type, id]) => [type, { id, url: this.artifactUrl(origin, { mission: m.id, type, id }) }]),
      ),
      inviteUrl: `${origin}/i/${p.ownInviteCode}`,
      deliveryUrl: `${origin}/d/${p.deliveryKey}`,
      deliveryAt: m.deliveryAt?.toISOString() ?? null,
      data: p.data,
    };
    return { status: 201, body: m.present?.join ? m.present.join(view, p) : view, participant: p, view };
  }

  private targets(p: ParticipantInfo): JoinView["targets"] {
    const out: JoinView["targets"] = {};
    for (const kind of Object.keys(this.mission(p.mission).json.contributions)) {
      const id = this.targetOf(p, kind);
      const a = id ? this.artifact(id) : undefined;
      if (a) out[kind] = { artifactId: a.id, ownerName: this.ownerName(a) };
    }
    return out;
  }

  // ---------- holds ----------

  private holdsOn(artifactId: string, participantId: string | null): Ctx["holds"] {
    const now = clock.now().toISOString();
    const mine: Hold[] = [];
    const others: Hold[] = [];
    for (const [k, h] of this.holds) {
      if (h.until <= now) {
        this.holds.delete(k);
        continue;
      }
      if (h.artifactId !== artifactId) continue;
      (h.participantId === participantId ? mine : others).push({ key: h.key, item: h.item, until: h.until });
    }
    return { mine, others };
  }

  /** A participant holds only the items of their latest read. */
  private hold(p: ParticipantInfo, a: ArtifactRec, items: { key: string; item: unknown }[]): void {
    this.release(p.id);
    const secs = this.mission(a.mission).json.limits?.holdSeconds ?? 120;
    const until = new Date(clock.now().getTime() + secs * 1000).toISOString();
    for (const { key, item } of items) {
      const k = `${a.id}|${key}`;
      if (!this.holds.has(k)) this.holds.set(k, { participantId: p.id, artifactId: a.id, key, item, until });
    }
  }

  private release(participantId: string): void {
    for (const [k, h] of this.holds) if (h.participantId === participantId) this.holds.delete(k);
  }

  // ---------- rule context ----------

  private ctx(a: ArtifactRec, p: ParticipantInfo | null, extra: Partial<Ctx> = {}, origin = ""): Ctx {
    const m = this.mission(a.mission);
    return {
      now: nowIso(),
      origin,
      mission: m.id,
      participant: p ? { id: p.id, name: p.name, xHandle: p.xHandle, invitedBy: p.invitedBy, data: p.data, notes: p.notes } : null,
      artifact: { id: a.id, type: a.type, version: a.version, ownerId: a.ownerId, owner: this.person(a.ownerId), title: a.title },
      assets: m.assets,
      seed: p ? hash32(`${p.id}:${a.version}`) : randomSeed(),
      holds: this.holdsOn(a.id, p?.id ?? null),
      query: {},
      person: this.person,
      ...extra,
    };
  }

  // ---------- reads ----------

  /** Bot view of an artifact (`view` of its module) plus the version. */
  read(artifactId: string, p: ParticipantInfo | null, query: Record<string, string>, origin: string): Out & { version?: number } {
    const a = this.artifact(artifactId);
    if (!a || (p && p.mission !== a.mission)) return err(404, "artifact_not_found", "Unknown artifact id.");
    const v = this.module(a).view(this.ctx(a, p, { query }, origin), a.state);
    if ("error" in v) return err(v.error.status, v.error.code, v.error.message);
    if (p && v.notes) this.setNotes(p.id, v.notes);
    if (p && v.hold) this.hold(p, a, v.hold);
    return { status: 200, body: v.body, version: a.version };
  }

  publicRead(artifactId: string, origin: string): Out {
    const a = this.artifact(artifactId);
    if (!a) return err(404, "artifact_not_found", "Unknown artifact id.");
    return { status: 200, body: this.module(a).publicView(this.ctx(a, null, {}, origin), a.state) };
  }

  // ---------- contributions (docs/plan/platforma.md, section 5) ----------

  contribute(p: ParticipantInfo, artifactId: string, input: ContributionInput, opts: ContributeOptions): Out {
    const t0 = performance.now();
    const m = this.mission(p.mission);
    const key = typeof input.idempotencyKey === "string" ? input.idempotencyKey : "";
    const base = input.base;
    const log = (result: number | string, extra: Record<string, unknown> = {}) =>
      logWrite({ op: input.kind, artifact: artifactId, who: p.id, key, base, result, ...extra, ms: +(performance.now() - t0).toFixed(1) });
    const record = (status: number, result: "conflict" | "rejected", code: string) =>
      this.db
        .prepare(
          `INSERT INTO pf_contributions (mission, artifact_id, participant_id, kind, idempotency_key, base, result, code, status, payload, task_id, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(m.id, artifactId, p.id, input.kind, key, typeof base === "number" ? base : null, result, code, status,
          JSON.stringify(input.payload ?? null), opts.taskId ?? null, nowIso());
    const reject = (status: number, code: string, message: string, extra: Record<string, unknown> = {}, logCode = code) => {
      record(status, status === 409 ? "conflict" : "rejected", logCode);
      log(status, { code: logCode });
      return err(status, code, message, extra);
    };

    // 2. Deadline
    if (this.isClosed(m)) {
      log(423);
      return missionClosed();
    }
    // 5. Envelope, kind and payload schema
    const c = m.contributions[input.kind];
    if (!c) return err(422, "invalid", `kind: unknown contribution kind "${input.kind}".`);
    if (!Number.isInteger(base) || (base as number) < 0) return err(422, "invalid", "base: must be the version you read (integer >= 0).");
    if (!key || key.length > 64) return err(422, "invalid", "idempotencyKey: must be a string of 1-64 characters.");
    const payloadName = opts.payloadName ?? "payload";
    if (!c.validate(input.payload)) return err(422, "invalid", schemaMessage(c.validate.errors, payloadName));
    // 6. Idempotency: same key again returns the stored answer
    const prior = this.db
      .prepare("SELECT response FROM pf_contributions WHERE participant_id = ? AND idempotency_key = ? AND result = 'accepted'")
      .get(p.id, key) as { response: string } | undefined;
    if (prior) {
      log(200, { replay: true });
      return { status: 200, body: JSON.parse(prior.response) };
    }
    // 7. Target
    const a = this.artifact(artifactId);
    if (!a || a.mission !== m.id) return err(404, "artifact_not_found", "Unknown artifact id.");
    const target = this.targetOf(p, input.kind);
    if (a.type !== c.json.artifact || artifactId !== target) {
      return reject(403, "not_allowed", `You can make a "${input.kind}" contribution only to ${target}.`, {}, "wrong_target");
    }
    // 8. Count and task
    if (c.json.perParticipant !== undefined) {
      const done = this.db
        .prepare("SELECT id FROM pf_contributions WHERE participant_id = ? AND kind = ? AND result = 'accepted' ORDER BY seq")
        .all(p.id, input.kind) as { id: string }[];
      if (done.length >= c.json.perParticipant) {
        return reject(403, "not_allowed", `You already made your ${c.json.perParticipant} "${input.kind}" contribution(s) (${done.map((d) => d.id).join(", ")}).`, {}, "limit");
      }
    }
    let task: { id: string; data: unknown } | undefined;
    if (c.json.requiresTask) {
      const t = opts.taskId ? this.openTask(p, opts.taskId) : undefined;
      if (!t || t.kind !== input.kind || t.artifactId !== artifactId) {
        return reject(403, "not_allowed", `A "${input.kind}" contribution needs an open task from GET /api/tasks.`, {}, "no_task");
      }
      task = { id: t.id, data: t.data };
    }
    // 9. Version
    if ((base as number) > a.version) {
      return reject(422, "invalid", `base ${base} is newer than the current version ${a.version}.`, { current: { version: a.version } }, "invalid_base");
    }
    // 10. Rule on the current state
    const id = newId(c.json.idPrefix ?? "c_");
    const ctx = this.ctx(a, p, { contributionId: id, base: base as number, ...(task ? { task } : {}) }, opts.origin);
    const res = this.module(a).apply(ctx, a.state, input.kind, input.payload);
    if (res.notes) this.setNotes(p.id, res.notes);
    // 11. Rejection: a clash with something newer than `base` is a version conflict
    if (!res.ok) {
      const current = { version: a.version };
      if (res.conflictsWith?.length) {
        const newer = this.db
          .prepare(`SELECT id FROM pf_contributions WHERE artifact_id = ? AND result = 'accepted' AND version > ? AND id IN (${res.conflictsWith.map(() => "?").join(",")})`)
          .all(a.id, base, ...res.conflictsWith) as { id: string }[];
        if (newer.length) {
          const code = c.json.conflictCode ?? "version_conflict";
          record(409, "conflict", `clash:${newer.map((n) => n.id).join(",")}`);
          log(409, { with: newer.map((n) => n.id) });
          return err(409, code, res.conflictMessage ?? "Your proposal clashes with a change made after your base version. Read again and propose again.", { current });
        }
      }
      record(422, "rejected", res.code);
      log(422, { code: res.code, ...res.details, ...(res.hint === undefined ? {} : { hint: res.hint }) });
      return err(422, res.code, res.message, { ...res.details, ...(res.hint === undefined ? {} : { hint: res.hint }), current });
    }
    // 12. Acceptance
    const mod = this.module(a);
    const version = a.version + 1;
    const response = { id, kind: input.kind, artifactId: a.id, version, computed: res.computed ?? {} };
    const at = nowIso();
    const db = this.db;
    try {
      db.transaction(() => {
        db.prepare(
          `INSERT INTO pf_contributions (id, mission, artifact_id, participant_id, kind, idempotency_key, base, version, result, status, payload, response, task_id, at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'accepted', 201, ?, ?, ?, ?)`,
        ).run(id, m.id, a.id, p.id, input.kind, key, base, version, JSON.stringify(input.payload), JSON.stringify(response), task?.id ?? null, at);
        db.prepare("UPDATE pf_artifacts SET version = ?, state = ? WHERE id = ?").run(version, JSON.stringify(mod.serialize ? mod.serialize(res.state) : res.state), a.id);
        for (const e of res.events ?? []) this.event(m.id, e);
        for (const t of res.tasks ?? []) this.offerTask(m.id, a.id, t);
        if (task) db.prepare("UPDATE pf_tasks SET done_by = ? WHERE id = ?").run(id, task.id);
      })();
    } catch (e) {
      // The rule may have changed the cached state in place: reload it from the database.
      this.artifacts.delete(a.id);
      throw e;
    }
    a.version = version;
    a.state = res.state;
    this.release(p.id);
    log(201, { id, version, rebase: (base as number) < version - 1 });
    return { status: 201, body: response };
  }

  /** Contribution by the platform itself (seeding, tools). Skips participant checks. */
  contributeAsSystem(artifactId: string, kind: string, payload: unknown, id = newId("sys_")): Out {
    const a = this.artifact(artifactId);
    if (!a) return err(404, "artifact_not_found", "Unknown artifact id.");
    const mod = this.module(a);
    const res = mod.apply(this.ctx(a, null, { contributionId: id, base: a.version }), a.state, kind, payload);
    if (!res.ok) return err(422, res.code, res.message, { ...res.details });
    const version = a.version + 1;
    const db = this.db;
    db.transaction(() => {
      db.prepare(
        `INSERT INTO pf_contributions (id, mission, artifact_id, participant_id, kind, base, version, result, status, payload, response, at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 'accepted', 201, ?, '{}', ?)`,
      ).run(id, a.mission, a.id, kind, a.version, version, JSON.stringify(payload), nowIso());
      db.prepare("UPDATE pf_artifacts SET version = ?, state = ? WHERE id = ?").run(version, JSON.stringify(mod.serialize ? mod.serialize(res.state) : res.state), a.id);
      for (const e of res.events ?? []) this.event(a.mission, e);
    })();
    a.version = version;
    a.state = res.state;
    return { status: 201, body: { id, version, computed: res.computed ?? {} } };
  }

  /** Accepted contributions of a participant, oldest first. */
  contributionsOf(participantId: string): ContributionInfo[] {
    const rows = this.db
      .prepare("SELECT id, kind, artifact_id, version, at, response FROM pf_contributions WHERE participant_id = ? AND result = 'accepted' ORDER BY seq")
      .all(participantId) as { id: string; kind: string; artifact_id: string; version: number; at: string; response: string }[];
    return rows.map((r) => ({ id: r.id, kind: r.kind, artifactId: r.artifact_id, version: r.version, at: r.at, computed: JSON.parse(r.response).computed ?? {} }));
  }

  /** Number of accepted contributions, optionally of one kind or on one artifact. */
  contributionCount(mission: string, f: { kind?: string; artifactId?: string } = {}): number {
    return (
      this.db
        .prepare(
          `SELECT COUNT(*) AS n FROM pf_contributions WHERE mission = ? AND result = 'accepted'
           AND (? IS NULL OR kind = ?) AND (? IS NULL OR artifact_id = ?)`,
        )
        .get(mission, f.kind ?? null, f.kind ?? null, f.artifactId ?? null, f.artifactId ?? null) as { n: number }
    ).n;
  }

  /** People who contributed to an artifact, oldest first, each once. */
  contributors(artifactId: string): Person[] {
    const rows = this.db
      .prepare("SELECT participant_id FROM pf_contributions WHERE artifact_id = ? AND result = 'accepted' AND participant_id IS NOT NULL ORDER BY seq")
      .all(artifactId) as { participant_id: string }[];
    const seen = new Set<string>();
    const out: Person[] = [];
    for (const r of rows) {
      if (seen.has(r.participant_id)) continue;
      seen.add(r.participant_id);
      const p = this.person(r.participant_id);
      if (p) out.push(p);
    }
    return out;
  }

  me(p: ParticipantInfo, origin: string): MeView {
    const m = this.mission(p.mission);
    const closed = this.isClosed(m);
    const contributions = this.contributionsOf(p.id);
    const remaining: Record<string, number> = {};
    for (const [kind, c] of Object.entries(m.json.contributions)) {
      if (c.perParticipant === undefined) continue;
      remaining[kind] = closed ? 0 : Math.max(0, c.perParticipant - contributions.filter((x) => x.kind === kind).length);
    }
    const own: MeView["own"] = {};
    for (const [type, id] of Object.entries(this.ownArtifacts(p))) {
      own[type] = { id, url: this.artifactUrl(origin, { mission: m.id, type, id }), contributions: this.contributionCount(m.id, { artifactId: id }) };
    }
    const inviteUrl = `${origin}/i/${p.ownInviteCode}`;
    const ownIds = Object.values(own);
    const view: MeView = {
      participant: { id: p.id, name: p.name, xHandle: p.xHandle, status: p.status },
      mission: m.id,
      contributions,
      remaining,
      closed,
      targets: this.targets(p),
      own,
      inviteUrl,
      deliveryUrl: `${origin}/d/${p.deliveryKey}`,
      deliveryAt: m.deliveryAt?.toISOString() ?? null,
    };
    if (m.share) {
      const input: ShareInput = {
        inviter: this.person(p.invitedBy),
        inviteUrl,
        ownUrl: ownIds[0]?.url ?? null,
        ownId: ownIds[0]?.id ?? null,
        helpers: ownIds.flatMap((o) => this.contributors(o.id)),
        agent: p.agent,
        origin,
        now: clock.now(),
        deliveryAt: m.deliveryAt ?? null,
        contributions: contributions.map((c) => ({ kind: c.kind, id: c.id, artifactId: c.artifactId })),
      };
      view.shareTexts = m.share.shareTexts(input);
      if (m.share.share) view.share = m.share.share(input);
    }
    return view;
  }

  meBody(p: ParticipantInfo, origin: string): unknown {
    const view = this.me(p, origin);
    const present = this.mission(p.mission).present;
    return present?.me ? present.me(view, p) : view;
  }

  // ---------- tasks ----------

  private offerTask(mission: string, artifactId: string, t: TaskOffer): void {
    const lease = t.leaseMinutes ? new Date(clock.now().getTime() + t.leaseMinutes * 60_000).toISOString() : null;
    this.db
      .prepare("INSERT INTO pf_tasks (id, mission, participant_id, kind, artifact_id, data, lease_until, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(newId("t_"), mission, t.participantId, t.kind, artifactId, JSON.stringify(t.data ?? null), lease, nowIso());
  }

  /** Open tasks for a participant (own or for anyone in the mission, lease not over). */
  tasks(p: ParticipantInfo): { id: string; kind: string; artifactId: string; data: unknown; leaseUntil: string | null }[] {
    const rows = this.db
      .prepare(
        `SELECT id, kind, artifact_id, data, lease_until FROM pf_tasks WHERE mission = ? AND done_by IS NULL
         AND (participant_id IS NULL OR participant_id = ?) AND (lease_until IS NULL OR lease_until > ?) ORDER BY created_at`,
      )
      .all(p.mission, p.id, nowIso()) as { id: string; kind: string; artifact_id: string; data: string; lease_until: string | null }[];
    return rows.map((r) => ({ id: r.id, kind: r.kind, artifactId: r.artifact_id, data: parse(r.data), leaseUntil: r.lease_until }));
  }

  private openTask(p: ParticipantInfo, id: string) {
    return this.tasks(p).find((t) => t.id === id);
  }

  // ---------- events ----------

  event(mission: string, e: EventOut): void {
    const { type, ...data } = e;
    this.db.prepare("INSERT INTO pf_events (mission, type, at, data) VALUES (?, ?, ?, ?)").run(mission, type, nowIso(), JSON.stringify(data));
  }

  events(mission: string, since: number, limit = 500): { seq: number; events: Record<string, unknown>[] } {
    const rows = this.db
      .prepare("SELECT seq, type, at, data FROM pf_events WHERE mission = ? AND seq > ? ORDER BY seq LIMIT ?")
      .all(mission, since, limit) as { seq: number; type: string; at: string; data: string }[];
    const last = (this.db.prepare("SELECT COALESCE(MAX(seq), 0) AS s FROM pf_events WHERE mission = ?").get(mission) as { s: number }).s;
    const events = rows.map((r) => {
      const e: Record<string, unknown> = { seq: r.seq, type: r.type, at: r.at };
      for (const [k, v] of Object.entries(JSON.parse(r.data))) if (v !== null && v !== undefined && v !== "") e[k] = v;
      return e;
    });
    // No news: echo `since`, but never beyond the last event (e.g. after a database reset).
    return { seq: rows.length ? rows[rows.length - 1].seq : Math.max(0, Math.min(since, last)), events };
  }
}

export const missionClosed = () =>
  err(423, "mission_closed", "The mission is closed. The edition is frozen and no more contributions are accepted.");
