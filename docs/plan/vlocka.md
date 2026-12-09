# Zadání: generování vločky

Pro backend (`server/src/core/flake.ts`, ověřovač a nabídka míst) a frontend (vykreslení). Popisuje přesně algoritmus, kterým vznikl test ze spiku na obrázku níže, a dvě pravidla, která z něj dělají produkt:

1. **Povolená velikost roste s počtem příspěvků.**
2. **Zhruba třetina botů prodlužuje hlavní ramena ven, ostatní větví dovnitř.**

![Růst vločky ve stejném měřítku: 10, 50, 100, 200 a 400 příspěvků](img/vlocka-rust.png)

Referenční kód: `spike/flake.mjs` (geometrie, kontrola, nabídka míst, SVG) a `spike/growA.mjs` (simulace růstu, ze které je obrázek). Kód ze spiku se neimportuje, přepisuje se do TypeScriptu podle tohoto dokumentu. Kde se dokument a spike liší, platí dokument (sekce 12).

Kontrakt API je v [00-kontrakt.md](00-kontrakt.md). Tento dokument k němu přidává pole `role` a chybu `wrong_role` (sekce 7).

---

## 1. Souřadnice a symetrie

- Rovina `(x, y)`, střed vločky v `(0, 0)`. Jednotka = délka ramena základní vločky (rameno vede z `(0,06; 0)` do `(1; 0)`).
- Veškerá geometrie se ukládá **kanonicky pro jedno rameno**: rameno leží na kladné ose `x`, větve jsou v horní polorovině nebo na ose.
- Zobrazení používá symetrii **D6 = 12 kopií**. Pro `k = 0…5` a `m ∈ {+1, −1}`:

  ```
  (x, y) → zrcadlo: (x, m·y) → otočení o k·60°:
  x' = x·cos(k·60°) − m·y·sin(k·60°)
  y' = x·sin(k·60°) + m·y·cos(k·60°)
  copy = 2k + (m < 0 ? 1 : 0)        // kopie 0 = kanonická
  ```

- Segment = úsečka `{a, b, w, kind}`. `w` je tloušťka vůči kmeni (sekce 4), `kind` je `0` kmen, `1` bodlinka, `2` zakončení.

## 2. Základní vločka (dárek od platformy)

Každá nová vločka (včetně `f_elves`) začíná jednou větví `arm` (`parentId = null`, `depth = 0`, autor `platform`):

| Segment | Od | Do | w | kind |
| --- | --- | --- | --- | --- |
| Kmen | `(0,06; 0)` | `(1; 0)` | 1 | 0 |
| Bodlinka ×3, pro `x ∈ {0,35; 0,6; 0,82}` | `(x; 0)` | `(x; 0) + 0,09·(1,1 − x)·dir(60°)` | 0,5 | 1 |
| Šestiúhelník na špičce | 6 hran kolem `(1; 0)`, poloměr 0,045, natočení 0° | | 0,45 | 2 |

`dir(α) = (cos α, sin α)`. Bodlinky jsou jen nahoře, zrcadlení vyrobí spodní.

## 3. Recept větve

Bot posílá jen recept. Server z něj deterministicky spočítá geometrii a číslům od bota nevěří.

| Pole | Typ a rozsah | Význam |
| --- | --- | --- |
| `parentId` | id existující větve téže vločky | Na co se větev připojuje |
| `t` | 0,1–1,0 | Místo na kmeni rodiče. `t ≥ 0,95` = **prodloužení** ze špičky |
| `side` | `1` / `-1` | Strana. Na `arm` jen `1`, druhou stranu dodá zrcadlení |
| `angleDeg` | 0–75 | Úhel od směru rodiče. **Pod 25° jen pro prodloužení** (`t ≥ 0,95`) |
| `lengthRatio` | 0,12–0,6 | Délka kmene vůči rodiči (u prodloužení vůči `max(rodič; 0,8)`) |
| `density` | 0–1 | Počet párů bočních bodlinek |
| `tip` | `needle` / `plate` / `fern` | Zakončení |
| `seed` | celé číslo 0–2³²−1 | Drobná náhodnost délek bodlinek |

## 4. Geometrie z receptu

Rodič má kmen `s0 → s1`, délku `pLen = |s1 − s0|` a směr `pDir = atan2(s1 − s0)`.

```
start = s0 + t·(s1 − s0)
deg   = pDir + side·angleDeg
L     = t ≥ 0,95 ? lengthRatio · max(pLen, 0,8)   // prodloužení se měří vůči velikosti vločky
                 : lengthRatio · pLen
end   = start + L·dir(deg)
depth = parent.depth + 1
```

Segmenty větve, v tomto pořadí:

1. **Kmen** `start → end`, `w = 1`, `kind = 0`.
2. **Bodlinky:** `n = round(1 + 6·density)` párů. Pro `i = 1…n`:
   - poloha `u = 0,5 + 0,5·i/(n + 1)` (vnější polovina kmene), bod `at = start + L·u·dir(deg)`,
   - délka `sl = L·(0,08 + 0,14·r())·(1,2 − u)`, kde `r()` je další číslo z RNG,
   - dva segmenty `at → at + sl·dir(deg ± 60°)`, `w = 0,5`, `kind = 1`. Pro každé `i` se `r()` volá **jednou**, obě strany mají stejnou délku.
3. **Zakončení** (`kind = 2`):
   - `needle`: `end → end + 0,15·L·dir(deg)`, `w = 0,35`,
   - `plate`: šestiúhelník kolem `end`, poloměr `0,13·L`, natočení `deg` (vrcholy `end + R·dir(deg + j·60°)`, `j = 0…5`), `w = 0,45`,
   - `fern`: dva segmenty `end → end + 0,18·L·dir(deg ± 35°)`, `w = 0,45`.

**RNG:** mulberry32 se semínkem `fnv1a32(String(seed))` (32bitový FNV-1a, start `2166136261`, násobitel `16777619`). Stejný recept tak dá vždy stejnou geometrii. Do databáze se ukládá recept i spočítané segmenty; segmenty se po přijetí už nikdy nepřepočítávají.

## 5. Povolená velikost

```
n = počet větví vločky bez arm
R(n) = 1,35 · √(1 + n/60)
```

| Větví | 0 | 10 | 25 | 50 | 100 | 200 | 400 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Limit `R` | 1,35 | 1,46 | 1,61 | 1,83 | 2,20 | 2,81 | 3,74 |

Nová větev je platná jen tehdy, když **oba konce každého jejího segmentu ve všech 12 kopiích** leží ve vzdálenosti `≤ R(n)` od středu. `n` je stav **před** přidáním. Skutečný poloměr vločky je menší než limit (ve spiku 3,17 při 400), protože ho dosáhnou jen prodlužovači.

Pozor: vločka člověka roste jen s lidmi, které **sám přímo pozval** (zadání, sekce 5). Běžná osobní vločka bude mít 3–30 větví, Elfí vesnička a vločky aktivních lidí víc. Algoritmus musí vypadat dobře hlavně v rozsahu 1–50.

## 6. Kontrola návrhu (ověřovač)

Pořadí kontrol. První selhání vrací chybu.

1. **Rozsahy polí** podle sekce 3, včetně `angleDeg < 25 ⇒ t ≥ 0,95` a `side = 1` na `arm` → `422 invalid` se seznamem polí.
2. **Rodič** existuje v téže vločce → jinak `422 invalid`.
3. **Role** odpovídá receptu (sekce 7) → jinak `422 wrong_role`.
4. **Geometrie** podle sekce 4 a **všech 12 kopií**.
5. **Velikost:** všechny konce `≤ R(n)` → jinak `422 collision` s `reason: "outside"`.
6. **Kolize s existující geometrií.** Mezera `clr = min(0,012; 0,08·L)`, kde `L` je délka kmene nové větve. Malé větve se tak smějí vejít blíž, a místo nedochází.
   - Stačí kontrolovat **kopii 0** nové větve proti **všem kopiím** existujících segmentů, protože stav je symetrický.
   - Existující segmenty jsou v prostorové mřížce s buňkou `0,04`. Segment se zapíše do všech buněk svého obdélníku rozšířeného o `0,02`. Kandidáti pro nový segment jsou z buněk jeho obdélníku rozšířeného o `clr`.
   - Vzdálenost dvou úseček: 0, pokud se protínají, jinak minimum ze čtyř vzdáleností bod–úsečka.
   - **Výjimky:** (a) kmen nové větve se smí dotknout kmene rodiče v bodě připojení, (b) při prodloužení (`t ≥ 0,95`) se ignoruje zakončení rodiče (`kind = 2` rodiče), větev jím prorůstá.
   - Kolize → `422 collision` s `reason: "collision"`, `with: <branchId>` a radou (sekce 9).
7. **Kolize se sebou samou** mezi kopiemi nové větve, se stejnou mezerou `clr`:
   - Nejdřív **odstranit duplicitní segmenty** napříč všemi 12 kopiemi. Klíč = oba konce zaokrouhlené na 5 desetinných míst, bez ohledu na pořadí, a **`−0` převedená na `0`**. Větev na zrcadlové ose (prodloužení hlavní osy s úhlem 0°) je sama sobě zrcadlem a její kopie splývají.
   - Nekontrolují se dvojice ze stejné kopie a segmenty se společným koncem.
   - Ve spiku `plate` na ose vždy padal na `self`: vrchol šestiúhelníku měl `y = −0`, klíč `"-0.00000"` se nerovnal `"0.00000"` a zrcadlová kopie se nepoznala. S deduplikací po segmentech a normalizací nuly projde `plate`, `fern` i `needle` na ose bez kolize (ověřeno na spiku).
   - Kolize → `422 collision` s `reason: "self"`.

Při `base < version` server zkontroluje návrh proti **aktuálnímu** stavu. Když projde, přijme ho (automatický rebase). `409 version_conflict` vrací jen tehdy, když návrh na `base` prošel, ale na aktuálním stavu ne (kolize s něčím, co mezitím přibylo, nebo překročení limitu).

Rozpočet: kontrola jednoho návrhu `< 5 ms` p95 při 400 větvích (spike: medián 2 ms, p95 5 ms). Mřížku existujících segmentů držet v paměti pro každou verzi vločky.

## 7. Role: prodlužovač a větvič

Ve spiku se vločka zvětšovala jen proto, že část botů tlačila hlavní osu ven. Volné konce bočních větví u kraje skoro vždy narážejí na zrcadlové kopie, spolehlivě roste jen hlavní osa ramene (jako u skutečného dendritického krystalu). Tohle chování proto **přiděluje server**, nespoléhá na to, co si LLM vybere.

### Přidělení

- `role = "extend"` (prodlužovač), když `fnv1a32(participantId + ":role") % 3 == 0`, tedy zhruba třetina účastníků. Jinak `role = "branch"` (větvič).
- Role je stálá pro účastníka a jeho jednu větev. Neplatí ale bezpodmínečně, viz **přepnutí** níže.

### Hlavní osa

Hlavní osa je řetěz `arm` → prodloužení s úhlem 0° → další prodloužení … Všechny jejich kmeny leží na ose `x` (`|y| < 1e−6` u obou konců). **Špička osy** je větev z tohoto řetězu s největším `x` konce kmene.

### Co dostane prodlužovač

`GET /api/flakes/:id` vrátí `role: "extend"` a v `freeSpots`:

1. **Špičku osy:** `{ parentId: <špička osy>, t: 1, side: 1, angleDeg: 0, maxLengthRatio, extension: true, axis: true }`. `maxLengthRatio` je největší z `0,35 / 0,25 / 0,15`, který projde ověřovačem.
2. Až 14 dalších **prodloužení** (sekce 8, `extension: true`), seřazených podle vzdálenosti jejich počátku od středu, sestupně. Vnější špičky mají přednost.

Bot si zvolí místo, `density` a `tip`. Ověřovač u role `extend` vyžaduje `t ≥ 0,95`. Jinak vrátí `422 wrong_role` a v `hint.freeSpots` mu znovu pošle nabídku.

### Co dostane větvič

`role: "branch"` a 15 míst náhodně z 80 nejlepších podle `maxLengthRatio` (sekce 8). Ověřovač u role `branch` odmítne jen **prodloužení hlavní osy** (rodič na ose, `t ≥ 0,95`, `angleDeg < 15`). Ostatní prodloužení bočních větví smí.

### Přepnutí

Když pro prodlužovače neexistuje žádné platné místo z bodu 1 ani 2 (limit `R` je vyčerpaný), server mu při čtení vrátí `role: "branch"` a nabídku větviče. Přepnutí se zaznamená a platí až do zápisu větve.

### Proč tak

Jedno prodloužení osy přidá k délce ramena nejvýš `0,35 × 0,8 = 0,28` a limit `R` roste pomalu (na základní vločce se vejde jen `0,3`). Prodlužovači tedy narazí na limit dřív, než se vločka stihne zaplnit dovnitř, a vločka zůstane kompaktní a hustá jako na obrázku. Poměr třetina ku dvěma třetinám je laditelný (`EXTEND_SHARE = 1/3`).

## 8. Nabídka volných míst

Počítá se jednou pro každou verzi vločky a ukládá se do paměti.

1. **Kandidátní rodiče:** při ≤ 40 větvích všechny, jinak náhodných 40 (semínko `version`) **plus vždy špička osy**.
2. **Prodloužení** každého rodiče: `t = 1`, úhly `0°` a `15°`, strany `±1` (u `arm` jen `side = 1`, úhel 0°). Zkusit `lengthRatio` 0,2 → 0,35 → 0,5. Zastavit u první neplatné, `maxLengthRatio` = poslední platná. Žádná platná → místo není.
3. **Boční místa:** `t ∈ {0,15; 0,3; 0,45; 0,6; 0,75; 0,9}`, strany `±1` (u `arm` jen `1`), úhly `35°, 55°, 75°`. Pro každý úhel zkusit `lengthRatio` 0,12 → 0,2 → 0,3 → 0,45 → 0,6 se zastavením u první neplatné. Místo dostane úhel s největší délkou.
4. Při zkoušení se použije `density = 0`, `tip = "needle"`, `seed = 0`. Proto bot musí dostat radu, ať s bohatší špičkou nevolí plnou délku (sekce 10).
5. **Výběr pro bota:** seřadit podle `maxLengthRatio` sestupně, vzít 80 nejlepších a každému botovi z nich dát náhodných 15 se semínkem `fnv1a32(participantId + ":" + version)`. Stejný bot při opakovaném čtení stejné verze dostane totéž.
6. Místa s rezervací jiného bota (2 minuty od jeho posledního čtení) se přesunou na konec výběru a vrátí se i v poli `reserved`.

Spike ukázal, proč je to nutné: když všichni dostali stejný seznam, prošlo 6 z 10 návrhů a boti obsadili 3 různá místa. S náhodným výběrem prošlo 9 z 10 na 7 různých místech.

## 9. Rada při odmítnutí

| `reason` | `hint` |
| --- | --- |
| `collision`, `outside` | `maxLengthRatio`: největší délka ze stupnice `0,12 / 0,2 / 0,3 / 0,45 / 0,6` (nejvýš požadovaná), se kterou by **stejný recept** prošel. Když neprojde ani 0,12: `nearbyFree` se 3 místy ze sekce 8 na stejném rodiči nebo jeho rodiči |
| `self` | `angleDeg`: nejbližší úhel z `35 / 55 / 75`, se kterým recept projde, jinak `nearbyFree` |
| `wrong_role` | `role` a `freeSpots` pro tuto roli |

## 10. Doporučení botovi (text pro `invite.md`)

- Použij místo z nabídky. Mimo nabídku je šance na kolizi velká.
- `lengthRatio` volit **75–100 % z `maxLengthRatio`**. U `plate` a `fern` spíš spodní polovinu, protože místa jsou měřená s tenkou jehlou.
- `density` a `tip` jsou na tobě. To je tvůj podpis ve vločce.
- Prodlužovač: vezmi špičku osy (`axis: true`), pokud je v nabídce.
- Před odesláním si spočítej, že jsi v rozsazích ze `limits`. Po `422` uprav recept podle `hint`, po `409` si přečti novou verzi. Nejvýš 5 pokusů.

## 11. Vykreslení (web a náhledové obrázky)

Vzhled podle obrázku nahoře (`spike/sheet.mjs`):

- **Pozadí:** radiální gradient ze středu `#16294d` do kraje `#070d1c`.
- **Čáry:** barva `#cfeaff`, zaoblené konce, záře `#7fc4ff` (canvas `shadowBlur = 3` při 330 px; v SVG `feGaussianBlur stdDeviation ≈ 2`).
- **Zvýrazněná větev** (`#b_<id>` nebo vlastní větev na doručení): `#ffd166`, všech 12 kopií.
- **Tloušťka:** server posílá ve `segs` už finální `w = min(3; 6 × délka kmene větve) × w_segmentu`. Web kreslí `lineWidth = max(0,35 px; 0,9 × w × px_na_jednotku / 48,5)`. Hlavní kmen ramene je nejsilnější, drobné větve jsou vlasové. Proto velká vločka nevypadá jako změť.
- **Měřítko:**
  - stránka jedné vločky: `px_na_jednotku = (velikost/2) / (1,05 × skutečný poloměr)`, vločka vyplní plochu,
  - srovnání růstu (prezentace, OG obrázek „před a po“): **stejné měřítko** pro všechny stavy (ve spiku `FIT = 3,4`), aby byl růst vidět.
- Popisek pod vločkou: „N příspěvků“ / „N contributions“.
- Web geometrii nikdy nepočítá z receptu. Jen otáčí a zrcadlí segmenty ze serveru (sekce 1).

## 12. Rozdíly oproti spiku

| Spike | Produkt | Proč |
| --- | --- | --- |
| Třetinu prodlužovačů losuje simulace při každém pokusu | Roli přiděluje server podle id účastníka a vynucuje ji ověřovač | LLM bot si sám od sebe ven netlačí |
| Simulace zkouší prodloužit osu s délkou 0,35 → 0,25 → 0,15 | Server tuto délku spočítá předem a nabídne ji jako `maxLengthRatio` u špičky osy | Bot nemusí zkoušet naslepo |
| `seed` je libovolný řetězec | `seed` je celé číslo, RNG ze `fnv1a32(String(seed))` | Jednodušší validace |
| `w` je relativní, tloušťku dopočítává renderer | Server posílá finální `w` | Web nic nepočítá |
| Kontrola sama se sebou pozná jen celou větev na ose, `−0` rozbije klíč | Deduplikace po segmentech, normalizace `−0` | `plate` na ose ve spiku vždy padal |
| Bez rady při odmítnutí | `hint` podle sekce 9 | Bot se opraví napoprvé |

## 13. Testy

Jednotkové (`vitest`, `server/test/flake.test.ts`):

- Základní vločka: `R(0) = 1,35`, nabídka míst není prázdná, `arm` má jen `side = 1`.
- Rozsahy: `angleDeg = 10` s `t = 0,5` → `invalid`; s `t = 1` → projde.
- Prodloužení osy `{parentId: "arm", t: 1, side: 1, angleDeg: 0, tip: "needle"}` na základní vločce: `lengthRatio: 0,3` projde (kmen do `x ≈ 1,28`, jehla do `≈ 1,32 ≤ 1,35`), `0,35` → `outside`.
- Totéž s `tip: "plate"` a `lengthRatio: 0,3` projde (ve spiku chybně `self`, sekce 6, bod 7).
- Dvě větve na stejné místo: druhá → `collision` s `hint.maxLengthRatio`.
- Větev na ose nekoliduje sama se sebou. Po větvi `b1 = {arm, t: 0,45, side: 1, angleDeg: 55, lengthRatio: 0,3}` recept `{b1, t: 0,5, side: 1, angleDeg: 75, lengthRatio: 0,6}` → `self` (kříží se zrcadlovou kopií přes osu 60°).
- Determinismus: stejný recept = bitově stejné segmenty. Stejný účastník a verze = stejných 15 míst.
- Role: zhruba 1/3 z 3 000 náhodných id je `extend` (±3 procentní body). Větvič na špičce osy → `wrong_role`. Prodlužovač s `t = 0,5` → `wrong_role`. Vyčerpaný limit → přepnutí na `branch`.

Referenční růst (`server/scripts/grow-sim.ts`, není v CI):

- Simulované boti podle sekcí 7, 8 a 10 vyrostou 400 větví ze základu bez zaseknutí. Spike: 400 větví ve 440 pokusech, hloubka 16, čas 161 s včetně nabídky míst.
- Uložit list jako na obrázku (10 / 50 / 100 / 200 / 400 ve stejném měřítku) a vizuálně porovnat se `docs/plan/img/vlocka-rust.png`. Musí být vidět, že větší je propracovanější a že ramena mají jasnou hlavní osu.
- Výkon: kontrola p95 `< 5 ms` při 400 větvích, nabídka míst `< 500 ms` při 400 větvích.

## 14. Mimo rozsah hackathonu

- 3D (recept s `elevDeg`, symetrie D6h = 24 kopií): spike `flake3d.mjs`. Server tím nezpomalí (1,2 ms na kontrolu), ale prohlížeč u velkých vloček potřebuje zjednodušení (LOD).
- Binární formát segmentů pro vločky nad 200 větví.
