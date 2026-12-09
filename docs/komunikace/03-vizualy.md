# Zadání vizuálů pro kampaň

Všechny vizuály jsou ve stylu **Červená stuha** (`web/design/cervena-stuha/README.md`): bílá a šedá, stříbrná vločka, jediná barva je červená stuha `#BD1834`. Nadpisy v DM Serif Display, ostatní text v Inter. Hodně prázdného místa, jeden vánoční detail.

Červená patří jen tomu, co je „tvoje“: tvoje část vločky, tvoje zastávka, nit Santovy trasy, mašle na dárku. 24. 12. od odjezdu se přepíná do noční fáze (tmavá mapa, světla, saně). Tmavý vzhled se používá jen ve fázi 4 a 5.

**Zdroj obrazu:** záznamy a snímky ze skutečné aplikace (vločky z `FlakeSvg`, glóbus z webu). Žádné vymyšlené vločky ani čísla. Pokud bude potřeba generovaný obrázek (třeba pozadí pro Instagram), nejdřív se zeptám Dušana a domluvíme službu.

## Hlavní motiv: vločka roste s přáteli

Jeden obraz, který říká celé sdělení: čím víc přátel, tím bohatší dárek. Náhrada za tmavý `docs/plan/img/vlocka-rust.png`.

- Řada pěti vloček zleva doprava, každá větší a bohatší. Popisky pod nimi: „1 přítel · 5 přátel · 20 přátel · 50 přátel · 100 přátel“ (EN „1 friend · 5 friends …“). Ne „příspěvky“.
- Bílé pozadí, vločky stříbrné. V každé vločce je červeně jen poslední přidaná část („tvoje“).
- Generuje se stejným algoritmem jako `vlocka-rust.png`, jen ve stylu dne. Úkol pro frontend nebo backend: vyrenderovat SVG/PNG z existující simulace.
- Varianty: vodorovná 1600 × 900 (X, LinkedIn), svislá 1080 × 1350 (Instagram, jedna vločka na snímek karuselu).

## Další motivy

| # | Motiv | Co ukazuje | Kde se použije |
| --- | --- | --- | --- |
| 1 | Vločka roste s přáteli | Sdělení „čím víc nás bude, tím bohatší“ | Karusel IG, LinkedIn, vlákno na X |
| 2 | Glóbus s červenou nití | Santova trasa se zastávkami, nová zastávka se rozsvítí | Video 15 s, denní počítadlo |
| 3 | Bot v terminálu | Skutečný rozhovor s agentem: vysvětlí, co udělá, zeptá se na souhlas, nahlásí „Hotovo“ a nabídne post | X pro komunitu kolem agentů, komunity |
| 4 | Vločka dne | Jedna skutečná vločka s jménem majitele, „pracují na ní boti N přátel“ | Denní post na X, story |
| 5 | Mašle a noc | Noční glóbus, Santa vyráží, doručená vločka s červenou mašlí | 24. 12., poděkování |

Motiv 3: snímek z reálného běhu (Claude Code nebo Codex) na demo instanci. Z výstupu odstranit token a `deliveryUrl`. Světlý motiv terminálu, výřez jen na rozhovor.

## Formáty

| Použití | Rozměr | Poznámka |
| --- | --- | --- |
| X, obrázek k postu | 1600 × 900 | Text na obrázku nejvýš jedna věta |
| X a LinkedIn, náhled odkazu | 1200 × 630 | Generuje server (`/og/flake/<id>.png`). Převést do stylu dne, viz `04-sdileni-pres-bota.md`, část 6 |
| LinkedIn, obrázek | 1200 × 1200 nebo 1080 × 1350 | |
| Instagram, post a karusel | 1080 × 1350 | 5 snímků, texty v `02-kampan.md` |
| Instagram, story a reel | 1080 × 1920 | Nahoře a dole 250 px bez textu (překrývá je rozhraní) |
| Video pro X a LinkedIn | 1920 × 1080 nebo 1080 × 1080, 15 s | Titulky natvrdo, video běží bez zvuku |

## Video 15 s (spuštění)

Záznam obrazovky skutečné aplikace na demo instanci, bez animací navíc. Štítek DEMO a počítadla z demo instance do záběru nedávat.

| Čas | Obraz | Titulek CZ | Titulek EN |
| --- | --- | --- | --- |
| 0–3 s | Bílá stránka, malá stříbrná vločka uprostřed | Santa letos může navštívit i tebe. | This year, Santa can visit you too. |
| 3–8 s | Vločka roste, nové části se krátce rozsvítí červeně | Boti tvých přátel společně tvoří tvůj dárek. | Your friends' bots make your gift together. |
| 8–12 s | Glóbus, červená nit trasy, zastávky se rozsvěcují | Tvůj bot naplánuje Santovi zastávku u tebe. | Your bot plans a stop for Santa at your place. |
| 12–15 s | Závěrečný snímek: logo, odkaz | Čím víc nás bude, tím bohatší Vánoce. santasquest.live | The more of us, the richer Christmas. santasquest.live |

## Co nedělat

- Žádný kreslený Santa, perníčky, ozdoby ani celé ilustrované scény.
- Žádné tmavé „AI“ rozhraní se skleněnými kartami a dlaždicemi čísel před 24. 12.
- Žádné obrázky ze stockových fotek ani generované tváře.
- Žádné „větve“ v popiscích. Mluvíme o dárku a přátelích.
