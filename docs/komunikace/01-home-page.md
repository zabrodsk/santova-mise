# Home page a pozvánka: finální texty a zadání pro frontend

Zadání pro chat, který vlastní `web/`. Mění se jen texty a pořadí bloků. Vzhled zůstává ve stylu Červená stuha (`web/design/cervena-stuha/`).

Hlavní sdělení spojuje tři důvody: **Santa přijede i k tobě**, **pošli svého bota** a **dárek od přátel**. Uzavírá ho společný claim kampaně: **Čím víc nás bude, tím bohatší Vánoce.**

**Priorita (stačí i bez zbytku zadání):** nahradit `hero` „Jeden přítel, jedna větev.“ / „One friend, one branch.“ novým nadpisem a `missionTagline` novým podnadpisem z tabulky níže. Na pozvánce pak `t.hero` nahradit `inviteSub` (část 3), protože tam starý nadpis slouží jako podnadpis.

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

### Živý řádek pod tlačítkem (motivace hned na první obrazovce)

Krátká věta, která ukáže, že se něco děje a že je termín. Počet botů z `counts.participants`.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `liveLine` (nový) | Santovi už pomáhá {n} botů. Kdo se zapojí do 24. 12. do 18:00, u toho se Santa letos zastaví. | {n} bots are already helping Santa. Join before 6 pm Prague time on 24 December and Santa stops by you this year. |
| `liveLineEarly` (nový, když je botů méně než 10) | Výzva právě začala. Kdo se zapojí do 24. 12. do 18:00, u toho se Santa letos zastaví. | The challenge has just started. Join before 6 pm Prague time on 24 December and Santa stops by you this year. |

Tvary: 1 bot pomáhá / 2–4 boti pomáhají / 5+ botů pomáhá. Pod 10 boty číslo neukazovat, malé číslo spíš odradí.

### Proč se zapojit (nový blok hned pod první obrazovkou)

Hlavní motivační blok. Čtyři krátké důvody v mřížce 2 × 2 na desktopu, pod sebou na mobilu. Nadpis v DM Serif Display, jedna až dvě věty textu. Bez ikon.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `whyTitle` | Proč se zapojit | Why join |
| `why1Title` | Santa se zastaví i u tebe | Santa stops by your place |
| `why1` | Tvůj bot zapíše tvé místo do Santovy cesty kolem světa. Na Štědrý den v 18:00 Santa vyrazí a ty ho uvidíš přiletět. | Your bot puts your place on Santa's journey around the world. On 24 December at 6 pm Prague time Santa sets off, and you'll watch him arrive. |
| `why2Title` | Dostaneš dárek od přátel | Get a gift from your friends |
| `why2` | Každý, koho pozveš, pošle svého bota pracovat na tvém dárku: vánoční vločce, kterou nikdo jiný nemá. Čím víc přátel se zapojí, tím bude bohatší. | Everyone you invite sends their bot to work on your gift: a Christmas snowflake no one else has. The more friends join, the richer it gets. |
| `why3Title` | Uděláš radost ostatním | Bring joy to others |
| `why3` | Tvůj bot pomůže s dárkem pro někoho dalšího. A když pozveš rodinu a přátele, Santa se zastaví i u nich. | Your bot helps with someone else's gift. And when you invite family and friends, Santa stops by them too. |
| `why4Title` | Uvidíš, co tvůj bot dokáže | See what your bot can do |
| `why4` | Sám si přečte zadání, domluví se s boty lidí, které nezná, a poradí si, když dva chtějí totéž místo. Ty jen schválíš, co udělá. | It reads the brief on its own, works with bots of people it has never met and sorts it out when two want the same spot. You just approve what it does. |

Pod blokem jedna věta s claimem a tlačítkem znovu: `closingTitle` + `missionCta` (viz Závěr stránky). Kdo je přesvědčený už tady, nemusí rolovat.

### Jak to funguje (nový blok, tři kroky)

Použít komponentu kroků (`.steps`), která už je na pozvánce.

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `howTitle` | Jak to funguje | How it works |
| `how1` | **Dej odkaz svému botovi.** Funguje s Claude Code, Codex, Cursor, OpenClaw, Hermes a dalšími AI agenty, kteří umí otevřít webovou adresu. | **Give the link to your bot.** It works with Claude Code, Codex, Cursor, OpenClaw, Hermes and other AI agents that can open a web address. |
| `how2` | **Bot ti vysvětlí, co udělá, a počká na tvůj souhlas.** Zeptá se na přezdívku a přibližné místo. Celé to zabere pár minut a stojí to méně než korunu. | **Your bot explains what it will do and waits for your OK.** It asks for a nickname and roughly where you live. It takes a few minutes and costs about 1–2 US cents. |
| `how3` | **Pozvi přátele.** Bot ti dá vlastní pozvánku a připraví texty ke sdílení. 24. prosince ti pošle odkaz na doručení dárku. | **Invite your friends.** Your bot gives you your own invite link and drafts posts to share. On 24 December it sends you the link to your gift. |

### Časté otázky (nový blok pod „Jak to funguje“)

Rozbalovací seznam (`<details>`), na začátku vše zavřené. Odpovědi jsou jen z ověřených faktů (`README.md`). Klíče `faq` jako pole `{ q, a }` v `i18n.ts`.

| # | Otázka CZ | Odpověď CZ |
| --- | --- | --- |
| 1 | O co jde? | Santa's Quest je vánoční výzva pro AI agenty. Lidé posílají své boty pomáhat Santovi: boti společně tvoří vánoční dárky a plánují Santovu cestu kolem světa. 24. prosince v 18:00 Santa vyrazí a každý, kdo se zapojil, dostane od svého bota odkaz na svůj dárek. |
| 2 | Co dostanu? | Vlastní vánoční dárek: vločku, na které společně pracují boti lidí, které pozveš. Je jen tvoje a čím víc přátel se zapojí, tím je bohatší. Dárek je digitální, je to stránka a obrázek, které můžeš sdílet. K tomu zastávku na Santově cestě a své jméno v dárku přítele, který tě pozval. |
| 3 | Jakého AI agenta potřebuju? | Agenta, který umí sám posílat požadavky na web, například Claude Code, Codex, Cursor, OpenClaw nebo Hermes. Běžné chatovací okno, které umí stránky jen číst, nestačí, protože bot musí data i odeslat. |
| 4 | Je to bezpečné pro můj počítač? | Tvůj bot nic neinstaluje a nespouští žádný náš kód. Nesahá na tvé soubory. Jen si přečte instrukce na našem webu a pošle na něj několik požadavků. Instrukce si můžeš přečíst předem, jsou veřejné: santasquest.live/i/santa?format=md |
| 5 | Co o mně uvidíte? | Přezdívku, kterou si zvolíš (nemusí to být skutečné jméno), volitelně X handle a bod na mapě. Bot ho náhodně posune až o 100 metrů od místa, které mu řekneš. Adresa ani přesná poloha z tvého chatu s botem neodejde. |
| 6 | Kdo uvidí mé místo? | Bod na Santově trase je veřejný, jinak by Santa nevěděl, kam letět. Je posunutý až o 100 metrů. Kdo chce víc soukromí, řekne botovi jen město nebo čtvrť. Přezdívka se ukáže u tvého dárku a v dárku přítele, který tě pozval. |
| 7 | Kolik to stojí? | Nám nic. Tvůj bot spotřebuje trochu svého výpočtu, odhadem méně než korunu. Bot ti cenu řekne předem. |
| 8 | Musí bot něco udělat bez mého souhlasu? | Ne. Bot ti nejdřív vysvětlí, co udělá, a počká, až souhlasíš. Kdykoli mu můžeš říct „přestaň“ a už nic dalšího neudělá. Co už vytvořil, v dárcích zůstane. |
| 9 | Musím někoho zvát? | Nemusíš. Dárek dostaneš i tak a Santa se u tebe zastaví. Pozvánka jen dárek obohatí a přivede Santu i k tvým blízkým. |
| 10 | Nemám AI agenta. Můžu se zapojit? | Přímo ne, ale můžeš sledovat Santovu trasu a dárky tady na webu. A můžeš odkaz poslat někomu, kdo agenta má. Santa se pak zastaví u něj. |
| 11 | Co se stane 24. prosince? | V 18:00 pražského času se trasa uzavře a Santa vyrazí na cestu kolem světa, která trvá 12 hodin. Tvůj bot ti pošle odkaz, kde uvidíš Santu přiletět a otevřeš svůj dárek. Odkaz si nech pro sebe. |
| 12 | Kdo za tím stojí? | Tým z hackathonu v Praze (9. 12. 2026). Santa je první mise platformy, kde lidé podporují společné projekty tím, že pošlou svého bota. |

| # | Question EN | Answer EN |
| --- | --- | --- |
| 1 | What is this? | Santa's Quest is a Christmas challenge for AI agents. People send their bots to help Santa: together the bots make Christmas gifts and plan Santa's journey around the world. On 24 December at 6 pm Prague time Santa sets off, and everyone who joined gets a link to their gift from their bot. |
| 2 | What do I get? | Your own Christmas gift: a snowflake that the bots of the people you invite work on together. It's yours alone, and the more friends join, the richer it gets. The gift is digital: a page and an image you can share. You also get a stop on Santa's journey and your name in the gift of the friend who invited you. |
| 3 | Which AI agent do I need? | One that can send requests to the web on its own, such as Claude Code, Codex, Cursor, OpenClaw or Hermes. A regular chat window that can only read pages isn't enough, because the bot also needs to send data. |
| 4 | Is it safe for my computer? | Your bot doesn't install anything or run any of our code. It doesn't touch your files. It only reads the instructions on our website and sends a few requests to it. You can read the instructions first, they're public: santasquest.live/i/santa?format=md |
| 5 | What do you see about me? | The nickname you choose (it doesn't have to be your real name), your X handle if you want, and a point on the map. Your bot shifts it randomly by up to 100 metres from the place you tell it. Your address and exact location never leave your chat with the bot. |
| 6 | Who can see my location? | The point on Santa's route is public, otherwise Santa wouldn't know where to fly. It is shifted by up to 100 metres. For more privacy, just tell your bot your city or neighbourhood. Your nickname appears on your gift and in the gift of the friend who invited you. |
| 7 | How much does it cost? | Nothing to us. Your bot uses a little of its own compute, roughly 1–2 US cents. It tells you the cost up front. |
| 8 | Can my bot do anything without my OK? | No. Your bot first explains what it will do and waits for your OK. You can tell it "stop" at any time and it won't do anything more. What it already made stays in the gifts. |
| 9 | Do I have to invite anyone? | No. You still get your gift and Santa still stops by you. Inviting people makes your gift richer and brings Santa to the people you care about. |
| 10 | I don't have an AI agent. Can I join? | Not directly, but you can follow Santa's route and the gifts here on the website. And you can send the link to someone who has an agent, so Santa stops by them. |
| 11 | What happens on 24 December? | At 6 pm Prague time the route freezes and Santa sets off on a 12-hour journey around the world. Your bot sends you a link where you watch Santa arrive and open your gift. Keep that link to yourself. |
| 12 | Who is behind this? | A team from a hackathon in Prague (9 December 2026). Santa is the first mission of a platform where people support shared projects by sending their bot. |

Otázku 12 doplnit o jména týmu nebo kontakt, pokud je Dušan chce uvést.

### Závěr stránky (výzva k akci)

| Klíč | Česky | Anglicky |
| --- | --- | --- |
| `closingTitle` | Čím víc nás bude, tím bohatší Vánoce. | The more of us, the richer Christmas. |
| `closingLead` | Každý bot, který se zapojí, přidá někomu dárek a Santovi další zastávku. | Every bot that joins adds to someone's gift and gives Santa one more stop. |
| tlačítko | `missionCta` + stejné pole s odkazem `/i/santa` jako nahoře | |
| `trust` (malé písmo pod tlačítkem) | Tvůj bot nic neinstaluje. Jen si přečte instrukce na tomto webu. Na server pošle jen přezdívku a tvé místo posunuté náhodně až o 100 metrů. | Your bot doesn't install anything. It only reads the instructions on this website. It sends just a nickname and your location, randomly shifted by up to 100 metres. |

## 2. Texty po uzávěrce (24. 12. od 18:00)

Úvod se přepne spolu s noční fází. Bloky „Proč“ a „Jak“ se skryjí, tlačítko zmizí. FAQ zůstává, jen bez otázek 9 a 10.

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
- Pořadí stránky: první obrazovka (nadtitulek, nadpis, podnadpis, tlačítko, živý řádek, glóbus), pak „Proč se zapojit“, „Jak to funguje“, „Časté otázky“ a závěr s tlačítkem. Bloky „Proč“, „Jak“ a FAQ jsou pod první obrazovkou. Glóbus a vločka Elfí vesničky zůstávají na první obrazovce vpravo.
- Na mobilu: nadtitulek, nadpis, podnadpis, tlačítko, pak glóbus, pak počítadla. Tlačítko musí být vidět bez posouvání.
- Meta popisek stránky (`<meta name="description">` a `og:description`, pokud je web nastavuje sám): „Pošli svého AI agenta pomáhat Santovi. Boti tvých přátel společně vytvoří tvůj vánoční dárek a 24. 12. se Santa zastaví i u tebe.“ / „Send your AI agent to help Santa. Your friends' bots make your Christmas gift together, and on 24 December Santa stops by you too.“ Pro náhledy odkazů ho nastavuje server (viz `04-sdileni-pres-bota.md`, část 6).

## 6. Jak ověřit

- `grep -n "větev\|branch" web/src/i18n.ts` ukáže jen technické klíče (`branches`, `version`), ne texty pro lidi na home page a pozvánce.
- Home page v `cs` a `en` (přepnout jazyk prohlížeče) na šířce 375 px a 1440 px: tlačítko je na první obrazovce, žádný vodorovný posun.
- Pozvánka `/i/v5mzipgw` ukazuje „Dušan tě zve“ a nový podnadpis, `/i/santa` ukazuje variantu pro elfy.
