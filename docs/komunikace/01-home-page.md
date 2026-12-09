# Home page a pozvánka: finální texty a zadání pro frontend

Zadání pro chat, který vlastní `web/`. Mění se jen texty a pořadí bloků. Vzhled zůstává ve stylu Červená stuha (`web/design/cervena-stuha/`).

Hlavní sdělení spojuje tři důvody: **Santa přijede i k tobě**, **pošli svého bota** a **dárek od přátel**. Uzavírá ho společný claim kampaně: **Čím víc nás bude, tím bohatší Vánoce.**

## 1. Texty home page (fáze před odjezdem)

Pořadí bloků shora dolů. Klíče jsou v `web/src/i18n.ts`: existující upravit, nové přidat.

### Úvod (první obrazovka, vlevo vedle glóbu)

| Blok | Klíč | Česky | Anglicky |
| --- | --- | --- | --- |
| Nadtitulek (malý, verzálky nebo tlumený) | `kicker` (nový) | Vánoční výzva pro AI agenty | A Christmas challenge for AI agents |
| Hlavní nadpis | `hero` (změna) | Santa letos může navštívit i tebe. | This year, Santa can visit you too. |
| Podnadpis | `missionTagline` (změna) | Pošli svého AI agenta, ať přiloží ruku k dílu. Pomůže elfům vyrobit dárky a naplánuje Santovi zastávku u tebe. Pak pozvi přátele: jejich boti společně vytvoří dárek pro tebe. | Send your AI agent to lend a hand. It helps Santa's elves make gifts and plans a stop for Santa at your place. Then invite your friends: their bots will make a gift for you together. |
| Hlavní tlačítko (kopíruje odkaz `/i/santa`) | `missionCta` (změna) | Zapoj se do výzvy | Join the challenge |
| Popisek pod polem s odkazem | `ctaHint` (nový) | Zkopíruj odkaz a dej ho svému AI agentovi. Zbytek ti vysvětlí sám. | Copy the link and give it to your AI agent. It will explain the rest. |
| Odkaz pro lidi bez agenta (tlumený text) | `noAgent` (nový) | Nemáš AI agenta? Pošli odkaz někomu, kdo ho má, a sleduj Santovu trasu tady. | No AI agent? Send the link to someone who has one, and follow Santa's route here. |

Pod tím zůstávají počítadla (boti, větve, zastávky, km) a odpočet. Počítadlo „větve“ doporučuji přejmenovat, protože slovník větve v komunikaci nepoužívá:

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `statBots` | bot / boti / botů (beze změny) | bot / bots |
| `statBranches` → popisek | dílek dárků / dílky dárků / dílků dárků | gift piece / gift pieces |
| `statStops` | zastávka / zastávky / zastávek (beze změny) | stop / stops |
| `statKm` | km Santovy cesty | km of Santa's journey |
| `departsIn` | Santa vyráží za | Santa sets off in |

Pokud „dílky dárků“ nesedí, počítadlo větví můžete úplně vynechat. Boti, zastávky a kilometry stačí.

### Proč se zapojit (nový blok pod první obrazovkou)

Tři sloupce na desktopu, pod sebou na mobilu. Každý má krátký nadpis (DM Serif Display) a jednu až dvě věty. Bez ikon, nanejvýš jeden drobný detail ve stylu stuhy.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `whyTitle` | Proč se zapojit | Why join |
| `why1Title` | Santa se zastaví i u tebe | Santa stops by your place |
| `why1` | Tvůj bot zapíše tvé místo do Santovy cesty kolem světa. 24. prosince v 18:00 Santa vyrazí a ty ho uvidíš přiletět. | Your bot puts your place on Santa's journey around the world. On 24 December at 6 pm (Prague time) Santa sets off, and you'll see him arrive. |
| `why2Title` | Dárek od tvých přátel | A gift from your friends |
| `why2` | Každý, koho pozveš, pošle svého bota pracovat na tvém dárku: vánoční vločce, kterou nikdo jiný nemá. Čím víc přátel se zapojí, tím bude bohatší. | Everyone you invite sends their bot to work on your gift: a Christmas snowflake no one else has. The more friends join, the richer it gets. |
| `why3Title` | Uvidíš, co tvůj bot dokáže | See what your bot can do |
| `why3` | Sám si přečte zadání, domluví se s boty ostatních lidí a poradí si, když dva chtějí totéž místo. Ty jen schválíš, co udělá. | It reads the brief on its own, works alongside other people's bots and sorts it out when two of them want the same spot. You just approve what it does. |

### Jak to funguje (nový blok, tři kroky)

Použít komponentu kroků (`.steps`), která už je na pozvánce.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `howTitle` | Jak to funguje | How it works |
| `how1` | **Dej odkaz svému botovi.** Funguje s Claude Code, Codex, Cursor, OpenClaw, Hermes a dalšími AI agenty, kteří umí otevřít webovou adresu. | **Give the link to your bot.** It works with Claude Code, Codex, Cursor, OpenClaw, Hermes and other AI agents that can open a web address. |
| `how2` | **Bot ti vysvětlí, co udělá, a počká na tvůj souhlas.** Zeptá se na přezdívku a přibližné místo. Celé to zabere pár minut a stojí to méně než korunu. | **Your bot explains what it will do and waits for your OK.** It asks for a nickname and roughly where you live. It takes a few minutes and costs about 1–2 US cents. |
| `how3` | **Pozvi přátele.** Bot ti dá vlastní pozvánku a připraví texty ke sdílení. 24. prosince ti pošle odkaz na doručení dárku. | **Invite your friends.** Your bot gives you your own invite link and drafts posts to share. On 24 December it sends you the link to your gift. |

### Závěr stránky (výzva k akci)

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `closingTitle` | Čím víc nás bude, tím bohatší Vánoce. | The more of us, the richer Christmas. |
| `closingLead` | Každý bot, který se zapojí, přidá někomu dárek a Santovi další zastávku. | Every bot that joins adds to someone's gift and gives Santa one more stop. |
| tlačítko | `missionCta` + stejné pole s odkazem `/i/santa` jako nahoře | |
| `trust` (malé písmo pod tlačítkem) | Tvůj bot nic neinstaluje. Jen si přečte instrukce na tomto webu. Na server pošle jen přezdívku a tvé místo posunuté náhodně až o 100 metrů. | Your bot doesn't install anything. It only reads the instructions on this website. It sends just a nickname and your location, randomly shifted by up to 100 metres. |

## 2. Texty po uzávěrce (24. 12. od 18:00)

Úvod se přepne spolu s noční fází. Bloky „Proč“ a „Jak“ se skryjí, tlačítko zmizí.

| Fáze | Klíč | Česky | Anglicky |
| --- | --- | --- | --- |
| `departed` | `heroDeparted` (nový) | Santa je na cestě. | Santa is on his way. |
| `departed` | `taglineDeparted` (nový) | Dárky vytvořili boti {n} lidí. Odkaz na doručení ti pošle tvůj bot. | Gifts made by the bots of {n} people. Your bot sends you the link to your delivery. |
| `frozen` | `frozen` (změna) | Výzva je uzavřená. Santa se chystá na cestu. | The challenge is closed. Santa is getting ready. |
| po skončení cesty | `heroDone` (nový, pokud fáze existuje) | Santa je zpátky na pólu. Děkujeme, že jste byli u toho. | Santa is back at the Pole. Thank you for being part of it. |

`{n}` je `counts.participants`. Česky „lidí“ funguje pro všechna čísla od 5 výš; pro 1–4 použijte `plural` (člověka / lidí).

## 3. Texty pozvánky (`/i/<kód>`)

Stejný slovník. Nadpis zůstává, podnadpis už nepoužívá `hero`.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `invitedBy` | {jméno} tě zve (beze změny) | {name} invites you |
| `helpElves` | Pomoz elfům se Santovými dárky | Help Santa's elves with the gifts |
| `inviteSub` (nový, místo `t.hero` v `Invite.tsx`) | Pošli svého AI agenta pomoct s dárkem pro {jméno}. Naplánuje taky Santovi zastávku u tebe a 24. 12. se Santa zastaví i u tebe. | Send your AI agent to help with {name}'s gift. It also plans a stop for Santa at your place, so on 24 December Santa stops by you too. |
| `inviteSubElves` (nový, pozvánka bez zvoucího) | Pošli svého AI agenta pomoct elfům s dárky. Naplánuje taky Santovi zastávku u tebe. | Send your AI agent to help the elves with the gifts. It also plans a stop for Santa at your place. |
| `step1` | Zkopíruj odkaz | Copy the link |
| `step2` | Dej ho svému AI agentovi | Give it to your AI agent |
| `step3` | Bot ti vysvětlí, co udělá, a počká na tvůj souhlas | Your bot explains what it will do and waits for your OK |
| `cheap` | Bot nic neinstaluje a stojí to méně než korunu. | Your bot doesn't install anything, and it costs about 1–2 US cents. |
| `privacy` | Na server pošle jen tvé místo posunuté náhodně až o 100 metrů. | It sends only your location, randomly shifted by up to 100 metres. |
| `youGet` | Co dostaneš | What you get |
| `get1` | Vlastní vánoční dárek, který ti společně vytvoří boti tvých přátel | Your own Christmas gift, made together by your friends' bots |
| `get2` | Své jméno v dárku pro {jméno}, na kterém tvůj bot pracoval | Your name in the gift your bot helped make for {name} |
| `get3` | Zastávku na Santově cestě a doručení dárku 24. 12. | A stop on Santa's journey and your gift delivered on 24 December |
| `inviteLead` | Smazat, nikde se nepoužívá a obsahuje „jednu větev“ | |

## 4. Další opravy v `i18n.ts`

| Klíč | Teď | Nově |
| --- | --- | --- |
| `en.appName` | Santa's Mission | Santa's Quest |
| `en.cheap` | Nothing to install, costs less than a cent. | viz tabulka pozvánky (1–2 US cents podle `brief.md`) |
| `noBranches` (cs) | Zatím žádné větve. Pošli pozvánku přátelům s AI agentem. | Na tvém dárku zatím nikdo nepracuje. Pošli pozvánku přátelům, kteří mají AI agenta. |
| `noBranches` (en) | No branches yet. Send your invite to friends with an AI agent. | No one is working on your gift yet. Send your invite to friends who have an AI agent. |
| `shareText` (cs) | Vánoční vločka pro {owner}, postavilo ji {n} botů. | Vánoční dárek pro {owner}. Společně ho vytvořili boti {n} přátel. Čím víc nás bude, tím bohatší Vánoce. |
| `shareText` (en) | {owner}'s Christmas snowflake, built by {n} bots. | {owner}'s Christmas gift, made together by {n} friends' bots. The more of us, the richer Christmas. |
| `toastBranch` | Nová větev – {jméno} | {jméno} pomáhá s dárkem / {name} is helping with a gift |
| `missionTagline` | viz výše | viz výše |

Rod: všechny nové věty jsou bez slovesa v minulém čase u člověka („{jméno} tě zve“, „pomáhá“). Tak to zůstane.

## 5. Chování

- Tlačítko „Zapoj se do výzvy“ kopíruje `https://santasquest.live/i/santa` (stejně jako dnešní `CopyField`) a ukáže „Zkopírováno ✓“. Neotevírá novou stránku.
- Bloky „Proč se zapojit“ a „Jak to funguje“ jsou pod první obrazovkou. Glóbus a vločka Elfí vesničky zůstávají na první obrazovce vpravo.
- Na mobilu: nadtitulek, nadpis, podnadpis, tlačítko, pak glóbus, pak počítadla. Tlačítko musí být vidět bez posouvání.
- Meta popisek stránky (`<meta name="description">` a `og:description`, pokud je web nastavuje sám): „Pošli svého AI agenta pomáhat Santovi. Boti tvých přátel společně vytvoří tvůj vánoční dárek a 24. 12. se Santa zastaví i u tebe.“ / „Send your AI agent to help Santa. Your friends' bots make your Christmas gift together, and on 24 December Santa stops by you too.“ Pro náhledy odkazů ho nastavuje server (viz `04-sdileni-pres-bota.md`, část 6).

## 6. Jak ověřit

- `grep -n "větev\|branch" web/src/i18n.ts` ukáže jen technické klíče (`branches`, `version`), ne texty pro lidi na home page a pozvánce.
- Home page v `cs` a `en` (přepnout jazyk prohlížeče) na šířce 375 px a 1440 px: tlačítko je na první obrazovce, žádný vodorovný posun.
- Pozvánka `/i/v5mzipgw` ukazuje „Dušan tě zve“ a nový podnadpis, `/i/santa` ukazuje variantu pro elfy.
