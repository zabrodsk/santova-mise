# Implementační plán: backend (`server/`)

Pro chat, který staví server. Před začátkem přečti:

- [docs/ZADANI-v3.md](../ZADANI-v3.md) (produkt, sekce 5–12 a 14),
- [docs/plan/00-kontrakt.md](00-kontrakt.md) (rozhraní, které musíš dodržet přesně).

## Úvodní prompt pro chat

> Jsi backend vývojář hackathonového projektu Santova mise. Pracuješ jen ve složce `server/` a commituješ jen ji (`git add server/`). Řiď se `docs/plan/backend.md` fázi po fázi a rozhraním v `docs/plan/00-kontrakt.md`. Kontrakt neměň bez souhlasu Dušana. Kód ze `spike/` neimportuj, slouží jen jako vzor algoritmů. Po každé fázi spusť testy, commitni a napiš mi jednou větou, co funguje a co je další krok.

## Zásady

- Geometrie vločky a délka trasy se počítají **jen na serveru**. Číslům od bota nikdy nevěř.
- Všechny zápisy do jednoho díla (vločka, trasa) jdou v jedné SQLite transakci. Číslo verze roste o 1.
- Idempotence: tabulka `edits` s unikátním `(participant_id, idempotency_key)`. Opakovaný požadavek vrátí uloženou odpověď.
- Čas vždy z `clock.now()`, ne z `Date.now()`, kvůli demo posunu.
- Logovat každý zápis jedním řádkem: kdo, co, výsledek, ms.

## Struktura

```
server/
  src/
    core/flake.ts        geometrie, symetrie, kolize, volná místa, rada  (čistý kód, bez I/O)
    core/route.ts        haversine, délka, vložení, okno near, zlepšení úseku
    core/land.ts         kontrola pevniny
    db.ts                schéma + migrace (better-sqlite3)
    clock.ts
    api/bot.ts           /api/join, /api/flakes, /api/route, /api/me
    api/public.ts        /api/public/*
    api/admin.ts         demo
    pages/invite.ts      /i/:code (Markdown / HTML)
    content/invite.md    šablona textu pro boty (EN)
    content/share.ts     připravené texty CZ/EN
    og.ts                náhledové obrázky
    index.ts
  test/                  vitest
  scripts/e2e.sh         celý průchod bota přes curl
  data/ne_10m_land.geojson
  Dockerfile
```

## Fáze

Časy odpovídají plánu dne (zadání, sekce 15). Každá fáze končí ověřením a commitem.

### B0 · 10:30–10:45 · Kostra

- `npm init`, TypeScript, Hono, vitest, `npm run dev` na `:8787`, `GET /health`.
- Stáhnout `ne_10m_land.geojson` do `server/data/` (z repozitáře `nvkelso/natural-earth-vector`).
- Zprovoznit veřejnou URL pro cizí boty: rychlý tunel (`cloudflared tunnel --url http://localhost:8787`), nebo rovnou nasazení.
- **Ověření:** `curl <veřejná URL>/health` z jiného počítače.

### B1 · 10:45–11:30 · Ověřovač vločky a první bot

- `core/flake.ts` podle [vlocka.md](vlocka.md) (úplné zadání, přednost před přílohou B zadání):
  - `buildBranch`, symetrie D6, prostorová mřížka (buňka 0,04),
  - `validate(state, recipe) → ok | {code, hint}`,
  - `freeSpots(state, sample, seed)`: top 80 a náhodně 15,
  - `maxLengthHint`.
- Růst poloměru `1,35 × √(1 + n/60)`. Prodloužení špičky s délkou vůči `max(rodič; 0,8)`.
- Testy:
  - základní vločka má volná místa,
  - větev do kolize se odmítne s radou a zkrácená podle rady projde,
  - 200 náhodných platných zápisů za sebou nespadne a kontrola trvá pod 10 ms (medián).
- Dočasně v paměti: `GET /api/flakes/f_elves`, `POST /api/flakes/f_elves/branches` bez tokenu.
- `content/invite.md` v1 a `GET /i/santa?format=md`.
- **Ověření (rozhodující bod dne):** Dušanův bot dostane jen odkaz `…/i/santa`, přečte stránku a zapíše platnou větev. Kde zaváhá, uprav text.

### B2 · 11:30–13:00 · Data, `join`, verze a konflikty

- SQLite schéma: `participants`, `invites`, `flakes`, `branches`, `route` (jeden řádek: verze a pořadí jako JSON pole), `edits`, `route_tasks`, `events`, `editions`, `clock`.
- Při startu založit Elfí vesničku (`f_elves`, majitel platforma) a kořenovou pozvánku `santa`.
- `POST /api/join`:
  - validace přes zod a kontrola pevniny,
  - vytvořit účastníka, jeho vločku (základ), pozvánku a zastávku (zatím mimo trasu),
  - vrátit token.
- Vločky:
  - `GET` se vzorkem míst a rezervacemi, ty jsou jen v paměti a trvají 2 min od `GET`,
  - `POST` s pravidly ze zadání, sekce 6.3:
    - stejný `base` → ověřit,
    - starší `base` → ověřit proti aktuálnímu stavu (automatický rebase),
    - kolize s větví přidanou po `base` → `409`, jinak `422`.
  - Limit: jedna větev na účastníka a jen na `target.flakeId`.
- Do `events` zapisovat `joined` a `branch_added`.
- **Ověření:** testy na idempotenci, souběh (20 paralelních zápisů na jednu vločku přes `Promise.all` a žádný ztracený zápis) a jednu větev na účastníka.

### B3 · 13:00–14:30 · Trasa, `me`, `stop`, veřejné API

- `core/route.ts`: haversine, délka okruhu, `near(lat, lon, k)` jako souvislý úsek pořadí.
- `POST /api/route/edits`:
  - kontrola sousedství v aktuální verzi,
  - jedna zastávka na účastníka, jen vlastní,
  - `deltaKm`, event `stop_inserted`.
- `GET /api/me` vrátí stav, odkazy a `shareTexts` (zadání, sekce 18). `POST /api/me/stop` zastaví další práci.
- `/api/public/mission`, `/api/public/flakes/:id` (kanonické segmenty), `/api/public/invites/:code`, `/api/public/events`.
- Hlavička `Access-Control-Allow-Origin: *` na `/api/public/*` kvůli vývoji webu.
- **Ověření:** `scripts/e2e.sh` projde `join` → vločka → trasa → `me` pro dva účastníky. Druhý vloží zastávku mezi stejné sousedy a musí dostat `409`.

### B4 · 14:30–15:30 · Skuteční boti

- Nasadit (Fly.io nebo Railway, s trvalým diskem pro SQLite). V Dockerfile sestavit i `web/` a obsluhovat `web/dist`.
- Pravidlo pro `/i/:code`: Markdown, pokud je `?format=md` nebo `Accept` neobsahuje `text/html`. Jinak `index.html` webu.
- `invite.md` v2: dosadit jméno zvoucího, `curl` příklady s reálnou doménou, význam všech chyb a co bot řekne člověku na konci.
- Spolu s Dušanem připojit postupně všechny jeho boty a boty týmu. Každé zaváhání bota znamená úpravu textu, ne kódu.
- **Ověření:** aspoň 5 botů různých agentů projde průchod bez ruční pomoci. V logu jsou vidět automatické rebase a aspoň jeden `409`.

### B5 · 15:30–16:15 · Uzávěrka, doručení, demo

- `phase` podle `clock.now()`. Po `freezeAt` (výchozí 24. 12. 18:00 Europe/Prague = 17:00Z) zápisy vrátí `423`. Vytvoří se edice: kopie verzí vloček a trasy.
- `arrivalAt` zastávky: Santa projede trasu za konfigurovatelnou dobu (`TRIP_HOURS`, výchozí 12 h), úměrně ujeté vzdálenosti.
- `/api/public/delivery/:key`.
- `DEMO_MODE=1`: `/api/admin/clock` a `/api/admin/freeze`. Nasadit druhou instanci pro demo.
- `og.ts`: SVG vločky (12 kopií, zvýrazněná větev, jméno, „built by n bots“) převedené na PNG. Odkaz uvést v `og:image` na stránkách `/f/:id` a `/i/:code`, které vrací server.
- **Ověření:** na demo instanci skok na 24. 12. 16:59:30, za 30 s `phase = departed` a `delivery` vrací edici.

### B6 · jen pokud zbude čas · Úlohy na zlepšení trasy

- `POST /api/route/tasks`: okno 12 zastávek s výpůjčkou 10 min, přednostně okna s nejvíc vloženími.
- Výsledek: stejné krajní body, permutace téhož okna, okno se od `base` nezměnilo, nová délka je kratší.

## Co dodat frontendu a kdy

| Čas | Co |
| --- | --- |
| 11:30 | Veřejná URL serveru a `GET /api/public/flakes/f_elves` (i když jen z paměti) |
| 13:00 | `/api/public/mission`, `/api/public/invites/:code` |
| 14:30 | `/api/public/events`, nasazená doména, kde server obsluhuje `web/dist` |
| 16:00 | Demo instance a `/api/public/delivery/:key` |

## Rizika

| Riziko | Co s tím |
| --- | --- |
| Cizí bot nepochopí stránku | Testovat v B1 a B4. Text je krátký, s přesnými `curl` příklady |
| `better-sqlite3` se nesestaví v kontejneru | Base image `node:22-bookworm`, ne Alpine |
| Kontrola pevniny je pomalá | Index bboxů polygonů, testovat jen kandidáty. Cíl pod 5 ms |
| Mořský bod u pobřeží | Bot dostane `422 not_on_land` a vylosuje nový posun |
