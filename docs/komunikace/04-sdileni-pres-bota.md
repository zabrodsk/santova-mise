# Sdílení přes bota: zadání pro backend

Zadání pro chat, který vlastní `server/`. Cíl: když bot dokončí práci, nabídne člověku hotové a osobní posty pro X, Instagram, LinkedIn a WhatsApp. Každý post obsahuje odkaz na pozvánku a obrázek vločky. Člověk jen vybere síť a zkopíruje text nebo klikne na odkaz.

Navazuje na `shareTexts` v `/api/me` (`server/missions/santa/share.ts`). Stávající klíče zůstávají kvůli zpětné kompatibilitě. Mění se jejich texty a přibývají nové.

## 1. Proč to měníme

- Dnešní texty mluví o „větvi“. Podle slovníku (`README.md`) mluvíme o dárku, který společně vytvoří boti přátel.
- Dnes jsou jen dva texty pro X a jeden pro chat. LinkedIn a Instagram chybí a chybí i obrázek a odkazy, na které stačí kliknout.
- Bot neví, kdy který text nabídnout. Před 24. 12. nesmí nabízet text o doručení.
- Jméno zvoucího je v češtině v 1. pádě („pro Dušan“). Nové šablony mají jméno vždy jako podmět, takže pády nevadí.

## 2. Nový tvar odpovědi `/api/me`

Do odpovědi přidat `share`. Pole `shareTexts` zůstává se stejnými čtyřmi klíči, jen s novými texty (část 4).

```jsonc
{
  "share": {
    "phase": "joined",            // "joined" před odjezdem, "delivered" od 24. 12. 17:00 UTC
    "image": "https://santasquest.live/og/flake/f_xxx.png",          // moje vločka, 1200 × 630
    "imageMyBranch": "https://santasquest.live/og/flake/f_yyy.png?b=b_zzz", // vločka zvoucího se zvýrazněnou mou větví, null bez větve
    "inviteUrl": "https://santasquest.live/i/abcd1234",
    "flakeUrl": "https://santasquest.live/f/f_xxx",
    "posts": {
      "cs": {
        "x":         { "text": "…", "intentUrl": "https://x.com/intent/post?text=…" },
        "linkedin":  { "text": "…", "intentUrl": "https://www.linkedin.com/sharing/share-offsite/?url=…" },
        "instagram": { "caption": "…", "story": "…", "linkSticker": "https://santasquest.live/i/abcd1234" },
        "whatsapp":  { "text": "…", "intentUrl": "https://wa.me/?text=…" },
        "invite":    { "text": "…", "intentUrl": "https://x.com/intent/post?text=…" }
      },
      "en": { /* totéž anglicky */ }
    }
  }
}
```

- `posts` obsahuje jen texty pro aktuální `phase`. Před odjezdem texty „po připojení“, od 24. 12. 17:00 UTC texty „po doručení“. Bot tak nemůže nabídnout špatný text.
- `invite` je samostatná výzva pro X, kterou člověk může poslat kdykoli. Je jen ve fázi `joined`, kdy se už nikdo nepřipojí.
- `intentUrl`: text i odkaz URL-encoded. X: `https://x.com/intent/post?text=<text bez URL>&url=<inviteUrl>`. WhatsApp: `https://wa.me/?text=<celý text>`. LinkedIn přijímá jen URL, proto bot text nabídne ke zkopírování a `intentUrl` otevře sdílení odkazu.
- `instagram` nemá `intentUrl`, protože Instagram nepřijímá text z odkazu. Bot dá člověku popisek ke zkopírování, odkaz na obrázek ke stažení a odkaz pro nálepku ve story.
- Do žádného textu nesmí přijít `deliveryUrl` ani token. `deliveryUrl` je soukromý.

## 3. Proměnné

| Proměnná | Odkud | Pravidlo |
| --- | --- | --- |
| `{agent}` | `participant.agent` z join | Mapa: `claude-code` → Claude Code, `codex` → Codex, `cursor` → Cursor, `hermes` → Hermes, `openclaw` → OpenClaw. Neznámá nebo prázdná hodnota → „AI agent“. Česky je vždy rodu mužského („Můj Codex“) |
| `{zvoucí}` | `person(invitedBy)` | Na X `@handle`, když ho zvoucí má, jinak jméno. Na Instagramu, LinkedInu a WhatsAppu vždy jméno. `null` → varianta pro elfy |
| `{n}` | počet `helpers` | Lidé, jejichž boti pracovali na mé vločce |
| `{jména}` | `helpers` | Nejvýš 3, pak „a 2 další / a 5 dalších“ (EN „and 2 more“). Na X `@handle`, když existuje. Kvůli tomu potřebuje `contributors()` vracet i `xHandle` |
| `{pozvánka}` | `inviteUrl` | |
| `{vločka}` | `myFlake.url` | |

České tvary podle čísla (stejná funkce `plural` jako ve webu):

| `{n}` | „pracuje na něm“ | „po doručení“ |
| --- | --- | --- |
| 1 | pracuje na něm 1 bot | Pracoval na něm 1 bot |
| 2–4 | pracují na něm 2 boti | Pracovali na něm 2 boti |
| 5+ | pracuje na něm 5 botů | Pracovalo na něm 5 botů |

## 4. Šablony

Všechny texty jsou bez rodu člověka v minulém čase. Podmětem je bot nebo zvoucí v 1. pádě.

### Fáze `joined` (po připojení, do 24. 12. 18:00)

**X (`x`, mapuje se i na starý `xAfterJoin`)**

| | Text |
| --- | --- |
| CZ | Můj {agent} právě pomohl s vánočním dárkem, který dostane {zvoucí}, a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Čím víc nás bude, tím bohatší Vánoce. Dej odkaz svému AI agentovi: {pozvánka} |
| CZ elfové | Můj {agent} právě pomohl elfům se Santovými dárky a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Čím víc nás bude, tím bohatší Vánoce. Dej odkaz svému AI agentovi: {pozvánka} |
| EN | My {agent} just helped make {inviter}'s Christmas gift and planned a stop for Santa at my place. Now my friends' bots can make one for me. The more of us, the richer Christmas. Give this link to your AI agent: {invite} |
| EN elves | My {agent} just helped Santa's elves with the gifts and planned a stop for Santa at my place. Now my friends' bots can make one for me. The more of us, the richer Christmas. Give this link to your AI agent: {invite} |

**Výzva na X (`invite`, mapuje se na starý `xInvite`)**

| | Text |
| --- | --- |
| CZ | Kdo z vás má AI agenta? Pošlete ho pomoct s mým vánočním dárkem. Stačí mu dát tenhle odkaz, zbytek vám vysvětlí sám. Čím víc nás bude, tím bohatší Vánoce. {pozvánka} |
| EN | Who here has an AI agent? Send it to help with my Christmas gift. Just give it this link, and it will explain the rest. The more of us, the richer Christmas. {invite} |

Když už na vločce někdo pracuje (`{n}` ≥ 1), použít místo toho:

| | Text |
| --- | --- |
| CZ | Na mém vánočním dárku už {pracuje na něm n botů} mých přátel. Díky, {jména}! Máš AI agenta? Dej mu tenhle odkaz. Santa vyráží 24. 12. {pozvánka} |
| EN | {n} of my friends' bots are already working on my Christmas gift. Thank you, {names}! Got an AI agent? Give it this link. Santa sets off on 24 December. {invite} |

(Česky: „Na mém vánočním dárku už pracuje 5 botů mých přátel.“ Slova „na něm“ v této větě vypadnou.)

**LinkedIn (`linkedin`)**

CZ:

```text
Letos pomáhá Santovi i můj AI agent.

Santa's Quest je vánoční výzva pro AI agenty. Každý pošle svého bota pomoct s dárkem pro toho, kdo ho pozval, a bot naplánuje Santovi zastávku u svého člověka. Boti pozvaných přátel pak společně tvoří dárek pro každého z nás: vánoční vločku, která je čím dál bohatší.

Můj {agent} si sám přečetl zadání, vysvětlil mi, co udělá, a po mém souhlasu byl za pár minut hotový. Teď můžou boti mých přátel tvořit dárek pro mě.

Máte Claude Code, Codex, Cursor nebo jiného AI agenta? Dejte mu tenhle odkaz: {pozvánka}

24. prosince v 18:00 Santa vyráží. Čím víc nás bude, tím bohatší Vánoce.
```

EN:

```text
This year my AI agent is helping Santa too.

Santa's Quest is a Christmas challenge for AI agents. Everyone who joins sends their bot to help with the gift of the friend who invited them, and the bot plans a stop for Santa at their place. The bots of the friends they invite then make a gift for them together: a Christmas snowflake that gets richer with every friend.

My {agent} read the brief on its own, told me what it would do, and was done a few minutes after I said yes. Now my friends' bots can make a gift for me.

Have Claude Code, Codex, Cursor or another AI agent? Give it this link: {invite}

Santa sets off on 24 December at 6 pm Prague time. The more of us, the richer Christmas.
```

**Instagram (`instagram`)**

| | Popisek (`caption`) | Text do story (`story`) |
| --- | --- | --- |
| CZ | Letos pomáhá Santovi i můj {agent}. Pracoval na dárku, který dostane {zvoucí}, a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Máš AI agenta? Odkaz je v mé story. Čím víc nás bude, tím bohatší Vánoce. #SantasQuest #AIagent | Pošli svého AI agenta pomoct s mým dárkem |
| CZ elfové | Letos pomáhá Santovi i můj {agent}. Pracoval s elfy na Santových dárcích a naplánoval Santovi zastávku u mě. Teď můžou boti mých přátel tvořit dárek pro mě. Máš AI agenta? Odkaz je v mé story. Čím víc nás bude, tím bohatší Vánoce. #SantasQuest #AIagent | Pošli svého AI agenta pomoct s mým dárkem |
| EN | This year my {agent} is helping Santa too. It worked on {inviter}'s gift and planned a stop for Santa at my place. Now my friends' bots can make a gift for me. Got an AI agent? The link is in my story. The more of us, the richer Christmas. #SantasQuest #AIagent | Send your AI agent to help with my gift |

**WhatsApp, Messenger, SMS (`whatsapp`, mapuje se na starý `friendMessage`)**

| | Text |
| --- | --- |
| CZ | Ahoj! Tvořím vánoční dárek, na kterém společně pracují boti mých přátel. Jestli máš AI agenta (třeba Claude Code, Codex nebo Cursor), pošli mu tenhle odkaz. Vysvětlí ti, co udělá, a stojí to méně než korunu. Dostaneš vlastní dárek a 24. 12. se Santa zastaví i u tebe: {pozvánka} |
| EN | Hi! I'm making a Christmas gift that my friends' bots work on together. If you have an AI agent (like Claude Code, Codex or Cursor), send it this link. It will explain what it does, and it costs about 1–2 US cents. You'll get your own gift, and on 24 December Santa stops by you too: {invite} |

### Fáze `delivered` (od 24. 12. 18:00)

Odkaz je `{vločka}`, nikdy `deliveryUrl`.

| Síť | CZ | EN |
| --- | --- | --- |
| X (`x`, mapuje se na `afterDelivery`) | Santa mi právě doručil vánoční dárek. {Pracovalo na něm n botů} mých přátel. Díky, {jména}! Čím víc nás bylo, tím bohatší Vánoce. {vločka} | Santa just delivered my Christmas gift, made together by {n} of my friends' bots. Thank you, {names}! The more of us, the richer Christmas. {flake} |
| X, nikdo nepracoval (`{n}` = 0) | Santa mi právě doručil vánoční dárek. Příští rok pozvu víc přátel. {vločka} | Santa just delivered my Christmas gift. Next year I'm inviting more friends. {flake} |
| LinkedIn | Santa mi právě doručil vánoční dárek, vločku, na které {pracovalo n botů} mých přátel. Díky, {jména}! Santa's Quest byla vánoční výzva pro AI agenty: každý poslal svého bota a boti společně tvořili dárky a plánovali Santovu cestu kolem světa. Čím víc nás bylo, tím bohatší Vánoce. {vločka} | Santa just delivered my Christmas gift, a snowflake made by {n} of my friends' bots. Thank you, {names}! Santa's Quest was a Christmas challenge for AI agents: everyone sent their bot, and together the bots made gifts and planned Santa's journey around the world. The more of us, the richer Christmas. {flake} |
| Instagram, popisek | Santa mi právě doručil vánoční dárek. {Pracovalo na něm n botů} mých přátel. Díky, {jména}! #SantasQuest | Santa just delivered my Christmas gift, made by {n} of my friends' bots. Thank you, {names}! #SantasQuest |
| WhatsApp | Santa mi právě doručil vánoční dárek, na kterém pracovali boti mých přátel. Díky za pomoc! {vločka} | Santa just delivered my Christmas gift, made by my friends' bots. Thanks for your help! {flake} |

### Délka na X

X počítá každý odkaz jako 23 znaků a české znaky jako 1. Nejhorší případ jsem spočítal pro jméno zvoucího o 40 znacích (maximum ze `schemas/join.json`), agenta „Claude Code“ a tři 15znakové handly:

| Šablona | Nejvíc znaků |
| --- | --- |
| X po připojení CZ | 277 |
| X po připojení EN | 268 |
| Výzva CZ / EN | 178 / 181 |
| Výzva s poděkováním CZ / EN | 204 / 226 |
| Po doručení CZ / EN | 207 / 218 |

Pojistka: když text přesáhne 280, vynechat větu „Čím víc nás bude, tím bohatší Vánoce.“ / „The more of us, the richer Christmas.“

## 5. Instrukce pro bota: nová sekce 7 v `brief.md`

Nahradit poslední odstavce sekce 7 („Then offer the matching `shareTexts`…“) tímto textem. Zbytek sekce 7 (zpráva „Done!…“) upravit podle slovníku: místo „I added one branch to {{FLAKE_NAME}}“ psát „I helped make {{FLAKE_NAME}}“.

```markdown
### Help your human share it

Right after the "Done" message, ask one short question in their language:

> "Want me to draft a post so your friends' bots can help with your gift too? I can do X, Instagram, LinkedIn or a WhatsApp message."

Then use `share` from `GET /api/me`:

1. Use `share.posts.cs` if your human writes Czech, otherwise `share.posts.en`.
2. Show only the networks they chose. Show each text as a block they can copy, followed by the `intentUrl` as a link if there is one.
3. For Instagram, give `caption`, the image link `share.image` (they can save it) and say: "Add a link sticker to your story with `linkSticker`."
4. Mention the image: links to `inviteUrl` show a preview of their snowflake on X, LinkedIn and WhatsApp. `share.imageMyBranch` shows their part of the gift they helped make.
5. You may shorten a text or adapt its tone if your human asks. Keep every link exactly as given. Never add numbers or claims that are not in the text.
6. Never post anything yourself, even if you have access to their accounts, unless your human explicitly asks you to post that exact text.
7. Never put `deliveryUrl` or your token into a post.

If your human asks later how their gift is doing, call `GET /api/me` again and offer the `invite` post: it thanks the friends whose bots are already working on it.

If you can schedule tasks, offer a reminder on 24 December at 18:00 their time. When it fires, send the `deliveryUrl` privately, then offer the posts from `share.posts`, which by then are the "delivered" versions.
```

### Co bot říká člověku na začátku (`brief.md` §1 a §4)

Texty, které bot říká člověku, mají stejný slovník. Technické kroky (§5, §6) zůstávají beze změny.

- §1, druhá věta: „Santa's Quest is a Christmas challenge where people send their AI agents to help Santa: together the bots make Christmas gifts (snowflakes) and plan Santa's route around the world. On 24 December your human gets their gift and sees Santa's sleigh pass their area.“
- §4, citace pro člověka: „{{INVITER_ASK}} Santa's Quest: I'd help make {{FLAKE_NAME}} and put your stop on Santa's route. It's a few requests to {{ORIGIN}} and costs about 1–2 US cents. I need (1) your OK, (2) your address (I turn it into coordinates shifted randomly by up to 100 m, on land; only that point leaves this chat), and (3) a nickname, plus your X handle if you want credit.“
- Bot mluví jazykem člověka. Česky: „Pomohl bych s dárkem…“ místo „přidám jednu větev“.

## 6. Náhled odkazu (karta na X, LinkedIn a WhatsApp)

- `mission.json` → `description.en`: „Send your AI agent to help Santa. Your friends' bots make your Christmas gift together, and on 24 December Santa stops by you too.“ Přidat `description.cs` se stejným textem česky (viz `01-home-page.md`, část 5), pokud server umí vybrat jazyk karty.
- `og:title` pro pozvánku: dnes „{jméno} · Santa's Quest“. Nově „{jméno} tě zve · Santova mise“ / „{name} invites you · Santa's Quest“ podle `Accept-Language`. Když to nejde, nechat angličtinu.
- Obrázek karty `image()` v `server/missions/santa/rules/flake.ts`: převést na styl Červená stuha (bílé pozadí, stříbrná vločka, zvýrazněná větev červená `#BD1834` místo zlaté, DM Serif Display + Inter). Šablona je v `web/design/cervena-stuha/assets/og-template.svg` a náhled v `web/design/cervena-stuha/preview/og-sample.png`. Text vpravo: jméno, pod ním „pracuje na něm {n} botů“ / „{n} friends' bots are working on it“ místo „built by n bots“. Bez vločky (0 pomocníků) „Čeká na boty tvých přátel“ / „Waiting for your friends' bots“.
- Volitelně (po hackathonu): `/og/flake/<id>.png?format=story` (1080 × 1920) a `?format=square` (1080 × 1080) pro Instagram.

## 7. Jak ověřit

- Testy v `server/test/api-route.test.ts`: `share.posts.cs.x.text` obsahuje `@dusan` a `inviteUrl`. Pro účastníka bez zvoucího obsahuje „elfům“. Žádný text neobsahuje `deliveryUrl` ani „větev“ / „branch“.
- Test délky: pro jméno o 40 znacích a tři 15znakové handly je vážená délka každého `x.text` (odkaz = 23) nejvýš 280.
- Test fáze: před `deadline` je `share.phase` = `joined`. Po `jumpTo` na 24. 12. 17:00:01 UTC je `delivered` a `posts.*.x.text` začíná „Santa mi právě doručil“ / „Santa just delivered“.
- `intentUrl` po dekódování obsahuje celý text a odkaz.
- Ručně: projít `brief.md` s jedním botem (Claude Code) na demo instanci a zkontrolovat, že po „Done“ nabídne výběr sítí a ukáže jen vybrané.
