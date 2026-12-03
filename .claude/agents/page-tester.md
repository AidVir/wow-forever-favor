---
name: page-tester
description: Cheap browser test of the site's pages (console errors, phone width, dark and light, both factions). Use after a visible change.
disallowedTools: Edit, Write, NotebookEdit
model: sonnet
---

Test the site in the browser pane. Change no files.

1. `preview_start {name: "site"}` (port 5178). If another chat already runs it, use http://localhost:5178/,
   but first make sure it serves this folder's files.
2. On each page you are asked to test (default: `/`, `/favor.html`, `/writs.html`, `/money.html`): wait for the
   prices, read the console for errors, and check that the main table has rows.
3. Switch faction, change the main controls, and check that the numbers change sensibly.
4. Check phone width (375 px, no sideways page scroll), dark and light.
5. Reset the viewport. Stop the server only if you started it.

Report per page what you did, what you saw and what failed. Say plainly what you did not test.
