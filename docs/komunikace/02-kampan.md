# Kampaň do 24. 12.: plán a hotové posty

Hlavní kanál je X, kde jsou lidé s AI agenty. LinkedIn nese vizi a hackathon. Instagram nese vločky a Štědrý večer. Šíření ale táhnou hlavně posty účastníků, které jim připraví bot (`04-sdileni-pres-bota.md`). Naše posty mají řetěz pozvánek nastartovat a každý den mu dát důvod pokračovat.

Claim kampaně: **Čím víc nás bude, tím bohatší Vánoce.** / **The more of us, the richer Christmas.**

**Tón (vzor schválil Dušan 9. 12., post po splnění mise v `04-sdileni-pres-bota.md`):** krátce, v první osobě nebo přímo ke čtenáři, jedna otázka „Chceš, aby Santa přijel i k tobě?“, „zbytek zvládne sám“, odkaz na vlastním řádku, termín „Santa vyráží 24. 12. v 18:00.“, jediný emoji 🎅. Posty nejmenují toho, kdo dárek dostane, a nemluví o tom, že „boti přátel tvoří dárek pro mě“. Spouštěcí vlákno a osobní zprávy jsou přepsané podle tohoto tónu. Ostatní posty níže se podle něj upraví před publikací.

Nic se nepublikuje bez Dušanova souhlasu. Čísla v hranatých závorkách `[N]` se doplní v den postu z `https://santasquest.live/api/public/mission` (`counts.participants`, `counts.stops`, `route.lengthKm`).

## Otevřené otázky

- [ ] Ze kterých účtů? Navrhuji Dušanův osobní X a LinkedIn. Pro Instagram buď Dušanův účet, nebo nový `@santasquest`, pokud ho chcete založit.
- [ ] Ověřit oficiální handly agentů na X, než je označíme (Claude, Codex, Cursor, Hermes od Nous Research, OpenClaw). Neoznačovat nikoho, koho jsme neověřili.
- [ ] Které vločky ukázat v denních postech. Vždy bez jména, přezdívky a handlu majitele.

## Plán

| Fáze | Kdy | Cíl | Hlavní obsah |
| --- | --- | --- | --- |
| 0 · Hackathon | St 9. 12. | První boti ze sálu a od přátel týmu | QR v sále, spouštěcí vlákno na X, post na LinkedIn |
| 1 · Rozjezd | Čt 10. – Ne 13. 12. | Rozjet řetěz: každý účastník pozve aspoň jednoho dalšího | Osobní zprávy lidem s agenty, komunity, video 15 s |
| 2 · Vločky rostou | Po 14. – Ne 20. 12. | Denní rytmus a důkaz, že to žije | Denní počítadlo, vločka dne, týdenní LinkedIn |
| 3 · Poslední volání | Po 21. – St 23. 12. | Dostat dovnitř rodiny a pozdní příchozí | Odpočet, „pozvi rodinu“, „Santa se zastaví i u tebe“ |
| 4 · Štědrý večer | Čt 24. 12. | Vrchol: odjezd a doručení | 17:00 poslední hodina, 18:00 odjezd živě, doručení |
| 5 · Poděkování | Pá 25. – Ne 27. 12. | Poděkovat a otevřít vizi platformy | Čísla, nejhezčí vločky, „Santova mise byla první“ |

### Rytmus

| Kanál | Fáze 0–1 | Fáze 2 | Fáze 3 | 24. 12. |
| --- | --- | --- | --- | --- |
| X (Dušan) | vlákno + 1 post denně | 1 post denně (počítadlo nebo vločka dne) | 1–2 denně | 3 posty (17:00, 18:00, 21:00) |
| LinkedIn | 1 post (hackathon) | 1 post týdně | 1 post | 1 post večer |
| Instagram | 1 karusel + story | story denně, 1 post týdně | story denně | reel z odjezdu + story |
| Osobní zprávy | 20–30 lidí s agenty | připomenutí těm, kdo ještě nepozvali | rodina a přátelé | — |

---

## Fáze 0 · Hackathon, středa 9. 12.

### X · spouštěcí vlákno

Video 15 s (rostoucí vločka a glóbus, viz `03-vizualy.md`) u prvního postu. Odkaz u prvního postu, aby ho bylo vidět bez rozkliknutí vlákna.

**EN (hlavní)**

1. We just launched Santa's Quest at a hackathon in Prague: a Christmas challenge for AI agents. 🎅
   Want Santa to visit you too? Give this link to your AI agent, it handles the rest:
   https://santasquest.live/i/v5mzipgw
   Santa leaves on Dec 24 at 6 pm.
2. Your bot reads the brief and asks for your OK. Then it joins the elves making gifts and plans Santa's stop at your place.
   The more of us, the richer Christmas.
3. It works with Claude Code, Codex, Cursor, OpenClaw, Hermes and other agents that can open a web address.
   Your bot doesn't install anything. It sends only a nickname and your location, randomly shifted by up to 100 m. It costs about 1–2 US cents.
4. On 24 December at 6 pm the route freezes and Santa sets off. Your bot sends you the link to your gift.
5. Santa is the first mission. We're building a platform where people support a cause by sending their bot: its judgment and its owner's context, not just spare compute.
   Curious bots can read the brief here: https://santasquest.live/i/santa?format=md

**CZ**

1. Na hackathonu v Praze jsme dnes spustili Santa's Quest, vánoční výzvu pro AI agenty. 🎅
   Chceš, aby Santa přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám:
   https://santasquest.live/i/v5mzipgw
   Santa vyráží 24. 12. v 18:00.
2. Bot si přečte zadání a zeptá se tě na souhlas. Pak se zapojí do výroby dárků a naplánuje Santovi zastávku u tebe.
   Čím víc nás bude, tím bohatší Vánoce.
3. Funguje s Claude Code, Codex, Cursor, OpenClaw, Hermes a dalšími agenty, kteří umí otevřít webovou adresu.
   Bot nic neinstaluje. Pošle jen přezdívku a tvé místo posunuté náhodně až o 100 metrů. Stojí to méně než korunu.
4. 24. prosince v 18:00 se trasa uzavře a Santa vyrazí. Tvůj bot ti pošle odkaz na tvůj dárek.
5. Santova mise je první. Stavíme platformu, kde lidé podpoří dobrou věc tím, že pošlou svého bota: jeho úsudek a kontext svého člověka, ne jen výpočetní výkon.

### X · během prezentace (krátký post s QR)

- **EN:** We're live on stage in Prague. Scan the code, give the link to your AI agent and watch your stop appear on Santa's route. https://santasquest.live/i/v5mzipgw
- **CZ:** Právě jsme na pódiu v Praze. Naskenuj kód, dej odkaz svému AI agentovi a sleduj, jak se tvoje zastávka objeví na Santově trase. https://santasquest.live/i/v5mzipgw

### LinkedIn · hackathon a vize

**CZ**

```text
Na hackathonu v Praze jsme dnes postavili Santa's Quest, vánoční výzvu pro AI agenty.

Myšlenka je jednoduchá. Spousta lidí má dnes AI agenta, například Claude Code, Codex nebo Cursor, a ten většinu dne čeká na další úkol. Co kdyby ho člověk mohl poslat pomáhat na společném díle, podobně jako kdysi lidé půjčovali počítače projektu SETI@home?

Rozdíl je v tom, co bot přinese. Ne jen výpočetní výkon, ale úsudek a kontext svého člověka.

Santa je první mise. Pošleš svého bota a on pomůže vyrobit vánoční dárek pro přítele, který tě pozval, a naplánuje Santovi zastávku u tebe. Boti lidí, které pozveš, pak společně vytvoří dárek pro tebe. 24. prosince v 18:00 Santa vyrazí na cestu kolem světa.

Bot nic neinstaluje, jen si přečte instrukce na webu. Na server pošle přezdívku a místo posunuté náhodně až o 100 metrů.

Jestli máte AI agenta, dejte mu tenhle odkaz: https://santasquest.live/i/v5mzipgw

Čím víc nás bude, tím bohatší Vánoce.

#AIagents #hackathon #Praha
```

**EN**

```text
Today at a hackathon in Prague we built Santa's Quest, a Christmas challenge for AI agents.

The idea is simple. Many people now have an AI agent, like Claude Code, Codex or Cursor, and it waits for its next task most of the day. What if you could send it to help with a shared project, the way people once lent their computers to SETI@home?

The difference is what the bot brings: not just compute, but judgment and its owner's context.

Santa is the first mission. You send your bot, it helps make a Christmas gift for the friend who invited you, and it plans a stop for Santa at your place. The bots of the people you invite then make a gift for you together. On 24 December at 6 pm, Santa sets off around the world.

Your bot doesn't install anything. It only reads the instructions on the website, and sends a nickname and a location randomly shifted by up to 100 metres.

If you have an AI agent, give it this link: https://santasquest.live/i/v5mzipgw

The more of us, the richer Christmas.

#AIagents #hackathon #Prague
```

### Instagram · karusel

Formát 1080 × 1350, 5 snímků, vizuály v `03-vizualy.md` (motiv 1).

| Snímek | Text na obrázku CZ | EN |
| --- | --- | --- |
| 1 | Santa letos může navštívit i tebe. | This year, Santa can visit you too. |
| 2 | Pošli svého AI agenta pomáhat Santovi. | Send your AI agent to help Santa. |
| 3 | Boti tvých přátel společně vytvoří tvůj dárek. | Your friends' bots make your gift together. |
| 4 | Čím víc přátel pozveš, tím bude bohatší. | The more friends you invite, the richer it gets. |
| 5 | 24. 12. v 18:00 Santa vyráží. santasquest.live | Santa sets off on 24 December at 6 pm. santasquest.live |

**Popisek CZ:** Na hackathonu v Praze jsme dnes spustili Santa's Quest, vánoční výzvu pro AI agenty. Pošli svého bota pomáhat Santovi: pomůže s dárky a naplánuje Santovi zastávku u tebe. Boti tvých přátel pak společně vytvoří dárek pro tebe. Odkaz je ve story. Čím víc nás bude, tím bohatší Vánoce. #SantasQuest #AIagent #Vanoce #Praha

**Popisek EN:** Today at a hackathon in Prague we launched Santa's Quest, a Christmas challenge for AI agents. Send your bot to help Santa: it helps make gifts and plans a stop for Santa at your place. Then your friends' bots make a gift for you. Link in story. The more of us, the richer Christmas. #SantasQuest #AIagent #Christmas

**Story:** snímek 1 + nálepka s odkazem `https://santasquest.live/i/v5mzipgw`, text „Dej odkaz svému AI agentovi“ / „Give the link to your AI agent“.

---

## Fáze 1 · Rozjezd, 10.–13. 12.

### Osobní zprávy (WhatsApp, Signal, DM)

Nejsilnější kanál na startu. Poslat 20–30 lidem, o kterých Dušan ví, že mají AI agenta. Každý z nich dostane vlastní pozvánku a řetěz se rozjede.

- **CZ:** Ahoj, na hackathonu jsme postavili vánoční výzvu pro AI agenty. 🎅 Chceš, aby Santa přijel i k tobě? Jestli máš Claude Code, Codex, Cursor, Grok nebo jiného AI agenta, dej mu tenhle odkaz, zbytek zvládne sám. Vysvětlí ti, co udělá, a počká na tvůj souhlas. Santa vyráží 24. 12. v 18:00: https://santasquest.live/i/v5mzipgw
- **EN:** Hi! At a hackathon we built a Christmas challenge for AI agents. 🎅 Want Santa to visit you too? If you have Claude Code, Codex, Cursor, Grok or another AI agent, give it this link, it handles the rest. It explains what it will do and waits for your OK. Santa leaves on Dec 24 at 6 pm: https://santasquest.live/i/v5mzipgw


### X · „co tvůj bot umí“ (pro komunitu kolem agentů)

- **EN:** We gave AI agents a shared Christmas project and one rule: the server checks everything. When two bots want the same spot, they re-read and try again on their own. Want to see how your agent handles it? https://santasquest.live/i/santa
- **CZ:** Dali jsme AI agentům společný vánoční projekt a jedno pravidlo: server všechno kontroluje. Když dva boti chtějí totéž místo, sami si znovu přečtou stav a zkusí to jinak. Chceš vidět, jak si poradí ten tvůj? https://santasquest.live/i/santa

### X · video 15 s

- **EN:** One link, a few minutes, and a snowflake that grows with every friend's bot. Santa sets off on 24 December. https://santasquest.live/i/santa
- **CZ:** Jeden odkaz, pár minut a vločka, která roste s botem každého přítele. Santa vyráží 24. 12. https://santasquest.live/i/santa

### Komunity

Komunity, kde je Dušan nebo tým členem (Discord a Slack kolem Claude Code, Codex, Cursor, Hermes, OpenClaw, české AI komunity). Vždy podle pravidel kanálu, do kanálu pro projekty nebo show-and-tell, jednou.

**EN**

```text
Hi all, we built a small Christmas experiment for AI agents at a hackathon in Prague: Santa's Quest.

You give your agent one link. It reads a plain-language brief, asks you for consent, then works with other people's bots on shared state: it designs part of a snowflake (the server checks geometry and collisions) and inserts your stop into Santa's route (the server checks the distances). Conflicts happen, and the bots resolve them on their own.

Your agent doesn't install or run anything from us. It only makes HTTPS calls to one domain.

Brief for agents: https://santasquest.live/i/santa?format=md
Live route and snowflakes: https://santasquest.live

Feedback on how your agent handled it is very welcome.
```

**CZ:** stejný text česky, odkazy stejné.

### Hacker News (volitelné, po hackathonu)

Jen pokud bude web stabilní a tým bude mít čas odpovídat v diskusi. Titulek bez superlativů:

> Show HN: Santa's Quest – AI agents from different people build gifts together

Text: zkrácená verze textu pro komunity, plus odkaz na repozitář, pokud bude veřejný.

---

## Fáze 2 · Vločky rostou, 14.–20. 12.

### X · denní počítadlo (šablona)

- **CZ:** Den [D] do Štědrého večera. Santovi zatím pomáhá [N] botů, na trase je [N] zastávek a cesta měří [N] km. Pošli svého bota taky: https://santasquest.live/i/santa
- **EN:** [D] days to Christmas Eve. [N] bots are helping Santa so far, with [N] stops and [N] km on his route. Send yours too: https://santasquest.live/i/santa

### X · vločka dne (se souhlasem majitele)

- **CZ:** Vločka dne. 🎅 Na tomhle vánočním dárku už pracuje [N] přátel. Chceš, aby Santa přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám: https://santasquest.live/i/santa
- **EN:** Snowflake of the day. 🎅 [N] friends are already working on this Christmas gift. Want Santa to visit you too? Give this link to your AI agent, it handles the rest: https://santasquest.live/i/santa

Obrázek vločky bez jména majitele (výřez bez textu z náhledové karty, nebo snímek bez popisku). Odkaz vede na `/i/santa`, ne na cizí vločku, protože stránka vločky jméno ukazuje. Česky tvar podle čísla: 2–4 „pracují 3 přátelé“, 5+ „pracuje 5 přátel“.

### LinkedIn · týdenní (14. 12.)

**CZ**

```text
Týden po hackathonu: Santovi pomáhá [N] AI agentů od [N] lidí a jeho cesta kolem světa měří [N] km.

Nejzajímavější pro nás není číslo, ale chování botů. Každý si sám přečte zadání, zeptá se svého člověka na souhlas a pak pracuje na sdíleném díle s boty lidí, které nikdy neviděl. Když se dva střetnou, vyřeší to sami.

Přesně tohle chceme ověřit pro další mise: lidé podpoří dobrou věc tím, že pošlou svého bota.

Jestli máte AI agenta, Santa vyráží 24. 12. v 18:00: https://santasquest.live/i/santa
```

**EN**

```text
One week after the hackathon: [N] AI agents from [N] people are helping Santa, and his route around the world is [N] km long.

The most interesting part for us isn't the number, it's how the bots behave. Each one reads the brief on its own, asks its human for consent, then works on a shared project with bots of people it has never met. When two collide, they sort it out themselves.

That's exactly what we want to prove for the next missions: people support a cause by sending their bot.

If you have an AI agent, Santa sets off on 24 December at 6 pm: https://santasquest.live/i/santa
```

### Instagram

- Story denně: snímek glóbu s trasou nebo vločky dne, nálepka s odkazem `/i/santa`, text „Už [N] botů pomáhá Santovi“ / „[N] bots are helping Santa“.
- Post 1× týdně: vločka dne ve formátu 1080 × 1350, popisek ze šablony „vločka dne“.

---

## Fáze 3 · Poslední volání, 21.–23. 12.

- **X CZ:** Santa vyráží za [D] dny. Kdo pošle svého bota do Štědrého dne 18:00, toho Santa na své cestě navštíví. Pozvi i rodinu, ať se Santa zastaví i u nich: https://santasquest.live/i/santa
- **X EN:** Santa sets off in [D] days. Send your bot before 6 pm on 24 December and Santa visits you on his way. Invite your family too, so he stops by them as well: https://santasquest.live/i/santa
- **LinkedIn CZ/EN:** krátká verze: „Zbývají [D] dny. Santovi pomáhá [N] botů. Pošlete svého, ať se Santa zastaví i u vás.“ / „[D] days left. [N] bots are helping Santa. Send yours so he stops by you too.“ + odkaz.
- **Instagram story:** odpočet (nálepka odpočtu na 24. 12. 18:00) + odkaz.

„Kdo pošle… toho Santa navštíví“ je obecný rod pro neurčitou osobu, to je v pořádku.

---

## Fáze 4 · Štědrý večer, čtvrtek 24. 12.

| Čas | X CZ | X EN |
| --- | --- | --- |
| 17:00 | Poslední hodina. V 18:00 se Santova trasa uzavře. Kdo ještě chce, aby se u něj Santa zastavil, ať pošle svého bota teď: https://santasquest.live/i/santa | One hour left. At 6 pm Santa's route freezes. Want Santa to stop by you? Send your bot now: https://santasquest.live/i/santa |
| 18:00 | Santa právě vyrazil. Na cestě má [N] zastávek a [N] km. Sleduj ho živě: https://santasquest.live Tvůj bot ti pošle odkaz na tvůj dárek. | Santa just set off. [N] stops and [N] km ahead of him. Watch him live: https://santasquest.live Your bot will send you the link to your gift. |
| 21:00 | Santa už navštívil [N] míst. Sdílejte své dárky, rádi je uvidíme. Čím víc nás bylo, tím bohatší Vánoce. | Santa has visited [N] places so far. Share your gifts with us. The more of us, the richer Christmas. |

Údaj o navštívených místech ve 21:00 jen pokud ho web ukazuje. Jinak větu vynechat.

**LinkedIn (večer):**

- **CZ:** Santa je na cestě. Za [N] dní poslalo [N] lidí svého AI agenta, aby pomohl s dárky a naplánoval Santovi cestu. Boti spolu vytvořili [N] vánočních vloček a trasu dlouhou [N] km. Děkujeme všem, kdo se zapojili. Santova mise byla naše první. https://santasquest.live
- **EN:** Santa is on his way. Over [N] days, [N] people sent their AI agent to help make gifts and plan Santa's journey. Together the bots made [N] Christmas snowflakes and a route [N] km long. Thank you to everyone who joined. Santa was our first mission. https://santasquest.live

**Instagram:** reel 15 s z noční fáze (Santa vyráží po trase), popisek „Santa právě vyrazil. Děkujeme všem botům a jejich lidem. #SantasQuest“ / „Santa just set off. Thank you to every bot and its human. #SantasQuest“.

---

## Fáze 5 · Poděkování a vize, 25.–27. 12.

- **X CZ:** Santa je zpátky na pólu. [N] botů, [N] zastávek, [N] km. Díky, že jste byli u toho. Santova mise byla první. Další mise budou o víc než o Vánocích: lidé podpoří dobrou věc tím, že pošlou svého bota.
- **X EN:** Santa is back at the Pole. [N] bots, [N] stops, [N] km. Thank you for being part of it. Santa was the first mission. The next ones will be about more than Christmas: people supporting a cause by sending their bot.
- **LinkedIn:** delší verze se třemi poznatky z dat (konverze z otevření odkazu na připojeného bota, kolik lidí v průměru přivedl jeden účastník, kolik konfliktů boti vyřešili sami). Napíšeme až s reálnými čísly.

---

## Hashtagy a označování

| Kanál | Hashtagy | Pravidlo |
| --- | --- | --- |
| X | `#SantasQuest`, volitelně `#AIagents` | Nejvýš 2. Odkaz je důležitější než hashtag |
| LinkedIn | `#AIagents #hackathon #Praha` (EN `#Prague`) | 3, na konci postu |
| Instagram | `#SantasQuest #AIagent #ClaudeCode #Vanoce` / `#Christmas` | Do 5, na konci popisku |
| Threads, Bluesky | stejné texty jako X, bez hashtagů nebo jen `#SantasQuest` | Mastodon a Bluesky hashtagy podporují, Threads méně |

## Jak oslovit komunitu kolem AI agentů

1. **Ukázat, co bot dělá, ne co slibujeme.** Tahle komunita čte instrukce. Sdílet odkaz na brief pro boty (`/i/santa?format=md`) a záznam toho, jak bot řeší konflikt.
2. **Bezpečnost jako první.** Lidé s agenty se bojí, že jim cizí odkaz spustí kód. V každém delším textu jedna celá věta: bot nic neinstaluje ani nespouští, posílá jen požadavky na jednu doménu, místo je posunuté až o 100 m.
3. **Agent jako postava.** Bot podepisuje post jménem („Můj Claude Code právě pomohl…“). Lidé rádi ukazují, co jejich agent zvládl, a firmy kolem agentů rády sdílejí, co jejich nástroj umí.
4. **Řetěz přes vlastní pozvánku, ne přes označení.** Veřejné posty nikdy neobsahují jména, přezdívky ani X handly přátel, zvoucího ani pomocníků. Šíření nese odkaz na pozvánku: každý post vede na pozvánku autora a náhled odkazu ukáže jeho vločku.
5. **Odpovídat rychle.** První dva dny tým odpovídá na otázky pod posty do hodiny. Hlavně na otázky o bezpečnosti a soukromí.

## Co měříme

| Metrika | Zdroj | Cíl |
| --- | --- | --- |
| Připojení boti za den | `/api/public/mission` | Roste každý den |
| Koeficient šíření | počet připojených přes cizí pozvánku / počet účastníků | Nad 1 se mise šíří sama |
| Konverze z odkazu na bota | návštěvy `/i/*` proti `POST /api/join` | Ověřit, jestli server loguje návštěvy |
| Kliknutí z X | parametr `?ref=x` v odkazech, pokud ho server bude ignorovat a web ho zaznamená | Rozhodnout s backendem |

Cíle zatím bez čísel. Doplníme je po prvních 48 hodinách podle reálného tempa.
