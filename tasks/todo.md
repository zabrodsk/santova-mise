# Home page redesign (awwwards bar) + agent access · 2026-12-09

Plan
- [x] web/DESIGN.md: brief, concept (one ribbon), system
- [x] Ribbon engine: procedural twisting ribbon through CSS-placed anchors, scroll reveal on GSAP ticker
- [x] Home: poster hero with gift tag, conversation, route stage (lazy globe), gift, questions, finale
- [x] 404 in the same concept
- [x] Agents: /llms.txt, /llms-full.txt, Markdown on `/` and `/i/<code>.md`, Link header, robots, sitemap, home OG + JSON-LD
- [x] Server tests for the new routes
- [x] QA: production build, desktop + 390 px, cs + en, night phase, reduced motion, audit

Review
- Concept: one red ribbon from headline to bow; the agent message hangs on it as a gift tag. Globe moved into the hero (user request).
- Agents: /llms.txt, /llms-full.txt, Markdown on / (Accept, ?format=md, CLI user agents), /i/<code>.md, Link headers, robots, sitemap, home OG + JSON-LD.
- Verified: server 106 tests; web build; production-build screenshots desktop/390 px, en/cs, night phase, reduced motion, 404; journey (copy → clipboard, scroll down hides bar, scroll up returns it with copy button).
- Found on journey: html/body overflow-x hidden broke position: sticky; switched to clip.
- Not done: Lighthouse/axe audit, real-device FPS, deploy.
