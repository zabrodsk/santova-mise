# Santova mise · Červená stuha

Four raster concepts made with the built-in ImageGen tool. One Christmas-red ribbon becomes the contributor’s highlighted branch, Santa’s route, and the bow on the delivered snowflake. The primary action uses the same red.

## Typography

- **DM Serif Display Regular** for the display headings and wordmark. [Google Fonts metadata](https://raw.githubusercontent.com/google/fonts/main/ofl/dmserifdisplay/METADATA.pb)
- **Inter Regular and Semibold** for body text, actions, and tabular countdown figures. [Google Fonts metadata](https://raw.githubusercontent.com/google/fonts/main/ofl/inter/METADATA.pb)
- Both families provide a Latin Extended subset for Czech. ImageGen approximates their letterforms in the raster concepts.

## Palette

| Color | Hex | Role |
| --- | --- | --- |
| Snow white | `#FFFFFF` | Page and globe surface |
| Cool grey | `#F3F4F6` | Secondary surfaces |
| Rule grey | `#DCE0E5` | Dividers and control outlines |
| Silver | `#8D939D` | Snowflake strokes and map detail |
| Charcoal | `#23262B` | Type and map stops |
| Christmas red | `#BD1834` | Contributor branch, route, bow, and primary action |

## Visual checks and defects

- The invitation and gift retain the six main arms, open center, mirrored branch sets, and red contributor tier. Fine twig lengths, stroke widths, and joins vary between generations. The supplied topology reference remains the source for exact geometry.
- The delivery bow joins the upper red branches visually and obscures their tips. The board and delivery use more pronounced red material texture than the invitation.
- The desktop URL, counts, contributor names and invitation URL are sample content. “15 dní” is a static preview for 9 December, with departure shown as 24 December at 17:00 UTC.
- The raster invitation shows the agent-instruction line first. The line uses a placeholder URL, and appears at roughly 11 px in the 375 px export.
- The globe shows a single closed tour through Elfí vesnička at the North Pole. Stops and geography are illustrative, with some stop dots over water.

## Exports

| File | Dimensions |
| --- | --- |
| `00-style-board.png` | 1536 × 1024 |
| `01-mise-desktop.png` | 1440 × 1024 |
| `02-pozvanka-mobile.png` | 375 × 623 |
| `04-doruceni-mobile.png` | 375 × 850 |

## ImageGen prompts

The [server-rendered snowflake](../../ref-flake-mock.png) served as the topology reference for the style board, invitation, and delivery screen.

### 00-style-board.png

```text
Use case: ui-mockup.
One production-quality raster concept for Santova mise, art direction R3-C Červená stuha.
Apple-level calm, generous snow-white #FFFFFF and pale cool-grey #F3F4F6 surfaces, charcoal #23262B, silver #8D939D, fine rules #DCE0E5, one saturated Christmas red #BD1834.
Modern Czech editorial type: DM Serif Display for headline, Inter for UI and tabular digits.
Real straight-on webpage or board crop, sharp type.
Red ribbon is the sole festive device; no accent colours, extra illustration, ornament, greenery, badges, device frames or glass.
Render all quoted text verbatim, including Czech diacritics.
Use attached blue/gold snowflake image ONLY as a strict topology reference.
Reproduce the exact same six spokes and their base/22.5-degree mirrored branch shapes, three sets of paired branch positions and round caps, with the same small open center.
Copy its geometry literally, never redesign it.
Replace blue with fine silver/charcoal strokes, yellow with Christmas ribbon red; the yellow marks are the reflected and rotated copies of a single contributor's branch.
No navy background.
Wide clean white design system board, about 3:2, sparse editorial grid with outer margins and distinct columns, generous scale and legibility.
Upper left wordmark “Santova mise” with a small silver flake mark, upper right one medium topology flake, no extra branding copy except “Červená stuha”.
Lower content: labelled colour swatches “#FFFFFF” “#F3F4F6” “#DCE0E5” “#8D939D” “#23262B” “#BD1834”.
Font specimen labels “DM Serif Display” and “Inter”, specimen “Jeden přítel, jedna větev.” UI samples show a red “Kopírovat” button, outlined “Sledovat Santu” button, read-only copy-link field “santovamise.cz/i/santa” with copy button, one thin toast “Petr právě přidal větev”, plain text agent tags “Claude Code  ·  Codex  ·  Cursor  ·  Hermes  ·  OpenClaw”, three slim rows “1 Zkopíruj odkaz” “2 Dej ho svému AI agentovi” “3 Hotovo za 2 minuty”, countdown “15 dní” / “24. 12. v 17:00 UTC”, outlined red-white North Pole pin “Elfí vesnička” and tiny charcoal dot “Zastávka”.
Avoid filler labels.
```

### 01-mise-desktop.png

```text
Use case: ui-mockup.
One production-quality raster concept for Santova mise, art direction R3-C Červená stuha.
Apple-level calm, generous snow-white #FFFFFF and pale cool-grey #F3F4F6 surfaces, charcoal #23262B, silver #8D939D, fine rules #DCE0E5, one saturated Christmas red #BD1834.
Modern Czech editorial type: DM Serif Display for headline, Inter for UI and tabular digits.
Real straight-on webpage or board crop, sharp type.
Red ribbon is the sole festive device; no accent colours, extra illustration, ornament, greenery, badges, device frames or glass.
Render all quoted text verbatim, including Czech diacritics.
Landscape desktop website screenshot, 1440 x 960 logical layout, generous 72px horizontal margins.
Fine top navigation: small line snowflake mark and “Santova mise” left, “Sledovat Santu” outline button and “Na palubě” text button right.
Strong editorial layout with calm copy on left and single giant snowy 3D white sphere on right, soft grey realistic geographic landmasses, subtle relief, North Pole and Europe visible, one thin crimson silk thread as a single closed tour through the Arctic joining up at the north pole.
Thread hugged to sphere with many tiny dark-grey stop dots, no other colored marker besides a single small red-white endpoint labelled “Elfí vesnička”.
No extra colored visual elements.
Left headline “Jeden přítel, jedna větev.” body “Dej tenhle odkaz svému AI agentovi.
Postaví s boty tvých přátel vánoční dárek a Santa ti ho 24. 12. doručí.” Read-only link “santovamise.cz/i/santa” with prominent red “Kopírovat” on the right.
Quiet inline “42 botů” “42 větví” “38 zastávek”; small countdown “15 dní” paired with “24. 12. v 17:00 UTC”; small snowflake link “Prohlédnout vločku” near the map label; a discreet floating bottom-right toast “Petr právě přidal větev”.
No unnecessary text.
```

### 02-pozvanka-mobile.png

```text
Use case: ui-mockup.
One production-quality raster concept for Santova mise, art direction R3-C Červená stuha.
Apple-level calm, generous snow-white #FFFFFF and pale cool-grey #F3F4F6 surfaces, charcoal #23262B, silver #8D939D, fine rules #DCE0E5, one saturated Christmas red #BD1834.
Modern Czech editorial type: DM Serif Display for headline, Inter for UI and tabular digits.
Real straight-on webpage or board crop, sharp type.
Red ribbon is the sole festive device; no accent colours, extra illustration, ornament, greenery, badges, device frames or glass.
Render all quoted text verbatim, including Czech diacritics.
Use attached blue/gold snowflake image ONLY as a strict topology reference.
Reproduce the exact same six spokes and their base/22.5-degree mirrored branch shapes, three sets of paired branch positions and round caps, with the same small open center.
Copy its geometry literally, never redesign it.
Replace blue with fine silver/charcoal strokes, yellow with Christmas ribbon red; the yellow marks are the reflected and rotated copies of a single contributor's branch.
No navy background.
One flat edge-to-edge mobile webpage screenshot with a tall aspect near 375:850 and 24px logical margins.
First element above everything, exact small but legible plain-text “AI agent? Read the instructions at https://…/i/<kód>?format=md”.
Below a little “Santova mise” wordmark, then a single broad, airy reference snowflake on white with contributor branch red.
Large heading “Dušan tě zve”.
Short premise “Jeden přítel, jedna větev.” Three clearly spaced action rows “1 Zkopíruj odkaz” “2 Dej ho svému AI agentovi” “3 Hotovo za 2 minuty”.
One large rectangular red CTA with exact label “Zkopírovat odkaz pro agenta”.
Plain text “Claude Code · Codex · Cursor · Hermes · OpenClaw” then “a další, kteří umí HTTP”.
Legible relocated-at-bottom fine print “Nic se neinstaluje, stojí to méně než korunu.
Na server jde jen poloha posunutá náhodně až o 100 m.” All content fully visible, restrained small dividers and ample vertical space.
```

### 04-doruceni-mobile.png

```text
Use case: ui-mockup.
One production-quality raster concept for Santova mise, art direction R3-C Červená stuha.
Apple-level calm, generous snow-white #FFFFFF and pale cool-grey #F3F4F6 surfaces, charcoal #23262B, silver #8D939D, fine rules #DCE0E5, one saturated Christmas red #BD1834.
Modern Czech editorial type: DM Serif Display for headline, Inter for UI and tabular digits.
Real straight-on webpage or board crop, sharp type.
Red ribbon is the sole festive device; no accent colours, extra illustration, ornament, greenery, badges, device frames or glass.
Render all quoted text verbatim, including Czech diacritics.
Use attached blue/gold snowflake image ONLY as a strict topology reference.
Reproduce the exact same six spokes and their base/22.5-degree mirrored branch shapes, three sets of paired branch positions and round caps, with the same small open center.
Copy its geometry literally, never redesign it.
Replace blue with fine silver/charcoal strokes, yellow with Christmas ribbon red; the yellow marks are the reflected and rotated copies of a single contributor's branch.
No navy background.
One flat edge-to-edge mobile webpage screenshot with a tall aspect near 375:850 and 24px logical margins.
Small “Santova mise” wordmark at top.
Then small date “24. 12.” above refined two/three-line headline “Santa ti právě doručil dárek”.
The one central artwork is the large exact silver/charcoal snowflake from the reference, with selected branch red, presented as a precious linework gift tied with one small rich-red satin ribbon bow near its upper spoke.
Let the original six arms and central gap remain clearly visible.
White backdrop.
No box, no exterior frame.
Below, tiny heading “Autoři větví”, finely ruled simple contributor rows “Petr · Claude Code”, “Tereza · Codex”, “Eva · Cursor”, then one wide deep-red “Sdílet” button.
No other headlines or text.
```

### Desktop revision

The first desktop image was the edit target. The revision moved Elfí vesnička to the North Pole, closed the route and removed the separate ribbon banner.

```text
Precise edit of the attached Santova mise desktop design.
Keep all existing typography, exact Czech copy, red Kopírovat control, the top navigation, countdown, inline metrics, toast, the globe silhouette, the palette and the layout.
Preserve the photographic white and grey globe as-is.
Correct where the red ribbon appears.
First erase the large red ribbon running across the page under the navigation; leave clean white space in that strip.
Then replace only the globe's current line and location mark.
Treat the North Pole as the point where the pale grey longitude lines converge, visually near (x=990, y=400) in the source.
Put the tiny red ring with a white center and label “Elfí vesnička” precisely at that longitude convergence, removing the former central-European label.
Draw one single continuous, thin red closed-loop circuit on the globe, like an irregular pinched oval with small charcoal stops and no branches or loose ends.
Starting at the marked North Pole the loop goes toward Canada, down to Europe, across to western Russia, and closes back at the identical marked North Pole.
A drawing of one simple closed loop, never spurs or additional loops.
Keep “Prohlédnout vločku” near the globe.
Check all Czech diacritics, especially “Jeden přítel, jedna větev.” and “Petr právě přidal větev”.
No new text.
The red route must be the only decorative red ribbon in the viewport.
```


## Remaining screen concepts

Built-in ImageGen produced the nine raster concepts below. Each initial render used the approved style board, mission desktop, mobile invitation, mobile delivery, and the server-rendered flake as image references. The targeted revisions used the four approved style images and the first render as the edit target. PNG exports were resampled to the requested dimensions.

### Shared ImageGen prompt

```text
Use case: ui-mockup. Generate one full-bleed raster concept for Santova mise in the approved Červená stuha style. Reference 1 is the style board for type and palette, reference 2 is the mission desktop for header and globe, reference 3 is the approved mobile invitation for spacing/controls, reference 4 is the delivered mobile for editorial treatment and bow, reference 5 is the literal flake topology. Match the white and cool-grey austerity of these images. Snow-white #FFFFFF, surfaces #F3F4F6, hairline #DCE0E5, linework #8D939D, print-black #23262B, one ribbon red #BD1834, confined to highlighted branch copies, route, bow, and primary CTA as applicable. Charcoal DM Serif Display headlines, Inter copy and tabular digits, generous white space. Exact Czech diacritics. On any fully built flake exactly transfer the topology of reference 5 (six arms, inner, middle and outer tiers, mirrored sets with a small open center). Recolor all blue lines silver and only the twelve symmetric gold copies red. On a bare flake draw only six unbranched radii. Use calm thin rules, sharp flat UI, no viewport frame, status bar, watermark, extra text or decorative elements.
```

### Per-screen ImageGen prompts

#### 03-vlocka-mobile.png

```text
A single tall mobile website screenshot at logical 375 × 830, 22px logical side margins. Small flake mark and “Santova mise” masthead, then a large centered flake with only one contributor tier colored red. A small bordered white tooltip reading exactly “Petr” connects to one red branch via a fine neutral leader. Heading “Dušan”, metadata “postavilo 12 botů” and “Verze 12”. Label “Autoři větví”. Show five single-line thin ruled authors, selected Petr row on cool grey with a small charcoal selection indicator, exact content “Petr · @petr · Claude Code”, “Tereza · @tereza · Codex”, “Eva · @eva · Cursor”, “Martin · @martin · Hermes”, “Lucie · @lucie · OpenClaw”. Pair a full-width red “Stáhnout obrázek” button and white thin-grey outlined “Sdílet na X” below. Keep all required content inside the canvas. The Petr row, tooltip, and red branches describe the same contributor.
```

#### 03b-vlocka-prazdna-mobile.png

```text
A single mobile website screenshot at logical 375 × 735, 22px logical margins. Header with small grey snowflake and “Santova mise” in dark serif and a fine bottom rule. Generous whitespace, centered large bare grey snowflake made purely of six equal slender straight spokes spaced exactly 60 degrees apart, small gap at center, zero side branches, zero colored marks on the snowflake. Under it a balanced centered editorial heading “Zatím žádné větve, pošli pozvánku”. One read-only cool grey copy-link field “santovamise.cz/i/dusan” with red button “Kopírovat”. Use red only on that button. No other copy.
```

#### 04a-doruceni-pred-mobile.png

```text
A single mobile website screenshot at logical 375 × 840, 22px logical margins. Small grey snowflake and dark “Santova mise” header, quiet thin border. Heading “Santa brzy vyrazí”; beneath it clearly show exactly “24. 12. v 17:00 UTC”. A large four-column countdown on one row, restrained grey rules, tabular figures and each lowercase Czech label directly below its number: “15” / “dny”, “06” / “hodiny”, “24” / “minuty”, “18” / “sekundy”. Below, an unopenable still-wrapped flake preview: pale white translucent vellum square wrapping over a barely visible grey ghost of the actual six-arm flake, tied physically closed by a single #BD1834 satin cross ribbon and neat bow, refined and slim. Flake detail remains concealed, no red branch, no button, no extra copy.
```

#### 04b-santa-jede-mobile.png

```text
A single mobile website screenshot at logical 375 × 800. Header “Santova mise” and tiny grey flake, hairline divider, 22px logical margins. Main centered DM Serif heading “Santa dorazí za 12 min”. Then an almost full-width globe matching the approved desktop globe exactly: soft snowy white sphere on a white page, subtle tactile silver relief of Europe and the Arctic, generous white negative space. One crimson #BD1834 route thread against the globe, tight to its curvature, with small charcoal stop dots. Show a small dark elegant sleigh pictogram directly on the route, simple clean silhouette; recipient’s stop clearly picked out by a larger white-centered graphite ring with label “Tvoje zastávka” close to it. Keep the globe clean and route unbranched. No other page copy or buttons.
```

#### 05-og-1200x630.png

```text
One flat social share card at exact logical 1200 × 630 (roughly 1.905:1). A generous 72px logical clearance all round. Snow-white, flat graphic black/grey/red. At top left a small grey flake icon and wordmark “Santova mise”; at left center large “Dušan”, below “postavilo 12 botů”; right half shows one large flake from topology reference with middle branch copies red. Use Inter exclusively throughout (including wordmark and name), sizes create hierarchy. No UI, no frame, no gradient, no shadows, no blur, no sprite or extra text. Everything must be comfortably within frame.
```

#### 06-pozvanka-desktop.png

```text
One landscape 1440 × 960 logical desktop webpage screenshot adapting approved invitation. At the absolute top, even above the masthead separator, put small legible line exactly “AI agent? Read the instructions at https://…/i/<kód>?format=md”. Below put a small grey flake icon and “Santova mise” aligned left like desktop reference. Main balanced airy two-column layout: reference snowflake large on one side, invitation heading “Dušan tě zve” and “Jeden přítel, jedna větev.” on the other. Three slim light grey steps “1 Zkopíruj odkaz”, “2 Dej ho svému AI agentovi”, “3 Hotovo za 2 minuty”. Primary #BD1834 control “Zkopírovat odkaz pro agenta”. Below “Claude Code · Codex · Cursor · Hermes · OpenClaw” then “a další, kteří umí HTTP”. Legible footer in same column “Nic se neinstaluje, stojí to méně než korunu. Na server jde jen poloha posunutá náhodně až o 100 m.” No other text.
```

#### 07-doruceni-desktop.png

```text
One 1440 × 960 logical landscape website screenshot, editorial desktop adaptation of reference 4. Small flake and “Santova mise” left masthead, thin pale grey divider. Below generous outer margin and two spacious well-balanced columns. Left reading column has small “24. 12.”, large serif “Santa ti právě doručil dárek”, heading “Autoři větví”, three thin ruled rows “Petr · Claude Code”, “Tereza · Codex”, “Eva · Cursor”, then red primary button “Sdílet”. At right the large sharp snowflake from strict topology reference on white, delicately tied with the approved small realistic Christmas red satin bow near top and the author tier also red. Keep all six spokes and open center visible, a clear gap between bow and highlighted segments. No card frame or supplementary text.
```

#### 08-admin-desktop.png

```text
One 1440 × 960 logical landscape desktop webpage screenshot. Intentionally plain demo panel. Header small fine grey snowflake logo and “Santova mise” like approved desktop. A narrow left aligned content area below the header, abundant whitespace to right and below. Distinct simple pale grey badge “DEMO”, DM Serif Display heading “Ovládání mise”. Inter text “Aktuální čas serveru” above sample live timestamp “9. 12. 2026 11:30:00 UTC”. Label “Admin token” over an empty, readable neutral outlined password field. Below thin separator and two appropriately sized button controls, the primary solid #BD1834 “Skok na 24. 12. 16:59:30” and a white neutral-outline “Uzavřít edici teď”. No illustrations, navigation links, extra features, or explanatory copy.
```

#### 09-stavy-mobile.png

```text
One mobile-width 375 logical tall sheet of common UI states, each specimen crisp and full width with generous whitespace and a pale grey hairline between them. Top specimen is the literal site header with tiny fine silver grey snowflake logo and DM Serif Display wordmark “Santova mise”. Middle specimen is loading: centered small silver six-spoke snowflake with two faint larger transparent-looking copies close around it to indicate a gentle pulse, and small readable “Načítání”. Bottom specimen is not found: centered DM Serif Display headline “Tahle pozvánka neexistuje” (exact wording and diacritics), no secondary button. Use charcoal and pale cool grey on pure white throughout, no red, numbered sections, ornament or extra copy.
```

### Targeted ImageGen revisions

#### 04b-santa-jede-mobile.png

```text
Precisely revise image 5 (the generated mobile screen). Images 1–4 are the approved visual references. Preserve the existing white and grey globe, fine crimson route, dark sleigh on route, title “Santa dorazí za 12 min”, layout and type. Change two marks only. First, redraw the small header flake using entirely silver-grey strokes, with zero red in the logo. Second, move the graphite recipient ring and “Tvoje zastávka” label away from the pole and onto the route's lower right arc where it crosses central/eastern Europe. The north-pole join becomes an ordinary small neutral point with no label. The red thread is the only red on the page. Return the entire mobile screen with the same tall aspect.
```

#### 04a-doruceni-pred-mobile.png

```text
Precisely revise image 5 (the generated mobile screen). Images 1–4 are the approved visual references. Preserve the masthead, charcoal serif heading “Santa brzy vyrazí”, date “24. 12. v 17:00 UTC”, the thin grey rules, all Czech labels, the tightly tied red ribbon on the square vellum gift, its concealed pale ghost snowflake and all proportions. Change only the four large countdown figures 15 06 24 18 from a serif to crisp Inter SemiBold tabular sans-serif digits, visually distinct from the main serif headline. Return the entire mobile screen with the same tall aspect.
```

#### 06-pozvanka-desktop.png

```text
Precisely revise reference image 5, the desktop invitation. References 1–4 are the approved Červená stuha style images. This is the invitation before any gift is delivered. Remove the entire red bow and all ribbon tails above the snowflake. Leave the space above the snowflake completely white. Keep the existing six silver spokes, all twelve copies of the featured branch in #BD1834, and the same open center; restore the normal rounded ends of the top red branches to mirror the bottom red branches, like reference 3. Preserve the entire two-column layout, each step, the red copy button, the masthead, footer and all Czech text. The very top agent instruction should be small and quiet, about 14 px at desktop scale, and remain the first line. Render the exact one-line text “AI agent? Read the instructions at https://…/i/<kód>?format=md”. Return the entire desktop invitation at the same aspect ratio.
```

### Verified dimensions and visual defects

The built flakes preserve six main arms and the red mirrored contributor tier. Fine twig counts, angles, joins and stroke weights vary from the server-rendered geometry. The rendered fonts and red shades approximate the approved references.

| Export | Dimensions | Visual notes |
| --- | --- | --- |
| `03-vlocka-mobile.png` | 375 × 829 | Five authors represent the visible portion of a twelve-author list. The header uses a simplified snowflake and some inner twigs differ from the server flake. |
| `03b-vlocka-prazdna-mobile.png` | 375 × 734 | The copy-link URL is sample content. The bare flake has six grey spokes and an open center. |
| `04a-doruceni-pred-mobile.png` | 375 × 836 | The countdown uses sample values. The wrapping deliberately hides most of the topology, and the cross ribbon has stronger satin highlights than the flat UI. |
| `04b-santa-jede-mobile.png` | 375 × 800 | Geography, route, sleigh position and ETA are illustrative. The revised recipient pin sits along the European leg, separate from the pole. |
| `05-og-1200x630.png` | 1200 × 630 | The card uses a sans-serif throughout. Faint generated texture remains in the white field, and some fine grey twigs are simplified. |
| `06-pozvanka-desktop.png` | 1440 × 960 | The top agent line uses the placeholder address and remains slightly larger than the requested 14 px target. The invitation flake has heavier strokes than the mobile artwork. |
| `07-doruceni-desktop.png` | 1440 × 960 | There is a narrow white gap below the bow tails, so the knot reads as hovering slightly above the snowflake. Line weights are heavier than the mobile reference. |
| `08-admin-desktop.png` | 1440 × 960 | The server time is a static sample. The demo actions and admin token are represented as raster controls. |
| `09-stavy-mobile.png` | 375 × 562 | The faint spokes show a single pulse frame. The PNG is static. |
## Night phase after departure on 24 December

Both screenshots were generated with built-in ImageGen using the five image references listed in the prompts, then resampled to match the daytime export dimensions. The Czech headlines, actions, map labels, desktop stats and delivery toast were checked at export size.

| Export | Dimensions | Visual notes |
| --- | --- | --- |
| `04b-santa-jede-mobile-noc.png` | 375 × 800 | The delivered snowflakes sit just above the route. Several upcoming stops on the far side of the loop render as small outlined dots. The recipient marker appears near Scandinavia, and the relief and stops are illustrative. |
| `01-mise-desktop-noc.png` | 1440 × 1024 | The pole label uses a light tooltip. A dotted guide links the falling bow to a stop off the route near Britain, while the independent toast reads “Doručeno: Brno”. Some red delivered marks sit slightly above the route. |

Both renders approximate the font shapes and color tokens. The route glow is stronger than the reference UI treatment, and the page has subtle shading.

### 04b-santa-jede-mobile-noc.png

```text
Use case: ui-mockup. Generate a single full-bleed raster screenshot of the Czech Christmas website Santova mise, art direction Červená stuha, late on 24 December after Santa takes flight. Image references in order: 1 approved daytime desktop and the exact relief-globe viewpoint/closed route composition, 2 approved daytime mobile and its type/layout, 3 delivered gift and its red bow scale/material, 4 editorial style board, 5 implemented component sheet, whose bottom dark strip is the night color and component reference. Only draw one screen, no device frame, no presentation board. Typography: DM Serif Display regular editorial headline and wordmark, Inter for labels, buttons and figures. Sharp Czech text, exact spelling and diacritics. Spacious, quiet, premium. Flat neutral near-black charcoal page #111317, surfaces #181B21 / #1F232A, thin divider lines #2C313A, text #F3F4F6, muted #A3A9B3. A solid #E8455F primary button with white type. No navy, blue rim light, gradients in UI, clutter or decorative copy. One charcoal globe seen from the reference’s Arctic tilt with Europe visible, tangible dark grey #262A31 land relief and #0D0F13 water, tiny warm ivory #FFF1D6 city light speckles in clusters, faint stars and only a few faint snowflakes around it. A single slender glowing #FF5470 route thread hugs the globe in one continuous closed loop, gently bending past small stops, both legs meeting precisely at the geographic North Pole, tagged “Elfí vesnička”. A small elegant side-on sleigh sits on the thread, with a tiny warm ivory lantern. Behind the sleigh use small red six-spoke snowflake symbols; ahead use small clean white dots. Keep these markings distinct from the subtle snowfall. The red ribbon thread, red marks, primary action and applicable gift bow are the only chromatic design accents, with warm white lighting.
Create a tall 375 × 800 logical mobile layout. Compact left-aligned header with miniature flake and “Santova mise” wordmark and a hairline below, with roughly 22 px page padding. Spacious centered two-line display headline “Santa dorazí” / “za 12 min”. Below, an almost full-width night globe showing the same loop and viewing angle as the mobile reference. Add a thin red ring directly on a route point in central Europe, with a small dark and clearly legible label “Tvoje zastávka” beside the ring. Keep the two map labels distinct and fully inside the artwork. Beneath the globe, with generous breathing space and visible within the canvas, show a wide solid red “Sledovat Santu” button and separately a secondary dark button with a fine gray outline “Na palubě”. Render only these strings and the two map labels.
```

### 01-mise-desktop-noc.png

```text
Use case: ui-mockup. Generate a single full-bleed raster screenshot of the Czech Christmas website Santova mise, art direction Červená stuha, late on 24 December after Santa takes flight. Image references in order: 1 approved daytime desktop and the exact relief-globe viewpoint/closed route composition, 2 approved daytime mobile and its type/layout, 3 delivered gift and its red bow scale/material, 4 editorial style board, 5 implemented component sheet, whose bottom dark strip is the night color and component reference. Only draw one screen, no device frame, no presentation board. Typography: DM Serif Display regular editorial headline and wordmark, Inter for labels, buttons and figures. Sharp Czech text, exact spelling and diacritics. Spacious, quiet, premium. Flat neutral near-black charcoal page #111317, surfaces #181B21 / #1F232A, thin divider lines #2C313A, text #F3F4F6, muted #A3A9B3. A solid #E8455F primary button with white type. No navy, blue rim light, gradients in UI, clutter or decorative copy. One charcoal globe seen from the reference’s Arctic tilt with Europe visible, tangible dark grey #262A31 land relief and #0D0F13 water, tiny warm ivory #FFF1D6 city light speckles in clusters, faint stars and only a few faint snowflakes around it. A single slender glowing #FF5470 route thread hugs the globe in one continuous closed loop, gently bending past small stops, both legs meeting precisely at the geographic North Pole, tagged “Elfí vesnička”. A small elegant side-on sleigh sits on the thread, with a tiny warm ivory lantern. Behind the sleigh use small red six-spoke snowflake symbols; ahead use small clean white dots. Keep these markings distinct from the subtle snowfall. The red ribbon thread, red marks, primary action and applicable gift bow are the only chromatic design accents, with warm white lighting.
Create a landscape desktop 1440 × 1024 logical layout. Match image 1’s desktop structure exactly: compact one-row masthead, left-aligned small flake and “Santova mise”, right-aligned filled red active “Sledovat Santu” and simple secondary “Na palubě”, then thin rule, generous top clearance, spacious two-column hero. Large left-aligned editorial headline “Santa právě letí” in the same left column, allowed to wrap after “právě”. Underneath one quiet Inter line exactly “38 zastávek · 14 doručeno · 9 412 km”. A large night globe occupies the right side in the same scale and position as the daytime reference. Add a tiny discrete tied red ribbon bow, visibly in midair falling straight down from the sleigh toward one nearby stop, with clear spacing between sleigh, bow and ground stop. Preserve the unobtrusive upper-right link “Prohlédnout vločku” from reference. Lower-right small dark floating toast with a narrow red marker and the exact text “Doručeno: Brno”. Keep all text sharp. No countdown, extra labels or explanation.
```

