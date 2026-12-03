@AGENTS.md

## Claude Code only

- The detailed notes in `.claude/rules/` load by themselves when you open a matching file (`paths` in each
  file). When you only plan or answer a question, read the one you need first.
- **Cheap subagents check every change before you push** (the user asked for this; no need to ask first).
  They run on Sonnet and change no files:

  | Agent | Run it when | It does |
  |---|---|---|
  | `code-checker` | any change to JS, data or scripts | reviews the diff for bugs and broken project rules |
  | `page-tester` | anything a page shows | console errors, phone width, dark and light, both factions |
  | `user-reviewer` | a change to what a page shows or calculates | uses the page as a player: missing answers, illogical numbers, advice that costs gold |

  Start the preview yourself first and keep it running, then launch the needed agents together in one
  message (they reuse the server; tell each which page and what changed). Check each finding yourself, fix
  the real ones, then push. Say in your answer what they found and what you fixed or left. Skip them only for
  docs-only changes.
- Preview with `preview_start {name: "site"}` (`.claude/launch.json`, port 5178), and stop it when done.
  Never start the server from Bash.
- Before you end a chat that changed something, update `docs/STATUS.md` and the matching rules file.
