# Santova mise · styl „Červená stuha"

Vybraný styl (9. 12. 2026). Jednoduché a prémiové, s jediným vánočním twistem: **červená stuha**. Je to jediná barva v rozhraní. Má ji tvoje větev, nit Santovy trasy, hlavní tlačítko a mašle na doručeném dárku. Všechno ostatní je bílá a šedá.

**Fáze:** před odjezdem je všechno bílé, sněhové a denní. **24. 12. po odjezdu Santy** se stránka i glóbus přepnou do noci (`<html data-phase="night">`), se světly, saněmi a sněžením.

## Soubory

| Soubor | Co to je |
|---|---|
| `tokens.css` | CSS proměnné: barvy (den + noc), typografie, mezery, rádiusy, stíny, z-index, délky animací |
| `components.css` | komponenty v obyčejném CSS: tlačítka, kopírovací pole, počítadla, odpočet, kroky, štítky agentů, toast, tooltip, autoři, panel přes glóbus, vločka, mašle, prázdný stav, štítek DEMO |
| `components.html` | živý náhled všech komponent, dole noční fáze → `preview/components.png` |
| `assets/` | SVG: `logo-mark`, `lockup-horizontal` (+ `-night`), `wordmark` (v křivkách), `favicon`, `map-stop`, `map-stop-mine`, `map-stop-delivered`, `map-elves`, `map-santa` (+ `-night`), `bow`, `og-template`, `flake-sample` |
| `fonts/` | DM Serif Display + Inter (SIL OFL 1.1, licence přiložené, `licence.json`) |
| `../generated/r3-stuha/` | obrazovky z GPT 6.2 Sol + ImageGen (referenční, rastrové) |

## Použití v Reactu

```ts
// main.tsx
import './design/tokens.css'      // zkopírovat tokens.css + components.css do web/src/design/
import './design/components.css'
// fáze: den, nebo noc od odjezdu Santy (santaProgress > 0, demo hodiny, ?t=)
document.documentElement.dataset.phase = santaProgress > 0 ? 'night' : 'day'
```

Fonty v appce načítej přes Google Fonts s `subset=latin-ext` (odkaz je v komentáři v `tokens.css`). Čísla v počítadlech a odpočtu mají `font-variant-numeric: tabular-nums` (`--num`).

## Pravidla

- **Červená jen na „tvoje" a na akci:** tvoje větev, tvoje zastávka, trasa, primární tlačítko, mašle, fokus. Nic dalšího červené není: žádné ikony a žádné nadpisy.
- **Stříbrná `#8D939D` jen na grafiku** (tahy vločky, detail mapy). Na text má jen 3,1:1, proto tlumený text používá `#5E6570` (5,9:1).
- **Nadpisy** jsou v DM Serif Display, všechno ostatní v Inter. Velké nadpisy mají lehce stažené prostrkání.
- **Žádné dlaždice s čísly.** Počítadla jsou jeden tichý řádek oddělený linkami.
- **Řádek pro AI agenty** je prostý text úplně nahoře na stránce pozvánky (`.agent-line`, 12 px, 5,9:1), ne obrázek.
- Kontrast: všechny dvojice textu a pozadí v obou fázích splňují WCAG AA. Hodnoty jsou v hlavičce `tokens.css`.

## Glóbus (Mapbox GL, `globe`)

| | Den (před odjezdem) | Noc (24. 12. od odjezdu) |
|---|---|---|
| pevnina | `--map-land` `#E4E7EB`, jemný reliéf | `#262A31` + světla měst `#FFF1D6` |
| voda | `#FBFBFC` | `#0D0F13` |
| hranice | `#CFD4DA`, 0,5 px | `#3A404A` |
| `space-color` / fog | `#FFFFFF` / `#FFFFFF`, bez hvězd | `#07080B` / `#1A1D23`, hvězdy |
| trasa | jedna nit `#BD1834`, 1,5 px | `#FF5470` s jemnou září |
| zastávka | `map-stop.svg` (uhel, bílý lem) | bílá tečka |
| tvoje zastávka | `map-stop-mine.svg` | totéž, svítivější červená |
| doručeno | — | `map-stop-delivered.svg` (červená vločka) |
| Elfí vesnička | `map-elves.svg` + popisek „Elfí vesnička · N větví", nepřekrývá začátek trasy | totéž |
| Santa | `map-santa.svg` 40–48 px, čeká u vesničky | `map-santa-night.svg` (teplá záře), na zoomu 3D saně |
| sněžení | světle šedé vločky, řídké | bílé, hustší |

Přechod den → noc trvá `--t-phase` (1,8 s), barvy mapy se prolnou spolu se stránkou. Toto zadání dostalo i vlákno s glóbem a saněmi.

## Animace

| Co | Jak | Délka |
|---|---|---|
| Růst větve | `stroke-dasharray`/`dashoffset` od kmene ke špičce, `.flake--grow .is-new` | `--t-branch-grow` 600 ms, ease-out |
| Nová zastávka | červený kruh se rozplyne do 18 px, 2× (`.stop-pulse`) | `--t-stop-pulse` 1,6 s |
| Toast | vyjede zespodu o 12 px a zmizí po 4 s | `--t-slow` 400 ms dovnitř, 220 ms ven |
| Načítání | vločka pomalu „dýchá" (opacity + scale 0,97) | 1,8 s, nekonečně |
| Doručení | vločka se rozsvítí, pak shora dopadne mašle a „zaváže se" (`.gift__bow`) | 900 ms se zpožděním 300 ms |
| Pád dárku na zastávku | z saní spadne malá mašle, na zastávce se změní v `map-stop-delivered` | ~800 ms |
| Santa po trase | poloha z času (`santaProgress`), natočení podle směru, lehký náklon v zatáčkách | plynule, rAF |
| Sněžení | canvas nebo `map.setSnow()`, omezený počet vloček, pauza ve skryté záložce | — |

Vše respektuje `prefers-reduced-motion` (tokeny animací pak mají 0 ms).

## Náhled pro X (1200 × 630)

`assets/og-template.svg`: plochá grafika, jedno písmo (DM Serif Display), žádné filtry. Server dosadí `{name}` a `{n}`, místo `flake-sample` vloží skutečnou vločku (tahy `#8D939D`, zvýrazněná větev `#BD1834`) a musí načíst soubor `fonts/DMSerifDisplay-Regular.ttf`, jinak se vykreslí náhradním písmem. Ukázka: `preview/og-sample.png`.

## Otevřené

- Obrazovky v `../generated/r3-stuha/` jsou koncepty z ImageGen. Tvar vločky a počty jsou ilustrační, platí geometrie ze serveru.
- Hotové koncepty: `03` vločka, `03b` prázdná vločka, `04a` před odjezdem, `05` náhled pro X, `06`/`07` pozvánka a doručení na desktopu, `08` admin, `09` společné stavy. Noc 24. 12.: `01-mise-desktop-noc` a `04b-santa-jede-mobile-noc`. Starší `04b-santa-jede-mobile` s bílým glóbem neplatí.
- V `04a` jsou popisky odpočtu „dny / hodiny / minuty / sekundy" špatně. V appce piš „dní / hodin / minut / sekund" (u čísel ≥ 5) nebo použij `Intl.PluralRules('cs')`.
- `05-og` z ImageGen je bezpatkový. Platí `assets/og-template.svg` (DM Serif Display), aby náhled odpovídal nadpisům webu.
