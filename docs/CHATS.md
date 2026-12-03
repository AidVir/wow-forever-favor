# Working in separate chats

Use one chat per task. In Claude Code, cheap subagents (`code-checker`, `page-tester`, `user-reviewer`) check each change before it is pushed; see `CLAUDE.md`. `AGENTS.md` loads in every Claude Code chat opened in this folder, and the details for an
area load when its files are opened. A new chat doesn't need the old one's history.

## Which chat for what

| Chat | Main files | Shared files it may touch |
|---|---|---|
| Leveling | `index.html`, `leveling.js` | `common.js`, `style.css`, `fishing.js` |
| Fishing | `fishing.js`, `data/fishing.json`, `scripts/build-fishing.mjs` | `leveling.js`, `money.js` |
| Money making | `money.html`, `money.js`, `money.css` | `common.js`, `fishing.js` |
| Merchant's Favor | `favor.html`, `app.js`, `data/crates.js` | `common.js`, `style.css` |
| Writs | `writs.html`, `writs.js`, `writ-route.js`, `data/writs.js`, `data/writ-turnins.json` | `common.js`, `style.css` |
| Data and patches | `scripts/`, `.github/`, `data/recipes.json` | `data/crates.js`, `data/writs.js` |

## Two chats at the same time

- Give each chat its own worktree (`claude -w leveling`, or the worktree option when starting a session in the
  app). Two chats editing the same folder overwrite each other.
- Don't run two chats that share a file from the last column, or merge one before starting the other.
- The preview uses port 5178, so only one chat can run it at a time.
- Each chat commits on its own branch. Merge to `main` one at a time, after merging `origin/main` into the branch.

## Start a chat

Name the page, what you want and what you see now. A screenshot helps. For example:

> Writs page: (what you want changed). Read docs/STATUS.md first. Update it when you're done.

> New patch is out, build (number). Follow .claude/rules/data-pipeline.md and check crates, writs and recipes.

## End a chat

1. The change is committed and pushed, or STATUS.md says where it is.
2. `docs/STATUS.md` is up to date: done, not verified, open.
3. Behaviour changes are in the matching `.claude/rules/` file.
4. A decision with a reason is in `docs/DECISIONS.md`.
