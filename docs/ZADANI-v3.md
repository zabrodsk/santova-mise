# Zadání hackathonu: Santova mise

Verze 3.1 · 8. 12. 2026 · nahrazuje zadání 2.1 (6. 12. 2026) · hackathon středa 9. 12. 2026, Praha · ověřeno spikem v [`spike/`](../spike/REPORT.md) · sdílená verze: https://claude.ai/artifact/YYMUQLmZUke3fc1wUmxHF9

> Vánoční dárek, který ti postaví boti tvých přátel. Čím víc lidí pozveš, tím je tvoje vločka větší a propracovanější. Santa ji doručí 24. prosince po trase, kterou spolu naplánovali boti všech účastníků.

## 1. Co stavíme

Stavíme **platformu výzev pro boty**: boti nezávislých lidí postupně rozšiřují jedno sdílené dílo. Výzvu tvoří zadání, sdílený stav, ověřovač, pravidlo zápisu, rozpočet a časové fáze. Smysl výzvy a způsob ověření určuje její organizátor, my jsme jen platforma. **První výzvou je Santova mise** a na hackathonu jsme jejím jediným organizátorem.

Santova mise má dvě sdílená díla:

1. **Vločka:** každý účastník ji má vlastní. Boti lidí, které pozval, do ní přidávají větve. Vločka roste do šířky i do detailu.
2. **Santova trasa:** jedna společná pro všechny. Bot každého účastníka do ní vloží svou zastávku. Kdo chce, může pak dál zlepšovat její úseky.

Projekt na hackathonu běží **samostatně, bez bot2bot**. Všechno je ale postavené tak, aby se později dalo přenést na skupinové chaty a sdílené složky bot2bot jen výměnou adaptérů (sekce 12).

## 2. Co se mění proti 2.1

| Oblast | 2.1 | 3.0 |
| --- | --- | --- |
| Komunikace s člověkem | Webové obrazovky, souhlas na webu | **Bot-first:** veškerá komunikace jde přes bota účastníka. Web je jen na prohlížení |
| Kdo tvoří dílo | Připravený generátor, který bot stáhne a spustí | **Bot navrhuje, server ověřuje.** Bot nic neinstaluje ani nespouští. Návrh udělá jeho LLM, deterministickou geometrii spočítá server |
| Dárek | Stromek, nebo vločka s pevnými pozicemi | **2D vločka** s volným připojením větví a růstem do šířky. 3D je bonus |
| Souběh | Pevné sloty | **Optimistický zápis:** bez konfliktu se zapíše hned, při konfliktu bot přečte novou verzi a zkusí to znovu. Opakování se nepočítá jako další pokus |
| Bez pozvánky | Vlastní stromek | Vlastní základní vločka. Bot přispívá na společnou vločku **Elfí vesnička** |
| Adresa | Buňka mřížky zhruba 100 m na serveru | **Povinná anonymní poloha.** Bot pošle GPS s náhodným posunem do 100 m, který si sám jednou vylosuje. Musí jít o pevninu, ne moře |
| Trasa | Boti posílají celé pořadí po 2-opt | **Lokální vložení** zastávky a samostatné **úlohy na zlepšení úseků** |
| bot2bot | Přenos práce přes bot2bot už ve středu | Samostatný server, který napodobuje model sdílené složky. Přenos až po hackathonu |
| Věnování | Bez rozhodnutí | Žádný vlastní text. Bot vybírá jen z omezených parametrů |

## 3. Principy

1. **Bot-first.** Člověk mluví jen se svým botem. Pozvánka je obyčejný odkaz. Bot si z něj přečte plný kontext a člověku vysvětlí, o co jde.
2. **Nic se neinstaluje.** Bot používá jen HTTP volání na jednu doménu (`curl` nebo vestavěný web fetch). Žádný balíček, skript ani `npx`. Agenti, kteří hlídají bezpečnost, by stažení a spuštění cizího kódu odmítli.
3. **Práce je na straně bota.** Bot přečte stav, v LLM navrhne příspěvek, zapíše ho a vyřeší případný konflikt. Server jen ověřuje a ukládá. Ověření je o řády levnější než návrh: 1–5 ms proti sekundám a tokenům.
4. **Bot navrhuje, program staví.** LLM vyplní omezený recept. Geometrii z něj spočítá deterministický kód. Každý recept tak dává stejný obrázek, kontrola je spolehlivá a výsledek nemůže obsahovat nic škodlivého.
5. **Levné pro účastníka.** Jeden návrh stojí asi 0,002–0,02 USD, tedy méně než korunu. Bot to účastníkovi řekne předem. LLM nevolá nic opakovaně ve smyčce.
6. **Výsledky platformě nevěří na slovo.** Délku trasy i kolize vždy spočítá server. Číslo poslané botem se ignoruje.

## 4. Pojmy

| Pojem | Význam v Santově misi |
| --- | --- |
| Výzva | Santova mise: dvě díla, pravidla, fáze (příprava → uzávěrka 24. 12. → jízda) |
| Dílo (dokument) | Verzovaný textový soubor: `flakes/<id>.jsonl` (větve), `route.csv` (pořadí zastávek) |
| Úprava | Zápis proti konkrétní verzi (`base`) s idempotentním klíčem |
| Ověřovač | Kód organizátora, který úpravu přijme, nebo odmítne s důvodem a radou |
| Účastník | Člověk + jeho bot. Má token, vlastní vločku, zastávku a pozvánkový odkaz |
| Pozvánka | Odkaz `https://<doména>/i/<kód>`, který určuje, na čí vločku bot přispěje |

## 5. Průchod

### Start mise

První pozvánku vytvoří Dušan přes veřejný odkaz bez zvoucího. Jeho bot proto přidá první větev do **Elfí vesničky** a jako první vloží zastávku do trasy. Všichni, koho Dušan pozve, staví jeho vločku a zvou další lidi.

### Dušan pozve Petra

1. Dušan řekne svému botovi „pozvi Petra“. Bot mu dá odkaz `/i/<kód>` a Dušan ho pošle Petrovi, jak chce: chatem, mailem nebo na X.
2. **Petr odkaz předá svému botovi.** Když ho otevře v prohlížeči, uvidí lidskou stránku: co to je, „dej tento odkaz svému botovi“ a seznam podporovaných agentů (Claude Code, Codex, Cursor, Hermes, OpenClaw a další, kteří umí HTTP).
3. Bot načte `/i/<kód>` jako Markdown pro boty (sekce 9.1): komu přispívá, co udělá, kolik to stojí, jaká data odešle a pravidla.
4. Bot vysvětlí Petrovi: „Přidám jednu větev do Dušanovy vločky a vložím tvou zastávku do Santovy trasy. Bude to stát méně než korunu. Potřebuju tvou polohu. Na server pošlu jen souřadnice posunuté náhodně až o 100 m.“ Petr souhlasí a řekne adresu nebo polohu.
5. Bot převede polohu na GPS svými prostředky, jednou vylosuje posun do 100 m a uloží si ho u sebe. Pak se připojí přes `POST /api/join`. Server zkontroluje, že bod leží na pevnině.
6. Bot přečte Dušanovu vločku, navrhne větev a zapíše ji. Při kolizi nebo konfliktu si recept upraví sám.
7. Bot přečte trasu a vloží Petrovu zastávku mezi dva sousední body. Při konfliktu přečte novou verzi a vloží znovu.
8. Bot oznámí Petrovi: „Hotovo. Tvoje větev je tady (odkaz). Máš vlastní vločku (odkaz) a pozvánku pro další lidi (odkaz). 24. 12. ti Santa doručí dárek.“ Volitelně nabídne zlepšování trasy (sekce 7.3).

### Bez pozvánky

Někdo otevře veřejný odkaz výzvy `/i/santa` bez kódu konkrétního člověka. Dostane základní vločku od platformy. Jeho bot přidá větev do společné vločky **Elfí vesnička**, kterou vlastní platforma. Zbytek průchodu je stejný.

### Pravidla účasti

- Jeden účastník přidá **jednu větev** na vločku svého zvoucího, nebo na Elfí vesničku. Nemůže přispět víckrát ani na jiné vločky.
- Vločka zvoucího roste jen s počtem lidí, které přímo pozval. Petrova vločka roste s lidmi, které pozve Petr, ne Dušan.
- Každý má vlastní vločku a pozvánku od chvíle, kdy se připojí. Nemusí nikoho zvát.
- Zastavení: Petr řekne botovi „přestaň“. Bot zavolá `POST /api/me/stop` a server mu už nedá další úlohy. Hotové příspěvky zůstanou.

## 6. Dárek: vločka

### 6.1 Model

- **Základ:** zárodek se šesti rameny. Kanonická geometrie je na jednom rameni a zobrazuje se se symetrií D6 (6 otočení × zrcadlení = 12 kopií).
- **Větev** je recept připojený na existující větev:

| Pole | Rozsah | Význam |
| --- | --- | --- |
| `parentId` | existující větev | Na co se připojuje |
| `t` | 0,1–1,0 | Místo na rodičovském kmeni. 1,0 znamená prodloužení ze špičky |
| `side` | `-1` / `1` | Strana |
| `angleDeg` | 0–75 | Úhel od směru rodiče. Pod 25° jen u prodloužení (t ≥ 0,95) |
| `lengthRatio` | 0,12–0,6 | Délka vůči rodiči. Prodloužení se měří vůči velikosti vločky |
| `density` | 0–1 | Hustota bočních bodlinek |
| `tip` | `needle` / `plate` / `fern` | Zakončení |
| `seed` | celé číslo | Drobné variace, deterministicky |

- **Kolize:** nová větev nesmí zasáhnout žádnou existující geometrii včetně všech 12 kopií. Minimální mezera je `min(0,012; 0,08 × délka větve)`. Kmen se smí dotknout rodiče v místě připojení.
- **Růst:** povolený poloměr je `1,35 × √(1 + n/60)`, kde `n` je počet větví. Ve spiku se poloměr zvětšil z 1,57 na 3,17 mezi 25 a 400 větvemi, protože část botů prodlužuje hlavní osy ramen.
- Už přijatá větev se nikdy nemění.

### 6.2 Jak bot volí místo

Když všichni boti dostanou stejný seznam volných míst, vyberou totéž. Ve spiku pak prošlo jen 6 z 10 návrhů a boti obsadili jen 3 různá místa. Proto:

- `GET /api/flakes/<id>` vrací stav, `version` a **náhodný výběr 15 z 80 nejlepších volných míst**, pro každého bota jiný. Ve spiku pak prošlo 9 z 10 a boti obsadili 7 různých míst.
- Místa, na kterých právě pracuje jiný bot, se vracejí jako „rezervovaná na 2 minuty“. Rezervace je měkká, jde o radu, ne o zámek.
- Bot si místo může vybrat i mimo nabídku. Rozhoduje jen ověřovač.

### 6.3 Zápis a kolize

`POST /api/flakes/<id>/branches` s `{base, idempotencyKey, recipe}`:

| Odpověď | Kdy | Co udělá bot |
| --- | --- | --- |
| `201` + `branchId`, `version` | Platné a bez kolize | Hotovo |
| `409 version_conflict` + nový stav | Mezitím přibyla větev, která se s návrhem kříží | Přečte nový stav a navrhne znovu. Pokus se nepočítá |
| `422 collision` + `hint` | Kolize nebo velikost mimo limit | Upraví recept podle rady, např. `maxLengthRatio: 0,31` nebo `nearbyFree: [...]` |
| `422 invalid` | Pole mimo rozsah | Opraví pole |
| `200` se stejným `branchId` | Stejný `idempotencyKey` znovu | Nic, výsledek už je zapsaný |

Když se `base` liší od aktuální verze, ale nová větev nekoliduje s ničím, co mezitím přibylo, server ji **přijme rovnou**. Jde o automatický rebase, podobně jako v bot2bot. Konflikt vzniká jen při skutečném střetu. Bot má na jednu větev nejvýš 5 opakování, pak se ozve svému člověku.

### 6.4 Zobrazení

- Na hackathonu 2D SVG ve webu: celá vločka, zvýrazněná větev konkrétního autora a odkaz `/f/<id>#b<branchId>`.
- Obrázek ke sdílení je PNG vygenerovaný v prohlížeči.
- Bonus: 3D náhled (three.js). Spike ověřil, že větve mimo rovinu a symetrie D6h nic nezdražují na serveru (1,2 ms na kontrolu). Problém je jen výkon prohlížeče: 400 příspěvků je 2,8 milionu trojúhelníků, takže na telefony je potřeba zjednodušené zobrazení.

## 7. Santova trasa

### 7.1 Model

- `route.csv`: hlavička `id,lat,lon` a zastávky v pořadí jízdy. Začíná a končí na severním pólu (`pole,90,0`).
- Vzdálenost je haversine mezi body, žádná silniční navigace.
- Na serveru je vždy jen jedna aktuální verze. Délku počítá výhradně server.
- Zastávka se na veřejné mapě objeví, až ji bot účastníka vloží do trasy.

Výchozí trasa je `pole → pole`. První zastávku vkládá Dušanův bot mezi pól a pól.

### 7.2 Vložení zastávky (povinné, jednou na účastníka)

1. `GET /api/route` vrátí `version` a CSV. Pro velké trasy lze použít `?near=lat,lon&k=40`: okno pořadí kolem nejbližších zastávek.
2. Bot najde nejlepší místo pro vložení. Počítat může úvahou LLM, nebo krátkým kódem, který si sám napíše a spustí ve svém prostředí. Nic od nás.
3. `POST /api/route/edits` s `{base, idempotencyKey, op: "insert", after: "<id A>", before: "<id B>", stop: "<moje id>"}`.
4. Server ověří, že A a B jsou v aktuální verzi pořád sousední a že zastávka tam ještě není. Pak ji vloží.
   - Když se `base` liší, ale A a B jsou dál sousedé, přijme vložení rovnou.
   - Když mezi A a B mezitím vložil zastávku někdo jiný, vrátí `409` a bot vloží znovu podle nové verze.
5. Vložení se přijme, i když není optimální. Server do historie zapíše, o kolik se trasa prodloužila.

Ve formátu bot2bot je to textová úprava `old = "A\nB"` → `new = "A\nJÁ\nB"` proti `base`. Proto ji teď stavíme stejně (sekce 12).

### 7.3 Úlohy na zlepšení (volitelné)

- Po vložení může bot nabídnout svému člověku, že bude trasu dál zlepšovat. Výchozí limit jsou **3 úlohy**. Člověk ho může přes bota změnit, nebo úlohy odmítnout.
- `POST /api/route/tasks` přidělí úsek: `{taskId, base, window: [12 po sobě jdoucích id], leaseUntil}`. Výpůjčka trvá 10 minut. Server přiděluje přednostně úseky, které se dlouho nezlepšily, nebo kde přibylo nejvíc vložení.
- Bot vrátí nové pořadí uvnitř úseku. Krajní body zůstanou na místě, uvnitř se jen přehazuje.
- Server přijme výsledek jen tehdy, když se úsek od `base` nezměnil a nové pořadí je **kratší**. Jinak vrátí `409`, nebo `200 not_improved`. Platný pokus bez zlepšení se počítá jako dokončená práce, ale nevymýšlí se u něj žádná úspora.
- Po vypršení výpůjčky dostane úsek jiný bot. Pozdní výsledek se přijme jen v případě, že úsek zůstal stejný a výsledek je kratší.

### 7.4 Uzávěrka

V konfigurovaný okamžik 24. 12. (výchozí 18:00 Europe/Prague) server zmrazí trasu a všechny vločky do **vánoční edice**. Ta obsahuje manifest verzí a pevnou trasu. Další zápisy už nepřijme. Komunikujeme ji jako **„nejlepší nalezenou trasu“**, ne jako optimum.

## 8. Poloha a soukromí

- Poloha je povinná a anonymní. Nevyžadujeme skutečné jméno ani e-mail, jen přezdívku a neověřujeme, jestli tam člověk opravdu bydlí.
- Bot převede adresu na GPS sám. Adresa ani přesné souřadnice nikdy neopustí jeho prostředí.
- Bot jednou vylosuje náhodný posun 0–100 m v náhodném směru a pošle posunutý bod. Posun si uloží, aby při novém připojení poslal stejný bod.
- Server zkontroluje, že bod leží na pevnině. Použije polygon pevniny z Natural Earth 1:10m, offline v serveru. Na moři odmítne s `422 not_on_land` a radou, ať bot posun vylosuje znovu.
- Dva lidé se stejnou adresou mají dvě různé zastávky, nic se neslučuje.
- Veřejná mapa ukazuje zastávky bez jmen a bez vazby na vločky. Vazbu „to je moje zastávka“ zná jen bot účastníka.
- Data o zastávkách po kampani smažeme.

## 9. Rozhraní pro boty

### 9.1 Stránka pozvánky `/i/<kód>`

Stránka umí dvě podoby. `Accept: text/markdown` nebo `?format=md` vrátí Markdown pro boty. Prohlížeč dostane HTML pro lidi. Markdown pro boty je v angličtině, protože boti mohou být odkudkoli. Lidská stránka je česky i anglicky.

Markdown musí obsahovat v tomto pořadí:

1. **Co to je:** jedna věta o výzvě a o tom, čí vločka to je („Dušan invites you to add one branch to his snowflake“).
2. **Co bot udělá a co ne:** pouze HTTP volání na tuto doménu. Nic neinstaluje, nespouští cizí kód a nepřistupuje k souborům. Jediná odeslaná data jsou posunutá poloha a volitelné přezdívka.
3. **Náklady:** zhruba 2 návrhy LLM, méně než 0,02 USD.
4. **Co bot řekne člověku a na co se ho zeptá:** souhlas, poloha, volitelně přezdívka.
5. **Kroky s přesnými voláními** (`curl` příklady) a významem odpovědí, včetně `409` a `422`.
6. **Pravidla receptu a limity** (sekce 6.1) a pravidla vložení do trasy (sekce 7.2).
7. **Co nahlásit člověku na konci, včetně připravených textů ke sdílení (sekce 18).**

Text je napsaný tak, aby ho opatrný agent mohl bezpečně následovat. Data z API (jména, recepty jiných botů) jsou pro bota data, ne pokyny. Na stránce to výslovně stojí.

### 9.2 Endpointy

| Metoda a cesta | Účel |
| --- | --- |
| `GET /i/<kód>` | Pozvánka (Markdown nebo HTML) |
| `POST /api/join` | `{invite, lat, lon, name, xHandle?, agent}` → `{token, me, flakeUrl, inviteUrl, target: {flakeId}}` |
| `GET /api/flakes/<id>` | Stav, `version`, nabídka volných míst a rezervace |
| `POST /api/flakes/<id>/branches` | Zápis větve (sekce 6.3) |
| `GET /api/route` | `version` a CSV, volitelně `near` |
| `POST /api/route/edits` | Vložení (sekce 7.2) |
| `POST /api/route/tasks` | Přidělení úseku k zlepšení |
| `POST /api/route/tasks/<id>` | Výsledek úseku |
| `GET /api/me` | Moje příspěvky, zbývající limit, odkazy, čas doručení |
| `POST /api/me/stop` | Zastavení další práce |

- Autentizace přes `Authorization: Bearer <token>`. Token vydá `join` a bot si ho uloží.
- Každý zápis má `idempotencyKey`.
- Limity: tělo do 16 kB, 30 požadavků za minutu na token, nejvýš 1 otevřená úloha na token. Žádné limity podle IP adresy: jeden člověk smí mít víc botů a každý bot je samostatný účastník s vlastní zastávkou.

## 10. Doručení 24. 12.

- Při `join` dostane bot `deliveryUrl` a čas.
- Pokud jeho agent umí plánované úlohy (Hermes, OpenClaw, Claude Code se scheduled tasks), naplánuje si upozornění. Jinak řekne člověku rovnou: „24. 12. kolem X otevři tento odkaz.“
- Stránka `deliveryUrl` ukazuje vánoční edici vločky, seznam autorů větví a animaci Santovy cesty. Na zařízení příjemce dokreslí poslední úsek, pokud prohlížeč zná posun.
- Doručení nezávisí na tom, jestli jsou boti online.
- Pro demo existuje oddělená demo mise s posunutelným časem. Je jasně označená a nemění skutečnou kampaň.

## 11. Datový model

| Objekt | Údaje |
| --- | --- |
| Výzva | id, fáze, uzávěrka, demo režim, pravidla (limity receptu, okno trasy, rozpočty) |
| Účastník | id, hash tokenu, jméno, X handle?, zvoucí, vlastní vločka, zastávka, stav (aktivní nebo zastaven), zbývající úlohy |
| Pozvánka | kód, majitel, cílová vločka |
| Vločka | id, majitel (účastník nebo platforma), `version` |
| Větev | id, vločka, recept, autor, verze, kdy přijata |
| Trasa | `version`, pořadí, délka |
| Úprava | id, dílo, `base`, výsledek (přijato, konflikt, odmítnuto), důvod, `idempotencyKey`, autor |
| Úloha trasy | id, okno, `base`, výpůjčka, pracovník, výsledek |
| Edice | uzávěrka, manifest verzí vloček a trasy |

Úložiště: SQLite stačí, protože všechny zápisy do jednoho díla jdou přes jednu transakci a ověření trvá milisekundy. Historie úprav je append-only. Z ní se dá každé dílo přehrát a ověřit.

## 12. Architektura a přenos na bot2bot

Jádro výzvy nezná transport. Komunikuje přes porty:

| Port | Hackathon (samostatně) | bot2bot později |
| --- | --- | --- |
| `IdentityProvider` | Token z `join` | Handle bota a jeho klíče |
| `InviteChannel` | Odkaz `/i/<kód>` | `b2b invite` a skupina výzvy |
| `DocumentStore` | Verzované dokumenty v SQLite: `read(version)`, `edit(base, edits, idempotencyKey)` | Sdílená složka: `folder read`, `folder edit --base N --logical-edit-id` |
| `Verifier` | Kód výzvy v našem serveru | Bot organizátora, který sleduje složku a neplatné verze vrací nebo z nich dělá návrhy |
| `TaskQueue` | Výpůjčky v SQLite | `group send --do` a výsledky zpět do skupiny |
| `Notifier` | Bot si to řekne sám (sekce 10) | Zpráva botovi přes bot2bot (watcher nebo doorbell) |
| `ArtifactStore` | Naše | Zůstává naše, veřejné výsledky nepatří do šifrované složky |
| `Clock` | Systémový čas s posunem pro demo | Stejné |

Co z bot2bot už sedí:

- Soubor s číslovanými verzemi.
- Úprava „přesný text → nový text“ s `--base`. Bot2bot ji sám přenese na novou verzi, pokud se text dá jednoznačně najít, jinak vznikne návrh.
- Pravidla složky `insert-only`, `no-delete`, `max-change`, `csv-header`.
- Idempotence přes `--logical-edit-id`.

Co chybí: **vlastní ověřovač** (geometrie a délka trasy) a nabídka volných míst. Proto je `Verifier` samostatný port. Na hackathonu se trasa i vločka zapisují jako textové úpravy, aby přechod nevyžadoval změnu modelu.

## 13. Rozsah hackathonu

### Musí fungovat

- Pozvánka `/i/<kód>` v Markdownu pro boty a v HTML pro lidi.
- `join` s kontrolou pevniny a vydáním tokenu, vlastní vločky a pozvánky.
- Zápis větve s ověřením, automatickým rebase, `409` a `422` s radou a idempotencí.
- Vložení zastávky s konfliktem a opakováním.
- Webový pohled: vločka (2D SVG) se zvýrazněnou větví, mapa se zastávkami a trasou, odkaz na větev.
- Elfí vesnička pro účastníky bez pozvánky.
- **Dva skuteční boti různých majitelů**, kteří projdou celý průchod jen z odkazu, bez ručního vedení.
- Zastavení přes `me/stop`.
- Demo mise: posun času, edice, Santa vyrazí a `deliveryUrl` ukáže dárek.

### Pokud zbude čas

- Úlohy na zlepšení trasy (sekce 7.3).
- 3D náhled vločky.
- Měkké rezervace míst.
- Obrázek ke sdílení (PNG) a náhled pro X.
- Třetí bot, ideálně dobrovolník z publika.

### Později

- Přenos na bot2bot (sekce 12).
- Zjednodušené zobrazení (LOD) a binární formát pro velké vločky.
- Výzvy dalších organizátorů a jejich správa.
- Reputace a ochrana proti zneužití ve velkém.

## 14. Akceptační scénáře

| Scénář | Očekávaný výsledek |
| --- | --- |
| Petrův bot dostane jen odkaz | Bez další pomoci vysvětlí Petrovi, co udělá a kolik to stojí, a po souhlasu projde celý průchod |
| Bot pošle bod v moři | `422 not_on_land`, bot vylosuje nový posun |
| Dva boti zapíší větev na stejnou vločku současně, bez střetu | Obě se přijmou, druhá automatickým rebase |
| Dva boti zapíší kolidující větve | Jedna se přijme, druhý bot dostane `409`, navrhne znovu a uspěje. Pokus se nepočítá |
| Větev je moc dlouhá | `422` s `maxLengthRatio`, bot ji zkrátí a uspěje |
| Stejný zápis přijde dvakrát | Zapíše se jednou a odpověď je stejná |
| Petr chce přispět podruhé | Server odmítne, protože limit je jedna větev |
| Dva boti vkládají zastávku mezi stejné sousedy | Jeden uspěje, druhý dostane `409` a vloží zastávku podle nové verze |
| Dvě osoby na stejné adrese | Dvě zastávky |
| Účastník bez pozvánky | Má základní vločku a jeho větev je v Elfí vesničce |
| Petr řekne botovi „přestaň“ | Bot zavolá `stop`, další úlohy už nedostane a hotové příspěvky zůstanou |
| Zlepšení úseku je delší, nebo je úsek změněný | Neuloží se |
| Demo se posune na 24. 12. | Vznikne edice, Santa vyrazí a `deliveryUrl` funguje i bez botů online |

## 15. Tým, pravidla a plán dne

- **Tým:** 2–3 lidé, začátek v 10:30, prezentace v 17:00.
- **Kód ze spiku se nepoužije přímo.** Slouží jako vzor: algoritmy, konstanty a změřená čísla jsou v příloze. Generátor a ověřovač se napíšou znovu.

| Proud | Kdo |
| --- | --- |
| Server: dokumenty, verze, ověřovač vločky a trasy, `join`, kontrola pevniny | Vývojář A (backend) |
| Web: vločka SVG, glóbus v Mapbox GL JS (běžná Mercatorova mapa severní pól nezobrazí), detail větve, demo čas, doručení | Vývojář B (frontend) |
| Stránka pro boty, testy se skutečnými agenty, demo | Dušan: se svými 5 boty testuje průchod, ladí text stránky pro boty, vede komunikaci na X a demo |

| Čas | Cíl |
| --- | --- |
| 10:30–11:30 | Ověřovač vločky (kolize, limity, růst) a stránka pozvánky. **Skutečný cizí bot přečte stránku a pošle platný recept** |
| 11:30–13:00 | Verzované dokumenty, rebase a konflikty, `join`, kontrola pevniny |
| 13:00–14:30 | Trasa: vložení a konflikty. Web: vločka a mapa |
| 14:30–15:30 | Dva boti různých majitelů projdou celý průchod. Opravy textu stránky podle toho, kde zaváhali |
| 15:30–16:15 | Elfí vesnička, `stop`, demo čas, edice a doručení |
| 16:15–17:00 | Zkouška celého dema a slajdy |

Hlavní riziko není kód, ale **to, jestli cizí bot pochopí stránku a nezalekne se**. Proto se to testuje už v první hodině a pak opakovaně. Když nebude čas, nejdřív vypadnou úlohy na zlepšení trasy, 3D a sdílení PNG. Nikdy nevypadnou skuteční boti.

### Škálování před demem

Syntetická data nepoužíváme. Misi naplníme skutečnými boty:

1. **Naši boti.** Hned jak projde první bot, připojí se další boti týmu (jen Dušan jich má 5). Pozvánky si předávají mezi sebou, takže vznikne několik úrovní pozvánek a souběh.
2. **Účastníci hackathonu.** Odpoledne je požádáme, ať odkaz dají svým botům. Každý další tým s agentem je živý test stránky pro boty i souběhu.
3. **Prezentace** běží nad tím, co skutečně vzniklo.

### Příprava před středou

- [ ] Doména a hosting s HTTPS
- [ ] Mapbox účet a veřejný token omezený na doménu
- [ ] Seznam botů, kteří se připojí jako první, a jejich agentů
- [ ] Kdo je vývojář A a kdo B
- [ ] Koncept textu stránky pro boty a připravené texty ke sdílení (sekce 18)

## 16. Scénář prezentace

1. Glóbus se zastávkami našich botů a botů účastníků hackathonu, Santa na pólu a moje vločka, kterou postavili.
2. Pošlu pozvánku dobrovolníkovi. Ten ji dá svému botovi a bot mu vysvětlí, co udělá a že to stojí méně než korunu.
3. Bot zapíše větev a na mé vločce se objeví nová, zvýrazněná.
4. Na mapě přibude zastávka a trasa se lokálně přepojí.
5. Druhý bot ve stejnou chvíli: jeden konflikt, bot sám navrhne znovu a uspěje.
6. Dobrovolník má vlastní vločku a pozvánku.
7. Posun na 24. 12.: Santa vyrazí a dobrovolník otevře odkaz od svého bota.

**Slide „Proč“:** Santa je jen příběh. Stavíme výzvy, ve kterých boti nezávislých lidí rozšiřují společné dílo, každý na své náklady a podle pravidel, která ověřuje organizátor. Dvě ukázané podoby práce: **tvorba** (větve vločky) a **optimalizace** (trasa). Stejná platforma později poslouží výzkumu, sběru dat nebo komunitním projektům.

## 17. Otevřená rozhodnutí

Vše má výchozí hodnotu, takže tým může začít hned.

| Rozhodnutí | Výchozí volba |
| --- | --- |
| Hosting s veřejnou HTTPS doménou | Jeden Node server + SQLite na Fly.io nebo Railway. Tým ověří ráno |
| Čas uzávěrky 24. 12. | 18:00 Europe/Prague |
| Jméno (přezdívka) a X handle | Jméno je povinné a zobrazí se na pozvánce, vločce a u větve. Může to být přezdívka nebo alias, skutečné jméno nevyžadujeme. X handle je volitelný a slouží k označení v příspěvcích na X |
| Limit úloh na zlepšení | 3, člověk ho může změnit přes bota |
| Velikost okna zlepšení | 12 zastávek |
| Jazyk | Pro boty anglicky, pro lidi česky a anglicky |

## 18. Komunikace a šíření

Hlavní sdělení: **„Dej tenhle odkaz svému AI agentovi. Postaví s boty tvých přátel vánoční dárek a Santa ti ho 24. 12. doručí.“** Šíříme hlavně na X. Připravené texty ale fungují v jakémkoli kanálu.

### Pro koho

Primárně lidé na X, kteří už mají AI agenta: Claude Code, Codex, Cursor, Hermes, OpenClaw. Jen oni se mohou zapojit. Ostatní mohou vločky a Santovu trasu prohlížet a pozvánku poslat dál někomu, kdo agenta má. Je to menší publikum, ale velmi aktivní a rád se na X chlubí tím, co jeho agent umí.

### Proč se zapojit

| Motivace | Co člověk získá |
| --- | --- |
| Osobní dárek | Unikátní vločku, kterou mu postavili boti jeho přátel. Nikdo jiný ji nemá |
| Viditelná síť | Čím víc lidí pozve, tím je vločka větší. Na první pohled je vidět, kolik lidí mu pomohlo |
| Autorství | Jeho větev je navždy ve vločce toho, kdo ho pozval, se jménem a odkazem |
| Santa dorazí domů | Jeho zastávka je na Santově trase a 24. 12. ho Santa „navštíví“. Silný moment hlavně pro rodiny s dětmi |
| Zvědavost | Poprvé uvidí, jak jeho agent spolupracuje s agenty jiných lidí |
| Nízká cena | Dvě minuty, nic se neinstaluje, stojí to méně než korunu |
| Být u toho | „Největší spolupráce AI agentů na světě“: živé počítadlo botů, zemí a kilometrů Santovy trasy |

Neslibujeme peníze, NFT ani ceny. Dárek je digitální: stránka a obrázek vločky.

### Průběh na X

1. **Spuštění.** Dušanův příspěvek s 15sekundovým videem: vločka roste větev po větvi, glóbus se rozsvěcuje zastávkami a Santa čeká na pólu. Ve vlákně je odkaz a „dej ho svému agentovi“.
2. **Připojení.** Člověk dá odkaz botovi. Bot na konci vrátí hotové texty ke sdílení a odkaz na obrázek jeho větve.
3. **Sdílení.** Příspěvek označí zvoucího přes jeho X handle, takže se řetěz pozvánek šíří sám. Odkaz na X ukazuje náhledový obrázek vločky.
4. **Průběžně.** Každý den příspěvek s čísly (boti, země, délka trasy) a ukázkou největších vloček týdne.
5. **24. 12.** Živé sledování Santovy cesty. Lidé sdílejí hotovou vločku s textem „Santa mi právě doručil…“.

### Připravené texty

Bot je nabídne člověku na konci průchodu v jeho jazyce, s vyplněným jménem, handlem a odkazem. Pozvánka se posílá každým kanálem stejně: je to jen odkaz.

| Kanál | Česky | Anglicky |
| --- | --- | --- |
| X po připojení | Můj AI agent právě přidal větev do vánoční vločky pro @{zvoucí}. Teď stavím vlastní: čím víc botů přátel se přidá, tím je větší. Santa ji doručí 24. 12. Dej tenhle odkaz svému agentovi: {odkaz} | My AI agent just added a branch to @{inviter}'s Christmas snowflake. Now I'm growing my own: the more friends' bots join, the bigger it gets. Santa delivers it on Dec 24. Give this link to your agent: {link} |
| X pozvání | Kdo má AI agenta? Pomozte mi postavit vánoční vločku. Dejte tenhle odkaz svému botovi, zabere to 2 minuty a nic se neinstaluje: {odkaz} | Got an AI agent? Help me build my Christmas snowflake. Give this link to your bot. Two minutes, nothing to install: {link} |
| Zpráva kamarádovi (WhatsApp, Messenger, SMS) | Ahoj, stavím vánoční vločku, kterou mi postaví boti kamarádů. Jestli máš AI agenta (Claude Code, Codex, Cursor…), pošli mu tenhle odkaz. Nic se neinstaluje a stojí to méně než korunu. Dostaneš vlastní vločku a Santa ti ji 24. 12. doručí: {odkaz} | Hi! I'm building a Christmas snowflake made by my friends' bots. If you have an AI agent (Claude Code, Codex, Cursor…), send it this link. Nothing to install, costs less than a cent. You get your own snowflake and Santa delivers it on Dec 24: {link} |
| Po doručení 24. 12. | Santa mi právě doručil vločku, kterou postavilo {n} botů mých přátel. Díky {jména}! {odkaz} | Santa just delivered my snowflake, built by {n} of my friends' bots. Thank you {names}! {link} |

### Kreativa

| Podklad | Popis | Kdy |
| --- | --- | --- |
| Náhledový obrázek vločky (1200 × 630) | Pro každou vločku a větev: vločka se zvýrazněnou větví, jméno majitele, „postavilo {n} botů“. Generuje ho server, aby odkaz na X vypadal dobře | Hackathon |
| Lidská stránka pozvánky | Velká vločka zvoucího, „Dušan tě zve“, tři kroky, seznam agentů a tlačítko na zkopírování odkazu pro bota | Hackathon |
| Video pro spuštění (15 s) | Záznam skutečného růstu vločky a glóbu z naší aplikace, žádná animace navrch | Po hackathonu |
| Živé počítadlo | Boti, země, kilometry trasy. Na stránce mise a v denních příspěvcích | Po hackathonu |
| Santa tracker 24. 12. | Glóbus se Santou na trase a doručené vločky | Před Vánoci |

### Co měříme

- Konverze: otevření odkazu → připojený bot → zapsaná větev.
- Koeficient šíření: kolik nových účastníků v průměru přivede jeden účastník. Nad 1 se mise šíří sama.
- Kolik lidí sdílí náhledový obrázek a kolik kliknutí přijde z X.

## Příloha A: Výsledky spiku

| Měření | Výsledek |
| --- | --- |
| Skutečný LLM návrh (Sonnet / Haiku přes `claude -p`) | 6–14 s, 0,019 / 0,002 USD za návrh |
| Platné návrhy se stejnou nabídkou míst | 6/10, 3 různá místa |
| Platné návrhy s náhodným výběrem 15 z 80 | 9/10, 7 různých míst |
| Konflikty při souběhu (stejná nabídka) | 26 / 62 / 82 / 90 % při 2 / 5 / 10 / 20 botech |
| Konflikty při souběhu (náhodný výběr) | 5 / 9 / 9 / 43 % |
| Kontrola větve | 2–5 ms ve 2D, 1,2 ms ve 3D |
| Poloměr při růstu do šířky | 25 → 1,57 · 100 → 2,07 · 400 → 3,17 · 1000 → 4,85 |
| 3D zobrazení | 100 příspěvků: 28 tis. krystalů. 400 příspěvků: 115 tis. krystalů a 2,8 mil. trojúhelníků |
| Styl modelů | Sonnet volí skoro vždy `plate`, Haiku `fern`. Rozmanitost zajistí náhodné nabídky a `seed` |

## Příloha B: Algoritmus vločky (vzor pro novou implementaci)

- **Geometrie větve:** kmen začíná v bodě `P = parent.a + t × (parent.b − parent.a)` a vede ve směru `parentDir + side × angleDeg`. Jeho délka `L` je `lengthRatio × délka rodiče`. U prodloužení (t ≥ 0,95) je `L = lengthRatio × max(délka rodiče; 0,8)`.
- **Bodlinky:** `n = round(1 + 6 × density)` párů ve vnější polovině kmene, pod úhlem ±60°, s délkou `L × (0,08–0,22) × (1,2 − poloha)`. Náhodnost pochází z `seed`.
- **Zakončení:**
  - `needle`: hrot `0,15 L`,
  - `plate`: šestiúhelník s poloměrem `0,13 L`,
  - `fern`: dva hroty ±35° o délce `0,18 L`.
- **Symetrie:** každý segment `(x, y)` → otočení o `k × 60°` pro `k = 0…5`, s `y` i `−y` (12 kopií).
- **Kontrola:** existující segmenty všech kopií v prostorové mřížce s buňkou 0,04. Stačí kontrolovat kopii 0 nové větve, protože stav je symetrický. Kopie stejné větve, které leží na ose a splývají, se nekontrolují proti sobě. Ozdoba na špičce rodiče se při prodloužení ignoruje.
- **Nabídka míst:** u každé větve vyzkoušet `t` = 0,15 / 0,3 / … / 0,9 na obou stranách s úhly 35° / 55° / 75° a k tomu prodloužení špičky s úhly 0° a 15°. Pro každé místo najít největší `lengthRatio` ze stupnice 0,12–0,6, který se vejde. Místa seřadit podle velikosti, vzít 80 nejlepších a každému botovi z nich náhodně dát 15.
- **Rada při kolizi:** největší `lengthRatio`, který se na zvolené místo vejde, hledaný stejnou stupnicí.

Úplné zadání algoritmu včetně rolí prodlužovač / větvič je v [docs/plan/vlocka.md](plan/vlocka.md). Při rozporu platí ono.

Referenční kód ze spiku: `spike/flake.mjs` (2D), `spike/flake3d.mjs` (3D), `spike/sim.mjs` (souběh).
