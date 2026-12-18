---
paths:
  - "money.js"
  - "money.html"
  - "money.css"
---

# Money making (money.html / money.js / money.css)

- **Reputation patterns** (`recipe.src.rep`, see leveling.md) are hidden unless "every pattern" is chosen. That choice means owned: `patternCost()` gives cost 0 and `owned`, and the details (`ownedPat()`) say what getting the pattern would take.

Ranks every craft the user can make (ticked professions at their skill; none ticked = all at 300) by
sustainable profit per day. The constants at the top of `money.js` are the rules, and the page repeats
them under "How this is calculated", so change both together. `money.css` holds page-only rules on top
of the `style.css` tokens. `acquire()` and `salesStats()` at the end of `common.js` are its cost and
demand models (`leveling.js` still has its own copies and could switch to them).
- **Sell price:** min(cheapest listing, average sold) on the faction AH, projected `SELL_DAYS` (1) ahead
  when falling (flag `price falling` at −5%/day; `supply rising` at +50% listed in 24 h), × 0.95, minus a lost deposit of
  15% of vendor sell price (×2 when oversupplied); the vendor price if higher. Blackwater only for buying.
- **Faction patterns:** `recipe.src.faction` (vendor and quest sources, "Both" / "Alliance" / "Horde"). On both
  pages `otherFaction(r)` patterns are usable only when listed on the AH (vendor / quest price ignored).
- **Reagent cost:** walks the order book for a whole day's crafts; crafts intermediates when cheaper;
  "I gather my own" values reagents at what selling them would get: AH net up to `sellModel` demand, vendor
  for the rest (`ctx.own(id, qty)`), or 0. Crafts/day are capped by AH reagent supply.
- **Craft time:** `secs` = `recipe.t` + `t` of every part crafted for it (`craftSecs`), charged at `state.hourValue` (`lv:hourValue`, shared
  with leveling and writs, default 10g). `profit` / `daily` are after time, `gain` / `perHour` before it. `acquire()` weighs the time too
  (`ctx.timeCost`) when choosing buy or craft. `CRAFT_HOURS` (8) caps crafts per day, flag `slow craft`.
- **Demand:** sales/day × share; share shrinks above 2 days of supply, flagged oversupplied above 3.
  Before 6 h of history: a quarter of listed units per day, marked `guess`.
- **Flags:** `risk` (few sales, one listing, price spike >1.5×) hides the row unless "Show unreliable
  markets"; `warn` / `info` only label it. Enchantments, never-traded items (no binding data, maybe BoP)
  and cooldown crafts are not ranked. Data reloads every 10 minutes while the tab is open.
- **Item lookup** (`renderLookup()`): any item in prices/sales (datalist of names): what you'd get on your AH
  (`sellModel`), and per house cheapest / market price / listed (now, 24 h, 3 d from `trends.json`), units off the
  AH per day, average price taken, days of supply; plus "Made by" / "Used in" recipes. Saved as `mm:lookup`.
- **Station tags:** `rowStations(e)` = `recipe.needs` plus the stations of intermediates in `e.deep.parts` plans; one ⚠ chip
  after the name for all of them ("⚠ Anvil + Forge", `stationChip`, red if one is in `RARE_STATIONS` from `common.js`) and a
  "⚠ Crafting station" line per station in the details, naming the part made there.
- **Quest tags:** `gateTag()` adds the red `.tag.gate` (shared with leveling) to crafts with `recipe.spec` ("⚠ ARMORSMITH ONLY")
  or a quest-reward pattern with no AH listing ("⚠ QUEST"); the details repeat it. Tag only, no filter (user choice 2026-12-04).
- **Wording:** sales.json counts listings gone early (bought *or cancelled*; expiry is excluded by the 2 h rule),
  so the UI says "off the AH per day", never "sold per day".
