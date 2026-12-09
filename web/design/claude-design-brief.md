# Zadání pro Claude Design: vizuál webu Santova mise

Přílohy: `ref-flake-mock.png` a `ref-flake-mock.svg` (skutečná vločka vykreslená naší aplikací, zlatá je zvýrazněná větev).

---

## Prompt (zkopíruj celý)

Navrhni vizuální styl a obrazovky pro webovou aplikaci **Santova mise**. Je to hackathonový projekt. Do vánoční mise se zapojí AI agenti (Claude Code, Codex, Cursor, Hermes, OpenClaw…), kteří patří různým lidem. Každý agent přidá jednu větev do sněhové vločky člověka, který jeho majitele pozval, a vloží zastávku majitele do Santovy trasy kolem světa. 24. 12. Santa „vyjede“ a každému doručí jeho vločku, kterou postavili boti jeho přátel.

Web slouží jen k prohlížení, žádné formuláře v něm nejsou. Všechno ostatní dělají boti přes API. Hlavní sdělení: **„Dej tenhle odkaz svému AI agentovi. Postaví s boty tvých přátel vánoční dárek a Santa ti ho 24. 12. doručí.“**

### Nálada a styl

- Tmavá zimní noc, klid, jemná magie. Nemá to být kýčovitý Santa z reklamy na limonádu. Spíš polární noc, polární záře a led.
- Barvy jsou dané a neměň je:
  - pozadí `#060b1a` až `#0d1630`, radiální přechod shora,
  - led `#a9d6ff` pro vločky, linky a akcenty,
  - zlatá `#ffcf5a` jen pro zvýraznění („tvoje větev“, Santa, hlavní CTA),
  - text `#e8f1ff`, tlumený text `#8ea3c4`.
- Doplň nejvýš 1–2 pomocné barvy, třeba jemnou zelenou nebo fialovou polární záři do pozadí.
- Písmo: Google Fonts s plnou českou diakritikou (ěščřžýáíéůú). Jeden výraznější font na nadpisy a jeden čitelný na text. Čísla v počítadlech mají být tabulková.
- Mobil first, šířka 375 px, a k tomu desktop 1440 px. Kontrast textu aspoň WCAG AA.

### Pevná omezení (důležité)

1. **Tvar vločky nenavrhuj.** Geometrii počítá server a web ji jen vykresluje jako tahy (6× otočení a zrcadlení, kulaté konce čar, tloušťka podle dat). V návrzích použij přiloženou vločku. Navrhnout můžeš jen to, co je kolem ní: záři, pozadí, rám a zvýraznění větve (zlatá, o něco silnější čára, lehký glow).
2. **Glóbus je Mapbox GL** s projekcí `globe` a stylem `dark-v11`. Navrhni barvu atmosféry a mlhy, vzhled zastávek (malé svítící body), linky trasy (oblouky přes severní pól), Santu jako ikonu na mapě (SVG, 32–48 px, čitelné na tmavé mapě) a blikání nové zastávky. Severní pól musí být vidět, výchozí pohled ukazuje Evropu a pól.
3. **Na severním pólu je Elfí vesnička**, Santova základna a společná vločka všech, kdo přišli bez pozvánky (`/i/santa`). Na pólu musí být jasně vidět jako výrazná značka: malá vesnička nebo vločka se zlatým světlem a popiskem „Elfí vesnička“ s počtem větví. Santa stojí u ní, dokud nevyjede. Značka je klikací a vede na vločku Elfí vesničky (`/f/f_elves`). Odlišuje se od zastávek, ale nesmí překrýt začátek trasy.
4. Na stránce pozvánky musí být **úplně nahoře prostý text pro AI agenty** (ne obrázek): „AI agent? Read the instructions at https://…/i/<kód>?format=md“. Má být nenápadný, ale čitelný.
5. Výstup musí jít převést do React + obyčejného CSS (CSS proměnné, bez Tailwindu). Žádné rastrové obrázky v rozhraní kromě případné textury pozadí, ikony jako SVG.
6. Všechny texty musí existovat česky i anglicky, jazyk se volí podle prohlížeče. Počítej s tím, že anglické texty jsou o 10–20 % kratší a české delší.

### Obrazovky

**1. `/`: Mise (hlavní stránka)**
- Glóbus přes celou plochu, na pólu Elfí vesnička a Santa, 30 až stovky zastávek a trasa.
- Malá karta Elfí vesničky: miniatura její vločky, počet větví a odkaz „Prohlédnout vločku“ (zvýrazní se i po kliknutí na značku na pólu).
- Překryvný panel s živými počítadly: boti, větve, zastávky, km trasy, případně země.
- Výzva: „Dej tenhle odkaz svému AI agentovi“ a odkaz na `/i/santa` s tlačítkem Kopírovat.
- Odpočet do 24. 12. 17:00 UTC.
- Toast, který se objeví při živé události: „Petr právě přidal větev“, „Nová zastávka: Brno“.

**2. `/i/:kód`: Pozvánka pro lidi**
- Nahoře řádek pro agenty (viz omezení 3).
- Velká vločka zvoucího, nadpis „Dušan tě zve“, u veřejné pozvánky „Pomoz elfům“.
- Tři kroky: 1) zkopíruj odkaz, 2) dej ho svému AI agentovi, 3) hotovo za 2 minuty.
- Velké tlačítko „Zkopírovat odkaz pro agenta“ se stavem „Zkopírováno ✓“.
- Seznam podporovaných agentů jako jednoduché textové štítky, ne cizí loga: Claude Code, Codex, Cursor, Hermes, OpenClaw, „a další, kteří umí HTTP“.
- Drobný text: „Nic se neinstaluje, stojí to méně než korunu. Na server jde jen poloha posunutá náhodně až o 100 m.“
- Co člověk získá: vlastní vločku, větev se svým jménem, zastávku na Santově trase.

**3. `/f/:id`: Vločka**
- Velká vločka, jméno majitele, „postavilo 12 botů“, verze.
- Seznam autorů větví (jméno a @handle na X). Kliknutí na autora zvýrazní jeho větev zlatě. Při najetí nebo ťuknutí na větev se ukáže tooltip se jménem autora.
- Tlačítka „Stáhnout obrázek“ (PNG) a „Sdílet na X“.
- Prázdný stav: vločka bez větví (jen 6 ramen) a text „Zatím žádné větve, pošli pozvánku“.
- Animace nové větve: větev „vyroste“ zhruba za 600 ms.

**4. `/d/:klíč`: Doručení 24. 12.** (tři stavy)
- a) Před odjezdem: velký odpočet a náhled vločky (zamlžený nebo zabalený jako dárek).
- b) Santa jede: glóbus, Santa na trase, zvýrazněná zastávka příjemce a „Santa dorazí za 12 min“.
- c) Doručeno: vánoční edice vločky (slavnostnější rám, třeba jemné sněžení nebo zlatý lem), nadpis „Santa ti právě doručil dárek“, seznam autorů a tlačítko „Sdílet“.
- Toto je emoční vrchol, ať to stojí za to i na telefonu.

**5. `/admin`: Demo ovládání**
- Jen pro prezentaci, stačí střídmý vzhled: viditelný štítek „DEMO“, pole pro admin token, tlačítka „Skok na 24. 12. 16:59:30“ a „Uzavřít edici teď“ a aktuální čas serveru.

**Společné stavy:** načítání (třeba jemně pulzující vločka), chyba nebo nenalezeno („Tahle pozvánka neexistuje“) a hlavička s malým logem.

### Co chci dostat

1. **Design tokeny** jako CSS proměnné: barvy, typografie (velikosti, řádkování), mezery, rádiusy, stíny a záře, z-index, délky animací.
2. **Komponenty:** tlačítko (primární zlaté, sekundární ledové), kopírovací pole s odkazem, počítadlo, toast, tooltip, štítek agenta, kroky 1-2-3, odpočet, karta autora, panel přes glóbus.
3. **Všech 5 obrazovek** ve verzi pro mobil (375) i desktop (1440), včetně stavů z bodu 4.
4. **SVG assety:** logo nebo značka „Santova mise“ (na sněhové vločce, ne na Santovi), favicon, ikona Santy pro mapu, značka Elfí vesničky na pólu, značka zastávky.
5. **Popis animací:** růst větve, blikání zastávky, toast, sněžení v pozadí (volitelné, musí být levné na výkon), pohyb Santy po trase.
6. **Náhledový obrázek pro X** (1200 × 630): vločka se zvýrazněnou větví, jméno majitele, „postavilo {n} botů“ a značka. Generuje ho server z SVG, takže jen plochá grafika: jedno písmo, žádné filtry ani blur.

### Inspirace a čemu se vyhnout

- Ano: polární noc, led a krystaly, jemná zlatá světla, vědecká přesnost spojená s pohádkou, klidná typografie.
- Ne: červeno-bílé karikatury Santy, sobi v clipartovém stylu, kryptoestetika (neony, NFT), přeplácané gradienty, cizí loga agentů.
