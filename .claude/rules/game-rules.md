---
paths:
  - "data/crates.js"
  - "data/writs.js"
  - "data/writ-*"
  - "app.js"
  - "favor.html"
  - "writ*.js"
  - "writs.html"
  - "leveling.js"
  - "money.js"
---

# Game rules the code relies on

- **Waylaid Crates:** raw crates give 5/10/15 Favor and crafted crates 10/20/30; the Artisan values
  20/40 are estimates. Performance Bonus gives a 5/10/15% chance of double Favor. Item ids are
  248682–248713. Bundle quantities match the client ("Stock Crate" spells), except Wool Cloth in Journeyman Textiles:
  the label says 20, the fill spell's reagents say 40 (we use 40). Crates and writs also drop in dungeons (hotfix 2026-11-09).
- **Craftsman's Writs:**
  - Reputation by rank: Journeyman 75, Expert 125, Artisan 200.
  - Writs are tradeable, give no Favor, and each one can be completed once per day.
  - Item ids are 264011–264160.
  - Sealed envelopes are 262888/262889/262890.
- **Skill-up chance:** orange (below yellow) always gives a point. Otherwise the chance is
  (grey − skill) / (grey − yellow); green = average of yellow and grey.
