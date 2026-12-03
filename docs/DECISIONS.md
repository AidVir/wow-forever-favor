# Decisions

Why things are the way they are, so a new chat doesn't undo them. Newest first. Add a line when the user
decides something or a fix only makes sense with its reason.

| Date | Decision | Why |
|---|---|---|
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
