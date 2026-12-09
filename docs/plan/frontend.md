# Implementační plán: frontend (`web/`)

Pro chat, který staví web. Před začátkem přečti:

- [docs/ZADANI-v3.md](../ZADANI-v3.md) (produkt, sekce 5, 6.4, 10, 16 a 18),
- [docs/plan/00-kontrakt.md](00-kontrakt.md) (URL a tvary dat, hlavně sekce 4, 6 a 7).

## Úvodní prompt pro chat

> Jsi frontend vývojář hackathonového projektu Santova mise. Pracuješ jen ve složce `web/` a commituješ jen ji (`git add web/`). Řiď se `docs/plan/frontend.md` fázi po fázi a tvary dat v `docs/plan/00-kontrakt.md`. Kontrakt neměň bez souhlasu Dušana. Dokud server neběží, pracuj proti mocku (`VITE_MOCK=1`). Kód ze `spike/` neimportuj. Geometrii vločky nikdy nepočítej z receptu, jen vykresluj segmenty ze serveru. Po každé fázi ověř `npm run build`, commitni a napiš mi jednou větou, co funguje a co je další krok.

## Zásady

- Web je jen na prohlížení. Bot dělá všechno přes API. Na webu nejsou žádné formuláře pro připojení.
- Jedna datová vrstva `src/api.ts`: při `VITE_MOCK=1` čte `src/mock/*.json`, jinak volá `/api/public/*`.
- Aktualizace: dotaz na `/api/public/events?since=` každé 3 s. Po novém eventu se znovu načtou dotčená data.
- Vzhled: tmavá zimní noc, vločky ledově modré (`#a9d6ff`) se zlatou zvýrazněnou větví. Funguje na telefonu (šířka 375 px).
- Mapbox token z `VITE_MAPBOX_TOKEN`. Token je veřejný a v Mapbox účtu omezený na naši doménu.

## Struktura

```
web/
  src/
    api.ts               data: mock / živě
    mock/                mission.json, flake.json, invite.json
    flake/FlakeSvg.tsx   vykreslení 12 kopií segmentů, zvýraznění větve, animace nové větve
    globe/Globe.tsx      Mapbox glóbus, zastávky, trasa po oblouku, Santa
    pages/Mission.tsx    /
    pages/Invite.tsx     /i/:code
    pages/Flake.tsx      /f/:id
    pages/Delivery.tsx   /d/:key
    pages/Admin.tsx      /admin
    App.tsx              router (react-router)
```

## Fáze

### F0 · 10:30–10:45 · Kostra

- Vite + React + TS, react-router, `mapbox-gl`.
- Proxy ve `vite.config.ts`: `/api`, `/i`, `/og` → `http://localhost:8787`.
- Ručně napsaný mock podle sekce 7 kontraktu.
- **Ověření:** `npm run dev` ukáže všech 5 routes jako prázdné stránky.

### F1 · 10:45–11:30 · Vločka

- `FlakeSvg`:
  - pro každý segment 12 kopií (otočení `k × 60°`, plus zrcadlení `y → −y`),
  - tloušťka čáry podle `w`,
  - měřítko podle `maxRadius`, aby se vločka vešla.
- Zvýraznění větve (`#b_<id>`): zlatá barva a mírně silnější čára. Ostatní větve jsou ledové.
- Hover nebo tap na větev ukáže autora. Jde o hit-test segmentů kopie 0 s tolerancí.
- **Ověření:** mock vločka vypadá jako vločka, zvýraznění funguje a vločka s 500 větvemi se vykreslí rychle (otestovat syntetickým mockem).

### F2 · 11:30–13:00 · Glóbus

- `mapbox-gl` s `projection: "globe"`, tmavý styl a mlha nebo atmosféra.
- **Severní pól musí být vidět.** Výchozí kamera ukazuje Evropu a pól.
- Zastávky jako vrstva `circle` z GeoJSON a trasa jako `line` po velké kružnici. Segmenty se zahustí body, protože rovná čára přes pól v projekci nefunguje.
- Santa jako ikona na pólu. Ve fázi `departed` se pohybuje po trase podle času.
- **Ověření:** 30 mock zastávek a trasa přes pól vypadají správně i na telefonu.

### F3 · 13:00–14:30 · Stránky

- **`/i/:code` (pozvánka pro lidi):**
  - nahoře řádek pro agenty: „AI agent? Read the instructions at `<origin>/i/<code>?format=md`“ (kontrakt, sekce 4),
  - velká vločka zvoucího a nadpis „Dušan tě zve“ (u kořenové pozvánky „Pomoz elfům“),
  - tři kroky: zkopíruj odkaz, dej ho svému AI agentovi, hotovo za 2 minuty,
  - tlačítko na zkopírování odkazu,
  - seznam podporovaných agentů,
  - věta „nic se neinstaluje, stojí to méně než korunu“.
- **`/f/:id`:** vločka, jméno majitele, počet větví, seznam autorů. Kliknutí na autora zvýrazní jeho větev. Tlačítko „Stáhnout obrázek“ (PNG z canvasu).
- **`/`:** glóbus přes celou plochu, počítadla (boti, větve, zastávky, km), výzva a odkaz na `/i/santa`.
- Čeština i angličtina podle jazyka prohlížeče. Texty jsou v jednom souboru `src/i18n.ts`.
- **Ověření:** všechny stránky proti mocku na telefonu i desktopu.

### F4 · 14:30–15:30 · Živá data

- Přepnout na `VITE_MOCK=0` proti nasazenému serveru.
- Živé aktualizace přes events:
  - nová větev se na vločce „vyroste“ (animace délky čáry, zhruba 600 ms),
  - nová zastávka na glóbu blikne a trasa se překreslí.
- Toast „Petr právě přidal větev“ při eventu `branch_added` na zobrazené vločce.
- **Ověření:** když Dušanův bot zapíše větev, objeví se do 5 s na otevřené stránce bez obnovení.

### F5 · 15:30–16:15 · Doručení a demo

- **`/d/:key`:** před odjezdem odpočet. Po `departureAt` glóbus s Santovou cestou a jeho zastávkou, příjezd podle `arrivalAt`. Pak vánoční edice vločky a „Santa ti právě doručil dárek“ se seznamem autorů.
- **`/admin`:**
  - jen při `demo: true` z `/api/public/mission`,
  - pole pro admin token (uložit do `localStorage`),
  - tlačítka „Skok na 24. 12. 16:59:30“ a „Uzavřít edici teď“.
- **Ověření:** na demo instanci projde celý scénář prezentace (zadání, sekce 16, bod 7).

### F6 · jen pokud zbude čas

- 3D náhled vločky (three.js, větve vystupující z roviny už jsou ověřené ve spiku).
- Lepší animace Santy, sněžení v pozadí.

## Co potřebuješ od backendu a kdy

| Čas | Co | Do té doby |
| --- | --- | --- |
| 11:30 | `GET /api/public/flakes/f_elves` | mock |
| 13:00 | `mission`, `invites` | mock |
| 14:30 | `events` a nasazená doména | mock a ruční obnovení |
| 16:00 | Demo instance, `delivery` | mock s `phase: "departed"` |

## Rizika

| Riziko | Co s tím |
| --- | --- |
| Trasa přes pól se vykreslí špatně | Zahustit segmenty po velké kružnici (turf `greatCircle`) a ověřit hned v F2 |
| Velká vločka je pomalá | Jeden `<path>` na kopii místo tisíců `<line>`. Nad 2000 segmentů přejít na canvas |
| Mapbox token chybí nebo neplatí | Mít připravený záložní styl z MapLibre se stejným kódem, i když jen nouzově |
| Bot stáhne HTML místo Markdownu | Řádek pro agenty úplně nahoře stránky `/i/:code`, jako prostý text, ne obrázek |
