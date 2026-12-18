---
paths:
  - "leveling.js"
  - "index.html"
  - "scripts/check-guides.mjs"
  - "scripts/learn-levels.mjs"
  - "docs/guide-*.json"
---

# Leveling planner (leveling.js)

- **Per-point greedy route.** For each skill point it picks the recipe with the lowest expected cost.
- **Reagent cost** is the cheapest of three options:
  - vendor,
  - AH (listings are consumed from the order book as they are bought),
  - crafting the intermediate yourself, up to 2 levels deep. `acquire()` returns `cost` (gold) and `cmp` (gold +
    "Time per craft" × intermediate crafts, via `ctx.time`); buy vs craft is decided on `cmp`, and route scoring
    uses `cmp`, so a bolt that saves a few copper over buying it isn't crafted. Step totals stay gold only.
    `ctx.time` is `craftTime` = max(`INTERMEDIATE_MIN` 1s, Time per craft) in every mode, "Least gold" included (its step
    scoring has no time, but buying a bolt vs making it from cloth still does). The shopping list says "to make X" (`forTag()`,
    `e.for` from `applyPlan`) on raw materials the route turns into an intermediate, e.g. Silk Cloth for a Bolt of Silk step.
- **One-time costs:** a pattern (AH / vendor price) or a trainer recipe fee (`recipe.train`) is paid once,
  on the step that first uses it ("incl. pattern / training"), and spread in scoring over the points the
  recipe got in the first pass (`usage`; 5 before that). Rank fees (`recipes.json` `ranks[prof]`, e.g.
  Journeyman 5s, Expert 50s, Artisan 5g; Cooking / First Aid higher ranks are books, no fee) are paid
  when the route reaches 75 / 150 / 225 and shown on the training rows. A time cost per craft is added (default 5s).
- **Route modes** ("Route" select `#mode`, `state.mode`, saved as `lv:mode`, link key `m`; `plan(…, {mode, merge, sell})`;
  constants near the top of `leveling.js`):
  - `profit` ("Most profit"): the cheapest `per` at every point, switching freely, slow recipes allowed.
  - `afk` ("Fewer, longer steps", default, for crafting big batches AFK):
    - slow recipes (> `MAX_CRAFTS_PER_POINT` 3 crafts per point) are skipped while a fast one costs at most
      `AFK_SLOW` (2×) as much;
    - candidates are scored by `avg` = cost per point over the run they can still cover (`reach()`: until
      slow, at most `AFK_HORIZON` 40 points), buying the run's reagents from the order book at once (run
      shortened when the AH runs out) and counting AH credit `AFK_RISK` (10%) lower, plus a switch penalty
      `AFK_SWITCH` (10) × `scale` (cheapest gross cost per point there, at least `stickMin(skill)`) ÷ run length;
    - the current recipe stays until it gets slow, unless another saves > `AFK_STICK` (45%) × `scale` per
      point, lasts `AFK_MIN_RUN` (15) points (or as long as the current one) and saves more than the penalty;
    - steps under `AFK_MERGE` (5) points: pass 1 returns `merge` (skill point → neighbour recipe id) when the
      step before/after can cover them for less than the penalty; pass 2 crafts that recipe there.
  - Measured 1–300 on EU PvP data (AH mode, steps incl. rank splits): afk 9–16 steps vs profit 11–32; afk
    costs 5–12% more in "ignore sales" mode. `render()` also plans `profit` (2 more passes, skipped when the
    shown passes took over 300 ms) and shows the difference under "Steps" in the summary.
  - `quick` ("Fast AH sales (sell within a day)"): the `afk` machinery (`afk` is true for it), but planned for getting
    gold back within a day. Constants `QUICK_*` next to `CROWD_DAYS`; `saleModel(book, quick)`:
    - always sells on the AH (`sellMode()`; `plan` returns `sell`); "Plan the route for" and "Time to sell" are
      disabled and show AH / 1 day (`#quickHint` explains), the saved `lv:sell` / `lv:wait` stay untouched;
    - AH credit only for what sells within `QUICK_DAYS` (1): `rate(id)` = units off the AH per day × `QUICK_SHARE` (0.5),
      × `QUICK_CROWD` (1) ÷ days of supply above 1 day, 0 above `QUICK_MAX_SUPPLY` (4) days or under `QUICK_MIN_SALES`
      (2) a day; before `MIN_HOURS`, `QUICK_ABSORB` (10%) of what's listed. Price `QUICK_UNDERCUT` (3%) under
      min(cheapest, avg sold), projected ¾ day, × 0.95. The rest is vendored;
    - scoring only: an AH sale loses `QUICK_SLOW` (40%) per day it takes to sell (`value().days`, after what the route
      already sells of it), so among similar costs the faster-selling craft wins; `AFK_RISK` still applies;
    - each step row says how soon its output sells (`sellSpeed()`: "sells on the AH in ~6 h" / "N of M … vendor
      the rest" / "vendor it"), the sell list shows hours; the summary splits AH-within-a-day income
      (`p.ahIncome`) and vendor (`p.vendorRest`), and after drawing (`setTimeout`, `CMP_TOKEN`) plans `profit` and
      `afk` on the AH over "Time to sell" for the "Waiting N days to sell" cell (`#vsOther`).
    - Measured 1–300 (EU PvP, Horde, AH): median step sells in 0–6 h (afk 1–24 h, profit 0–39 h), spends
      less up front (Tailoring 473g vs afk 812g, Leatherworking 530g vs 1,257g) and nets less (Tailoring −154g vs
      −51g, Blacksmithing −171g vs +16g; Alchemy / Cooking about equal), 9–15 steps.
  - `budget` ("Least gold (cheapest materials)"): the `afk` machinery (`afk` is true for it), but `credit()` counts only
    `BUDGET_CREDIT` (0.7) of the sale credit (the `futureLeft` intermediate value stays full: it saves buying), so material
    cost leads and resale breaks ties. Uses the chosen selling mode. The summary's "Gold to start" cell then also shows
    what `afk` would need and how much more it nets (`compare("afk")`, skipped when slow).
    Gold only: `timeCost` is 0 (the "Time per craft" input stays editable and keeps its value for the other routes), the switch penalty is `BUDGET_SWITCH` (3) ×
    scale and a new recipe needs `BUDGET_MIN_RUN` (5) points, so short cheap runs (Bolt of Linen / Silk / Mageweave,
    whose bolts later steps use) are taken. Before this (time 5s, switch 10, min run 15) budget never made bolts.
    Measured 1–300 Tailoring (EU PvP, Horde, AH, 2026-12-04): budget 406g materials / −101g AH net, 17 steps; afk
    617g / −96g, 11 steps.
    - Measured 1–225 (EU PvP, Horde, AH, 2026-12-03), budget vs afk materials / AH net: Tailoring 100g / +10g vs 146g / +28g,
      Blacksmithing 107g / +7g vs 203g / +46g, Leatherworking 61g / −4g vs 83g / +5g, Alchemy about equal. Weight 0.3
      spent ~25% less again but lost 20–50g; 0.7 was the balance.
- **Gold to start** (`plan().peak`, every mode but Fishing): the most gold out at once, paying each step's cost (and rank
  fees at their cap) and getting its sales in the selling mode back before the next step. Optimistic for slow AH sales.
- **Training ranks:** `RANKS` (75/150/225 caps, skill 50/125/200, level 10/20/35; Cooking / First Aid Expert no level, see below). Steps break at each
  cap, a "Train X" row is shown with `TRAINERS` (Forever Expert/Artisan trainers per faction), and
  "Character level" ends the route at the last rank that level can train. The shopping list says how
  much is needed before 225 (Artisan needs level 35).
  - `TRAINERS` lists every place Wowhead Forever's "taught by" shows for the rank spell (Expert 3464/3538/7413/4038/3811/
    3910, Artisan 11611/9785/13920/12656/10662/12180), read 2026-12-07: an NPC is listed for a faction when Wowhead's react
    is friendly for it, or neutral for both (Buzzek, Jarael). Forever adds Dalaran, Felwood (Shurome; Meilosh needs
    Timbermaw rep), Mount Hyjal (Kaylaena, Engineering Artisan too) and Shen'dralas. Re-check after a patch.
  - Cooking / First Aid Expert are vendor books (`RANK_BOOKS`: 16072, 16084): 1g (client BuyPrice), counted like a rank
    fee and shown as "costs 1g", and no character level (client RequiredLevel 0), so `rankLevel()` gives 0 and
    `levelCap()` doesn't gate them. Artisan for both is a quest (Clamlette Surprise 6610, Triage 6622 Horde / 6624
    Alliance, level 35). Book seller and Triage NPC names are Classic's; Wowhead Forever confirms only their zones.
- **Rank books in the shopping list:** `routeBooks(p)` (rank fees with a `book`) → `bookRows()` at the top of the list (vendor, seller per faction from `RANK_BOOKS`) and a line in the text export (not the Auctionator string). Artisan quests (Clamlette Surprise items, Triage) are not costed; the row says so.
- **Limited-stock vendor patterns:** `recipes.json` `items[id].lim = [count, restock seconds]` from `data/vendor-limits.json` (`scripts/build-vendor-limits.mjs`, Classic cmangos `npc_vendor` / `npc_vendor_template`, limited only when every vendor has a limit; applied by `applyVendorLimits()` in `client-extras.mjs`). `stockNote()` (common.js) words it; leveling shows a red "limited stock" tag on steps that buy the pattern from a vendor, a red line in the shopping list and the text export; money.js adds it to the pattern line of any vendor-sold pattern (`r.src.k === "vendor"`).
- **Tools:** `recipe.tools` = required tool categories (from the client's `SpellTotems`); top-level
  `recipes.json` `tools.categories[c] = {n, ok:[itemIds that satisfy it]}`, `tools.items[id] = {cat, bop, vendor, lvl?, skill?, sk?}`
  (`lvl` = required character level, `sk` + `skill` = required profession and rank, from the client's ItemSparse /
  SkillLine, e.g. Mithril Blacksmith Hammer: level 34, Blacksmithing 195).
  The route gets each tool once, the first time a step needs it (`toolsNeeded` / `toolGet`): vendor
  (`VENDOR_TOOLS` in `scripts/client-extras.mjs`), AH (not for BoP rods) or crafted with this profession
  (`acquire` only crafts recipes learnable at that step's skill). `toolUsable()` skips tools above the
  "Character level" or needing another profession / more skill than the step has.
  Its cost is amortised like a pattern; the step shows "first: buy/craft X".
- **Stations:** "Crafting stations I can use" (`stationsFor()`) lists only stations (`recipe.needs`) of recipes the
  route could use: this profession's recipes allowed by "Recipes I can use" that give skill-ups inside the range,
  plus the recipes (this profession up to the end skill, Mining with "I can smelt bars") making their reagents or
  tools, two levels deep. No stations: the control is hidden. `stationsOff` stays saved, but only blocks recipes
  while that station is listed (`SHOWN_STATIONS`).
- **Station warnings:** `stepStations(st)` = the step's `recipe.needs` plus `st.subNeeds` (stations of intermediates crafted
  for it, `Map station → part names`, collected in `applyPlan` from `craft` plan entries). A step gets a ⚠ tag (`stationTag`,
  `.tag.station`, red `.tag.gate` for `RARE_STATIONS`) only where a station starts (not on the step before: less clutter),
  every step's details have a "Crafting station" fact ("Forge (to make Thorium Bar)"), and `.station-note` (appended to
  `#stuck`) lists each station with its exact skill ranges (touching steps merged) and where to find it. `RARE_STATIONS`, `stationNote()` and `stationWhere()` live in
  `common.js`; `STATION_WHERE` names a place only for Anvil, Forge, Cooking Fire, Black Anvil, Black Forge (Forever's new
  stations have no known location; never guess one).
- **Inventory:** step outputs go into lots (`lots`, `takeInv`); later steps use them before buying
  (`acquire` takes `ctx.inv`, valued at the sale credit you give up). Using an item undoes its sale
  credit, so totals stay cash-correct. Steps show "keep N for later" / "uses N from earlier steps".
- **Two passes:** `render()` calls `plan(plan().demand)`. The second pass credits crafting a reagent
  the first pass needed at 90% of what buying it costs (`replaceUnit`, up to the remaining demand), so
  intermediates get made early for skill points, as guides do with bolts / grinding stones / powder.
- **Alternatives:** every usable recipe at a skill point is a candidate (`cands`); the step keeps the
  runner-up at its first point (a fast one in `afk` mode) and adds up
  `(alt.run − best.run)` over the points where it still works (`run` = per-point cost without the
  one-time pattern/tool cost, shown separately). `altFact()` renders it; "Use it instead" excludes
  the step's recipe (same as ✕).
- **Pattern sources:** `recipe.src` = `{k:"vendor", npc, cost, faction}` | `{k:"quest", quest}` |
  `{k:"drop", from}` | `{k:"new"}` (Forever-only, not in Classic data), from wow-classic-items.
  "Recipes I can use" (listed first = default): `buyable` (AH / vendor; a quest-reward pattern only when listed on
  the AH), `quest` (`buyable` + quest patterns free, `questOk()`), `vendor` (vendor patterns only), `trainer`,
  `all` (every pattern owned: `patternCost()` gives cost 0, `how: "all"`, no shopping-list row or ⚠ quest / reputation tag; the other faction's
  patterns still only when your AH lists them; an old saved `all` is moved to `buyable` once via
  `lv:patternsV2` / `mm:patternsV2`). The user asked (2026-12-04) that quest patterns stay out of the default.
- **Reputation patterns:** `recipe.src.rep` = `[faction, standing]` (71 patterns, client ItemSparse `MinFactionID` / `MinReputation`, `applyReputation()` in
  `client-extras.mjs`; `items[id].rep` on tradeable pattern items). `repOk()`: used only with "quest and reputation patterns" (`quest`) or `all`, like quest
  patterns, or when the pattern is listed under "Materials I already have" (`patternCost()` also checks `src.item`). Steps get a red "⚠ CENARION CIRCLE
  FRIENDLY" tag (`gateText()`), the shopping list and text export say what is needed (`repText()` in `common.js`).
- **Specializations:** `recipe.spec` = specialization spell id (Armorsmith 9788, Weaponsmith 9787, Master Axe/Hammer/
  Swordsmith 17041/17040/17039 with `parent` 9787, Dragonscale/Elemental/Tribal LW 10656/10658/10660, Gnomish/Goblin
  Engineer 20219/20222), names in `recipes.json` `specs`; from the hand file `data/specs.json` (Wowhead Forever listview
  field `specialization`), applied by `applySpecs()` in `client-extras.mjs`. "Specialization" select `#spec` (shown only
  for those professions), `state.spec` = {prof: id} saved as `lv:spec`, link key `sp`. `allowed()` drops spec recipes
  unless `specOk()` (default none). Steps with a spec recipe or a free quest pattern get a red `.tag.gate` (`gateText()`:
  "⚠ ARMORSMITH ONLY" / "⚠ QUEST"). Money making only tags them (`gateTag()` in money.js). `scripts/client-extras.mjs` writes `tools`
  and `src` without Blizzard credentials (`node scripts/client-extras.mjs`); `build-recipes.mjs` runs it too.
- **Special trainers:** `recipe.teach` = `{horde, alliance: {npc, at, quest}}` for recipes ordinary trainers don't teach (the
  Discolored potions). They stay in the default route with a red "⚠ SPECIAL TRAINER" tag; `learnText()` says who, where and which quest.
- **Learn skill:** trainer recipes use Classic's learn skill shifted by how far Forever moved the
  yellow threshold (`scripts/learn-levels.mjs`, also used by `build-recipes.mjs`). Run
  `node scripts/learn-levels.mjs` to re-apply it to `recipes.json` without Blizzard credentials.
- **Resale of crafted items:** `saleModel()`.
  - **With 6+ hours of sales history:** sell up to `perDay × waitDays × 50%` on the AH. The price is
    the lower of the cheapest listing and the average sold price, projected to mid selling time
    (`wait/2 + 0.5` days) when falling, times 0.95 (the AH cut). Above `CROWD_DAYS` (2) days of supply
    listed, your 50% share shrinks in proportion. The sell list shows trends and crowded markets; the
    page checks for new prices every 10 minutes and offers "Re-plan with them" (it never re-plans by itself).
  - **Sell table** ("Selling what you craft"): Made, Off the AH per day, Put on AH, "List each at" = `sales.listAt(id)`
    (lower of `marketNow()` — average of the cheapest 10% of listed units, 5–200, like the bot's trend price, so one lowball
    listing doesn't set it — and the average sold; `QUICK_UNDERCUT` under it in "Fast AH sales"), a "one-off listings from X"
    note when the cheapest listing is under 80% of that, "You get each (−5% cut)" = `ahUnit(id)` (projected × 0.95),
    Vendor = units to vendor, Value. In "Vendoring crafts" / "Ignoring sales" the table puts 0 on the AH (`#salesnote` says so), except items with no vendor
    price, which can only go on the AH. "You get each" is muted with "AH would pay" when none go on the AH.
  - **AH only when worth it:** `ahWorth()`: the AH price after the cut must beat the vendor price by `AH_MIN_GAIN` (10%)
    and `AH_MIN_COPPER` (20c) a unit, else the unit is vendored (route scoring uses the same rule).
  - **Before that:** fall back to up to 25% of the currently listed units, at the cheapest listing.
  - **The rest** is vendored. Vendor credit is capped at 75% of cost in route scoring.
- **Disenchanting:** `items[id].de` = key into `recipes.json` `disenchant[key]` = `[[material, chance %, min, max], …]`, `items[id].bop` = binds on
  pickup. "Disenchant crafts" select `#de` (`state.de`, `lv:de`, link key `de`): `alt` (default, tradeable crafts only), `self` (bind-on-pickup too;
  always so for Enchanting, `deMode()`), `off`. Shown only when the plan sells on the AH and the profession makes something to disenchant.
  - `saleModel().value()` sends each unit where it pays most: disenchanted (average materials at `ahUnit()`, each up to `cap()` shared by the
    whole route in `mats`), AH, or vendor. Disenchanting must beat both others by the `ahWorth()` margin. `v.ah` includes `deGold`;
    `unsell()` undoes it. Vendoring and "ignore sales" plans never count it.
  - `bestPlan()` in `render()`: when the route disenchants something, it also plans with `deScore: false` (recipes picked as if nothing could be
    disenchanted, crafts still are) and `de: false` (nothing disenchanted), and keeps the plan that gets furthest, then nets most: per-point scoring
    alone could end up a few gold worse. `deGain` = net over the `de: false` plan (the summary's "disenchanting adds X"); under `DE_MIN_GAIN` (50s)
    the route goes without.
  - Shown as "Disenchant N" on the step, `deFact()` in its details, a Disenchant column and material rows (`p.matList`) in the sell table.
  - Not counted: the time to disenchant, the Arcane Salvager camp bonus, and using the materials in an Enchanting route (they count as sold).
- **Scoring of profitable crafts:** a craft that makes money is scored by its profit per craft, not
  divided by its skill-up chance. Otherwise low-chance crafts win.
- **Working Overtime** (Legacy perk, "Character & recipes" under More options): checkbox `#otOn` (`lv:otOn`) and
  points select `#otPts` 1–5 (`lv:otPts`, default 5, disabled while off), link key `ot` (0 = off). `chance()` adds
  `OT_PER_POINT` (0.04) × points to yellow / green chances, capped at 1 (orange stays 1, grey 0). Values from beta guides
  (rankedboost, IGGM, Overgear: 4% per point; Warcraft Tavern says 10%); add vs multiply is unverified. Hidden for
  Fishing (catches per point are fixed; the Cooking half of Fishing + Cooking does use it).
- **Materials I already have** (`lv:owned`, a textarea under More options): `parseOwned()` reads
  `20x Linen Cloth` / `Linen Cloth x20` / `Linen Cloth 20` / `20 Linen Cloth` lines (case-insensitive item
  names from `recipes.json`; a duplicate name prefers the id recipes use). `seedOwned()` puts them first in
  `lots` (`owned: true`, no sale credit, so `takeInv` skips `unsell` and totals count them as no gold). For
  scoring they are not free: `plan()` sets `l.worth` = what selling them would pay (`sales.value`, AH up to
  demand in AH mode, else vendor), so the route doesn't pick a worse recipe just to use them up. Profit isn't
  inflated by them either: `takeInv` adds what the used units would sell for to `ownedAh` / `ownedVend` (and the
  step's `st.ownAh` / `st.ownVend`), and the summary, step profit and mode comparisons (`netOf`) subtract it
  ("minus Xg your materials would sell for"). "Materials cost" and "Gold to start" stay gold only. Steps show "uses N from
  your bags", `renderOwned()` adds "have N" to the shopping list and lists unmatched lines under the box.
- **Share link:** `planHash()` puts the settings in the URL hash (`#p=Tailoring&from=1&to=300&sell=ah&pat=…&f=…
  &lvl=…&t=…&wait=…&m=afk|profit|quick&mine=…&bw=…`, fishing `ff ft pole cast hv cook` in fishing modes, `ex` excluded
  recipe ids, `own=id x qty` joined by `.` when under 600 chars). `applyHash()` on load overrides and saves
  the settings (a link without `own` keeps the reader's own list; without `ex`, nothing is excluded);
  `syncHash()` in `render()` keeps the address current with `history.replaceState` once a plan hash exists or
  after the first change. Crafting stations aren't in the link. "Copy link to this plan" copies it.
- **Sign convention in the UI:** profit is `+` (green, `.pos`) and loss is `−` (red, `.neg`), via
  `pl()`. Plain costs stay unsigned.
- **Steps table:** each reagent shows the average price per unit the plan pays for it on that step (`st.paid`, from
  `applyPlan`; only what the step buys directly, not inventory or intermediates' raw materials; `.meta .each`).
- **Owned patterns:** a pattern item in "Materials I already have" makes `patternCost()` return `{cost: 0, how: "owned"}`
  (step: "pattern: in your bags", shopping list "have 1, nothing to buy").
- **Shopping list:** pattern rows first (`p.patterns`, AH or vendor NPC, skill needed), then items with From AH, Pay up
  to (`e.top`, the dearest unit the plan buys from the order book, + average), From vendor, Cost (`e.ahGold + e.vendGold`)
  and Supply ("you buy N% of it" in red at `THIN_SUPPLY` 50%+ of what's listed). With the Blackwater option, "N from
  Blackwater" (`e.neutral`, from listings `makeBook` tags with a third element 1). Vendor items link to Wowhead
  `#sold-by` ("who sells it"; we have no vendor NPC data). "to make X" shows for intermediates crafted inside a purchase
  and for step outputs later steps use (`KEPT`).
- **Thin markets:** an item put on the AH with `THIN_MARKET` (10) or fewer listed gets "only N listed: the price may not
  hold" in the sell table; when such items make 20%+ of the AH sales the summary says so in red.
- **Shopping-list export:** `shopExport()` builds an Auctionator import string (via `aucList()` / `copyToClipboard()` in `common.js`, shared with the writs route) (`WFF <Profession> <from>-<to>^"Item";;;;;;;;;;;#;;qty^…`,
  AH patterns (qty 1) and AH items, exact names + quantity, except items with a random enchantment (`recipes.json` `items[id].rnd`, from the "<Random enchantment>" tooltip line in Classic item data, `applyRandom()` in `client-extras.mjs`): their AH name has a suffix ("Green Lens of the Owl"), so they get an unquoted contains search; the text export adds vendor patterns and "pay up to"; format from Auctionator's `ImportExport.lua` / `Search/Advanced.lua`) and
  a plain "20x Item" text (vendor items marked); "Copy for Auctionator" / "Copy as text" and a textarea in `details.export`.
