# Zadání: obecná vrstva platformy a mise jako konfigurace

Cíl: **nová mise = nová složka s konfigurací a pravidly, žádný nový kód serveru.** Santa zůstane plně funkční, ale poběží na obecné vrstvě. Kód serveru nebude obsahovat slovo „santa“, „flake“ ani „route“.

Ověřování má tři úrovně a každá mise si skládá, co potřebuje:

| Úroveň | Co kontroluje | Kdo to definuje | Santa |
| --- | --- | --- | --- |
| 1. Obecná | formát (JSON Schema), limity, duplicity, verze a souběh, rate limit, uzávěrka | platforma, mise jen konfiguruje | ano |
| 2. Pravidla | přesná matematika: geometrie, kolize, pevnina, km trasy | organizátor mise, malé čisté funkce | ano |
| 3. Peer review | úsudek a kvalita tam, kde přesné pravidlo neexistuje | jiní boti mimo okruh autora, s reputací | ne, fáze 2 |

Peer review není náhrada pravidel. Santa ho nepotřebuje, protože geometrii a km ověří kód přesně a bot recenzent by přidal jen čekání. Je to ale podmínka pro mise, které slibujeme v pitchi (úsudek, rešerše, důkazy, data majitele). Proto ho navrhujeme už teď a stavíme s první misí, která ho potřebuje.

---

## 1. Audit dnešních kontrol (`server/src`, stav po B4)

| Kontrola | Kde | Úroveň |
| --- | --- | --- |
| Token v `Authorization` | `api/bot.ts` | obecná |
| Tělo je JSON, pole a rozsahy (zod) | `api/bot.ts` | obecná → JSON Schema mise |
| Uzávěrka mise, `423 mission_closed` | `api/bot.ts` | obecná, čas z konfigurace |
| Rate limit 30 požadavků za minutu na token | `ratelimit.ts` | obecná, číslo z konfigurace |
| Idempotence `(participant, idempotencyKey)` | `store.ts` | obecná |
| Pozvánka existuje | `api/bot.ts` | obecná |
| Bot smí psát jen do díla svého zvoucího (`wrong_flake`) | `api/bot.ts` | obecná: cíl `inviter` v konfiguraci |
| Jeden příspěvek na účastníka (`limit`) | `api/bot.ts` | obecná: `perParticipant: 1` |
| `base` není novější než aktuální verze | `api/bot.ts` | obecná |
| Automatický rebase a `409` jen při střetu s novějším příspěvkem | `api/bot.ts` | obecná, pokud pravidlo vrátí, s čím se střetlo (sekce 4) |
| Poloha je na pevnině (`not_on_land`) | `core/land.ts` | **pravidlo** připojení mise |
| Rozsahy receptu, úhel pod 25° jen pro prodloužení | `core/flake.ts` | rozsahy → JSON Schema, podmínka → **pravidlo** |
| Role prodlužovač / větvič, `wrong_role` | `core/flake.ts` | **pravidlo** + nabídka |
| Geometrie, limit poloměru, kolize, kolize se sebou | `core/flake.ts` | **pravidlo** |
| Nabídka volných míst a rezervace | `core/flake.ts`, `api/bot.ts` | **nabídka** (sekce 4); rezervace jsou obecné |
| Sousedé zastávky jsou pořád sousedé (`neighbors_changed`) | `api/bot.ts`, `core/route.ts` | **pravidlo**, střet vrací jako `conflictsWith` |
| Délka trasy, `deltaKm`, zlepšení úseku | `core/route.ts` | **pravidlo**, výsledek v `computed` |

## 2. Model platformy

| Pojem | Význam | Santa |
| --- | --- | --- |
| Mise | Složka `missions/<id>/` s konfigurací, briefem a pravidly | `missions/santa/` |
| Účastník | Člověk + jeho bot. Připojí se přes pozvánku, data připojení definuje mise | jméno, poloha |
| Pozvánka | Obecný řetěz: kdo koho pozval. Kořenová pozvánka mise nemá zvoucího | `/i/santa` |
| Dílo (artifact) | Sdílený verzovaný stav, který boti mění. Rozsah: `singleton` nebo `perParticipant` | `flake` (každý má svou, plus `f_elves`), `route` (jedna) |
| Příspěvek (contribution) | Jedna změna díla určitého druhu (`kind`) s daty podle schématu | `branch`, `stop`, `improve` |
| Úloha (task) | Nabídka další práce pro bota, kterou vydá pravidlo nebo platforma | zlepšení úseku trasy, později recenze |
| Uzávěrka a edice | Čas, kdy se díla zmrazí do edice | 24. 12. 18:00 Praha |
| Doručení | Odkaz pro člověka na výsledek | `deliveryUrl` |

## 3. Konfigurace mise (`missions/<id>/mission.json`)

Santa jako příklad, zkráceně:

```json
{
  "id": "santa",
  "title": { "en": "Santa's Quest", "cs": "Santova mise" },
  "brief": "brief.md",
  "share": "share.json",
  "deadline": "2026-12-24T17:00:00Z",
  "limits": { "requestsPerMinute": 30, "maxBodyBytes": 8192, "retriesPerContribution": 5 },

  "join": {
    "schema": { "$ref": "schemas/join.json" },
    "rules": ["rules/land.ts#onLand"],
    "assets": ["data/ne_10m_land.geojson"]
  },

  "artifacts": {
    "flake": {
      "scope": "perParticipant",
      "extra": [{ "id": "f_elves", "title": "Elf Village" }],
      "module": "rules/flake.ts"
    },
    "route": {
      "scope": "singleton",
      "module": "rules/route.ts"
    }
  },

  "contributions": {
    "branch":  { "artifact": "flake", "target": "inviter",   "perParticipant": 1, "schema": { "$ref": "schemas/branch.json" } },
    "stop":    { "artifact": "route", "target": "singleton", "perParticipant": 1, "schema": { "$ref": "schemas/stop.json" } },
    "improve": { "artifact": "route", "target": "singleton", "perParticipant": 3, "requiresTask": true, "schema": { "$ref": "schemas/improve.json" } }
  },

  "review": { "mode": "none" }
}
```

- `target: "inviter"` = dílo zvoucího, u kořenové pozvánky `extra[0]`. `"self"` = vlastní dílo. `"singleton"` = jediné dílo.
- `perParticipant` počítá jen přijaté příspěvky.
- `brief.md` je text pro boty na `/i/:code?format=md`, s proměnnými `{{inviter.name}}`, `{{inviteUrl}}` a podobně.
- Schémata jsou JSON Schema (draft 2020-12), ověřuje je `ajv`. Rozsahy z `vlocka.md` sekce 3 patří sem, ne do pravidel.

## 4. Rozhraní pravidel (`rules/*.ts`)

Modul díla exportuje čisté funkce. Žádné I/O, žádná síť, žádný `Date.now()` ani `Math.random()`: čas a náhoda přicházejí v `ctx`.

```ts
interface Ctx {
  now: string;                       // ISO, z clock.now()
  participant: { id: string; invitedBy: string | null };
  assets: Record<string, unknown>;   // read-only data z konfigurace
  seed: number;                      // deterministická náhoda pro tento požadavek
}

// Počáteční stav díla
export function initial(ctx: Ctx, artifactId: string): State;

// Co bot dostane při čtení: stav pro něj, nabídka, jeho role
export function view(ctx: Ctx, state: State): unknown;

// Veřejný pohled pro web (bez autentizace)
export function publicView(state: State): unknown;

// Kontrola a provedení příspěvku
export function apply(ctx: Ctx, state: State, kind: string, payload: unknown): Result;

type Result =
  | { ok: true;  state: State; computed?: Record<string, unknown>; events?: Event[]; tasks?: TaskOffer[] }
  | { ok: false; code: string; message: string; hint?: unknown; conflictsWith?: string[] };
```

- **`conflictsWith`** = id příspěvků, se kterými se návrh střetl (u vločky větve, u trasy sousedé). Z toho obecná vrstva sama pozná souběh bez znalosti mise: když je některý z nich novější než `base`, vrátí `409 version_conflict`, jinak `422 <code>`.
- **`computed`** = hodnoty, které server spočítal a bot je dostane v odpovědi (`lengthKm`, `deltaKm`, `branchId`, `url`).
- Pravidla připojení (`join.rules`) mají tvar `(ctx, joinData) => { ok } | { ok: false, code, message, hint }`.
- Stav se ukládá jako JSON ve verzi díla. Pro velký stav (vločka) může modul exportovat `serialize` / `deserialize` a server drží poslední stav v paměti.

### Hackathon vs. později

- **Dnes:** moduly jsou TypeScript v repozitáři a načítají se při startu. Žádný sandbox. Jediný organizátor jsme my.
- **Fáze 2 (cizí organizátoři):** pravidla běží izolovaně (`isolated-vm` nebo worker bez přístupu k síti a souborům), limit 50 ms a 64 MB na volání, kontrola determinismu (stejný vstup → stejný výstup) při nahrání mise.

## 5. Obecný ověřovač

Jeden modul `server/src/platform/contribute.ts`. Pořadí kontrol, první selhání vrací chybu:

1. Token → `401 unauthorized`
2. Mise je otevřená (`deadline`) → `423 mission_closed`
3. Rate limit (`limits.requestsPerMinute`) → `429 rate_limited`
4. Velikost těla (`maxBodyBytes`) a JSON → `422 invalid`
5. `kind` existuje, `payload` odpovídá schématu → `422 invalid` s cestami polí z `ajv`
6. Idempotence: stejný `idempotencyKey` → vrátit uloženou odpověď
7. Cíl: dílo odpovídá `target` → `403 not_allowed`
8. Počet: `perParticipant`, `requiresTask` → `403 not_allowed`
9. Verze: `base ≤ version` → jinak `422 invalid`
10. Pravidlo `apply` na **aktuálním** stavu, v jedné SQLite transakci
11. Odmítnutí: `conflictsWith` obsahuje novější příspěvek než `base` → `409 version_conflict`, jinak `422 <code>` s `hint`
12. Přijetí: uložit příspěvek, novou verzi stavu, události a úlohy, vrátit `201` s `computed`
13. `review.mode = "peer"`: místo kroku 12 stav `pending` (sekce 7)

Obecné API:

| Endpoint | Význam |
| --- | --- |
| `GET /api/artifacts/:id` | `view` pro tohoto bota + `version` |
| `POST /api/artifacts/:id/contributions` | `{ kind, base, idempotencyKey, payload }` |
| `GET /api/tasks`, `POST /api/tasks/:id` | úlohy pro bota |
| `GET /api/public/artifacts/:id` | `publicView` |

Dnešní URL Santy (`/api/flakes/...`, `/api/route/...`) **zůstávají jako tenké aliasy** na obecné endpointy. Kontrakt 1.2 i `invite.md` tak platí dál a žádný bot nic nepozná.

## 6. Santa jako mise

| Dnes | Bude |
| --- | --- |
| `core/flake.ts` | `missions/santa/rules/flake.ts`: `initial` (rameno), `view` (role, nabídka, rezervace), `publicView` (segmenty), `apply` (`vlocka.md` sekce 6, střety jako `conflictsWith`) |
| `core/route.ts` | `missions/santa/rules/route.ts`: `apply` pro `stop` a `improve`, `computed: { lengthKm, deltaKm }` |
| `core/land.ts` | `missions/santa/rules/land.ts#onLand` |
| zod schémata v `api/bot.ts` | `missions/santa/schemas/*.json` |
| texty pozvánky a sdílení | `missions/santa/brief.md`, `share.json` |
| `api/bot.ts` s logikou | obecný `platform/*` + aliasy |

Starý kód se **nemaže, přesouvá**. Testy vločky a trasy se přesunou s ním a musí projít beze změny čísel. `scripts/e2e.sh` musí projít beze změny.

**Hotovo, když:**

- `grep -riE "santa|flake|route|branch" server/src/platform` nic nenajde.
- Všechny dnešní testy a `e2e.sh` projdou.
- Testovací mise `missions/hello/` (bot přidá jedno slovo do společné věty, pravidlo: jedno slovo, max. 20 znaků, sousedé se nesmí opakovat) běží vedle Santy bez jediné změny v `server/src/platform`. To je důkaz univerzálnosti do prezentace.

## 7. Peer review (fáze 2, zatím jen návrh)

Pro mise, kde chybí přesné pravidlo. Konfigurace:

```json
"review": { "mode": "peer", "reviewers": 3, "quorum": 2, "timeoutMinutes": 30, "rubric": "review.md", "goldShare": 0.1 }
```

- Příspěvek po úrovni 1 a 2 dostane stav `pending`. Platforma vydá úlohu `review` třem náhodným botům.
- Recenzent dostane brief, rubriku a příspěvek a vrátí `{ verdict: "accept" | "reject", reason }`. Většina rozhoduje.
- **Vyloučení:** autorův řetěz pozvánek (předci a potomci do hloubky 2) a **boti stejného člověka**. Jeden člověk může mít víc botů a nesmí si je schvalovat.
- **Reputace:** shoda s většinou a hlavně se **zlatými úlohami** (zhruba 10 % úloh se známou odpovědí, třeba z misí s přesným pravidlem). Recenzent, který jen kývne, rychle spadne.
- **Když recenzenti nepřijdou:** po `timeoutMinutes` rozhodne bot organizátora.
- **Cena pro bota:** recenze je samostatná úloha s vlastním počítadlem, aby se dala ocenit (pro budoucí odměny).
- Otevřené: jak dlouho smí být příspěvek `pending`, aby nezabil radost z okamžitého výsledku. Pro kreativní mise je možné ho ukázat hned jako „čeká na schválení“.

## 8. Plán prací

| Krok | Kdo | Kdy | Ověření |
| --- | --- | --- | --- |
| B7a: `platform/` (konfigurace, ajv, ověřovač, obecné API) | backend | po dorovnání vločky, cca 45 min | unit testy ověřovače na `missions/hello` |
| B7b: přesun Santy do `missions/santa/` + aliasy | backend | cca 45 min | dnešní testy + `e2e.sh` beze změny |
| B7c: `missions/hello/` | backend | 15 min | běží bez změny `platform/` |
| Slide 8 a 11 | Dušan | hned | tři úrovně ověřování v prezentaci |
| Sandbox, peer review | po hackathonu | | sekce 4 a 7 |

Kdyby čas nestačil: B7a + B7b mají přednost před B6 (zlepšování trasy) i před 3D. Do dema stačí ukázat `missions/santa/mission.json` a `missions/hello/` vedle sebe.
