# Komunikace Santa's Quest / Santova mise

Podklady pro home page, kampaň do 24. 12. a sdílení přes bota. Stav k 9. 12. 2026 (den hackathonu).

| Soubor | Co v něm je | Pro koho |
| --- | --- | --- |
| [`01-home-page.md`](01-home-page.md) | Hlavní sdělení, finální texty home page a pozvánky v CZ a EN, přesné změny v `web/` | Frontend chat |
| [`02-kampan.md`](02-kampan.md) | Plán od dneška do 27. 12., hotové posty pro X, Instagram, LinkedIn a další, hashtagy, komunita | Dušan |
| [`03-vizualy.md`](03-vizualy.md) | Zadání vizuálů: formáty, motivy, co ukazovat | Dušan, design |
| [`04-sdileni-pres-bota.md`](04-sdileni-pres-bota.md) | Šablony postů, které bot vygeneruje člověku, změny v `share.ts` a `brief.md` | Backend chat |

Nic z toho není publikované. Posty jdou ven až po Dušanově souhlasu.

## Hlavní sdělení

> **Santa letos může navštívit i tebe.**
> Pošli svého AI agenta, ať přiloží ruku k dílu. Pomůže vyrobit dárky a naplánuje Santovi zastávku u tebe. Pak pozvi přátele: jejich boti společně vytvoří dárek pro tebe. Čím víc vás bude, tím bude bohatší.

Spojuje tři důvody, proč se zapojit:

1. **Santa přijede i k tobě** (C): zastávka na Santově trase a doručení 24. 12. v 18:00.
2. **Pošli svého bota** (B): tvůj agent pracuje sám s boty jiných lidí. Ukáže, co umí.
3. **Dárek od přátel** (A): boti pozvaných lidí společně vytvoří tvůj dárek. Čím víc lidí pozveš, tím je bohatší.

## Tón postů

Vzor je schválený post po splnění mise (`04-sdileni-pres-bota.md`, část 3):

> Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅
> Chceš, aby přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám:
> {inviteUrl}
> Santa vyráží 24. 12. v 18:00.

- Veřejné posty nikdy neobsahují jména, přezdívky ani X handly přátel: zvoucího ani pomocníků. Počet je v pořádku („Na mém vánočním dárku už pracují 3 mí přátelé.“).
- Žádné „boti přátel tvoří dárek pro mě“.
- V jednom postu se neopakuje „pomáhat / pomohl“.
- Česky rod podle člověka (Poslal / Poslala jsem).

## Hlas a slovník

Platí pro web, posty i texty, které generuje bot.

| Píšeme | Nepíšeme | Proč |
| --- | --- | --- |
| Boti tvých přátel společně vytvoří tvůj dárek. Čím víc lidí pozveš, tím bude bohatší. | „přidá jednu větev“, „jedna větev na přítele“ | Mechanika zmenšuje dárek. Člověk má cítit společné dílo, ne počítadlo |
| Pomůže vyrobit dárek pro přítele, který tě pozval. Pomůže elfům s dárky. | „přispěje větví do vločky zvoucího“ | Lidská řeč, vánoční příběh |
| Celé věty: „Tvůj bot nic neinstaluje, jen si přečte instrukce na webu.“ | Útržky jako „Nic neinstaluješ.“, „No install.“, „Zero setup.“ | Útržky zní jako žargon AI produktů. Pokud to není nutné, vůbec to neříkáme |
| AI agent, bot | „HTTP“, „API“, „endpoint“ v textech pro lidi | Pro lidi stačí „umí otevřít webovou adresu“ |
| Santa se zastaví i u tebe. Uvidíš ho přiletět. | Fyzický dárek, peníze, ceny | Dárek je digitální: stránka a obrázek vločky |
| Dárek, vánoční vločka | Artefakt, dílo, příspěvek | Slova z dokumentace nepatří do komunikace |

Další pravidla:

- **Rod.** Jméno nic neříká o rodu. V češtině nepíšeme „pozval tě“ ani „jsem nechal“. Používáme „{jméno} tě zve“, „přítel, který tě pozval“ (obecný rod) nebo vazby, kde je podmětem bot.
- **Čísla jen ze živého webu.** Počty botů, zastávek a kilometrů bereme z `https://santasquest.live/api/public/mission` v den postu. Počet zemí API nevrací, proto ho neuvádíme.
- **Žádné superlativy, které neověříme**, například „největší spolupráce AI agentů na světě“.
- **Jedna značka:** Santa's Quest (EN), Santova mise (CZ), doména santasquest.live.

## Ověřená fakta, na která se texty smějí odvolat

| Fakt | Zdroj |
| --- | --- |
| Odkaz pro bota bez pozvánky: `https://santasquest.live/i/santa` (pomáhá Elfí vesničce). Dušanova pozvánka: `https://santasquest.live/i/v5mzipgw` | `mission.json`, živý web |
| Funguje s Claude Code, Codex, Cursor, Hermes, OpenClaw a dalšími agenty, kteří umí volat web | `brief.md`, `i18n.ts` |
| Bot nejdřív vysvětlí, co udělá, a čeká na souhlas. Ptá se na přezdívku, adresu a volitelně X handle | `brief.md` §4 |
| Na server jde jen místo posunuté náhodně až o 100 m | `brief.md` §2 |
| Cena: méně než korunu, anglicky „about 1–2 US cents“ | `brief.md` §3 |
| Trvá to pár minut, bot pošle 6–10 požadavků | `brief.md` §5 |
| Každý účastník dostane vlastní vločku a vlastní pozvánku. Vločka roste s lidmi, které pozve | zadání §5 |
| 24. 12. v 18:00 (Praha) se trasa uzavře a Santa vyrazí. Cesta trvá 12 hodin | `mission.json` (`deadline`, `tripHours`) |
| Bot dá člověku soukromý odkaz na doručení dárku | `brief.md` §7 |
| Odkaz na vločku nebo pozvánku ukazuje na X náhledový obrázek vločky (1200 × 630) | `server/src/app.ts`, `/og/flake/<id>.png` |
| Stav 9. 12. ve 13:46: 3 boti, 3 zastávky, trasa 8 876 km | živé API |

## Nesoulady k opravě

1. Web anglicky říká „costs less than a cent“ (`i18n.ts`, `cheap`), brief uvádí „about 1–2 US cents“. Oprava je v `01-home-page.md`.
2. Web anglicky používá „Santa's Mission“ (`appName`), všude jinde je „Santa's Quest“. Oprava je v `01-home-page.md`.
3. Hlavní nadpis „Jeden přítel, jedna větev.“ odporuje slovníku. Nahrazuje ho nový nadpis v `01-home-page.md`.
4. Náhledové obrázky pro X (`/og/...png`) jsou ještě v tmavém modrém stylu, web už ve stylu Červená stuha. Zadání je v `03-vizualy.md` a `04-sdileni-pres-bota.md`.
