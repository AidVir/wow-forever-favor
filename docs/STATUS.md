# Status

Update this at the end of every chat that changes something. Keep it short: history is in git, reasons are in
[DECISIONS.md](DECISIONS.md), and ideas with scores are in [IDEAS.md](IDEAS.md).

Last updated: 2026-12-18. Client data: build 1.60.1.71427 plus hotfixes up to December 16. Trainer data: Wowhead, read 2026-12-17.

## Done

- **Leveling:** 1–300 routes for 8 professions, Fishing, and Fishing + Cooking. Four route modes (incl. "Least gold"), a "Gold to start" figure, the Working Overtime Legacy perk, training
  ranks, tools, stations, pattern sources, owned materials (valued at their sale price, not free; profit subtracts them), buy-vs-craft counts time per craft, "Least gold" weighs gold only (crafts bolts for points; the time box stays editable), sell table shows list price (market price, not one lowball listing), vendor count, AH only when it pays 10%+ / 20c+ over vendor; shopping list shows pay-up-to price, cost, thin supply and the patterns to buy (owned patterns count), steps show the price per reagent, thin-market and Blackwater notes, share link, Auctionator / text export. Quest-reward patterns, patterns that need reputation (Cenarion Circle, Timbermaw …) and specialization recipes (Armorsmith, Gnomish Engineer, Tribal LW …) are out of the default; opt in under More options, and such steps get a red ⚠ QUEST / ⚠ ARMORSMITH ONLY tag. "Every pattern (I already own them)" counts patterns as free, here and on Money making. All 10 changes
  in [LEVELING-REVIEW.md](LEVELING-REVIEW.md) are done (no Merchant's Favor recipe sources).
- **Leveling, disenchanting:** crafted greens, blues and epics are also valued as what they disenchant into; steps say how many to disenchant, and the sell table lists the materials. "Disenchant crafts" under More options: an alt or friend (default), this character, or never. On 2026-12-18 prices it mattered little (adds up to about 5g on a 1–300 route, mostly Tailoring in "Fast AH sales"), because the AH pays more for most crafts.
- **Merchant's Favor:** 30 crates ranked by gold per Favor. Goal planner: pick a reward (Pack Kodo, Packmule Treat, Advertising License, certification, a recipe; Favor costs from guides, other requirements shown) or a custom amount, enter Favor you have, and it says how much Favor you still need, what it costs, and which crates to fill on a shrinking order book (says how far the AH gets when it runs out, and why), Salt / Weak Flux / Coal at vendor price, merged shopping list (AH with pay-up-to, vendor, crafts) that copies as an Auctionator import string or text.
- **Writs:** 150 writs ranked by gold per 100 reputation. Each writ is one-time per character since December 8, 2026 (175 / 225 / 300 reputation, Expert level 20, Artisan level 35): done writs are ticked for good ("mark done" in the table too). Writ route: cheapest writs grouped by turn-in place; its shopping list copies as an Auctionator import string or text. Optional "Hearthstone set to": the route may hearth once where it saves the most time. "Merchant's Favor" tab: Forged Delivery Receipt (15 Favor + an empty crate → 50 rep) per 100 rep, Favor valued at the cheapest crate fill now, next to the cheapest writ; also a hero row. Performance Bonus select under More options (shared with the Favor page).
- **Money making:** crafts and fishing spots by profit per day, with each recipe's real craft time (client cast time + the parts you make) valued at "An hour is worth", a Gold / hour column and an 8 h a day cap; what to do with the catch, item lookup.
- **Deploy:** `.nojekyll`; `scripts/stamp.mjs` puts content hashes on scripts, CSS and static JSON (live ~1 min after a push, Ctrl+F5).
- **Price bot:** hourly snapshots, listings off the AH, 7-day trends, for the EU PvP houses.

## Not verified in game

| What | Now in the data |
|---|---|
| Disenchant chances and amounts | Classic 1.12 server data; wow-professions.com's Forever guide lists the same; a player report of more essence per disenchant isn't confirmed. The Arcane Salvager camp bonus isn't counted |
| Wool Cloth in a Journeyman Textiles crate | 40 (the client label says 20) |
| Artisan crate Favor | 20 / 40, estimates |
| Forged Delivery Receipt | 15 Favor at Friendly, 50 rep + 1s, any empty crate, no daily limit known; one beta guide (Forever Mastery) |
| Writs done before December 8 | Not documented whether they count as completed under the one-time rule |
| Special trainers (Discolored potions) | Renferrel's quest chain from Wowhead comments; the Odd Child's quest from warcraft.wiki.gg |
| Recipes no Forever trainer teaches | 56 recipes (Elixir of Greater Defense, Gordok Ogre Suit …) were wrongly "trainer"; many have no known source now and are out of the default route |
| New reagent counts for Skywall Souffle, Pincer Bites, SAF-T Tabs, SAF-T Copper Bomb | 1 each; Blizzard gave no number |
| Auctionator import string in the Forever client | Format taken from Auctionator's source. Random-enchantment items (Green Lens, Wild Leather gear, Dark Iron Boots: `items[id].rnd`) use a contains search, since their AH name has a suffix; not tried in game |
| Writ turn-ins | 141 of 150 known (102 from foreverchanges.pro, 39 from one addon), none checked in game |
| Writ route times | Estimates; terrain, mobs and PvP ignored; the inn is taken to be at the flight master |
| Bay of Storms | Base skill 330, no get-aways from 425. The user lost fish at 300 + 133, which the model says can't happen |
| Ravaged Fishing Pole | +15 in the data; the user saw no boost |
| Cooking / First Aid Expert books | 1g, no character level (client ItemSparse), not tried in game |
| Meilosh (Tailoring Artisan, Felwood) | Wowhead says hostile by default; we say he needs Timbermaw reputation |
| Where Forever's new crafting stations stand | Loom, Spinning Wheel, Sewing Machine, Tanning Rack, Alchemy Lab, Fermenter, Iron Oven, Master Forge: the pages warn but name no place |
| Forever First Aid recipes | 15 new potions, poultices, tourniquets and Dense Runecloth Bandage from the client; manual sources (drops, Pexmit, quest) from Wowhead Forever 2026-12-07; drop rates are Wowhead's counts. Reagents new to the price bot get AH prices from its next scan |
| Limited-stock vendor patterns | 58 patterns (24 the planners buy from a vendor) from Classic 1.12 vendor data; Forever may differ |
| Working Overtime (Legacy) | +4% skill-up chance per point, 5 points, added to the chance (beta guides; add vs multiply unknown) |

## Known limits

- Thin markets: some leveling routes stop before 300 when the AH runs out of a reagent.
- AH resale is an estimate: cancelled listings count like bought ones, and the leveling page doesn't model
  deposits or undercutting (Fast AH sales assumes a 3% undercut).
- Trainer prices and Forever learn skills come from Wowhead (`data/trainer.json`); refresh by hand after a patch.
- Where to learn Expert / Artisan (`TRAINERS` in `leveling.js`) is from Wowhead Forever, read 2026-12-07; refresh by hand after a patch. Wowhead then put up a bot check, so the First Aid book sellers and Triage quest givers are Classic names (Wowhead Forever confirms their zones).
- Specialization recipes come from Wowhead (`data/specs.json`); refresh by hand after a patch. The money-making page tags them in red but doesn't filter them.
- Some vendor prices come from Classic data.
- Favor goal planner: the craft ticks assume max skill (no skill input), "I already have them" assumes as many empty crates of any type as the plan needs, and Engineering parts are priced from ore (the list says to smelt first).
- Leveling still uses one flat "time per craft" (silver), not the real craft times (`recipe.t`) Money making uses.
- `update-client.mjs` adds only trainer-taught recipes that are in `data/trainer.json`. Other new recipes need `build-recipes.mjs` with Battle.net credentials.

## Suggested next

Small, and useful without new infrastructure. Scores and details are in IDEAS.md.

1. Share links on the Favor, Writs and Money pages, and shopping-list export on Money (leveling, writs and Favor have it).
2. Legacy perks in the leveling planner: Bartering, Master Chef (Working Overtime is done; check the values in game).
3. Reward goal planner: Favor + reputation. It builds on the writ route.
4. Below-vendor-price finder: AH listings cheaper than what a vendor pays.
5. Move the bot's data off `main`, before adding price charts or other rulesets.
