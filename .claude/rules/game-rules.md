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
  Turn-ins: Alliance Marcy Baker (Three Corners, Redridge), Horde Dokimi (west of the Crossroads, Barrens).
- **Crate pricing** (`source` / `acquire` / `evalCrate`) is in `favor-cost.js`, shared by `app.js` and `writs.js`.
- **Favor goal planner (`app.js` `planGoal`):** greedy lowest gold per Favor, each crate priced on what the
  previous ones left in the order book (only crates that use a bought item are re-priced); within 40 Favor of the goal
  it picks the crate that finishes it cheapest. Capped at 3,000 crates. Reagents a vendor sells (`VENDOR` in
  `data/crates.js`, copied from `recipes.json` "v") count at vendor price when cheaper. The shopping list and export come
  from the same plan. It plans the Favor still needed: goal (a `REWARDS` entry or a custom amount) minus "Favor I have".
  `REWARDS` costs come from guides (docs/IDEAS.md #3); the note under the controls lists each reward's other gates.
- **Craftsman's Writs:**
  - Reputation by rank: Journeyman 175, Expert 225, Artisan 300 (hotfix 2026-12-08). Expert needs level 20, Artisan 35.
  - Writs are tradeable, give no Favor, and each one is a one-time quest per character (daily until 2026-12-08).
  - One-time quests: Shipping Label (2,000 rep, 50 Favor), then You're Hired! (3 crates: 3,000 rep, 25 Favor), then
    Special Deliveries (3 writs: 4,000 rep, 30 Favor).
  - Item ids are 264011–264160.
  - Sealed envelopes are 262888/262889/262890.
- **Forged Delivery Receipt** (beta, one guide): 15 Favor at Friendly from the camp forger (Kurvelk Shadowhoof /
  Dianne Softstep); used on an empty Waylaid Crate it makes a Notarized Shipping Container: 50 reputation and 1 silver.
- **Skill-up chance:** orange (below yellow) always gives a point. Otherwise the chance is
  (grey − skill) / (grey − yellow); green = average of yellow and grey.
