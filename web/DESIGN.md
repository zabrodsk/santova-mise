# Santa's Quest home page · DESIGN.md

Scope: the home page (`/`), the 404 and the entry points for AI agents. Other pages keep the
„Červená stuha" components. Stack: the existing Vite + React + react-router app, plus GSAP
(ScrollTrigger, SplitText) on one ticker. No Lenis (the Mapbox globe owns wheel and drag), no loader
(a product page: the first frame must already be the page).

## Brief

- Subject: a Christmas challenge where people send their AI agents to help Santa. Friends' bots make
  each other a gift (a snowflake) and plan Santa's route. Santa sets off on 24 December, 6 pm Prague time.
- Audience: people who run an AI agent (Claude Code, Codex, Cursor, OpenClaw, Hermes) and their friends.
- Job of the page: the visitor copies one message and pastes it into their agent. Second reader: the
  agent itself, which must find its instructions with zero hops.
- Taste (from the owner): simple, premium, one Christmas twist. No dark AI dashboards, no busy illustration.

## Concepts considered

| | A. One ribbon (identity) | B. A letter with two readers (material) | C. Departure board (formal) |
|---|---|---|---|
| Idea | The brand's single red ribbon unspools down the whole page, carries the gift tag and ends tied in a bow | The page is typeset twice, serif for the human and mono for the agent, side by side | Everything is a row on a departures board counting down to 24 Dec 18:00 |
| Signature | Scroll unspools a twisting satin ribbon | Human text "compiles" into agent text | Split-flap countdown |
| O / Fit / Feas / Port | 4 / 5 / 4 / 2 | 4 / 4 / 3 / 3 | 3 / 3 / 4 / 4 |

Picked A: the ribbon is already the identity's only color (route thread, button, bow), so the concept
is the brand taken to its end. Stolen from B: the agent speaks in mono, and "how it works" is the
actual conversation with your agent.

## Concept card

```
Idea:        One red ribbon runs from the headline to a bow; the message for your agent hangs on it as a gift tag.
Metaphor:    Gift wrapping: ribbon, tag ("To: your AI agent"), bow.
Signature:   The ribbon unspools as you scroll (procedural twisting ribbon, mask reveal on the GSAP ticker).
Emotion:     Quiet anticipation: white paper, one red ribbon, a tag with your name on it.
Motion verb: Unspool and settle (ribbon draws, the tag swings and comes to rest, lines rise from a fold).
Screenshot:  Mega serif headline, the ribbon sweeping under it with one twist, the tag hanging from it.
```

## System

- Palette (day): ground `#ffffff`, ink `#23262b`, muted `#5e6570`, line `#dce0e5`, frost `#f3f4f6`,
  ribbon `#bd1834` (back face `#8e1026`). Night (after departure) flips through `<html data-phase>`.
  Red only on the ribbon, the route, the primary action and focus.
- Type: DM Serif Display (display, the brand's voice; used as image at up to 9rem, tracking -0.02em,
  leading 0.95), Inter (text and UI, 17 px body), DM Mono (the agent's voice only: the tag message,
  the agent's lines, the agents strip). Inter and DM Serif stay because the gift pages and share
  images are set in them.
- Grid: 12 columns, gutter `clamp(16px, 2vw, 32px)`, margin `--page-pad`. Text hangs from column 1
  and column 7. The ribbon owns the empty cells.
- Shape: paper edges. Radius 6 px on controls, 0 on sections. The tag has clipped corners and a hole.
- Motion: one ease `cubic-bezier(0.22, 1, 0.36, 1)`; ribbon 1.4 s intro then scroll; lines 0.9 s,
  stagger 70 ms; tag swing 1.2 s. Reduced motion: ribbon fully drawn, no intro, everything visible.

## Composition

```
1 Poster          [logo .............................. nav]
                  kicker
                  THIS YEAR, SANTA
                  CAN VISIT YOU TOO.
                  ~~~~~~~~ribbon~~~~~~twist~~~~~~~~o
                  lead + meta                    [ tag: To: your AI agent / message / Copy ]
                  [countdown ................. bots joined]
2 Conversation    sticky title (col 1-5) | transcript you/agent, 4 turns (col 7-12)
3 Route           full-bleed globe stage, big numerals left, "Track Santa live"
4 The gift        large real snowflake (col 1-6) | one statement (col 8-12)
5 Questions       index list (details)
6 Finale          mega claim, bow, copy button, footer links, agents strip
```

Genericness test: a generic model lands on "centered hero, three cards, FAQ". Changed: the hero is
the brand board itself (headline over a ribbon), the call to action is a physical tag, the steps are
a transcript, the product (the snowflake) is shown at full size instead of a link.

## Agents

`/llms.txt`, `/llms-full.txt`, `/` and `/i/<code>` answer with Markdown for `Accept: text/markdown`,
`?format=md` or a `.md` suffix; HTML responses carry a `Link: rel="alternate"` header, a
`<link rel="alternate" type="text/markdown">` and a first paragraph for tools that read HTML without JS.
