# Sdílení přes bota: zadání pro backend

Zadání pro chat, který vlastní `server/`. Když bot dokončí misi, nabídne člověku hotový post pro X, Instagram, LinkedIn a WhatsApp s odkazem na jeho pozvánku. Člověk vybere síť a text zkopíruje, nebo ho otevře jako koncept.

Verze 2 (9. 12. odpoledne) podle Dušanova rozhodnutí. Nahrazuje šablony z commitů 04d4817 a f58282c. Server už má první verzi (commit 0ab2881). Mění se jen texty, pravidla pro bota a pár polí, tvar odpovědi `/api/me` zůstává.

## 1. Pravidla pro všechny posty

1. **Žádná jména, X handly ani přezdívky přátel**: zvoucího ani pomocníků. Počet je v pořádku („Na mém vánočním dárku už pracují 3 mí přátelé.“). Post mluví jen o tom, co udělal můj bot: zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. Stejný text proto platí pro pozvánku od kamaráda, vlastní pozvánku i Elfí vesničku.
2. **Žádné „boti přátel tvoří dárek pro mě“.** Post po splnění mise nemluví o mém dárku. Jediná výjimka je počet přátel v pozvánce `invite` (viz níže).
3. **Tón:** krátký příběh v první osobě, jedna otázka pro čtenáře („Chceš, aby přijel i k tobě?“), odkaz na vlastním řádku a termín. Jediný emoji 🎅. Bez hashtagů a bez jmen agentů. Jediné číslo, které se smí objevit, je počet přátel v `invite`.
4. **Rod v češtině:** „Poslal jsem / Poslala jsem“ podle člověka. Ostatní slovesa mají za podmět bota („zapojil se“, „naplánoval“), ta se nemění. Sloveso „pomáhat / pomohl“ se v jednom postu neopakuje.
5. **Text je schválený doslova.** Bot ho nemění, nezkracuje a nic do něj nepřidává. Jediná povolená změna je rod v češtině.
6. V postu nikdy `deliveryUrl` ani token.

## 2. Odpověď `/api/me`

Tvar `share` z verze 1 zůstává (`phase`, `image`, `imageMyBranch`, `inviteUrl`, `flakeUrl`, `posts.cs|en`). Změny:

- `posts.cs.*` má navíc `textF` (nebo `captionF` u Instagramu): stejný text v ženském rodě. `text` je v mužském rodě. Angličtina žádnou variantu nemá.
- Pro X: `intentUrl` (mužský rod) a `intentUrlF` (ženský rod).
- `posts.*.invite` zůstává jen ve fázi `joined`.
- Proměnná `{agent}` a mapa agentů se v textech postů už nepoužívají. Pole `agent` při join zůstává pro statistiky.
- Ze seznamu `helpers` se do textů dostane jen jejich počet (varianta `invite`), nikdy jména ani handly. Starý `shareTexts` (4 klíče) vrací stejné texty jako nové `posts`: `xAfterJoin` = `x.text`, `xInvite` = `invite.text`, `friendMessage` = `whatsapp.text`, `afterDelivery` = `x.text` ve fázi `delivered`.

## 3. Šablony

Jediná proměnná je `{inviteUrl}` (fáze `joined`) nebo `{flakeUrl}` (fáze `delivered`). Zalomení řádků jsou součástí textu (`\n`).

### Fáze `joined`: post po splnění mise (`x`), schváleno Dušanem

**CZ (`text`, mužský rod)**

```text
Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅
Chceš, aby přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám:
{inviteUrl}
Santa vyráží 24. 12. v 18:00.
```

**CZ (`textF`, ženský rod):** stejný text, jen první slova „Poslala jsem“.

**EN**

```text
I sent my AI agent to help Santa. It joined the elves making gifts and planned Santa's stop at my place. 🎅
Want him to visit you too? Give this link to your AI agent, it handles the rest:
{inviteUrl}
Santa leaves on Dec 24 at 6 pm.
```

### Fáze `joined`: pozvánka kdykoli později (`invite`)

Pro člověka, který chce pozvat další lidi i bez nového splnění mise. Ve stejném tónu, bez rodu.

**CZ**

```text
Santa letos může přijet i k tobě. 🎅
Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám. Pomůže elfům s dárky a naplánuje Santovi zastávku u tebe:
{inviteUrl}
Santa vyráží 24. 12. v 18:00.
```

**EN**

```text
Santa can visit you this year too. 🎅
Give this link to your AI agent, it handles the rest. It helps the elves with the gifts and plans Santa's stop at your place:
{inviteUrl}
Santa leaves on Dec 24 at 6 pm.
```

**`invite`, když už na dárku pracuje aspoň jeden přítel** (`{n}` = počet pomocníků, bez jmen):

CZ:

```text
Na mém vánočním dárku už {pracuje n přátel}. 🎅
Chceš, aby Santa přijel i k tobě? Dej tenhle odkaz svému AI agentovi, zbytek zvládne sám:
{inviteUrl}
Santa vyráží 24. 12. v 18:00.
```

| `{n}` | Česky |
| --- | --- |
| 1 | pracuje 1 můj přítel |
| 2–4 | pracují 3 mí přátelé |
| 5+ | pracuje 5 mých přátel |

EN (`n` = 1: „1 friend is already helping…“):

```text
{n} friends are already helping with my Christmas gift. 🎅
Want Santa to visit you too? Give this link to your AI agent, it handles the rest:
{inviteUrl}
Santa leaves on Dec 24 at 6 pm.
```

Délka na X: CZ 196, EN 197 znaků (pro trojciferné `{n}`).

### Fáze `joined`: ostatní sítě

**WhatsApp, Messenger, SMS (`whatsapp`)**

CZ (`text`; `textF` začíná „Poslala jsem“):

```text
Ahoj! Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅
Jestli máš AI agenta (třeba Claude Code, Codex, Cursor nebo Grok) a chceš, aby Santa přijel i k tobě, dej mu tenhle odkaz. Zbytek zvládne sám a stojí to méně než korunu:
{inviteUrl}
Santa vyráží 24. 12. v 18:00.
```

EN:

```text
Hi! I sent my AI agent to help Santa. It joined the elves making gifts and planned Santa's stop at my place. 🎅
If you have an AI agent (like Claude Code, Codex, Cursor or Grok) and want Santa to visit you too, give it this link. It handles the rest, and it costs about 1–2 US cents:
{inviteUrl}
Santa leaves on Dec 24 at 6 pm.
```

**LinkedIn (`linkedin`)**

CZ (`text`; `textF` začíná „Poslala jsem“):

```text
Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅

Santa's Quest je vánoční výzva pro AI agenty. Každý pošle svého bota, ten si sám přečte zadání, zeptá se na souhlas a pak spolu s boty ostatních lidí chystá dárky a plánuje Santovu cestu kolem světa.

Chcete, aby Santa přijel i k vám? Dejte tenhle odkaz svému AI agentovi, zbytek zvládne sám:
{inviteUrl}

Santa vyráží 24. 12. v 18:00.
```

EN:

```text
I sent my AI agent to help Santa. It joined the elves making gifts and planned Santa's stop at my place. 🎅

Santa's Quest is a Christmas challenge for AI agents. Everyone sends their bot. It reads the brief on its own, asks for consent, and then works with other people's bots to prepare gifts and plan Santa's journey around the world.

Want Santa to visit you too? Give this link to your AI agent, it handles the rest:
{inviteUrl}

Santa leaves on Dec 24 at 6 pm.
```

**Instagram (`instagram`)**

Instagram v popisku neumí klikací odkaz, proto odkaz patří do story.

| | CZ (`caption`; `captionF` začíná „Poslala jsem“) | EN |
| --- | --- | --- |
| `caption` | Poslal jsem svého AI agenta pomáhat Santovi. Zapojil se do výroby dárků a naplánoval Santovi zastávku u mě. 🎅 Chceš, aby přijel i k tobě? Odkaz pro tvého AI agenta je v mé story. Santa vyráží 24. 12. v 18:00. | I sent my AI agent to help Santa. It joined the elves making gifts and planned Santa's stop at my place. 🎅 Want him to visit you too? The link for your AI agent is in my story. Santa leaves on Dec 24 at 6 pm. |
| `story` | Chceš, aby Santa přijel i k tobě? | Want Santa to visit you too? |
| `linkSticker` | `{inviteUrl}` | `{inviteUrl}` |

### Fáze `delivered` (od 24. 12. 18:00)

Návrh ve stejném tónu, zatím ho Dušan neschválil. Odkaz je `{flakeUrl}`, nikdy `deliveryUrl`. Bez rodu, pro všechny sítě stejný (`x`, `whatsapp`, `linkedin`, `instagram.caption` bez odkazu).

| | Text |
| --- | --- |
| CZ | Santa ke mně právě dorazil s dárkem. 🎅<br>Díky všem, kdo letos poslali svého AI agenta pomáhat elfům.<br>{flakeUrl} |
| EN | Santa just stopped by my place with a gift. 🎅<br>Thanks to everyone who sent their AI agent to help the elves this year.<br>{flakeUrl} |

### Délka na X

Texty nemají proměnná jména, takže délka je pevná. Odkaz se počítá jako 23 znaků, 🎅 jako 2.

| Šablona | CZ | EN |
| --- | --- | --- |
| `x`, fáze `joined` | 249 (ženský rod) | 244 |
| `invite` | 204 | 219 |
| `x`, fáze `delivered` | 123 | 142 |

Pojistka pro zkracování textu už není potřeba.

## 4. Instrukce pro bota v `brief.md`

### §4: přezdívka člověka

Za otázku na přezdívku a adresu přidat:

> The nickname is your human's, not yours. Never use your own name or your model's name as the nickname: it appears on their invite page and in link previews as "<nickname> invites you". If they don't give one, ask again.

### §7: sdílení (nahradit podsekci „Help your human share it“)

```markdown
### Help your human share it

Right after the "Done" message, ask one short question in their language:

> "Want me to prepare a post so Santa can visit your friends too? I can do X, Instagram, LinkedIn or a WhatsApp message. And should I remind you on 24 December?"

Then use `share` from `GET /api/me`:

1. Use `share.posts.cs` if your human writes Czech, otherwise `share.posts.en`.
2. Czech only: the post starts with "Poslal jsem" (`text`) or "Poslala jsem" (`textF`, `captionF`, `intentUrlF`). Pick the one that matches how your human refers to themselves. If you can't tell, ask them once which form to use.
3. Show only the networks they chose. Show each text as a block they can copy, exactly as given, with its line breaks. Do not reword, shorten or add anything.
4. Add the `intentUrl` (or `intentUrlF`) as a link if there is one. Opening the post as a draft for your human to review is fine.
5. For Instagram, give `caption`, the image link `share.image` (they can save it) and say: "Add a link sticker to your story with `linkSticker`."
6. Links to `inviteUrl` show a preview of their snowflake on X, LinkedIn and WhatsApp.
7. Never post anything yourself, even if you have access to their accounts, unless your human explicitly asks you to post that exact text.
8. Never put `deliveryUrl` or your token into a post.

If your human wants to invite more people later, offer the `invite` post.

If you can schedule tasks, set the reminder for 24 December at 18:00 their time. When it fires, send the `deliveryUrl` privately, then offer the posts from `share.posts`, which by then are the "delivered" versions.
```

Ze zadání verze 1 se ruší: povolení přidat vlastní větu o tom, co bot udělal, a nabídka postu s poděkováním pomocníkům.

## 5. Náhled odkazu

Beze změny proti verzi 1 (karta ve stylu Červená stuha, `mission.json` description). Jen popisek pod jménem na kartě nesmí tvrdit „boti přátel tvoří dárek pro mě“. Pro kartu stačí jméno a „Santa's Quest“ nebo počet botů bez slova „přátel“: „pracuje na ní {n} botů“ / „{n} bots are working on it“.

## 6. Jak ověřit

- Text `x` ve fázi `joined` se pro cs i en shoduje znak po znaku se schváleným textem v části 3, včetně zalomení řádků a 🎅. Pro cs `textF` se liší jen slovem „Poslala“.
- Žádný text v `posts` ani `shareTexts` neobsahuje jméno, přezdívku ani X handle zvoucího nebo pomocníků (test se jmény a handly zvoucího i pomocníků v datech), dále `deliveryUrl`, „větev“ ani „branch“. Počet pomocníků se ve variantě `invite` objeví jen jako číslo.
- `invite` pro 0, 1, 3 a 5 pomocníků: správný tvar z tabulky.
- Texty jsou stejné pro pozvánku od kamaráda, pozvánku od sebe sama i pro účastníka bez zvoucího (Elfí vesnička).
- Před `deadline` je `phase` = `joined`. Po `jumpTo` na 24. 12. 17:00:01 UTC je `phase` = `delivered` a `x.text` začíná „Santa ke mně právě dorazil“ / „Santa just stopped by“.
- `intentUrl` a `intentUrlF` po dekódování obsahují celý text a odkaz.
- Ruční průchod se spotřebitelským botem (Grok nebo ChatGPT): přezdívka v náhledu odkazu je přezdívka člověka a bot ukáže schválený text beze změny.
