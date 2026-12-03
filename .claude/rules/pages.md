---
paths:
  - "*.html"
  - "*.css"
  - "app.js"
  - "common.js"
  - "leveling.js"
  - "money.js"
  - "writ*.js"
---

# Pages and styling

`common.js` has the shared helpers (order-book entries are `[price, qty]`, plus a third element `1` for a Blackwater
(neutral) listing; destructure, don't assume the length): `$`, `store` (localStorage, "wff:" prefix), `esc`, `gold(copper)`,
`makeBook` / `buyCost` / `consume` / `listed` / `minPrice` (order-book maths), `loadPrices`, `loadJson`, `ago`,
`bindFaction`, `wh` (Wowhead Forever link). `leveling.html` only redirects to the home page.

- **Styling rules:**
  - Keep everything in `style.css` (page-only rules for Money making are in `money.css`) and reuse the tokens (`--surface`, `--accent`, `--good`, `--bad`, …),
    plus the spacing / type scale (`--sp-1`…`--sp-7`, `--fs-xs`…`--fs-3xl`) and `--header-h`.
  - Fonts are Inter (UI) and Cinzel (headings only; numbers stay in Inter).
  - Class names are shared across pages and generated in JS, so search the JS before renaming a class.
    Add new names instead of renaming old ones.
- **Page structure** (same on every page, copy it for a new page):
  - `<a class="skip">`, then `<header class="top"><div class="wrap bar">`: brand (`.brand`, links home),
    `<nav class="tabs">` with one `<a>` per tool (`aria-current="page"` on the current one, short labels),
    faction `.seg`. The header is sticky on desktop and static on phones.
  - `<main id="main">` starts with `<section class="intro">`: `.eyebrow`, `<h1>`, `.lead`, then
    `.intro-meta` holding `#status` (short: "Prices updated …") and `.pill#market`.
  - Answer first: `.hero` (big number + `.hero-alt` list of `.alt` rows), then the settings panel.
  - Settings: `.panel.settings` with the 2–4 controls people change most in `.controls`; everything
    else goes in `<details class="more" data-remember="key">` ("More options", collapsed for first-time visitors, open/closed remembered per viewer by `common.js`, + a `<small>` listing what's inside). Split long drawers into `.opt-group` sections, each with an `h3.opt-h` heading.
  - Long explanations go in `<details class="explain">` (collapsed), not in fine print under tables.
  - `<footer class="site-foot"><div class="wrap foot">`: about, tools links, project links.
- **Tables:**
  - Wrap in `.table-scroll`; add `.sticky` for long tables (sticky `<th>` under the header, desktop only).
  - Keep secondary numbers out of the row: put them in an expandable `tr.detail` (rows are
    `tr.row` with `tabindex="0"`, `aria-expanded`, toggled by click / Enter / Space).
  - `table.cards` turns rows into cards below 760 px. Each table defines its own grid areas in the
    phone media query (`table.rank`, `table.writs`, `table.steps`), cells use `c-*` classes and
    `data-label` for the small label shown on phones. Other tables just scroll inside `.table-scroll`.
  - Tiers are a coloured dot + word (`.tier.t-…`), not filled badges.
- **Cache busting** (`scripts/stamp.mjs`): GitHub Pages sends `max-age=600`. Each page's `<head>` has an import map
  between `<!-- stamp: … -->` and `<!-- /stamp -->` mapping every root `.js`, `data/*.js` and the static JSON
  (`recipes`, `fishing`, `writ-turnins`) to `?v=<content hash>`; stylesheet hrefs and the page's module `src` carry
  the same hashes. `loadJson()` in `common.js` resolves plain paths through the map (`import.meta.resolve`). Run
  `node scripts/stamp.mjs` after any change to those files; never edit the block by hand. `.nojekyll` skips Jekyll.
  A new page goes in `PAGES` in the script.
