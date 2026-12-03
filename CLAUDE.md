@AGENTS.md

## Claude Code only

- The detailed notes in `.claude/rules/` load by themselves when you open a matching file (`paths` in each
  file). When you only plan or answer a question, read the one you need first.
- Subagents for cheap checks: `code-checker` (reviews a diff) and `page-tester` (opens the pages in the
  browser pane). Use them when the user asks for subagents.
- Preview with `preview_start {name: "site"}` (`.claude/launch.json`, port 5178), and stop it when done.
  Never start the server from Bash.
- Before you end a chat that changed something, update `docs/STATUS.md` and the matching rules file.
