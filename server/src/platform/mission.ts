/** Loads missions/<id>/mission.json with its schemas (ajv, JSON Schema 2020-12), rules, assets and brief. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import Ajv2020Import, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020.js";
import type {
  ArtifactJson,
  ArtifactModule,
  ContributionJson,
  JoinRule,
  MissionJson,
  PresentModule,
  SchemaRef,
  ShareModule,
} from "./types.js";

// CommonJS package under NodeNext: the class is the `default` of the default import.
type AjvClass = typeof Ajv2020Import.default;
const Ajv2020: AjvClass = ((Ajv2020Import as unknown as { default?: AjvClass }).default ?? Ajv2020Import) as AjvClass;

export interface Mission {
  id: string;
  dir: string;
  json: MissionJson;
  deadline: Date;
  deliveryAt: Date | null;
  brief: string;
  limits: { requestsPerMinute: number; maxBodyBytes: number };
  assets: Record<string, unknown>;
  join: { validate: ValidateFunction; rules: JoinRule[] };
  artifacts: Record<string, { json: ArtifactJson; module: ArtifactModule }>;
  contributions: Record<string, { json: ContributionJson; validate: ValidateFunction }>;
  share?: ShareModule;
  present?: PresentModule;
}

/** "payload.t: must be <= 1; payload: must have required property 'tip'" */
export function schemaMessage(errors: ErrorObject[] | null | undefined, root: string): string {
  return (errors ?? [])
    .map((e) => {
      const path = [root, ...e.instancePath.split("/").filter(Boolean)].join(".");
      const allowed = e.keyword === "enum" ? ` (${(e.params as { allowedValues: unknown[] }).allowedValues.join(", ")})` : "";
      return `${path}: ${e.message ?? "invalid"}${allowed}`;
    })
    .join("; ");
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

async function importExport(dir: string, ref: string): Promise<unknown> {
  const [file, name] = ref.split("#");
  const mod = (await import(pathToFileURL(resolve(dir, file)).href)) as Record<string, unknown>;
  if (!name) return mod;
  if (!(name in mod)) throw new Error(`${ref}: no export "${name}"`);
  return mod[name];
}

export async function loadMission(dir: string): Promise<Mission> {
  dir = resolve(dir);
  const json = readJson(join(dir, "mission.json")) as MissionJson;
  const ajv = new Ajv2020({ allErrors: true, useDefaults: true, strict: false });
  const schema = (ref: SchemaRef) => ajv.compile("$ref" in ref && typeof ref.$ref === "string" ? (readJson(join(dir, ref.$ref)) as object) : ref);

  for (const field of ["id", "brief", "rootInvite", "deadline", "join", "artifacts", "contributions"] as const) {
    if (!json[field]) throw new Error(`${dir}/mission.json: missing "${field}"`);
  }
  const assets: Record<string, unknown> = {};
  for (const a of json.join.assets ?? []) {
    const text = readFileSync(join(dir, a), "utf8");
    assets[a] = /\.(geo)?json$/.test(a) ? JSON.parse(text) : text;
  }
  const artifacts: Mission["artifacts"] = {};
  for (const [type, a] of Object.entries(json.artifacts)) {
    artifacts[type] = { json: a, module: (await importExport(dir, a.module)) as ArtifactModule };
  }
  const contributions: Mission["contributions"] = {};
  for (const [kind, c] of Object.entries(json.contributions)) {
    if (!artifacts[c.artifact]) throw new Error(`${json.id}: contribution "${kind}" points to unknown artifact "${c.artifact}"`);
    contributions[kind] = { json: c, validate: schema(c.schema) };
  }
  return {
    id: json.id,
    dir,
    json,
    deadline: new Date(json.deadline),
    deliveryAt: json.delivery?.at ? new Date(json.delivery.at) : null,
    brief: readFileSync(join(dir, json.brief), "utf8"),
    limits: { requestsPerMinute: json.limits?.requestsPerMinute ?? 30, maxBodyBytes: json.limits?.maxBodyBytes ?? 16 * 1024 },
    assets,
    join: {
      validate: schema(json.join.schema),
      rules: await Promise.all((json.join.rules ?? []).map(async (r) => (await importExport(dir, r)) as JoinRule)),
    },
    artifacts,
    contributions,
    share: json.share ? ((await importExport(dir, json.share)) as ShareModule) : undefined,
    present: json.present ? ((await importExport(dir, json.present)) as PresentModule) : undefined,
  };
}

/** All missions in `root` (every folder with a mission.json), optionally only the listed ids. */
export async function loadMissions(root: string, only?: string[]): Promise<Mission[]> {
  const ids = readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(root, d.name, "mission.json")))
    .map((d) => d.name)
    .filter((id) => !only || only.includes(id))
    .sort();
  const missions = await Promise.all(ids.map((id) => loadMission(join(root, id))));
  const seen = new Set<string>();
  for (const m of missions) {
    for (const id of [m.json.rootInvite, ...Object.entries(m.json.artifacts).flatMap(([t, a]) => (a.scope === "singleton" ? [a.id ?? t] : (a.extra ?? []).map((e) => e.id)))]) {
      if (seen.has(id)) throw new Error(`duplicate id "${id}" across missions`);
      seen.add(id);
    }
  }
  return missions;
}
