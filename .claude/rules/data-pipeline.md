---
paths:
  - "scripts/**"
  - ".github/workflows/**"
  - "data/*.json"
  - "common.js"
---

# Data pipeline

**Disenchanting** (`applyDisenchant()` in `client-extras.mjs`) writes `items[id].de` / `bop` and `rec.disenchant`. Chances come from Classic server data
(cmangos `disenchant_loot_template`, typed into `DE_GREEN` / `DE_BLUE` / `DE_EPIC`); item level, quality, class, binding and the no-disenchant flag
(`Flags_0` 0x8000) come from the Forever client. Its `ItemDisenchantLoot` table has the same item-level brackets: re-check after a patch.

**Blizzard Game Data API.** Host `eu.api.blizzard.com`, namespaces `dynamic-forever-eu` and
`static-forever-eu`. OAuth uses client credentials at `oauth.battle.net/token`.
- Forever has no realms, only rulesets. Ruleset ids: 1 PvP, 2 Normal, 3 RP, 15 RP-PvP.
- AH index: `/data/wow/ruleset/{id}/auctions/` (the trailing slash is required).
- Per house: `/data/wow/ruleset/{id}/auctions/{houseId}` and `.../{houseId}/commodities`.
- EU PvP houses: Alliance 110, Horde 113, Blackwater (neutral) 116. These were verified against
  another site's prices and are pinned in `data/houses.json`.
- Materials are commodities priced with `unit_price`. Other items use `buyout` for the whole stack.

**`fetch-prices.mjs`** works in four steps:
1. **Skip check.** A conditional request (If-Modified-Since) stops the job when Blizzard has no new
   snapshot. Snapshots come about once an hour.
2. **Scan.** Otherwise it scans the three houses for every wanted item (crate items, every item in
   `recipes.json`, writ items).
3. **Write prices.** `prices.json` keeps up to 1,500 of the cheapest units per item, plus a 72-entry
   price history for crate items.
4. **Track sales.** The API never reports sales, so the job compares this snapshot's listings with
   the previous snapshot's:
   - The previous snapshot's listings live in `.cache/ah-state.json` (Actions cache, gitignored).
   - A listing that had LONG/VERY_LONG time left (2+ hours) and is gone, or smaller, less than
     2 hours later counts as sold. A seller cancelling looks the same.
   - Gaps longer than 2 hours are not counted.
   - Results go to `data/sales.json`, kept for 7 days: `factions.{f}.items[id] = [[hour, units, copper]]`
     and `hours` = snapshot time covered.
5. **Track market trends.** Per item a robust market price (average of the cheapest 10% of listed
   units, 5–200 units, so one cheap listing can't move it) and the units listed. History is one point
   per 3 h for 7 days in `.cache/market.json` (Actions cache); `data/trends.json` publishes
   `factions.{f}[id] = [price now, 24 h ago, 72 h ago, units now, 24 h ago, 72 h ago]` (null = no
   history yet) and `hours` of history per faction.

**Client trend model** (`common.js`): `marketTrend()` gives `{pct, perDay, supply, src}` from
`trends.json` (72 h → daily rate, else 24 h), falling back to sold prices in `sales.json` (counted at
half). `projectPrice(price, trend, days)` only projects falls (max −50%/day, floor 40% of today).

**Workflow (`update-prices.yml`).**
- **Why it loops:** GitHub's cron was unreliable on this repo, so a manual or scheduled run loops
  every 10 minutes for about 5.5 hours, committing whenever data changes. It then starts the next
  run itself with `gh workflow run`.
- **Backup cron** (`17 */6 * * *`) restarts the chain if it ever breaks.
- **Push runs** (changes to scripts or data definitions) scan once with `FORCE=1`.
- **Starting the chain:** `gh workflow run update-prices.yml -f minutes=0` makes a short run that
  hands off to a full one.
- **Concurrency:** `group: update-prices` means only one run at a time.
- **Bot commits:** commits made by the bot are named `Update AH prices …`. Expect `git pull --rebase`
  before every push.

**`build-recipes.mjs`** joins:
- the Blizzard API (recipes and reagents; the Blizzard recipe id equals the SkillLineAbility id),
- wago.tools DB2 CSVs for client build 1.60.1.71427 (SkillLineAbility colours, ItemSparse patterns,
  SpellCastingRequirements/SpellFocusObject stations, SpellCooldowns),
- nexus-devs `wow-classic-items` (trainer skill, `vendorPrice`, `createdBy`).

`node scripts/update-client.mjs <build>` moves an existing `recipes.json` to a newer client build without Blizzard
credentials (reagents, skill ranges, sell prices, tools, craft times; new recipes only when `trainer.json` lists them). Hotfixes missing from the client tables go in
`HOTFIXES` in `scripts/client-extras.mjs` (applied by both scripts).

It drops:
- Season of Discovery recipes,
- recipes with cooldowns of 10 minutes or more,
- new Forever recipes with no known source.

It keeps no-skill intermediates such as cloth bolts. It includes Mining (186) as a helper profession
for smelting. Enchant trainer skills with no data are estimated and flagged `est`.

## Data files

- `data/crates.js`: ITEMS (fill materials), CRATES (30 crates + bundles), RECIPES (craft-from-raw).
- `data/writs.js`: WRITS (150), WRIT_REP, ENVELOPES, WRIT_ITEM_IDS.
- `data/crate-ids.json`: crate name -> item id (resolved from the API).
- `data/trainer.json`: trainer prices and Forever learn skills from Wowhead (`g_listviews` data of the profession pages, opened in
  a browser: curl gets a 403), refreshed by hand after a patch. **Wowhead corrects these over time**: the first read had
  Major Discolored Healing Potion at 250, players need 270. Fees ×1.05 or ×0.9 are reputation noise: keep the base value.
  `client-extras.mjs` then adds trainer recipes the build missed (`addTrainerRecipes`), turns "trainer" recipes nobody teaches
  into pattern recipes (`fixUntrained`), and marks recipes only one special NPC teaches (`TEACHERS` → `recipe.teach`).
- `recipe.t`: seconds per craft, the spell's cast time (SpellMisc → SpellCastTimes).
- `data/specs.json`: which recipes need a specialization (Armorsmith, Gnomish Engineer, Tribal LW …), from Wowhead
  Forever, by hand; `client-extras.mjs` writes it into `recipes.json` (`recipe.spec`, `specs`).
- `data/houses.json`: faction -> auction house id per region / ruleset.
- **First Aid** (`FIRST_AID` + `applyFirstAid()` in `scripts/client-extras.mjs`): Forever's First Aid manuals require skill line
  2942 (child of 129), which the build missed until `build-recipes.mjs` keyed patterns by the parent line. The Blizzard-API build
  also left out Forever's First Aid potions, poultices and tourniquets: `applyFirstAid` makes them from the client
  (SpellName, SpellEffect, SpellReagents, SpellCastingRequirements) and sets each source by hand from Wowhead Forever item pages
  (drop / vendor / quest, read 2026-12-07); `trainer` ones get learn skill and fee from `trainer.json`. Refresh after a patch.
- `data/vendor-limits.json`: limited-stock vendor patterns (`node scripts/build-vendor-limits.mjs`, Classic data), then `node scripts/client-extras.mjs` writes `items[id].lim`.

## After a game patch

1. Find the new build on wago.tools and read Blizzard's hotfix notes.
2. `node scripts/update-client.mjs <build>`, and add hotfixes the client tables lack to `HOTFIXES`.
3. Review the `recipes.json` diff and run `check-guides.mjs`.
4. Check crates (Stock Crate spells 1247426–1247457, quantities in SpellEffect) and writ items (264011–264160).
5. Update the build numbers in the pages' explanations and in `docs/STATUS.md`.
