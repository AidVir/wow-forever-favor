---
paths:
  - "fishing.js"
  - "data/fishing.json"
  - "scripts/build-fishing.mjs"
  - "leveling.js"
  - "money.js"
---

# Fishing (fishing.js, data/fishing.json)

- **Data** (`scripts/build-fishing.mjs`): Classic 1.12 server tables from cmangos/classic-db:
  - `skill_fishing_base_level` gives each zone's base skill. Base + 95 = no get-aways; this matches WoW Forever's
    table (25 / 75 / 150 / 225 / 300 / 425).
  - `fishing_loot_template` / `reference_loot_template` give the catch per zone and subzone, in expected
    units per successful cast. An area whose own rows only hold a quest fish uses the shared table its row
    comment lists.
  - `ZONES` in the script holds level ranges and faction home zones (starting zones, the 10–20 zones and
    capitals). Instances are left out.
  - Zone names come from the Forever client's AreaTable, item names and vendor prices from wow-classic-items.
  - `POLES` in the script (`poles` in fishing.json): `{id, bonus, lvl?, skill?}`, level / Fishing skill to equip from
    ItemSparse. Forever-only Ravaged Fishing Pole (285094, +15, level 20, Fishing 50, drops from Lord Angler,
    Dustwallow Marsh) is added by hand. The `#pole` selects on index.html and money.html list poles by bonus with
    `data-lvl`; `fitPole()` (fishing.js) disables poles above the character level and falls back to the best
    equipable one. The Fishing skill needed to equip a pole isn't checked.
- **Rules:**
  - Catch chance is (skill + pole + lure − base + 5)%, and needs skill + pole + lure >= base (cmangos).
  - Catches per skill-up come from Warcraft Tavern's Classic table: 1 below 100, then +1 per 25 skill, 10 at
    290–300; about 1,280 catches for 1–300.
  - The zone doesn't change the skill-up rate.
  - Seasonal Winter Squid (Oct–Mar) / Summer Bass (Apr–Sep).
- **Ranks:**
  - Journeyman: skill 50 and level 10, from a trainer, 5s.
  - Expert: book 16083 from Old Man Heming, skill 125 and level 20.
  - Artisan: quest 6607 from Nat Pagle, skill 225 and level 35.
- **Leveling** ("Fishing" / "Fishing + Cooking" in the profession list):
  - `fishRoute()` picks a spot and lure per point by hours × "my time is worth" + lures − catch value.
    It stays at a spot unless another is 15% better.
  - Catches are sold through the same `saleModel` and become inventory lots.
  - In "Fishing + Cooking", `plan()` for Cooking uses those fish first. The fishing route values fish that the
    first cooking pass needed at 90% of their buy price.
  - "Cook them first" (`cookCatch`, on by default) means a recipe made entirely from caught fish beats any
    bought recipe while it gives skill-ups, and caught fish count at vendor price in scoring. Totals still
    subtract the raw sale credit they give up.
  - Pass 1 returns `fishWant`: fish recipes that could replace bought cooking steps, with those steps' reagent
    cost per craft. Pass 2's `fishRoute(…, cookWant)` adds that value to those fish until enough are caught,
    so the route fishes catfish, trout and so on when cooking needs them.
- **Money making:**
  - Tick Fishing to rank spots by gold per day for your hours (`fishCompute()`).
  - Each fish goes to its best outlet: raw on the AH up to demand, cooked and sold on the AH up to the
    dish's demand, cooked and vendored, or vendored raw.
  - The best lure per spot is picked.
  - "The catch" (`fishUse`) can be `best` (best outlet per fish), `cook` (cook every fish there is a recipe for
    first, even at a loss vs raw) or `raw`. Each spot's details compare all three.
  - Spots with the same base skill, fish table and seasonal share are one row ("or N more", "Same catch: …").
    The leveling route lists them too. `openSpots()` sorts by level, so the lowest-level spot is named.
  - "I gather my own → Fish" values your own fish for cooking crafts.
- **Cooking recipe vendors:** Classic item data lacks vendors for many cooking recipes.
  `VENDOR_RECIPES` in `scripts/client-extras.mjs` adds the ones the Forever guides name, with faction "Both".
- **Not modelled:** schools (pools), Forever's fishing camp objects (Fishing Rack, Fishing Hut), new baits and
  travel time.
