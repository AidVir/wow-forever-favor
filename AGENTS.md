# WoW Forever market tools

Static website with calculators for **WoW Forever** (Blizzard's 2026 Classic-style server), priced from the
**EU PvP** auction houses. Live: https://aidvir.github.io/wow-forever-favor/ (GitHub Pages, served from
`main`). Repo: https://github.com/AidVir/wow-forever-favor

No framework, bundler or npm dependencies: plain HTML, ES modules and Node scripts.

| Page | Files | What it answers |
|---|---|---|
| Profession leveling (home page) | `index.html`, `leveling.js`, `fishing.js` | Cheapest 1–300 route, with vendor vs AH resale |
| Merchant's Favor | `favor.html`, `app.js` | Cheapest Waylaid Crate to fill (gold per Favor), goal planner |
| Craftsman's Writs | `writs.html`, `writs.js`, `writ-route.js` | 150 writs ranked by gold per 100 reputation, hand-in route |
| Money making | `money.html`, `money.js`, `money.css`, `fishing.js` | Crafts and fishing spots by profit per day after craft time, item lookup |

## Read before you change something

| You work on | Read |
|---|---|
| Anything | [docs/STATUS.md](docs/STATUS.md): what is done, unverified and open |
| Leveling planner | [.claude/rules/leveling.md](.claude/rules/leveling.md) |
| Fishing (both pages) | [.claude/rules/fishing.md](.claude/rules/fishing.md) |
| Money making | [.claude/rules/money.md](.claude/rules/money.md) |
| Writs page, route | [.claude/rules/writs.md](.claude/rules/writs.md) |
| Crates, writs, skill-up rules | [.claude/rules/game-rules.md](.claude/rules/game-rules.md) |
| Price bot, recipes, a game patch | [.claude/rules/data-pipeline.md](.claude/rules/data-pipeline.md) |
| HTML, CSS, tables | [.claude/rules/pages.md](.claude/rules/pages.md) |
| Why something is the way it is | [docs/DECISIONS.md](docs/DECISIONS.md) |
| What to build next | [docs/IDEAS.md](docs/IDEAS.md) |
| Splitting work over several chats | [docs/CHATS.md](docs/CHATS.md) |

## Files that are easy to get wrong

- **Never edit by hand** (the price bot writes them): `data/prices.json`, `data/sales.json`, `data/trends.json`.
- **Generated:** `data/recipes.json` (`build-recipes.mjs`, `update-client.mjs`, `client-extras.mjs`) and
  `data/fishing.json` (`build-fishing.mjs`), `data/writ-turnins.json` (`build-writ-turnins.mjs`). Change the script, then run it.
- **By hand:** `data/crates.js`, `data/writs.js`, `data/trainer.json`, `data/houses.json`.
- **Shared by every page:** `common.js` and `style.css`. Check all four pages after touching them.
- Class names are generated in JS. Search the JS before renaming one.

## Commands

Node and gh are portable installs, not on PATH, and the user has no admin rights. In Git Bash:

```bash
NODE="$LOCALAPPDATA/portable-tools/node-v24.11.0-win-x64/node.exe"
GH="$LOCALAPPDATA/portable-tools/gh/bin/gh.exe"
"$NODE" --check leveling.js              # every script you touched
"$NODE" scripts/check-guides.mjs         # after recipe data changes: 0 should disagree
"$NODE" scripts/stamp.mjs                # after any JS, CSS or static data change: new ?v= hashes in the pages
"$NODE" scripts/serve.mjs                # http://localhost:5178/, no cache; or double-click serve.cmd
"$NODE" scripts/update-client.mjs BUILD  # move recipes.json to a newer client build, no credentials needed
```

The preview proxies `prices.json` and `sales.json` live from GitHub; `--local-data` uses the local files.

## Before pushing

**Don't ask before committing or pushing.** When a change is done and checked, commit it and push it to `main`
yourself, then say that it is pushed. The user wants no "Should I push?" question.

1. `node --check` the touched scripts, then `node scripts/stamp.mjs` (cache busting; `--check` only reports).
2. Load every page your change can affect: no console errors, phone width, dark and light. Then use it as a
   player would: can they act on every number (how many, what price, where), and does the advice still make
   sense with thin data (nothing listed, no sales history)? Claude Code runs subagents for this (`CLAUDE.md`).
3. Update `docs/STATUS.md`, and the rules file if behaviour changed. `money.html` also explains its rules on
   the page: change both together.
4. The bot commits to `main` about hourly, so run `git fetch` and `git merge origin/main` before pushing.
   Don't use `pull --rebase` when the local history has merge commits.
5. GitHub Pages builds in about a minute. Browsers cache pages for 10 minutes, so reload with Ctrl+F5 to see a
   push sooner; the stamped `?v=` links make sure a fresh page never mixes old and new scripts.

## Rules

- **Secrets:** Battle.net credentials exist only as the repo secrets `BLIZZARD_CLIENT_ID` and
  `BLIZZARD_CLIENT_SECRET`. Never write them into files, commits or logs. To fetch prices locally, set them as
  environment variables for that one command.
- **Never invent game data.** Cite a source, or mark the value as an estimate in the data and on the page.
- **UI:** the user wants less clutter, few checkboxes, and only suggestions that apply to the chosen
  faction, profession, skill and level.
- **Wording:** listings that vanish are bought *or cancelled*. Write "off the AH per day", never "sold per day".
- **Signs:** profit is `+` and green, loss is `−` and red.
