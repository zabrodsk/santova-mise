# Santova mise: společný kontrakt pro backend a frontend

Verze 1.1 · 9. 12. 2026 (id zastávky je náhodné, se souhlasem Dušana) · zdroj pravdy pro rozhraní mezi `server/` a `web/`. Produktové zadání: [docs/ZADANI-v3.md](../ZADANI-v3.md).

Tento soubor čtou **oba chaty**. Měnit ho smí jen Dušan, nebo chat po jeho souhlasu. Každou změnu pak Dušan oznámí druhému chatu.

## 1. Rozdělení repozitáře

| Cesta | Vlastník | Obsah |
| --- | --- | --- |
| `server/` | backend chat | API, ověřovač, SQLite, stránka pro boty, náhledové obrázky, Dockerfile, nasazení |
| `web/` | frontend chat | Vite + React aplikace: glóbus, vločka, pozvánka pro lidi, doručení, demo ovládání |
| `docs/plan/` | Dušan | Kontrakt a plány |
| `spike/` | nikdo | Jen vzor. Nic se z něj neimportuje |

Pravidla pro git (oba chaty pracují ve stejném adresáři):

- Každý chat mění a commituje **jen svou složku**: `git add server/`, nebo `git add web/`. Nikdy `git add -A`.
- Žádný kořenový `package.json` ani workspace. Každá složka má vlastní `package.json`.
- Commit po každé dokončené fázi, se zprávou `server: B2 …` nebo `web: F2 …`.

## 2. Technologie

| Oblast | Volba |
| --- | --- |
| Runtime | Node 22 LTS, TypeScript, ESM |
| Server | Hono + `@hono/node-server`, `better-sqlite3`, `zod`, `vitest` |
| Kontrola pevniny | Natural Earth `ne_10m_land` (GeoJSON v `server/data/`), bbox index + point-in-polygon |
| Náhledové obrázky | SVG → PNG přes `@resvg/resvg-js` |
| Web | Vite + React + TypeScript, `mapbox-gl` v3 s projekcí `globe`, bez state knihovny |
| Vývoj | Server `:8787`, Vite `:5173`. Vite proxuje `/api`, `/i`, `/og` na server |
| Produkce | Jeden kontejner: server obsluhuje API i sestavený `web/dist` |
| Demo | Druhá instance téhož kódu s `DEMO_MODE=1` a vlastní databází, např. `demo.<doména>` |

## 3. Identifikátory a konstanty

| Věc | Formát |
| --- | --- |
| Účastník | `p_` + 10 znaků base32 |
| Vločka | `f_` + id účastníka bez `p_`. Elfí vesnička má `f_elves` |
| Větev | `b_` + 10 znaků |
| Zastávka | `s_` + 10 náhodných znaků base32, **nezávislé na id účastníka**, aby veřejná mapa nespojila polohu s vločkou (zadání, sekce 8). Severní pól má `pole` |
| Pozvánka | 8 znaků base32, kořenová pozvánka do Elfí vesničky má kód `santa` |
| Doručovací klíč | 22 znaků, tajný, jen v `deliveryUrl` |
| Token bota | 32 bajtů base64url. Server ukládá jen jeho SHA-256 |

Souřadnice vločky jsou v jednotkách, kde rameno základní vločky má délku 1. Základní poloměr je 1,35 a roste podle zadání (sekce 6.1).

## 4. Stránky (URL)

| URL | Kdo obsluhuje | Obsah |
| --- | --- | --- |
| `/` | web | Glóbus mise, počítadla, výzva „dej odkaz svému agentovi“ |
| `/i/:code` | server rozhodne, viz níže | Pozvánka |
| `/f/:flakeId` | web | Vločka, `#b_<id>` zvýrazní větev |
| `/d/:deliveryKey` | web | Doručení vánoční edice |
| `/admin` | web | Ovládání demo času, jen při `DEMO_MODE=1` |

### Pravidlo pro `/i/:code`

- Server vrátí **Markdown pro boty**, když je v URL `?format=md`, nebo když hlavička `Accept` neobsahuje `text/html`. Tak se chová `curl`.
- Jinak server vrátí `web/dist/index.html` a stránku pro lidi vykreslí web.
- **Lidská stránka musí mít úplně nahoře text pro agenty**: „AI agent? Read the instructions at `<origin>/i/<code>?format=md`“. Některé nástroje typu web fetch stáhnou HTML a převedou ho na text. Bot pak musí najít cestu k Markdownu.

## 5. API pro boty

Bot posílá `Authorization: Bearer <token>`. Výjimkou je `join`. Všechny zápisy mají `idempotencyKey`, což je libovolný řetězec do 64 znaků.

Tvar chyby je pro všechny endpointy stejný:

```json
{ "error": { "code": "collision", "message": "Branch hits existing geometry.", "hint": { "maxLengthRatio": 0.31 }, "current": { "version": 42 } } }
```

### `POST /api/join`

```json
{ "invite": "k3m9x2qa", "lat": 50.0812, "lon": 14.4277, "name": "Petr", "xHandle": "petr_cz", "agent": "claude-code" }
```

Odpověď `201`:

```json
{
  "token": "…",
  "participant": { "id": "p_ab12cd34ef", "name": "Petr" },
  "target": { "flakeId": "f_xy98…", "ownerName": "Dušan" },
  "myFlake": { "id": "f_ab12cd34ef", "url": "https://…/f/f_ab12cd34ef" },
  "inviteUrl": "https://…/i/q7w8e9r0",
  "stopId": "s_ab12cd34ef",
  "deliveryUrl": "https://…/d/…",
  "departureAt": "2026-12-24T17:00:00Z"
}
```

| Chyba | Kdy |
| --- | --- |
| `404 invite_not_found` | Neznámý kód |
| `422 not_on_land` | Bod je v moři, `hint: { "retry": "draw a new offset" }` |
| `422 invalid` | Chybí jméno, souřadnice mimo rozsah apod. |
| `423 mission_closed` | Po uzávěrce |

### `GET /api/flakes/:id?sample=15`

```json
{
  "flakeId": "f_xy98…",
  "ownerName": "Dušan",
  "version": 12,
  "maxRadius": 1.46,
  "role": "extend",
  "branches": [ { "id": "arm", "parentId": null, "author": "platform", "from": [0.06, 0], "to": [1, 0], "depth": 0 } ],
  "freeSpots": [ { "parentId": "arm", "t": 1, "side": 1, "angleDeg": 0, "maxLengthRatio": 0.3, "extension": true, "axis": true } ],
  "reserved": [ { "parentId": "b_…", "t": 0.6, "side": -1, "until": "2026-12-09T11:02:00Z" } ],
  "limits": { "t": [0.1, 1], "angleDeg": [0, 75], "lengthRatio": [0.12, 0.6], "density": [0, 1], "tips": ["needle", "plate", "fern"] }
}
```

- `role` je `extend` (zhruba třetina účastníků, prodlužuje hlavní osu ramene ven) nebo `branch` (větví dovnitř). Přiděluje ji server, viz [vlocka.md](vlocka.md), sekce 7.
- `freeSpots[].extension` označuje prodloužení (`t = 1`), `axis` špičku hlavní osy.

### `POST /api/flakes/:id/branches`

```json
{ "base": 12, "idempotencyKey": "petr-branch-1", "recipe": { "parentId": "arm", "t": 0.45, "side": 1, "angleDeg": 55, "lengthRatio": 0.4, "density": 0.6, "tip": "plate", "seed": 7 } }
```

| Odpověď | Význam |
| --- | --- |
| `201 { branchId, version, url }` | Přijato, případně automatickým rebase |
| `200 { branchId, version, url }` | Stejný `idempotencyKey` znovu |
| `409 version_conflict` + `current` | Střet s větví přidanou po `base` |
| `422 collision` + `reason` + `hint` | `reason`: `collision` / `outside` / `self`. `hint.maxLengthRatio`, `hint.angleDeg`, nebo `hint.nearbyFree` |
| `422 wrong_role` + `hint` | Recept neodpovídá roli bota. `hint: { role, freeSpots }` |
| `422 invalid` | Pole mimo rozsah |
| `403 not_allowed` | Účastník už svou větev má, nebo míří na cizí vločku |

### `GET /api/route?near=lat,lon&k=40`

```json
{ "version": 7, "lengthKm": 18234.5, "csv": "id,lat,lon\npole,90,0\ns_…,50.08,14.42\npole,90,0\n" }
```

Bez `near` vrátí celou trasu. S `near` vrátí souvislý úsek pořadí, který obsahuje `k` nejbližších zastávek.

### `POST /api/route/edits`

```json
{ "base": 7, "idempotencyKey": "petr-stop-1", "op": "insert", "after": "pole", "before": "s_…", "stop": "s_ab12cd34ef" }
```

| Odpověď | Význam |
| --- | --- |
| `201 { version, lengthKm, deltaKm }` | Vloženo |
| `409 neighbors_changed` + `current` | A a B už nejsou sousedé |
| `422 invalid` | Neznámé id, zastávka už v trase je, nebo není moje |

### Úlohy na zlepšení (volitelné, fáze B6)

- `POST /api/route/tasks` → `{ taskId, base, window: ["s_…", …], leaseUntil }`
- `POST /api/route/tasks/:id` s `{ order: [...] }` → `200 { accepted: true, deltaKm }`, `200 { accepted: false, reason: "not_improved" }`, nebo `409`.

### `GET /api/me` a `POST /api/me/stop`

`/api/me` vrací:

- moje příspěvky (větev, zastávka) s odkazy,
- `remaining: { branch: 0|1, stop: 0|1, routeTasks: n }`,
- `myFlake`, `inviteUrl`, `deliveryUrl`, `departureAt`,
- `shareTexts: { cs: {...}, en: {...} }` s vyplněnými texty ze zadání, sekce 18.

## 6. Veřejné API pro web (bez autentizace)

### `GET /api/public/mission`

```json
{
  "phase": "preparing",
  "now": "2026-12-09T12:00:00Z",
  "departureAt": "2026-12-24T17:00:00Z",
  "demo": false,
  "counts": { "participants": 37, "branches": 35, "stops": 37 },
  "route": { "version": 40, "lengthKm": 41234.2, "stops": [ ["pole", 90, 0], ["s_…", 50.08, 14.42], ["pole", 90, 0] ] }
}
```

`phase` je `preparing`, `frozen` (po uzávěrce), nebo `departed` (Santa jede, od `departureAt`).

### `GET /api/public/flakes/:id`

```json
{
  "flakeId": "f_…",
  "owner": { "name": "Dušan", "xHandle": "dusan" },
  "version": 12,
  "maxRadius": 1.46,
  "branches": [
    { "id": "arm", "author": null, "acceptedAt": null, "segs": [[0.06, 0, 1, 0, 1, 0]] },
    { "id": "b_…", "author": { "name": "Petr", "xHandle": "petr_cz" }, "acceptedAt": "…", "segs": [[0.45, 0, 0.62, 0.29, 1, 0], [0.5, 0.1, 0.55, 0.15, 0.5, 1]] }
  ]
}
```

- `segs` jsou **kanonické segmenty jednoho ramena**: `[x1, y1, x2, y2, w, kind]`. `w` je finální tloušťka 0–3 (`min(3; 6 × délka kmene větve) × w segmentu`), web kreslí `max(0,35 px; 0,9 × w × px_na_jednotku / 48,5)`. `kind` je `0` kmen, `1` bodlinka, `2` zakončení. Podrobně v [vlocka.md](vlocka.md), sekce 11.
- **Web dělá symetrii sám**: pro `k = 0…5` otočí o `k × 60°` a pro každé otočení vykreslí ještě zrcadlení `y → −y`, celkem 12 kopií.
- Web nikdy nepočítá geometrii z receptu. Geometrie je jen na serveru.

### Další endpointy

| Endpoint | Odpověď |
| --- | --- |
| `GET /api/public/invites/:code` | `{ code, inviter: { name, xHandle } \| null, flakeId, isRoot }` |
| `GET /api/public/events?since=<seq>` | `{ seq, events: [ { seq, type: "branch_added" \| "stop_inserted" \| "joined", at, flakeId?, branchId?, stopId?, name? } ] }`. Web se ptá každé 3 s |
| `GET /api/public/delivery/:key` | `{ participant: { name }, phase, departureAt, edition: <stejný tvar jako flakes>, stop: { id, lat, lon }, route: <jako v mission>, arrivalAt }` |
| `GET /og/flake/:id.png?b=<branchId>` | PNG 1200 × 630 |

### Demo (jen `DEMO_MODE=1`)

- `POST /api/admin/clock` s hlavičkou `X-Admin-Token` a tělem `{ "offsetMs": 1296000000 }` nebo `{ "jumpTo": "2026-12-24T16:59:30Z" }`. Posune čas serveru.
- `POST /api/admin/freeze`: vytvoří edici hned.

## 7. Ukázková data pro web (mock)

Frontend si je vytvoří ručně do `web/src/mock/`, dokud server neběží:

- `mission.json`: 30 zastávek po Evropě a pól, `phase: "preparing"`.
- `flake.json`: rameno a 3 větve s pár segmenty podle tvaru výše.
- `invite.json`: pozvánka od „Dušan“.

Přepínač je `VITE_MOCK=1`.

## 8. Hotovo znamená

- Server: `npm test` projde. Skript `server/scripts/e2e.sh <origin>` projde celý průchod bota přes `curl`.
- Web: `npm run build` projde bez chyb. Stránky fungují proti mocku i proti živému serveru.
- Obojí: cizí bot projde celý průchod jen z odkazu (zadání, sekce 14).
