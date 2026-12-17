---
paths:
  - "writ*.js"
  - "writs.html"
  - "data/writ*"
  - "scripts/build-writ-turnins.mjs"
---

# Writs page and route

`writs.js` draws the ranked table; `writ-route.js` is the "Writ route" panel. Constants at the top of
`writ-route.js` are the rules, and "How the route works" on `writs.html` repeats them: change both together.

**Data:** `data/writ-turnins.json`, built by `scripts/build-writ-turnins.mjs` (no credentials; its cache in
`.cache/writ-turnins` is never refreshed, so delete a page there to pick up a new turn-in).
- `npcs[]` `{n, zone, x, y, p: [continent, world x, world y]}`; `writs[itemId] = [npc index, source]`.
- Sources: `fc` = foreverchanges.pro quest pages (102), `ch` = Craftman's Helper addon (39 used, the `GAPS` list, GPL-3.0
  repo, shown as "1 source"). 9 Artisan writs have no known turn-in: never guess one, they are left out of routes.
- `taxi`, `flights`, `ships` come from the client's taxi tables; `BORDERS`, `LEVEL`, `SHIPS`, `DOCK_ZONE` are hand lists.

**Travel (`network()`):** Dijkstra over NPCs, flight masters and docks. Walking only inside a zone or across a listed
border; ×1.3 / ×1.5 detour; 7 yd/s, ×1.6 from level 40; flights 32 yd/s + 30 s; ships half a cycle of waiting + the
ride. All flight paths are assumed known. Portals and the Deeprun Tram are not used.

**Hearthstone (`tour()`):** "Hearthstone set to" (`wr:hearth`, per faction, any town with a flight master but Feathermoon; the inn is taken
to be at the flight master). `tour()` uses it once per route, on the leg where `HEARTH` (10 s) + travel from there saves most,
and only if that is ≥ `HEARTH_MIN` (3 min; else it is kept for home; 1 h cooldown). `planRoute()` and `describe()` both time orders with `tour()`; `describe()` adds a `hearth` leg and `hearthAt`.

**Choice (`planRoute()`):** lowest item cost + writ cost + time × "An hour is worth", reaching the reputation goal.
Greedy bundles per zone from several starts, then trim, reorder, and drop-and-refill per zone. A heuristic, not a
proven optimum. `priceSet()` prices the chosen writs on one shrinking order book. The route ends at the last NPC.

**Saved:** `wr:goal`, `wr:start`, `wr:hearth`, `wr:skip`, `wr:done:<faction>` (ids done for good: writs are one-time since
December 8, 2026), `wr:run:<faction>` (the route frozen by the first tick, until "Plan another"), and `lv:level` / `lv:hourValue`
shared with leveling. Writs above `WRIT_LEVEL` are never planned.

**Shopping list export:** "Copy for Auctionator" (`aucList()` in `common.js`, the format leveling uses; AH items only,
bought writs included, list `WFF Writs <start>`) and "Copy as text" (AH, vendor and craft lines), from the open writs
only. Buttons use `data-copy` in the `#route` click handler; a hidden `textarea[data-copy-box]` shows the text when the
clipboard is refused.

**Merchant's Favor tab (`receipt()` / `favorPane()` in `writs.js`):** `RECEIPT` in `data/writs.js` (beta values, one guide).
Cost = `RECEIPT.favor` × the cheapest gold per Favor (`evalCrate` from `favor-cost.js`, shared with `app.js`; crate level from
`lv:level`, Performance Bonus from the "More options" select (`bonus`, shared with the Favor page), ticked professions + Mining) + the cheapest empty crate of any kind.
Tabs are `[data-tab]` buttons with `#pane-<tab>`, saved as `wr:tab`.
