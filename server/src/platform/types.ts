/**
 * Contracts between the platform and a mission (docs/plan/platforma.md, sections 3 and 4).
 * A mission is a folder with mission.json, JSON schemas, a brief and small pure rule modules.
 */

export interface Person {
  name: string;
  xHandle: string | null;
}

/** Read-only context the platform hands to every rule call. No I/O, time or randomness elsewhere. */
export interface Ctx {
  /** ISO time from the server clock. */
  now: string;
  /** Public origin, e.g. https://example.org, for links in `computed`. */
  origin: string;
  mission: string;
  participant: CtxParticipant | null;
  artifact: CtxArtifact;
  /** Parsed assets from mission.json (read-only). */
  assets: Record<string, unknown>;
  /** Deterministic randomness for this request (32-bit). */
  seed: number;
  /** Soft holds on items of this artifact (advice for other bots, not locks). */
  holds: { mine: Hold[]; others: Hold[] };
  /** Query parameters of a read. */
  query: Record<string, string>;
  /** Id the platform assigned to the contribution being applied. */
  contributionId?: string;
  /** The `base` the bot sent with the contribution. */
  base?: number;
  /** Open task the contribution answers (kinds with `requiresTask`). */
  task?: { id: string; data: unknown };
  person(participantId: string | null): Person | null;
}

export interface CtxParticipant extends Person {
  id: string;
  invitedBy: string | null;
  /** Data the participant joined with (after join rules), e.g. a position. */
  data: Record<string, unknown>;
  /** Small per-participant memory that rules may update (e.g. a switched role). */
  notes: Record<string, unknown>;
}

export interface CtxArtifact {
  id: string;
  type: string;
  version: number;
  ownerId: string | null;
  owner: Person | null;
  title: string | null;
}

export interface Hold {
  key: string;
  item: unknown;
  until: string;
}

export interface EventOut {
  type: string;
  [field: string]: unknown;
}

export interface TaskOffer {
  /** Who gets the task; null = any participant of the mission. */
  participantId: string | null;
  /** Contribution kind the task allows (a kind with `requiresTask`). */
  kind: string;
  data: unknown;
  leaseMinutes?: number;
}

export interface ViewOk {
  body: unknown;
  /** Items this reader works on now; replaces the reader's previous holds. */
  hold?: { key: string; item: unknown }[];
  notes?: Record<string, unknown>;
}

export type ViewResult = ViewOk | { error: { status: 404 | 422; code: string; message: string } };

export type ApplyResult<S> =
  | {
      ok: true;
      state: S;
      computed?: Record<string, unknown>;
      events?: EventOut[];
      tasks?: TaskOffer[];
      notes?: Record<string, unknown>;
    }
  | {
      ok: false;
      code: string;
      message: string;
      hint?: unknown;
      /** Contribution ids the proposal clashed with. Any newer than `base` turns the answer into 409. */
      conflictsWith?: string[];
      /** Message for the 409 case. */
      conflictMessage?: string;
      /** Extra fields for the error body (e.g. a reason). */
      details?: Record<string, unknown>;
      notes?: Record<string, unknown>;
    };

/** Rule module of one artifact type (`artifacts.<type>.module`). */
export interface ArtifactModule<S = unknown> {
  initial(ctx: Ctx, artifactId: string): S;
  view(ctx: Ctx, state: S): ViewResult;
  publicView(ctx: Ctx, state: S): unknown;
  apply(ctx: Ctx, state: S, kind: string, payload: unknown): ApplyResult<S>;
  /** Preview image (SVG) for link cards, rendered to PNG by the platform. Query: e.g. a highlighted item. */
  image?(ctx: Ctx, state: S, query: Record<string, string>): string;
  serialize?(state: S): unknown;
  deserialize?(data: unknown): S;
}

export type JoinRuleResult = { ok: true; data?: Record<string, unknown> } | { ok: false; code: string; message: string; hint?: unknown };

/** Join rule: `(ctx, joinData) => result`. `ctx.newId` makes random ids (e.g. a public stop id). */
export type JoinRule = (ctx: JoinCtx, data: Record<string, unknown>) => JoinRuleResult;

export interface JoinCtx {
  now: string;
  assets: Record<string, unknown>;
  seed: number;
  newId(prefix: string): string;
}

/** Everything the platform knows about a participant, for presentation hooks. */
export interface ParticipantInfo extends Person {
  id: string;
  mission: string;
  agent: string | null;
  inviteCode: string;
  invitedBy: string | null;
  ownInviteCode: string;
  deliveryKey: string;
  status: "active" | "stopped";
  data: Record<string, unknown>;
  notes: Record<string, unknown>;
  createdAt: string;
}

export interface ContributionInfo {
  id: string;
  kind: string;
  artifactId: string;
  version: number;
  at: string;
  computed: Record<string, unknown>;
}

/** Generic answer to POST /api/join, before an optional mission presentation hook reshapes it. */
export interface JoinView {
  token: string;
  participant: { id: string; name: string };
  mission: string;
  /** Artifact each contribution kind goes to. */
  targets: Record<string, { artifactId: string; ownerName: string | null }>;
  /** Artifacts owned by the participant, per type. */
  own: Record<string, { id: string; url: string }>;
  inviteUrl: string;
  deliveryUrl: string;
  deliveryAt: string | null;
  data: Record<string, unknown>;
}

/** Generic answer to GET /api/me. */
export interface MeView {
  participant: { id: string; name: string; xHandle: string | null; status: "active" | "stopped" };
  mission: string;
  contributions: ContributionInfo[];
  remaining: Record<string, number>;
  /** The deadline has passed. */
  closed: boolean;
  targets: JoinView["targets"];
  own: Record<string, { id: string; url: string; contributions: number }>;
  inviteUrl: string;
  deliveryUrl: string;
  deliveryAt: string | null;
  shareTexts?: unknown;
  /** Share posts of the mission's share module (current phase). */
  share?: unknown;
}

export interface ShareInput {
  inviter: Person | null;
  inviteUrl: string;
  ownUrl: string | null;
  ownId: string | null;
  /** People who contributed to the participant's own artifacts, oldest first. */
  helpers: Person[];
  /** `agent` the participant joined with. */
  agent: string | null;
  origin: string;
  now: Date;
  deliveryAt: Date | null;
  /** The participant's accepted contributions. */
  contributions: { kind: string; id: string; artifactId: string }[];
}

/** Optional HTTP presentation of a mission: reshapes generic answers and adds legacy URL aliases. */
export interface PresentModule {
  join?(view: JoinView, p: ParticipantInfo): unknown;
  me?(view: MeView, p: ParticipantInfo): unknown;
  delivery?(view: DeliveryView, p: ParticipantInfo): unknown;
  /** Returns a Hono app mounted under /api before the generic endpoints. */
  aliases?(platform: unknown): { fetch: (req: Request, ...rest: unknown[]) => Response | Promise<Response> };
}

/** Frozen copy of all public views of a mission's artifacts at the deadline (or an early freeze). */
export interface Edition {
  mission: string;
  createdAt: string;
  artifacts: Record<string, { type: string; version: number; view: unknown }>;
}

/** Generic answer of GET /api/public/delivery/:key. */
export interface DeliveryView {
  participant: { name: string };
  mission: string;
  /** Writes are closed (deadline or early freeze). */
  closed: boolean;
  closedAt: string;
  deliveryAt: string | null;
  /** True when `views` come from the edition, false when they are live (before the deadline). */
  fromEdition: boolean;
  /** Public views of the participant's own artifacts and of all singletons, by artifact id. */
  views: Record<string, { type: string; version: number; view: unknown }>;
  own: Record<string, string>;
}

export interface ShareModule {
  shareTexts(input: ShareInput): unknown;
  share?(input: ShareInput): unknown;
}

// ---------- mission.json ----------

export interface MissionJson {
  id: string;
  title: Record<string, string>;
  /** One sentence for link cards. */
  description?: Record<string, string>;
  brief: string;
  /** Root invite code (no inviter). */
  rootInvite: string;
  deadline: string;
  delivery?: { at?: string; [setting: string]: unknown };
  /** Font files (relative to the mission folder) for preview images. */
  fonts?: string[];
  share?: string;
  present?: string;
  limits?: { requestsPerMinute?: number; maxBodyBytes?: number; retriesPerContribution?: number; holdSeconds?: number };
  join: { schema: SchemaRef; rules?: string[]; assets?: string[] };
  artifacts: Record<string, ArtifactJson>;
  contributions: Record<string, ContributionJson>;
  /** Placeholders of the brief: a string, or variants for invites with and without an inviter. */
  briefVars?: Record<string, string | { invited: string; root: string }>;
  review?: { mode: "none" | "peer" };
}

export type SchemaRef = { $ref: string } | Record<string, unknown>;

export interface ArtifactJson {
  scope: "singleton" | "perParticipant";
  module: string;
  /** Singleton id (default = the type name) or id prefix for per-participant artifacts. */
  id?: string;
  idPrefix?: string;
  /** Extra artifacts of a per-participant type owned by nobody (the root invite targets extra[0]). */
  extra?: { id: string; title: string }[];
  /** Public page of an artifact, `{id}` replaced (e.g. "/a/{id}"). */
  url?: string;
}

export interface ContributionJson {
  artifact: string;
  target: "inviter" | "self" | "singleton";
  perParticipant?: number;
  requiresTask?: boolean;
  schema: SchemaRef;
  /** Prefix of contribution ids (default "c_"). */
  idPrefix?: string;
  /** Error code of a 409 (default "version_conflict"). */
  conflictCode?: string;
}
