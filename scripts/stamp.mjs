// Cache busting for GitHub Pages (it serves every file with a 10-minute browser cache).
// Puts a content hash on every script, stylesheet and static data file the pages load:
//   - <link href="style.css?v=HASH">, <script type="module" src="leveling.js?v=HASH">
//   - an import map between the "stamp" comments in each page's <head>, so `import "./common.js"` and
//     loadJson("data/recipes.json") (via import.meta.resolve in common.js) get the hashed URL too.
// A file whose content didn't change keeps its URL (and stays cached).
//
//   node scripts/stamp.mjs           rewrite the pages (run it after changing any JS, CSS or data/*.json below)
//   node scripts/stamp.mjs --check   exit 1 if a page is out of date (changes nothing)
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PAGES = ["index.html", "favor.html", "writs.html", "money.html"];
// static data loaded with loadJson (the bot's prices / sales / trends already bust the cache themselves)
const DATA = ["data/recipes.json", "data/fishing.json", "data/writ-turnins.json"];
const check = process.argv.includes("--check");

// line endings don't count (Git on Windows may check files out with CRLF)
const hash = f => createHash("sha1").update(readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n")).digest("hex").slice(0, 8);
const files = [
  ...readdirSync(ROOT).filter(f => f.endsWith(".js") || f.endsWith(".css")),
  ...readdirSync(join(ROOT, "data")).filter(f => f.endsWith(".js")).map(f => "data/" + f),
  ...DATA.filter(f => existsSync(join(ROOT, f))),
].sort();
const v = Object.fromEntries(files.map(f => [f, `${f}?v=${hash(f)}`]));
const map = Object.fromEntries(files.filter(f => !f.endsWith(".css")).map(f => ["./" + f, "./" + v[f]]));
const block = `<!-- stamp: written by scripts/stamp.mjs, don't edit -->\n<script type="importmap">${JSON.stringify({ imports: map })}</script>\n<!-- /stamp -->`;

let stale = [];
for (const page of PAGES) {
  const path = join(ROOT, page);
  const before = readFileSync(path, "utf8");
  let html = before;
  // stylesheets and the page's own module script
  html = html.replace(/(<link rel="stylesheet" href=")([\w./-]+\.css)(?:\?v=[0-9a-f]+)?(")/g, (m, a, f, b) => v[f] ? a + v[f] + b : m);
  html = html.replace(/(<script type="module" src=")([\w./-]+\.js)(?:\?v=[0-9a-f]+)?(")/g, (m, a, f, b) => v[f] ? a + v[f] + b : m);
  // import map: replace the old block, or put it right before </head>
  if (/<!-- stamp:[\s\S]*?<!-- \/stamp -->/.test(html)) html = html.replace(/<!-- stamp:[\s\S]*?<!-- \/stamp -->/, block);
  else html = html.replace("</head>", block + "\n</head>");
  if (html !== before) {
    stale.push(page);
    if (!check) writeFileSync(path, html);
  }
}
if (check) {
  if (stale.length) { console.error("Out of date, run node scripts/stamp.mjs: " + stale.join(", ")); process.exit(1); }
  console.log("Pages are stamped.");
} else console.log(stale.length ? "Stamped " + stale.join(", ") : "Nothing to stamp.");
