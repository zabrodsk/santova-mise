# Spike: vločka skládaná boty (body 1–3)

Kód je na jedno použití (`flake.mjs`, `grow.mjs`, `llm.mjs`, `sim.mjs`, `merge-llm.mjs`), obrázky a data jsou v `out/`.

Model: větev = recept (rodičovská větev, pozice t, strana, úhel, délka, hustota, typ špičky). Program z receptu deterministicky spočítá geometrii. Vločka má symetrii D6, takže jedna větev se zobrazí 12×. Platforma odmítne větev, která se dotkne cizí geometrie.

## 1. Vzhled (2D, 3D netestováno)

- Základ od platformy je použitelný, už 3 příspěvky dají jasně „bohatší“ vločku, 25–50 vypadá velmi dobře. Zvýraznění jedné větve (zlatě) je čitelné.
- Kapacita: 200 příspěvků, 10 úrovní větví na větvích, pořád 1 563 volných míst. Místo nedochází, když se minimální odstup zmenšuje s velikostí větve.
- **Problém:** mezi 100 a 200 příspěvky není v celkovém pohledu vidět rozdíl, protože pozdější větve jsou mikroskopické. Bez přiblížení nebo jiného zobrazení nebude „víc přátel = hezčí dárek“ nad zhruba 100 příspěvků vidět.

## 2. Skutečný LLM bot (Claude Sonnet a Haiku přes `claude -p`, bez nástrojů)

| | Seznam míst stejný pro všechny | Každý bot dostane jiný náhodný výběr 15 míst |
| --- | --- | --- |
| Platné návrhy | 6/10 (Sonnet 1/5) | 9/10 |
| Různá místa | 3 z 10 (8× stejné místo) | 7 z 10 |
| Vstup | cca 4,4 tis. tokenů | cca 3,3 tis. tokenů |
| Výstup | 110 (Sonnet), 600–1 100 (Haiku) | stejné |
| Cena za návrh | ~0,019 USD Sonnet, ~0,002 USD Haiku | ~0,014 / ~0,0017 USD |
| Čas | 6–14 s | stejné |

- Boti volí smysluplně a zdůvodnění dává smysl („vyplňuje řidší oblast“), ale **stádně**: berou první místo v seznamu.
- Každý model má vlastní styl (Sonnet vždy `plate`, Haiku vždy `fern`). Rozmanitost tedy přichází z různých botů, ne z jednoho modelu.
- Sonnet kolidoval, protože využil celou volnou délku i s širokou špičkou. Lék: worker program si návrh lokálně ověří a případně zkrátí, než ho odešle.
- 10 souběžných LLM návrhů nad stejnou verzí: 7 se spojilo, 3 konflikty (`out/llm-merged.svg.png`).

## 3. Souběh (simulace, 40 příspěvků, start z vločky s 25 větvemi)

| Souběžných botů | Stádní volba: konflikty | Rozptýlená volba: konflikty | Vzdaly se (stádní) |
| --- | --- | --- | --- |
| 2 | 26 % | 5 % | 0 |
| 5 | 62 % | 9 % | 4 |
| 10 | 82 % | 9 % | 18 |
| 20 | 90 % | 43 % | 26 |

- Optimistické spojení a přepracování funguje, pokud boti nemíří na stejné místo. Při stádním chování je ale nepoužitelné.
- Kontrola příspěvku na serveru trvá 2–5 ms (medián / p95). Ověření je tedy výrazně levnější než návrh (sekundy a tokeny).
- Lokální suchý běh ve workeru odstranil všechny návrhy neplatné už na své výchozí verzi (0 v simulaci).

## Doporučení do zadání

1. Vločka ano. Každý bot dostane **jiný náhodný výběr volných míst** a platforma může místa, na kterých se právě pracuje, označit jako „rozpracovaná“ (měkká rezervace, ne zámek).
2. Worker před odesláním návrh **lokálně ověří** stejnou funkcí, jakou používá server.
3. Přepracování po konfliktu nestojí pokus, ale má strop (třeba 3×).
4. Zobrazení: přiblížení k vlastní větvi plus „rodokmen“, protože nad zhruba 100 příspěvků celek vizuálně saturuje.
5. Tokeny: jeden návrh stojí řádově 0,002–0,02 USD. Pro Petra to lze komunikovat jako „méně než korunu“.
6. Ověřit 3D vykreslení (zatím jen 2D SVG) a reakci cizího agenta na pozvánku (bod 4).

## Doplněk: varianta A (růst do šířky) a 3D

- Povolený poloměr roste s √(počet příspěvků). Část botů prodlužuje hlavní osy ramen, ostatní větví dovnitř.
- Skutečný poloměr: 25 → 1,57, 100 → 2,07, 200 → 2,49, 400 → 3,17. Rozdíl mezi 100, 200 a 400 je ve stejném měřítku jasně vidět (`out/A2-sheet.html`).
- Prodloužení přes volné konce větví u kraje skoro vždy koliduje se zrcadlovými kopiemi. Spolehlivě roste jen hlavní osa ramene, jako u skutečného dendritického krystalu.
- 3D (`out/A2-0100-3d.html`, `out/A2-0400-3d.html`): každá úsečka je šestiboký hranolek, použitá je jedna instancovaná síť. Pro bota i server se nic nemění, větev je pořád zhruba 20 úseček.
- 400 příspěvků = 58 716 hranolků = 1,4 mil. trojúhelníků, 2,4 MB dat. Náhled tady běží na softwarovém WebGL (2 fps), takže to o skutečném výkonu nic neříká. Na telefonu je pro velké vločky potřeba zjednodušení (LOD: drobné větve vzdáleně kreslit jako čáry, detail až po přiblížení) a binární formát místo JSON.

## Doplněk 2: skutečné 3D (větve mimo rovinu)

- Recept má navíc `elevDeg` (−40° až 40°, úhel nahoru nebo dolů). Symetrie D6h = 24 kopií (6 otočení × zrcadlo v rovině × zrcadlo shora/zespodu). Kontrola kolizí ve 3D (`flake3d.mjs`, `grow3d.mjs`, `make3d3.mjs`).
- Kontrola jednoho pokusu ve 3D: medián 1,2 ms. Růst do 400 příspěvků za 29 s včetně všech pokusů. 3D tedy pro výpočet nic podstatného nemění.
- Prohlížeč: 100 příspěvků = 28 tis. krystalů / 0,7 mil. trojúhelníků, 400 = 115 tis. / 2,8 mil. a 6,4 MB dat. To už je pro telefon příliš a LOD je nutnost, ne volba.
