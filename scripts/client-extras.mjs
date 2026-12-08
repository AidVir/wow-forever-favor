// Extra recipe data that needs no Blizzard credentials: tools each recipe requires and where
// pattern recipes come from.
//
//  - Tools: the Forever client's SpellTotems lists the tool categories a craft needs (Blacksmith Hammer,
//    Arclight Spanner, Gyromatic Micro-Adjustor, Runed Copper..Arcanite Rod, Flint and Tinder) and
//    TotemCategory says which tool satisfies which: same type and the tool's mask contains the required
//    mask, so a Runed Silver Rod also counts as a Runed Copper Rod. ItemSparse gives each tool's prices
//    and binding (the rods are bind-on-pickup, so an enchanter has to make them).
//  - Pattern sources: Classic item data (nexus-devs/wow-classic-items) says whether a recipe item is sold
//    by a vendor (NPC + price), rewarded by a quest or dropped. Forever-only patterns are not in it.
//
//  - Trainer costs: data/trainer.json (Wowhead Forever trainer data) gives each trainer recipe's cost and
//    the skill Forever's trainers teach it at, plus the fee for each rank (Apprentice..Artisan).
//  - Specializations: data/specs.json (Wowhead Forever) says which recipes need Armorsmith, Gnomish Engineer,
//    Tribal Leatherworking etc.: recipe.spec = the specialization's spell id, rec.specs = their names.
//
//   node scripts/client-extras.mjs      patches data/recipes.json in place

import { parseCsv } from "./learn-levels.mjs";
import { readFileSync } from "node:fs";

// Tools sold by ordinary trade / profession supply vendors (everything else must be crafted or bought on the AH).
// Cooking recipes sold by cooking-supply vendors in both factions' towns that Classic item data lists without a
// source. Vendors from the wow-professions.com WoW Forever cooking and fishing + cooking guides; price = vendor price.
export const VENDOR_RECIPES = {
  6325: "Harn Longcast (Mulgore), Lizbeth Cromwell (Undercity), Gretta Ganter (Dun Morogh), Tharynn Bouden (Elwynn Forest)", // Brilliant Smallfish
  6326: "Zansoa (Durotar) and other cooking-supply vendors", // Slitherskin Mackerel
  6328: "Tharynn Bouden (Elwynn Forest), Lizbeth Cromwell (Undercity)", // Longjaw Mud Snapper
  6368: "Zansoa (Durotar), Shankys (Darkshore)", // Rainbow Fin Albacore
  6330: "Naal Mistrunner (Thunder Bluff), Ronald Burch (Undercity), Catherine Leland (Stormwind), Kilxx (Ratchet)", // Bristle Whisker Catfish
  6369: "Kilxx (Ratchet), Shankys (Darkshore)", // Rockscale Cod
  17062: "Kelsey Yance (Booty Bay), Wik'Tar, Shankys, Lizbeth Cromwell and others", // Mithril Head Trout
  6892: "Andrew Hilbert (Silverpine Forest), Drac Roughcut (Loch Modan)", // Smoked Bear Meat
  13947: "Sheendra Tallgrass (Camp Mojache) / Vivianna (Feathermoon), Feralas", // Lobster Stew
  13948: "Sheendra Tallgrass (Camp Mojache) / Vivianna (Feathermoon), Feralas", // Mightfish Steak
  13949: "Sheendra Tallgrass (Camp Mojache) / Vivianna (Feathermoon), Feralas", // Baked Salmon
};
export function applyVendorRecipes(rec) {
  let n = 0;
  for (const p of rec.professions) for (const r of p.recipes) {
    if (r.source !== "item" || r.src?.k === "vendor") continue;
    const id = r.recipeItems.find(i => VENDOR_RECIPES[i]);
    if (!id) continue;
    r.src = { k: "vendor", npc: VENDOR_RECIPES[id], cost: rec.items[id]?.v ?? null, faction: "Both", item: id };
    n++;
  }
  return n;
}

// First Aid in Forever. Its manuals require skill line 2942 (a child of First Aid 129), so the recipe build didn't match
// them (Strong Anti-Venom looked trainer-taught), and Forever added potions, poultices and tourniquets the build left out.
// Recipe spell -> how it's learned. Sources from Wowhead Forever item pages (sold-by / dropped-by / reward-from-quest),
// read 2026-12-07; vendor cost = the client's BuyPrice; learn skill = the manual's RequiredSkillRank. "trainer" recipes
// get their learn skill and fee from data/trainer.json. Recipes, reagents and skill-up colours come from the client.
export const FIRST_AID = {
  7935: { item: 6454, src: { k: "drop", from: "mobs level 15–41 anywhere (world drop, under 0.5% each)" } }, // Strong Anti-Venom
  7929: { item: 16112, src: { k: "vendor", npc: "Deneb Walker, Arathi Highlands (Alliance) or Balai Lok'Wein, Dustwallow Marsh (Horde)" } }, // Heavy Silk Bandage
  10840: { item: 16113, src: { k: "vendor", npc: "Deneb Walker, Arathi Highlands (Alliance) or Balai Lok'Wein, Dustwallow Marsh (Horde)" } }, // Mageweave Bandage
  23787: { item: 19442, src: { k: "vendor", npc: "the Argent Dawn quartermasters (needs Honored with the Argent Dawn)" } }, // Powerful Anti-Venom
  470349: { item: 232434, src: { k: "vendor", npc: "Chief Expeditionary Requisitioner Enkles (Alliance) or Apothecary Quinard (Horde), Silithus" } }, // Dense Runecloth Bandage
  1244431: { trainer: 1 }, 1244432: { trainer: 1 }, 1244433: { trainer: 1 }, // Minor, Lesser, Healing Potion
  1244434: { item: 255723, src: { k: "drop", from: "Syndicate Mercenary (level 31–32, about 14%)" } }, // Greater Healing Potion
  1244435: { item: 255725, src: { k: "drop", from: "Gordunni Shaman (level 44–45, about 15%)" } }, // Superior Healing Potion
  1244436: { item: 255729, src: { k: "vendor", npc: "Pexmit, Mount Hyjal (also from the Horde quest \"A Rest Without Pain\")" } }, // Major Healing Potion
  1259341: { item: 255728, src: { k: "drop", from: "Lost One Muckdweller (level 36–37, about 13%)" } }, // Potent Anti-Venom
  1259342: { trainer: 1 }, // Simple Poultice
  1259343: { item: 255724, src: { k: "drop", from: "Defias Enchanter (level 26–27, about 11%)" } }, // Clever Poultice
  1259344: { item: 255727, src: { k: "drop", from: "Syndicate Sentry (level 36–37, about 13%)" } }, // Superior Poultice
  1259345: { item: 255731, src: { k: "quest", quest: "Transmuted Tincture", faction: "Both" } }, // Powerful Poultice
  1259347: { trainer: 1 }, // Woolen Tourniquet
  1259348: { item: 255726, src: { k: "drop", from: "Shadowforge Tunneler (level 35–36, about 11%)" } }, // Leather Tourniquet
  1259349: { item: 255730, src: { k: "drop", from: "Scarlet Trainee (level 30, about 5%)" } }, // Surgical Tourniquet
};
const FA_CAT = n => /Potion/.test(n) ? "Healing Potions" : /Poultice/.test(n) ? "Poultices" : /Tourniquet/.test(n) ? "Tourniquets" : /Venom/.test(n) ? "Curatives" : "Bandages";
const QUALITY = ["P", "C", "U", "R", "E", "L"];
export function applyFirstAid(rec, { sla, sparse, spellNames, spellEffects, spellReagents, focus = new Map(), wci = [] }) {
  const p = rec.professions.find(x => x.name === "First Aid"); if (!p || !spellNames) return 0;
  const sparseById = new Map(sparse.map(r => [Number(r.ID), r]));
  const wciById = new Map(wci.map(i => [i.itemId, i]));
  const name = new Map(spellNames.map(r => [Number(r.ID), r.Name_lang]));
  const made = new Map(spellEffects.filter(e => Number(e.Effect) === 24).map(e => [Number(e.SpellID), e]));
  const reag = new Map(spellReagents.map(r => [Number(r.SpellID), r]));
  const addItem = id => {
    if (rec.items[id]) return;
    const s = sparseById.get(id), w = wciById.get(id);
    rec.items[id] = { n: s?.Display_lang || w?.name || `Item ${id}`, q: QUALITY[Number(s?.OverallQualityID)] || "C", s: Number(s?.SellPrice) || 0 };
    if (w?.vendorPrice) rec.items[id].v = w.vendorPrice;
  };
  let n = 0;
  for (const s of sla) {
    if (Number(s.SkillLine) !== 129) continue;
    const spell = Number(s.Spell), how = FIRST_AID[spell]; if (!how) continue;
    let r = p.recipes.find(x => x.id === Number(s.ID));
    if (!r) { // a recipe the build left out: make it from the client tables
      const e = made.get(spell), c = reag.get(spell);
      const reagents = c ? [0, 1, 2, 3, 4, 5, 6, 7].filter(i => Number(c[`Reagent_${i}`])).map(i => [Number(c[`Reagent_${i}`]), Number(c[`ReagentCount_${i}`])]) : [];
      if (!e || !reagents.length) continue;
      const item = Number(e.EffectItemType), grey = Number(s.TrivialSkillLineRankHigh);
      r = { id: Number(s.ID), name: name.get(spell) || `Spell ${spell}`, cat: "", item, qty: Math.max(1, Math.round(Number(e.EffectBasePointsF) || 1)), reagents,
        learn: 1, yellow: 1, green: 1, grey, ups: Number(s.NumSkillUps) || 1, source: "trainer", recipeItems: [], isNew: 1 };
      r.cat = FA_CAT(r.name);
      const st = focus.get(spell); if (st) r.needs = st;
      p.recipes.push(r);
      addItem(item); reagents.forEach(([id]) => addItem(id));
    }
    if (how.item) { // learned from a manual
      const m = sparseById.get(how.item), learn = Number(m?.RequiredSkillRank) || r.learn;
      addItem(how.item);
      r.source = "item"; r.recipeItems = [how.item]; delete r.est; delete r.train;
      r.learn = learn;
      r.src = { ...how.src, item: how.item, ...(how.src.k === "vendor" ? { cost: Number(m?.BuyPrice) || null, faction: "Both" } : {}) };
      if (how.src.k === "vendor") rec.items[how.item].v = Number(m?.BuyPrice) || rec.items[how.item].v;
      else delete rec.items[how.item].v; // a drop or quest reward: no vendor sells it
    }
    const y = Number(s.TrivialSkillLineRankLow);
    r.yellow = Math.max(y, r.learn); r.grey = Number(s.TrivialSkillLineRankHigh); r.green = Math.floor((r.yellow + r.grey) / 2);
    if (r.learn >= r.grey) r.noSkill = 1; else delete r.noSkill;
    n++;
  }
  return n;
}

// Limited-stock vendor patterns (data/vendor-limits.json, scripts/build-vendor-limits.mjs): items[id].lim = [count, restock s].
export function applyVendorLimits(rec, limits = JSON.parse(readFileSync(new URL("../data/vendor-limits.json", import.meta.url), "utf8"))) {
  let n = 0;
  for (const it of Object.values(rec.items)) delete it.lim;
  for (const [id, lim] of Object.entries(limits.items)) if (rec.items[id]) { rec.items[id].lim = lim; n++; }
  return n;
}

// Items with a random enchantment ("Green Lens of the Owl"): items[id].rnd = 1, from the "<Random enchantment>" tooltip
// line in Classic item data. Their AH name carries the suffix, so the Auctionator export can't search the exact name.
export function applyRandom(rec, wci) {
  let n = 0;
  for (const it of Object.values(rec.items)) delete it.rnd;
  for (const i of wci) if (rec.items[i.itemId] && i.tooltip?.some(t => t.label === "<Random enchantment>")) { rec.items[i.itemId].rnd = 1; n++; }
  return n;
}

// Blizzard hotfixes that are not in the client tables (worldofwarcraft.blizzard.com/en-us/news/24315281), by recipe id.
// `swap` = [old reagent, new reagent]; `qty` = [reagent, new count]; `set` = other fields. Safe to apply twice.
export const HOTFIXES = {
  56881: { swap: [10284, 2678], qty: [6889, 1] }, // Skywall Souffle, Dec 1: Mild Spices (was Simple Flour), one Small Egg
  56882: { swap: [10284, 2678] }, // Pincer Bites, Dec 1: Mild Spices (was Simple Flour)
  56756: { swap: [2570, 2589] }, // SAF-T Tabs, Dec 1: Linen Cloth (was Linen Cloak)
  56758: { swap: [2570, 2589] }, // SAF-T Copper Bomb, Dec 1: Linen Cloth (was Linen Cloak)
  5327: { set: { source: "item", recipeItems: [], src: { k: "quest", quest: "The Old Ways", faction: "Horde" } } }, // Orcish War Leggings, Nov 17: recipe item from the quest
};
export function applyHotfixes(rec) {
  let n = 0;
  for (const p of rec.professions) for (const r of p.recipes) {
    const h = HOTFIXES[r.id]; if (!h) continue;
    if (h.swap) r.reagents = r.reagents.map(([id, q]) => [id === h.swap[0] ? h.swap[1] : id, q]);
    if (h.qty) r.reagents = r.reagents.map(([id, q]) => [id, id === h.qty[0] ? h.qty[1] : q]);
    Object.assign(r, h.set);
    n++;
  }
  return n;
}

export const VENDOR_TOOLS = new Set([5956 /* Blacksmith Hammer */, 2901 /* Mining Pick */, 7005 /* Skinning Knife */, 4471 /* Flint and Tinder */]);
const IGNORE_CATEGORIES = new Set([12 /* Philosopher's Stone: transmutes, excluded anyway */]);

const wago = async (table, build) => {
  const r = await fetch(`https://wago.tools/db2/${table}/csv?build=${build}`);
  if (!r.ok) throw new Error(`${table} ${build}: ${r.status}`);
  return parseCsv(await r.text());
};

export async function loadTables(build, wci = null) {
  const [sla, totems, cats, sparse, skills, spellNames, spellEffects, spellReagents, casting, focusObj] = await Promise.all(["SkillLineAbility", "SpellTotems", "TotemCategory", "ItemSparse", "SkillLine",
    "SpellName", "SpellEffect", "SpellReagents", "SpellCastingRequirements", "SpellFocusObject"].map(t => wago(t, build)));
  wci ||= await (await fetch("https://raw.githubusercontent.com/nexus-devs/wow-classic-items/master/data/json/data.json")).json();
  const focusName = new Map(focusObj.map(r => [Number(r.ID), r.Name_lang]));
  const focus = new Map(casting.filter(r => Number(r.RequiresSpellFocus)).map(r => [Number(r.SpellID), focusName.get(Number(r.RequiresSpellFocus))]));
  return { sla, totems, cats, sparse, skills, wci, spellNames, spellEffects, spellReagents, focus };
}

export function addExtras(rec, tables) {
  const { sla, totems, cats, sparse, skills = [], wci } = tables;
  const spellOf = new Map(sla.map(r => [Number(r.ID), Number(r.Spell)]));
  const totemBySpell = new Map(totems.map(t => [Number(t.SpellID), t]));
  const sparseById = new Map(sparse.map(r => [Number(r.ID), r]));
  const wciById = new Map(wci.map(i => [i.itemId, i]));
  const catById = new Map(cats.map(c => [Number(c.ID), { name: c.Name_lang, type: Number(c.TotemCategoryType), mask: Number(c.TotemCategoryMask) >>> 0 }]));
  // skill line id -> profession name (Forever has extra skill lines with the same name, e.g. 2938 "Blacksmithing")
  const skillName = new Map(skills.map(k => [Number(k.ID), k.DisplayName_lang]));

  // Every item that is a tool, by category. A tool satisfies requirement R if same type and mask ⊇ R.mask.
  const toolItems = sparse.filter(r => Number(r.TotemCategoryID)).map(r => ({ id: Number(r.ID), cat: Number(r.TotemCategoryID) }));
  const satisfies = (toolCat, reqCat) => {
    const a = catById.get(toolCat), b = catById.get(reqCat);
    return a && b && a.type === b.type && (a.mask & b.mask) === b.mask;
  };
  const tools = { categories: {}, items: {} };
  const addToolItem = id => {
    const s = sparseById.get(id); if (!s) return;
    tools.items[id] = { cat: Number(s.TotemCategoryID) || 0, bop: Number(s.Bonding) === 1 ? 1 : 0, vendor: VENDOR_TOOLS.has(id) ? 1 : 0 };
    // to use the tool: character level and profession skill (sk = profession name, skill = rank)
    const lvl = Number(s.RequiredLevel) || 0, sk = Number(s.RequiredSkill) || 0, rank = Number(s.RequiredSkillRank) || 0;
    if (lvl > 1) tools.items[id].lvl = lvl;
    if (sk && rank > 0) { tools.items[id].skill = rank; tools.items[id].sk = skillName.get(sk) || String(sk); }
    rec.items[id] ||= { n: s.Display_lang, q: "C", s: Number(s.SellPrice) || 0 };
    if (VENDOR_TOOLS.has(id)) rec.items[id].v = Number(s.BuyPrice) || rec.items[id].v;
  };

  let withTools = 0, withSource = 0;
  for (const p of rec.professions) for (const r of p.recipes) {
    delete r.tools; delete r.src;
    // --- tools ---
    const t = totemBySpell.get(spellOf.get(r.id));
    if (t) {
      const need = [];
      for (const k of ["RequiredTotemCategoryID_0", "RequiredTotemCategoryID_1"]) {
        const c = Number(t[k]); if (!c || IGNORE_CATEGORIES.has(c)) continue;
        // every tool item that satisfies this category, so the planner can pick the cheapest it can get
        const ok = toolItems.filter(x => satisfies(x.cat, c)).map(x => x.id);
        if (!ok.length) continue;
        tools.categories[c] ||= { n: catById.get(c).name, ok };
        ok.forEach(addToolItem);
        need.push(c);
      }
      for (const k of ["Totem_0", "Totem_1"]) {
        const id = Number(t[k]); if (!id) continue;
        const c = `i${id}`; // a specific item rather than a category
        tools.categories[c] ||= { n: sparseById.get(id)?.Display_lang || `Item ${id}`, ok: [id] };
        addToolItem(id);
        need.push(c);
      }
      if (need.length) { r.tools = need; withTools++; }
    }
    // --- pattern source (recipes learned from an item) ---
    if (r.source === "item") {
      const name = r.name.toLowerCase();
      const teach = wci.filter(i => /^(Recipe|Pattern|Plans|Schematic|Formula|Manual|Design): /.test(i.name) && i.name.replace(/^[^:]+: /, "").toLowerCase() === name);
      const order = { Vendor: 0, Quest: 1, "Boss Drop": 2, "Zone Drop": 3, "Rare Drop": 4 };
      const best = teach.filter(i => i.source && i.source.category in order).sort((a, b) => order[a.source.category] - order[b.source.category])[0];
      if (best) {
        const s = best.source;
        r.src = s.category === "Vendor" ? { k: "vendor", npc: s.name, cost: s.cost ?? best.buyPrice ?? null, faction: s.faction || "Both", item: best.itemId }
          : s.category === "Quest" ? { k: "quest", quest: s.quests?.[0]?.name || "a quest", faction: questFaction(s.quests), item: best.itemId }
          : { k: "drop", from: s.name || null, item: best.itemId };
        withSource++;
      } else if (r.isNew) r.src = { k: "new" }; // Forever-only pattern: not in Classic data (many come from Merchant's Favor vendors)
    }
  }
  rec.tools = tools;
  const firstAid = applyFirstAid(rec, tables);
  const trained = applyTrainer(rec, sla);
  applyVendorRecipes(rec);
  applyVendorLimits(rec);
  applyRandom(rec, wci);
  const hotfixed = applyHotfixes(rec);
  const specs = applySpecs(rec, sla);
  return { withTools, withSource, trained, hotfixed, specs, firstAid };
}

// recipe.spec = the specialization spell a recipe needs (data/specs.json), and rec.specs = their names.
export function applySpecs(rec, sla, specs = JSON.parse(readFileSync(new URL("../data/specs.json", import.meta.url), "utf8"))) {
  const specOf = new Map(sla.map(r => [Number(r.ID), specs.recipes[r.Spell]]));
  rec.specs = specs.specs;
  let n = 0;
  for (const p of rec.professions) for (const r of p.recipes) {
    const sp = specOf.get(r.id);
    if (sp) { r.spec = sp; n++; } else delete r.spec;
  }
  return n;
}

// Training cost + Forever learn skill per trainer recipe, and rank fees per profession.
// A pattern's quests are faction-only when every quest giving it is for the same faction.
export const questFaction = qs => { const f = [...new Set((qs || []).map(q => q.faction || "Both"))]; return f.length === 1 ? f[0] : "Both"; };

export function applyTrainer(rec, sla, trainer = JSON.parse(readFileSync(new URL("../data/trainer.json", import.meta.url), "utf8"))) {
  const bySpell = new Map(); // spell id -> recipe ids
  const slaById = new Map(sla.map(r => [Number(r.ID), r]));
  for (const r of sla) { const sp = Number(r.Spell); (bySpell.get(sp) || bySpell.set(sp, []).get(sp)).push(Number(r.ID)); }
  rec.ranks = {};
  let n = 0;
  for (const p of rec.professions) {
    const rows = trainer.professions[p.name]; if (!rows) continue;
    const byId = new Map(p.recipes.map(r => [r.id, r]));
    const ranks = (rec.ranks[p.name] = {});
    for (const [spell, at, cost, rank] of rows) {
      if (rank) { // rank spells: the one with a learn skill or a fee is the trainer's (others are duplicates)
        if (["Apprentice", "Journeyman", "Expert", "Artisan"].includes(rank.trim()) && (cost || at < 9999) && ranks[rank.trim()] == null) ranks[rank.trim()] = cost;
        continue;
      }
      for (const id of bySpell.get(spell) || []) {
        const r = byId.get(id); if (!r) continue;
        r.train = cost;
        if (at > 0 && at < 9999) {
          const f = slaById.get(id), y = Number(f.TrivialSkillLineRankLow), grey = Number(f.TrivialSkillLineRankHigh);
          r.learn = at; r.yellow = Math.max(y, at); r.green = Math.floor((r.yellow + grey) / 2); r.grey = grey;
          if (at >= grey) r.noSkill = 1; else delete r.noSkill;
        }
        if (r.source !== "auto") r.source = "trainer";
        delete r.est; delete r.src; r.recipeItems = [];
        n++;
      }
    }
    p.recipes.sort((a, b) => a.learn - b.learn || a.grey - b.grey);
  }
  return n;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, "/").replace(/^\//, "")}`) {
  const { readFile, writeFile } = await import("node:fs/promises");
  const file = new URL("../data/recipes.json", import.meta.url);
  const rec = JSON.parse(await readFile(file, "utf8"));
  console.log("downloading client tables for", rec.build, "and Classic item data");
  const n = addExtras(rec, await loadTables(rec.build));
  await writeFile(file, JSON.stringify(rec));
  console.log(`${n.firstAid} First Aid recipes fixed or added, ${n.withTools} recipes need a tool, ${n.withSource} patterns have a known source, ${n.trained} trainer recipes priced`);
}
