# Decisions

Why things are the way they are, so a new chat doesn't undo them. Newest first. Add a line when the user
decides something or a fix only makes sense with its reason.

| Date | Decision | Why |
|---|---|---|
| 2026-12-18 | "Every pattern (I already own them)" counts patterns as free | User: the label says you own them, so don't charge for them |
| 2026-12-18 | Patterns that need reputation stay out of the default route and Money making list | User: was told to craft Cenarion Herb Bag, whose pattern needs Cenarion Circle reputation |
| 2026-12-18 | Leveling counts disenchant value by default, assuming an alt or friend has Enchanting; bind-on-pickup crafts only count with "this character has Enchanting" | User: include disenchanting in the route when it pays; only the crafter can disenchant a bound item |
| 2026-12-17 | Money making charges the client's real craft time, parts included, at "An hour is worth" (default 10g), max 8 h a day | User: EZ-Thro Grenade ranked high although it and its fuse are slow to make |
| 2026-12-17 | Learn skills follow Wowhead's current trainer data, re-read after every patch | User: Major Discolored Healing Potion needs 270, we said 250 from an old read |
| 2026-12-17 | Ticked writs stay done for good | Blizzard made writs one-time quests on December 8 |
| 2026-12-03 | AGENTS.md is the short shared file; details live in `.claude/rules/` with `paths` | The old CLAUDE.md (29 KB) loaded into every chat |
| 2026-12-03 | Blizzard hotfixes missing from the client tables go in `HOTFIXES` (`scripts/client-extras.mjs`) | They survive a rebuild of `recipes.json` |
| 2026-12-03 | Journeyman Textiles takes 40 Wool Cloth | The client contradicts itself (label 20, fill spell 40); unconfirmed in game |
| 2026-11-25 | Third route mode, "Fast AH sales" | User: sell fast even at lower profit or break-even |
| 2026-11-21 | "Fewer, longer steps" is the default route mode, "Most profit" is optional | User wants big AFK batches |
| 2026-11-21 | Crafting stations and tools are listed only when the route can use them | User: don't suggest things for another profession or level |
| 2026-11-15 | "Off the AH per day", never "sold per day" | The API shows vanished listings, not sales |
| 2026-11-14 | Fishing + Cooking cooks the caught fish first | User: the guide cooked unrelated food at a loss |
| 2026-11-10 | Patterns only the other faction can buy are hidden unless listed on your AH | Horde got Alliance-only suggestions |
| 2026-11-09 | Money making: minimum profit per craft defaults to 0 | User request |
| 2026-11-09 | "Recipes I can use" defaults to patterns you can buy | "All patterns" assumed rare drops were owned |
| 2026-11-08 | The price workflow loops and restarts itself | GitHub's cron was unreliable on this repo |
