// Brings data/recipes.json up to a newer Forever client build without Blizzard credentials: reagents, skill-up
// ranges, item vendor sell prices, pattern skill / binding, tools, pattern sources and the hotfixes below the
// client tables (HOTFIXES in client-extras.mjs). It does not add recipes: use build-recipes.mjs for that.
//
//   node scripts/update-client.mjs 1.60.1.71139
import { readFile, writeFile } from "node:fs/promises";
import { parseCsv } from "./learn-levels.mjs";
import { addExtras, loadTables } from "./client-extras.mjs";

const build = process.argv[2];
if (!/^\d+\.\d+\.\d+\.\d+$/.test(build || "")) throw new Error("usage: node scripts/update-client.mjs <client build>");
const file = new URL("../data/recipes.json", import.meta.url);
const rec = JSON.parse(await readFile(file, "utf8"));
const res = await fetch(`https://wago.tools/db2/SpellReagents/csv?build=${build}`);
if (!res.ok) throw new Error(`SpellReagents ${build}: ${res.status}`);
const reagents = new Map(parseCsv(await res.text()).map(r => [Number(r.SpellID), r]));
const tables = await loadTables(build);
const sla = new Map(tables.sla.map(r => [Number(r.ID), r]));
const sparse = new Map(tables.sparse.map(r => [Number(r.ID), r]));
const key = list => list.map(x => x.join("x")).sort().join();
const n = { reagents: 0, ranges: 0, patterns: 0, prices: 0 };

for (const p of rec.professions) for (const r of p.recipes) {
  const s = sla.get(r.id);
  if (!s) { console.warn("not in this client:", p.name, r.name); continue; }
  const c = reagents.get(Number(s.Spell));
  const list = c ? [0, 1, 2, 3, 4, 5, 6, 7].filter(i => Number(c[`Reagent_${i}`])).map(i => [Number(c[`Reagent_${i}`]), Number(c[`ReagentCount_${i}`])]) : [];
  if (list.length && key(list) !== key(r.reagents)) { r.reagents = list; n.reagents++; }
  for (const [id] of r.reagents) rec.items[id] ||= { n: sparse.get(id)?.Display_lang || `Item ${id}`, q: "C", s: Number(sparse.get(id)?.SellPrice) || 0 };
  if (r.source === "item" && r.recipeItems.length) {
    const ranks = r.recipeItems.map(id => Number(sparse.get(id)?.RequiredSkillRank)).filter(Boolean);
    const tradeable = r.recipeItems.filter(id => Number(sparse.get(id)?.Bonding) !== 1);
    // only lower the learn skill: bind-on-pickup copies of the pattern (not listed here) may need less
    if (ranks.length && Math.min(...ranks) < r.learn) { r.learn = Math.min(...ranks); n.patterns++; }
    if (tradeable.length !== r.recipeItems.length) { r.recipeItems = tradeable; n.patterns++; }
  }
  const yellow = Math.max(Number(s.TrivialSkillLineRankLow), r.learn), grey = Number(s.TrivialSkillLineRankHigh);
  if (grey && (yellow !== r.yellow || grey !== r.grey)) {
    r.yellow = yellow; r.green = Math.floor((yellow + grey) / 2); r.grey = grey;
    if (r.learn >= grey) r.noSkill = 1; else delete r.noSkill;
    n.ranges++;
  }
}
for (const [id, it] of Object.entries(rec.items)) {
  const s = sparse.get(Number(id));
  if (s && Number(s.SellPrice) !== it.s) { it.s = Number(s.SellPrice); n.prices++; }
}
rec.build = build;
console.log(n, addExtras(rec, tables));
await writeFile(file, JSON.stringify(rec));
