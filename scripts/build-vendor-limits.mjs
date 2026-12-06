// Builds data/vendor-limits.json: patterns that vendors sell in limited stock (a few at a time, then a restock wait).
// No Blizzard credentials needed:
//   node scripts/build-vendor-limits.mjs
// then `node scripts/client-extras.mjs` writes the limits into data/recipes.json (`items[id].lim`).
//
// Source: Classic 1.12 server data (cmangos/classic-db), tables `npc_vendor` and `npc_vendor_template`:
// (npc or template, item, maxcount, incrtime, ...). maxcount > 0 is limited stock and incrtime is the restock time in
// seconds. An item counts as limited only when every vendor selling it has a limit. Forever may have changed
// vendors (the pages say the limit is Classic data); Forever-only patterns are not in this table.
import { writeFile, readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

const DB = "https://raw.githubusercontent.com/cmangos/classic-db/master/Full_DB/ClassicDB_1_12_1_z2815.sql.gz";

const rec = JSON.parse(await readFile(new URL("../data/recipes.json", import.meta.url), "utf8"));
const patterns = new Set(rec.professions.flatMap(p => p.recipes.flatMap(r => r.recipeItems || [])));

console.log("downloading Classic server data");
const sql = gunzipSync(Buffer.from(await (await fetch(DB)).arrayBuffer())).toString("utf8");
const sold = new Map(); // item -> [[maxcount, incrtime], ...] one per vendor (or vendor template)
for (const table of ["npc_vendor", "npc_vendor_template"])
  for (const m of sql.matchAll(new RegExp("INSERT INTO `" + table + "` VALUES (.*?);\\n", "gs")))
    for (const [, , item, max, secs] of m[1].matchAll(/\((\d+),(\d+),(\d+),(\d+),/g)) {
      if (!patterns.has(+item)) continue;
      (sold.get(+item) || sold.set(+item, []).get(+item)).push([+max, +secs]);
    }

const items = {};
for (const [id, list] of [...sold].sort((a, b) => a[0] - b[0])) {
  if (!list.every(([max]) => max > 0)) continue; // one vendor without a limit is enough
  items[id] = [Math.max(...list.map(([max]) => max)), Math.min(...list.map(([, s]) => s))]; // best case over vendors
}
await writeFile(new URL("../data/vendor-limits.json", import.meta.url), JSON.stringify({
  note: "Patterns vendors sell in limited stock, from Classic 1.12 server data (cmangos/classic-db npc_vendor, npc_vendor_template). items[itemId] = [how many at a time, restock seconds]; best case over the vendors that sell it. Built by scripts/build-vendor-limits.mjs.",
  items,
}, null, 0).replace(/\],"/g, '],\n"'));
console.log(`${Object.keys(items).length} of ${sold.size} vendor-sold patterns are limited stock`);
