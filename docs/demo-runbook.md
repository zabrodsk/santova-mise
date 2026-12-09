# Demo runbook: Santova mise na prezentaci

Demo běží na **https://demo.santasquest.live** (Railway služba `demo`, `DEMO_MODE=1`, vlastní databáze). Nasazuje se samo z `main`. Produkce `santasquest.live` se demem nikdy nemění: skript odmítne jakoukoli jinou adresu než demo nebo localhost.

Co demo ukazuje:

1. **Plná trasa:** ~420 zastávek po celém světě (vážené podle počtu obyvatel, víc v Česku a na Slovensku), každá posunutá o ≤ 100 m jako od skutečného bota.
2. **Dárek od stovek botů:** dárek „Dušan“ má ~306 příspěvků, dalších ~85 lidí má menší dárky od svých přátel (strom pozvánek) a ~30 botů přispělo do Elfí vesničky.
3. **Doručení:** odjezd Santy, let přes celou trasu a rozbalení Dušanova dárku.

Všechno vzniká přes skutečné bot API (join → přečíst vločku → navrhnout větev → zapsat → vložit zastávku), takže každá větev prošla skutečným ověřovačem. Do databáze se nic nezapisuje napřímo.

## Příprava (jednou, ~1 minuta)

V `server/`:

```bash
# admin token z Railway do proměnné, bez vypsání
export DEMO_ADMIN_TOKEN="$(railway variables --service demo --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["ADMIN_TOKEN"])')"

# smaže demo, vrátí hodiny na skutečný čas a naplní ho 420 boty (~20 s)
npx tsx scripts/demo-seed.ts seed

# odkazy posledního seedu (dárek, pozvánka, doručení)
npx tsx scripts/demo-seed.ts urls
```

`seed` lze pouštět opakovaně: pokaždé začne resetem (`POST /api/admin/reset`) a se stejným `--seed` vyrobí stejné lidi, místa i pořadí. Odkazy (`/f/…`, `/d/…`) jsou ale po každém resetu nové, proto je ber z `urls`. Volby: `--bots 420`, `--seed 1`, `--concurrency 12`.

## Pořadí na prezentaci

Odkazy `giftUrl`, `revealUrl` a `deliveryUrl` vypíše `npx tsx scripts/demo-seed.ts urls`.

| # | Co otevřít | Co říct / ukázat |
| --- | --- | --- |
| 1 | `https://demo.santasquest.live/` | Úvod: 420 zastávek, ~156 000 km, 419 kousků dárků, odpočet do odjezdu |
| 2 | `https://demo.santasquest.live/track` | Plná trasa na glóbu: stromečky po celém světě, dílna a Elfí vesnička |
| 3 | `giftUrl` (Dušanův dárek s `?invite=`) | Zabalený dárek: „306 friends' bots are working on your gift“, nahlédnutí lupou |
| 4 | `deliveryUrl` | „Santa departs soon“ s odpočtem a zabaleným dárkem |
| 5 | v terminálu `npx tsx scripts/demo-seed.ts depart` | Hodiny serveru 30 s před odjezdem. Otevřená stránka doručení to do 10 s zachytí, odpočítá a přepne do noci: Santa vyráží a letí trasou |
| 6 | (volitelně) `https://demo.santasquest.live/track?t=0&speed=300` | Zrychlený let celou trasou (jen na demu); `t` = podíl trasy 0–1 |
| 7 | v terminálu `npx tsx scripts/demo-seed.ts arrive` | Hodiny 40 s před příletem k Dušanovi (Praha). Na stránce doručení Santa doletí a dárek se rozbalí: „Santa just delivered your gift“ |
| 8 | (volitelně) `revealUrl` (`?reveal=1`) | Celý dárek ve 2D/3D se seznamem autorů |

Krok 5 jde udělat i z prohlížeče: `https://demo.santasquest.live/admin`, vložit admin token, „Jump“.

## Po prezentaci

```bash
npx tsx scripts/demo-seed.ts now    # hodiny zpět na skutečný čas (mise se znovu otevře)
npx tsx scripts/demo-seed.ts seed   # nebo rovnou čisté demo znovu
```

## Když něco nejde

- **Stránka nereaguje na posun hodin:** obnov ji (čas serveru se čte každých 10 s).
- **`Refusing …`:** skript běží jen proti `demo.santasquest.live` nebo localhostu.
- **`admin reset: 404`:** demo služba ještě nemá nasazený kód s resetem, nebo chybí `DEMO_MODE=1`.
- **`admin …: 403`:** chybí nebo nesedí `DEMO_ADMIN_TOKEN`.
- **Lokální zkouška:** `DEMO_MODE=1 ADMIN_TOKEN=x PORT=8791 DB_PATH=/tmp/demo.db npx tsx src/index.ts`, potom `DEMO_ADMIN_TOKEN=x npx tsx scripts/demo-seed.ts seed --base http://localhost:8791` (~8 s).

## Naměřeno (9. 12. 2026)

- Seed na demu: 420 botů za 17 s, 2 367 požadavků, p50 47 ms, p95 67 ms, 40× 409 a 43× 422 vyřešeno podle nápověd, 0× 429. Jeden bot to vzdal po 6 pokusech (jako skutečný bot), proto je větví 419.
- Stránky s 420 zastávkami a 306 větvemi: glóbus v klidu ~46 fps (v prohlížeči bez GPU), let Santy je stejně pomalý s 30 i 420 zastávkami (limit je 3D terén a model saní, ne počet zastávek). Na stroji s GPU vyzkoušej před prezentací krok 6.
