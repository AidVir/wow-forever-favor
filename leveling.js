import { $, store, esc, gold, makeBook, buyCost, consume, listed, minPrice, loadPrices, loadJson, ago, bindFaction, wh, marketTrend, projectPrice, trendLabel, aucList, copyToClipboard, stockNote, repText, RARE_STATIONS, stationNote, stationWhere } from "./common.js";
import { FISH_SECONDS, catchChance, catchesPerPoint, spotYield, lureOptions, openSpots, seasonFish, sameCatch, sameCatchText, fitPole } from "./fishing.js";

const state = {
  faction: store.get("faction", "horde"),
  neutral: store.get("neutral", false),
  prof: store.get("lv:prof", "Alchemy"),
  from: store.get("lv:from", 1),
  to: store.get("lv:to", 300),
  // "all" used to be the default; nobody owns every pattern, so old saved "all" choices move to "buyable" once
  patterns: (v => ["all", "buyable", "quest", "vendor", "trainer"].includes(v) && !(v === "all" && !store.get("lv:patternsV2", false)) ? v : "buyable")(store.get("lv:patterns", "buyable")),
  time: store.get("lv:time", 5),
  level: store.get("lv:level", 60),
  // route shape: "afk" = fewer, longer steps (big batches); "profit" = cheapest recipe at every point
  mode: (v => ["afk", "profit", "quick", "budget"].includes(v) ? v : "afk")(store.get("lv:mode", "afk")),
  sell: (v => ["ah", "vendor", "none"].includes(v) ? v : "ah")(store.get("lv:sell", "ah")),
  wait: (v => [1, 3, 7].includes(v) ? v : 3)(store.get("lv:wait", 3)),
  mining: store.get("lv:mining", false),
  stationsOff: new Set(store.get("lv:stationsOff", null) ?? [...RARE_STATIONS]),
  excluded: new Set(store.get("lv:excluded", [])),
  // fishing ("Fishing" and "Fishing + Cooking" in the profession list)
  ffrom: store.get("lv:ffrom", 1),
  fto: store.get("lv:fto", 300),
  castSec: store.get("lv:castSec", FISH_SECONDS),
  pole: store.get("lv:pole", 0),
  hourValue: store.get("lv:hourValue", 10),
  cookCatch: store.get("lv:cookCatch", true), // Fishing + Cooking: cook what you catch before buying anything
  otOn: store.get("lv:otOn", false), // Legacy perk Working Overtime on/off, and its points (1–5)
  otPts: (v => v >= 1 && v <= 5 ? v : 5)(Math.round(store.get("lv:otPts", 5))),
  owned: store.get("lv:owned", ""), // "Materials I already have": pasted "20x Linen Cloth" lines
  // who disenchants crafts that pay more as dust / essence / shards: "alt" (an alt or friend: tradeable crafts only), "self"
  // (this character has Enchanting: bind-on-pickup crafts too) or "off"
  de: (v => ["alt", "self", "off"].includes(v) ? v : "alt")(store.get("lv:de", "alt")),
  // specialization per profession (spell id from recipes.json specs, 0 = none): {Blacksmithing: 9788, ...}
  spec: (v => v && typeof v === "object" ? v : {})(store.get("lv:spec", {})),

};
let PRICES, REC, ITEMS, FISH, FISH_IDS = new Set(); // FISH_IDS: everything fishing can catch
const FISHING = "Fishing", FISH_COOK = "Fishing + Cooking";
const fishMode = () => state.prof === FISHING || state.prof === FISH_COOK;

// --- training ranks --------------------------------------------------------------------
// Each rank raises the skill cap; you can train it once you have the skill and character level.
const RANKS = [
  { name: "Journeyman", cap: 75, skill: 50, level: 10 },
  { name: "Expert", cap: 150, skill: 125, level: 20 },
  { name: "Artisan", cap: 225, skill: 200, level: 35 },
];
// Where to learn Expert / Artisan, per profession and faction. Trainers: Wowhead Forever "taught by" lists of the
// rank spells (read 2026-12-07; an NPC counts for a faction when Wowhead marks it friendly, or neutral to both).
// Books: Wowhead Forever "sold by" zones, client ItemSparse (price 1g, no level). Quests: Wowhead Forever, Classic NPCs.
// Journeyman is taught by the trainers in every capital city.
const TRAINERS = {
  Alchemy: {
    Expert: { horde: "Doctor Herbert Halsey, Undercity; or Rogvar, Stonard (Swamp of Sorrows); or Master Mycologist Shurome, Felwood", alliance: "Ainethil or Sylvanna Forestmoon, Darnassus; or Kylanna Windwhisper, Feathermoon Stronghold (Feralas); or Linzy Blackbolt or Patricia Egan, Dalaran; or Master Mycologist Shurome, Felwood" },
    Artisan: { horde: "Rogvar, Stonard (Swamp of Sorrows); or Master Mycologist Shurome, Felwood", alliance: "Kylanna Windwhisper, Feathermoon Stronghold (Feralas); or Master Mycologist Shurome, Felwood" } },
  Tailoring: {
    Expert: { horde: "Josef Gregorian, Undercity; or Daryl Stack, Tarren Mill (Hillsbrad Foothills)", alliance: "Georgio Bolero or Lawrence Schneider, Stormwind; or Charles Worth, Dalaran; or Timothy Worthington, Theramore Isle (Dustwallow Marsh)" },
    Artisan: { horde: "Daryl Stack, Tarren Mill (Hillsbrad Foothills); or Meilosh, Timbermaw Hold (Felwood, needs Timbermaw reputation)", alliance: "Timothy Worthington, Theramore Isle (Dustwallow Marsh); or Meilosh, Timbermaw Hold (Felwood, needs Timbermaw reputation)" } },
  Blacksmithing: {
    Expert: { horde: "Saru Steelfury, Orgrimmar; or Brikk Keencraft, Booty Bay (Stranglethorn Vale)", alliance: "Bengus Deepforge, Ironforge; or Alard Schmied, Dalaran; or Brikk Keencraft, Booty Bay (Stranglethorn Vale)" },
    Artisan: { both: "Brikk Keencraft, Booty Bay (Stranglethorn Vale)" } },
  Leatherworking: {
    Expert: { horde: "Una, Thunder Bluff; or Hahrana Ironhide, Camp Mojache (Feralas); or Jarael, Shen'dralas", alliance: "Telonis, Darnassus; or Drakk Stonehand, Aerie Peak (The Hinterlands); or Jarael, Shen'dralas" },
    Artisan: { horde: "Hahrana Ironhide, Camp Mojache (Feralas)", alliance: "Drakk Stonehand, Aerie Peak (The Hinterlands)" } },
  Enchanting: {
    Expert: { horde: "Hgarth, Sun Rock Retreat (Stonetalon Mountains); or Annora, inside Uldaman (Badlands)", alliance: "Kitta Firewind, Tower of Azora (Elwynn Forest); or Vanessa Sellers, Dalaran; or Annora, inside Uldaman (Badlands)" },
    Artisan: { both: "Annora, inside the Uldaman dungeon (Badlands); bring a group" } },
  Engineering: {
    Expert: { horde: "Roxxik, Orgrimmar; or Buzzek Bracketswing, Gadgetzan (Tanaris); or Kaylaena Springwhisper, Mount Hyjal", alliance: "Springspindle Fizzlegear, Ironforge; or Buzzek Bracketswing, Gadgetzan (Tanaris); or Kaylaena Springwhisper, Mount Hyjal" },
    Artisan: { both: "Buzzek Bracketswing, Gadgetzan (Tanaris); or Kaylaena Springwhisper, Mount Hyjal" } },
  Cooking: {
    Expert: { horde: "book \"Expert Cookbook\" from Wulan, Shadowprey Village (Desolace)", alliance: "book \"Expert Cookbook\" from Shandrina, Mystral Lake (Ashenvale)" },
    Artisan: { both: "quest \"Clamlette Surprise\" from Dirge Quikcleave, Gadgetzan (12 Giant Egg, 10 Zesty Clam Meat, 20 Alterac Swiss)" } },
  "First Aid": {
    Expert: { horde: "book \"Expert First Aid - Under Wraps\" from Balai Lok'Wein, Brackenwall Village (Dustwallow Marsh)", alliance: "book \"Expert First Aid - Under Wraps\" from Deneb Walker, Stromgarde (Arathi Highlands)" },
    Artisan: { horde: "quest \"Triage\" from Doctor Gregory Victor, Hammerfall (Arathi Highlands): save 15 patients with the bandages it gives", alliance: "quest \"Triage\" from Doctor Gustaf VanHowzen, Theramore Isle (Dustwallow Marsh): save 15 patients with the bandages it gives" } },
};
// Ranks learned from a vendor book: its price (client ItemSparse BuyPrice) and no character level (RequiredLevel 0).
const RANK_BOOKS = {
  Cooking: { Expert: { id: 16072, cost: 10000, n: "Expert Cookbook", horde: "Wulan, Desolace", alliance: "Shandrina, Ashenvale" } },
  "First Aid": { Expert: { id: 16084, cost: 10000, n: "Expert First Aid - Under Wraps", horde: "Balai Lok'Wein, Dustwallow Marsh", alliance: "Deneb Walker, Arathi Highlands" } },
};
// Shopping-list rows for rank books the route reaches (p.rankFees entries with a book), bought from a vendor.
const routeBooks = p => p.rankFees.filter(f => f.book).map(f => ({ ...RANK_BOOKS[state.prof === FISH_COOK ? "Cooking" : state.prof]?.[f.name], at: Math.max(f.cap - 25, state.from) })).filter(b => b.id);
function bookRows(books) {
  return books.map(b => `<tr class="pattern-row"><td>${wh(b.id, b.n)}<small>book, read it at skill ${b.at} to learn Expert</small></td>
      <td class="num"></td><td class="num"></td><td class="num">1<small>${esc(b[state.faction])}</small></td><td class="num">${gold(b.cost)}</td>
      <td class="num"><span class="muted">vendor</span></td></tr>`).join("");
}
const rankLevel = (prof, k) => RANK_BOOKS[prof]?.[k.name] ? 0 : k.level;
function trainerFor(prof, rank) {
  if (rank === "Journeyman") return "any capital-city trainer";
  const t = TRAINERS[prof]?.[rank];
  return t ? (t.both || t[state.faction]) : "trainer not confirmed for Forever yet";
}
// Highest skill this character can reach: each rank needs a character level.
function levelCap() {
  const prof = state.prof === FISH_COOK ? "Cooking" : state.prof;
  const i = RANKS.findIndex(k => state.level < rankLevel(prof, k)); // the first rank this level can't learn
  return i < 0 ? 300 : RANKS[i].cap;
}
// Four route modes ("Route" control, state.mode):
// - "profit": the cheapest recipe at every skill point, switching freely, slow recipes allowed.
// - "afk" (default): fewer, longer steps, for queueing big batches.
//   * Recipes needing more than MAX_CRAFTS_PER_POINT crafts per point are skipped while a faster one exists
//     that costs at most AFK_SLOW (2) times as much.
//   * A recipe is scored by its average cost per point over the run it can still cover (until it gets slow,
//     at most AFK_HORIZON points), with that run's reagents bought from the order book at once and AH sales
//     counted AFK_RISK (10%) lower, plus a switch penalty of AFK_SWITCH points' worth of crafting ("scale":
//     the cheapest gross cost per point here) spread over the run: recipes that stay orange/yellow long win.
//   * The current recipe is kept until it gets slow, unless another one saves more than AFK_STICK (45%) of
//     the scale per point, lasts AFK_MIN_RUN (15) points (or as long as the current one) and saves more than
//     the switch penalty over its run.
//   * A step under AFK_MERGE (5) points goes to the step before or after it when that costs less than the
//     switch penalty (found in the first pass, applied in the second: `merge`).
// - "quick" ("Fast AH sales"): the "afk" route shape, but always selling on the AH, counting only what sells
//   within a day at an undercut price, and preferring crafts that sell fastest (see QUICK_DAYS).
// - "budget" ("Least gold"): the "afk" route shape, but recipes are scored by what their materials cost, with
//   only BUDGET_CREDIT of the sale credit counted, so the route spends as little as it can and, among recipes
//   with similar material costs, still picks the one that sells best. Making an intermediate a later step
//   needs keeps its full value (it saves buying it). The summary shows the gold you need to start.
//   Gold is all it weighs: "Time per craft" is ignored, and a step switch costs BUDGET_SWITCH points' worth (not
//   AFK_SWITCH) with runs from BUDGET_MIN_RUN points, so short cheap runs such as Bolts of Linen / Mageweave are taken.
const MAX_CRAFTS_PER_POINT = 3;
const INTERMEDIATE_MIN = 100; // copper: least an intermediate craft "costs" when deciding buy vs craft
const BUDGET_CREDIT = 0.7, BUDGET_SWITCH = 3, BUDGET_MIN_RUN = 5;
const AFK_STICK = 0.45, AFK_MIN_RUN = 15, AFK_HORIZON = 40, AFK_SWITCH = 10, AFK_SLOW = 2, AFK_MERGE = 5, AFK_RISK = 0.1;
const stickMin = s => 20 + s; // copper per point: 40c at skill 20, 1s 20c at 100, 2s 70c at 250
// Before the route is known, a pattern's price is spread over this many points.
const ONCE_SPREAD = 5; // 10%, at least 50 copper per point

// Working Overtime (Legacy, Professions tree): +4% skill-up chance per point, 5 points (beta guide values). Guides
// don't say whether it adds or multiplies; taken as percentage points added to yellow / green chances, capped at 1.
const OT_PER_POINT = 0.04;
const otBonus = () => state.otOn ? OT_PER_POINT * state.otPts : 0;
const chance = (r, s) => s < r.yellow ? 1 : s >= r.grey ? 0 : Math.min(1, (r.grey - s) / (r.grey - r.yellow) + otBonus());
const color = (r, s) => s < r.yellow ? "orange" : s < r.green ? "yellow" : s < r.grey ? "green" : "grey";

// Fishing has no recipes; "Fishing + Cooking" plans Cooking with the fish the fishing route catches.
function profData() {
  if (state.prof === FISHING) return { name: FISHING, recipes: [] };
  return REC.professions.find(p => p.name === (state.prof === FISH_COOK ? "Cooking" : state.prof));
}

// Cheapest way to get `qty` of an item right now: what earlier steps made (ctx.inv, valued at what you'd
// otherwise sell it for), vendor (unlimited), AH (consumes book; not for bind-on-pickup items) or craft it
// with this profession if a recipe is known at the current skill. Returns {cost, cmp, plan:[[kind,id,qty]]}:
// cost = gold, cmp = gold + ctx.time per intermediate craft, which decides buy vs craft (a bolt that saves
// 2 copper over buying it isn't worth a craft) and is what route scoring uses.
function acquire(ctx, id, qty, depth = 0, noAh = false) {
  const have = ctx.inv ? Math.min(qty, ctx.inv.qty(id)) : 0;
  const invCost = have ? ctx.inv.valueOf(id, have) : 0;
  if (have === qty) return { cost: invCost, cmp: invCost, plan: [["inv", id, have, invCost]] };
  const need = qty - have;
  const it = ITEMS[id];
  let best = null;
  const ah = noAh ? null : buyCost(ctx.book, id, need);
  if (ah != null) best = { cost: ah, cmp: ah, plan: [["ah", id, need]] };
  if (it?.v != null && (!best || it.v * need < best.cmp)) best = { cost: it.v * need, cmp: it.v * need, plan: [["vendor", id, need]] };
  if (depth < 2) {
    for (const r of ctx.makers.get(id) || []) {
      if ((!r.helper && r.learn > ctx.skill) || !allowed(r)) continue;
      if (r.tools && ctx.hasTool && !r.tools.every(ctx.hasTool)) continue; // can't make it without its tool yet
      const crafts = Math.ceil(need / r.qty);
      let cost = 0, cmp = (ctx.time || 0) * crafts, plan = [["craft", r.id, crafts]];
      for (const [rid, rq] of r.reagents) {
        const a = acquire(ctx, rid, rq * crafts, depth + 1);
        if (!a) { cost = null; break; }
        // tag bought / taken parts with the intermediate they make (innermost craft wins): "to make X" on the list
        cost += a.cost; cmp += a.cmp; plan = plan.concat(a.plan.map(x => x[0] === "craft" || x[4] != null ? x : [x[0], x[1], x[2], x[3], r.item]));
      }
      if (cost != null && (!best || cmp < best.cmp)) best = { cost, cmp, plan };
    }
  }
  if (!best) return null;
  if (have) { best.cost += invCost; best.cmp += invCost; best.plan.unshift(["inv", id, have, invCost]); }
  return best;
}
let RBYID = null;
const recipeById = id => (RBYID ||= new Map(REC.professions.flatMap(p => p.recipes.map(r => [r.id, r])))).get(id);
// Every station a step needs: its own craft's and the intermediates made for it.
const stepStations = st => [...new Set([st.r.needs, ...(st.subNeeds?.keys() || [])].filter(Boolean))];
// The parts made at station n for step st ("Mithril Bar"), when the step's own craft doesn't need it.
const stationParts = (st, n) => n === st.r.needs ? [] : [...(st.subNeeds?.get(n) || [])];
let BOOK0 = {};
// Stations listed under "Crafting stations I can use" for the current profession and range (set by render()).
// A station that isn't listed isn't needed by any recipe the route can use, so its saved "off" doesn't block.
let SHOWN_STATIONS = null;
let EFF_POLE = null; // fishing pole bonus usable at the character level (fitPole)
function allowed(r, stations = true) {
  if (state.excluded.has(r.id)) return false;
  if (r.spec && !specOk(r.spec)) return false; // Armorsmith, Gnomish Engineer, Tribal Leatherworking ... only when chosen
  if (stations && r.needs && state.stationsOff.has(r.needs) && (!SHOWN_STATIONS || SHOWN_STATIONS.has(r.needs))) return false;
  if (r.source === "item") {
    if (state.patterns === "trainer") return false;
    if (otherFaction(r) && patternCost(BOOK0, r).unknown) return false; // other faction's vendor / quest, not on the AH
    if (state.patterns === "vendor" && (r.src?.k !== "vendor" || r.src.rep || otherFaction(r))) return false;
    if ((state.patterns === "buyable" || state.patterns === "quest") && patternCost(BOOK0, r).unknown) return false;
  }
  return true;
}
// Quest-reward patterns count only when "Recipes I can use" includes quests (or every pattern); by default a
// quest pattern is used only when someone lists it on the AH.
const questOk = () => state.patterns === "quest" || state.patterns === "all";
// Patterns that need reputation to buy and learn (Cenarion Herb Bag): left out by default like quest patterns.
const repOk = rep => !rep || questOk();
// The specialization chosen for the current profession (a Master smith also has Weaponsmith).
function specOk(id) {
  const mine = Number(state.spec[state.prof]) || 0;
  return !!mine && (mine === id || REC.specs?.[mine]?.parent === id);
}
const specName = id => REC.specs?.[id]?.name || "a specialization";
// A pattern whose vendor or quest is only for the other faction can only be bought on the AH.
const otherFaction = r => { const f = r.src?.faction; return !!f && f !== "Both" && f.toLowerCase() !== state.faction; };
// One-time cost to learn a pattern recipe: the cheapest of the teaching item on the AH, its vendor
// (Classic price), or free from a quest. Unknown = not listed and no vendor/quest source (cost 0).
function patternCost(book, r) {
  if (r.source === "trainer" && r.train) return { cost: r.train, how: "trainer" }; // trainer fee (Wowhead Forever data)
  if (r.source !== "item") return { cost: 0 };
  // a pattern in "Materials I already have" is known: nothing to buy
  const own = [...(r.recipeItems || []), r.src?.item].find(id => ownedParsed().items.get(id) > 0);
  if (own) return { cost: 0, how: "owned", id: own };
  let best = null;
  for (const id of r.recipeItems) {
    if (!repOk(ITEMS[id]?.rep)) continue;
    const p = minPrice(book, id);
    if (p != null && (!best || p < best.cost)) best = { cost: p, id, how: "ah" };
  }
  const s = r.src;
  if (s?.k === "vendor" && s.cost != null && repOk(s.rep) && !otherFaction(r) && (!best || s.cost < best.cost)) best = { cost: s.cost, how: "vendor" };
  if (s?.k === "quest" && questOk() && !otherFaction(r) && !best) best = { cost: 0, how: "quest" };
  // "every pattern (I already own them)": nothing to pay (the other faction's patterns only when your AH lists them)
  if (state.patterns === "all" && (best || !otherFaction(r))) return { cost: 0, how: "all" };
  return best || { cost: 0, unknown: true };
}
// Where a pattern comes from, for the step's tag and details.
// The pattern item a vendor sells (src.item), else the recipe's first pattern item.
const patItem = r => r.src?.item ?? r.recipeItems?.[0];
function patternText(r, pc) {
  const s = r.src;
  if (pc?.how === "owned") return "pattern from your bags";
  if (pc?.how === "all") return `counted as yours, no cost. If you don't have it: ${patternText(r)}`;
  if (pc?.how === "ah") return `pattern ${gold(pc.cost)} on AH`;
  if (s?.k === "vendor") return `pattern from ${esc(s.npc)}${s.faction && s.faction !== "Both" ? ` (${esc(s.faction)})` : ""}, ${gold(s.cost)}${(n => n ? ` <span class="neg">· ${n}</span>` : "")(stockNote(ITEMS[patItem(r)]))}${s.rep ? ` <span class="neg">· needs ${esc(repText(s.rep))}</span>` : ""}`;
  if (s?.k === "quest") return `pattern from the quest "${esc(s.quest)}"`;
  if (s?.k === "drop") return `pattern drops${s.from ? ` from ${esc(s.from)}` : ""}, not on the AH now`;
  if (s?.k === "new") return "new Forever pattern, source not in our data (Merchant's Favor vendors sell many)";
  return "pattern: vendor or drop, source not in our data";
}
// --- tools ------------------------------------------------------------------------------
// --- crafting stations ---------------------------------------------------------------
// Stations used by recipes the route could pick: recipes of this profession allowed by "Recipes I can use"
// that give skill-ups somewhere in the chosen range, plus the recipes (this profession up to the end skill,
// or the Mining helper with "I can smelt bars") that make their reagents, two levels deep like acquire().
function stationsFor(prof) {
  if (state.prof === FISHING || !prof) return [];
  BOOK0 = makeBook(PRICES, state.faction, state.neutral); // allowed() prices patterns from it
  const end = Math.min(300, state.to, levelCap()), from = state.from;
  const ok = r => allowed(r, false);
  const used = prof.recipes.filter(r => ok(r) && Math.max(r.learn, from) < Math.min(r.grey, end));
  const helpers = state.mining && prof.name !== "Mining" ? REC.professions.find(p => p.name === "Mining")?.recipes || [] : [];
  const makers = [...prof.recipes.filter(r => r.learn < end), ...helpers].filter(ok);
  const out = new Set(used.map(r => r.needs).filter(Boolean));
  let level = used;
  for (let d = 0; d < 2 && level.length; d++) {
    const want = new Set(level.flatMap(r => [...r.reagents.map(([id]) => id), ...(r.tools || []).flatMap(toolOptions)]));
    level = makers.filter(r => r.item && want.has(r.item));
    level.forEach(r => { if (r.needs) out.add(r.needs); });
  }
  return [...out].sort();
}
// Recipes can need a tool (Blacksmith Hammer,Arclight Spanner, Gyromatic Micro-Adjustor, Runed rods…).
// The route gets each one once, the cheapest way: vendor, AH (not for bind-on-pickup rods) or crafting it.
const toolName = c => REC.tools?.categories?.[c]?.n || "tool";
function toolOptions(c) { return REC.tools?.categories?.[c]?.ok || []; }
// Can this character use tool item `id` while leveling `profName` at `skill`? Some tools need a character
// level (`lvl`) or a skill in a profession (`sk` + `skill`, e.g. Mithril Blacksmith Hammer: Blacksmithing 195).
function toolUsable(id, profName, skill) {
  const t = REC.tools?.items?.[id]; if (!t) return true;
  if (t.lvl && t.lvl > state.level) return false;
  if (t.sk && (t.sk !== profName || t.skill > skill)) return false;
  return true;
}

// --- selling the results -------------------------------------------------------------
// Blizzard's API shows listings, not sales. The price job compares hourly snapshots and counts
// listings that disappeared before they could expire (data/sales.json), which gives units sold per
// day. You can expect to sell at most your share of that demand while you keep relisting; the price
// is the lower of the cheapest listing now and the average price things actually sold at, minus the
// 5% cut. Until there are MIN_HOURS of sales history it falls back to the listing-based guess:
// at most a quarter of the units currently listed, at the cheapest listing.
const AH_CUT = 0.95, SHARE = 0.5, MIN_HOURS = 6, ABSORB = 0.25;
// Prices move while you level and sell: a falling price is projected to the middle of your selling time
// (plus half a day to craft), and your share of sales shrinks when more than CROWD_DAYS of supply is listed.
const CROWD_DAYS = 2;
// "Fast AH sales" route mode (state.mode "quick"): an AH sale only counts if it clears within QUICK_DAYS,
// whatever "Time to sell" says. You list QUICK_UNDERCUT below the lower of the cheapest listing and the
// average sold price (then the 5% cut), so yours go first. You get QUICK_SHARE of what the AH takes per day,
// less above QUICK_CROWD days of supply listed, none above QUICK_MAX_SUPPLY or when fewer than
// QUICK_MIN_SALES units a day go: those markets don't sell fast. The rest is vendored. Before MIN_HOURS of
// sales history: QUICK_ABSORB of the units listed now. In scoring (not in the totals) an AH sale loses
// QUICK_SLOW of its value per day it takes to sell, so among similar costs the faster-selling craft wins.
const QUICK_DAYS = 1, QUICK_UNDERCUT = 0.03, QUICK_SHARE = 0.5, QUICK_SLOW = 0.4, QUICK_CROWD = 1, QUICK_MAX_SUPPLY = 4, QUICK_MIN_SALES = 2, QUICK_ABSORB = 0.1;
// the selling mode the page plans for: "Fast AH sales" always sells on the AH
const sellMode = () => state.mode === "quick" ? "ah" : state.sell;
// Disenchanting (recipes.json items[id].de -> disenchant[key] = [[material, chance %, min, max], ...]): the materials go on the
// AH like crafts (DE_MIN_GAIN: a route that gains less than 50s from it skips it, it isn't worth the trades), up to your share of what the AH takes. An enchanter leveling Enchanting disenchants their own crafts.
const DE_MIN_GAIN = 5000;
const deMode = () => state.prof === "Enchanting" && state.de !== "off" ? "self" : state.de;
const deLoot = id => { const it = ITEMS[id]; return it?.de && deMode() !== "off" && (!it.bop || deMode() === "self") ? REC.disenchant?.[it.de] : null; };
let SALES = null, TRENDS = null;
function salesInfo() {
  const fs = [state.faction, ...(state.neutral ? ["neutral"] : [])].map(f => SALES?.factions?.[f]).filter(Boolean);
  const hours = fs.length ? Math.min(...fs.map(f => f.hours || 0)) : 0;
  return { fs, hours, ok: hours >= MIN_HOURS };
}
// Market price now: the average of the cheapest 10% of listed units (5–200 units, all of them if fewer), the
// same rule the price bot uses for trends, so one lowball listing doesn't set the price you post at.
function marketNow(book, id) {
  const l = book[id]; if (!l?.length) return null;
  const n = listed(book, id), want = Math.min(n, Math.max(5, Math.min(200, Math.round(n * 0.1))));
  let left = want, sum = 0;
  for (const [u, q] of l) { const k = Math.min(left, q); sum += k * u; left -= k; if (left <= 0) break; }
  return Math.round(sum / want);
}
// Posting on the AH is worth it only when it pays AH_MIN_GAIN (10%) and AH_MIN_COPPER (20c) a unit more than
// a vendor: otherwise deposits, undercuts and the trips eat the difference.
const AH_MIN_GAIN = 0.1, AH_MIN_COPPER = 20;
const ahWorth = (unit, vend) => vend > 0 ? unit >= vend * (1 + AH_MIN_GAIN) && unit - vend >= AH_MIN_COPPER : unit > 0;
function saleModel(book0, quick = false, deOn = true) {
  const info = salesInfo();
  const sold = new Map(), made = new Map();
  const stats = new Map();
  const stat = id => {
    if (stats.has(id)) return stats.get(id);
    let units = 0, value = 0;
    for (const f of info.fs) for (const [, n, v] of f.items[id] || []) { units += n; value += v; }
    const s = { perDay: info.hours ? units / info.hours * 24 : 0, avg: units ? value / units : null };
    stats.set(id, s); return s;
  };
  const trends = new Map();
  const trend = id => trends.has(id) ? trends.get(id) : trends.set(id, marketTrend(TRENDS, SALES, state.faction, id)).get(id);
  const days = quick ? QUICK_DAYS : state.wait;
  const sellDays = days / 2 + (quick ? 0.25 : 0.5); // when the average unit sells: mid selling window, after crafting
  // what to post each unit at now: the market price (marketNow: not one lowball listing) or the average sold
  // price, whichever is lower
  // ("Fast AH sales": QUICK_UNDERCUT under that)
  const listAt = id => {
    const now = marketNow(book0, id), avg = stat(id).avg;
    const p = now != null && avg != null ? Math.min(now, avg) : now ?? avg;
    return p == null ? null : Math.max(1, Math.floor(p * (quick ? 1 - QUICK_UNDERCUT : 1)));
  };
  // what you get per unit after the AH cut, at the price projected to when it sells
  const units1 = new Map(), caps = new Map(); // both fixed for the whole plan
  const ahUnit = id => {
    if (!units1.has(id)) { const p = listAt(id); units1.set(id, p == null ? null : Math.floor(projectPrice(p, trend(id), sellDays) * AH_CUT)); }
    return units1.get(id);
  };
  // days of supply on the AH: units listed / units sold per day
  const supplyDays = id => { const d = stat(id).perDay; const n = listed(book0, id); return d > 0 ? n / d : n > 0 ? Infinity : 0; };
  // units a day you can expect to sell (your share of what the AH takes); null before MIN_HOURS of history
  const rate = id => {
    if (!info.ok) return null;
    const d = stat(id).perDay, sd = supplyDays(id);
    if (quick) return d < QUICK_MIN_SALES || sd > QUICK_MAX_SUPPLY ? 0 : d * (sd > QUICK_CROWD ? QUICK_SHARE * QUICK_CROWD / sd : QUICK_SHARE);
    return d * (sd > CROWD_DAYS ? SHARE * CROWD_DAYS / sd : SHARE); // crowded market: you get less of it
  };
  const cap = id => caps.has(id) ? caps.get(id) : caps.set(id, capOf(id)).get(id);
  const capOf = id => {
    if (info.ok) return Math.floor(rate(id) * days);
    const n = listed(book0, id);
    return !n ? 0 : quick ? Math.max(1, Math.floor(n * QUICK_ABSORB)) : Math.max(2, Math.floor(n * ABSORB));
  };
  const mats = new Map(), deMade = new Map(); // material -> units from disenchanting; craft -> {n, gold} disenchanted
  const yields = new Map(); // craft -> [[material, average units per disenchant]]
  const yieldOf = id => yields.has(id) ? yields.get(id) : yields.set(id, (deLoot(id) || []).map(([m, pct, lo, hi]) => [m, pct / 100 * (lo + hi) / 2])).get(id);
  const addDe = (id, n, gold) => {
    for (const [m, e] of yieldOf(id)) mats.set(m, Math.max(0, (mats.get(m) || 0) + n * e));
    const d = deMade.get(id) || deMade.set(id, { n: 0, gold: 0 }).get(id);
    d.n = Math.max(0, d.n + n); d.gold = Math.max(0, d.gold + gold);
  };
  // value of selling `units` more of item id; commit=true records the sale. Each unit goes where it pays most: disenchanted
  // (only when that beats both others by the ahWorth margin, since it's extra work), on the AH, or to a vendor.
  // useDe=false leaves disenchanting out (see plan()'s deScore)
  function value(id, units, commit, useDe = true) {
    const vend = ITEMS[id]?.s || 0;
    const unit = ahUnit(id);
    const room = unit != null && ahWorth(unit, vend) ? Math.max(0, cap(id) - (sold.get(id) || 0)) : 0;
    const ys = deOn && useDe ? yieldOf(id) : [];
    let onAh = 0, de = 0, deGold = 0, deWait = 0, left = units;
    while (left > 0) {
      const ahLeft = room - onAh;
      let each = 0, k = left; const sells = []; // one craft's materials at AH prices, for as many crafts as their markets take
      for (const [m, e] of ys) {
        const p = ahUnit(m), free = cap(m) - (sold.get(m) || 0) - (mats.get(m) || 0) - de * e;
        if (p == null || free < e) continue;
        each += e * p; k = Math.min(k, Math.max(1, Math.floor(free / e))); sells.push([m, e * p]);
      }
      if (each > 0 && ahWorth(each, Math.max(vend, ahLeft > 0 ? unit : 0))) {
        if (quick) for (const [m, g] of sells) deWait += k * g * (rate(m) ? ((sold.get(m) || 0) + (mats.get(m) || 0)) / rate(m) : 0); // gold x days
        de += k; deGold += k * each; left -= k;
      } else { onAh = Math.min(left, Math.max(0, ahLeft)); break; }
    }
    if (commit) { made.set(id, (made.get(id) || 0) + units); if (onAh) sold.set(id, (sold.get(id) || 0) + onAh); if (de) addDe(id, de, deGold); }
    // days until these AH units sell on average, after what the route already sells of this item
    const days = onAh && rate(id) ? ((sold.get(id) || 0) - (commit ? onAh : 0) + onAh / 2) / rate(id) : 0;
    return { vendor: vend * units, ah: onAh * unit + deGold + (units - onAh - de) * vend, onAh, unit, days, de, deGold, deWait };
  }
  // a later step used `units` of what was made: they are not sold after all
  function unsell(id, units, onAh, de = 0, deGold = 0) {
    if (de) addDe(id, -de, -deGold);
    made.set(id, Math.max(0, (made.get(id) || 0) - units));
    sold.set(id, Math.max(0, (sold.get(id) || 0) - onAh));
  }
  return { value, unsell, sold, made, mats, deMade, cap, ahUnit, listAt, stat, info, trend, supplyDays, rate, quick, days };
}

// --- fishing route --------------------------------------------------------------------------
// Highest fishing skill this character can reach: Journeyman (past 75) needs level 10, the Expert book
// (past 150) level 20, the Artisan quest (past 225) level 35.
function fishLevelCap() {
  let cap = 75;
  for (const k of FISH.ranks) if (state.level >= k.level) cap = k.cap;
  return cap;
}
const FISH_STICK = 0.15; // stay at the current spot unless another is 15% better per point (travel isn't free)
// One-time costs of the fishing ranks: Journeyman 5s at a trainer, the Expert book (AH or vendor), Artisan quest free.
function fishRankCost(k, book) {
  if (k.name === "Journeyman") return 500;
  if (k.book) { const c = [minPrice(book, k.book), FISH.items[k.book]?.v].filter(x => x != null); return c.length ? Math.min(...c) : 0; }
  return 0;
}
// Where to fish for each skill point. The skill-up rate doesn't depend on the spot, only on how many casts
// get away, so each point picks the spot (and lure) with the lowest: hours x your time value + lure cost − what
// the catch is worth. The catch is valued like crafts (AH share or vendor), or at what buying it would cost
// when the cooking route needs it (`want`).
// `cookWant` (Fishing + Cooking, "cook them first"): fish id -> {n, v}: fish the cooking route could cook where it
// now buys its reagents, and what those reagents cost per craft. Catching them is worth that much more, until
// n are caught, so the route goes where the next cooking steps' fish bite (catfish, trout…) like the guides.
function fishRoute(sales, want, cookWant = null) {
  const combined = state.prof === FISH_COOK;
  const from = Math.max(1, combined ? state.ffrom : state.from), to = Math.min(300, combined ? state.fto : state.to);
  const end = Math.min(to, fishLevelCap());
  const book = makeBook(PRICES, state.faction, state.neutral);
  const spots = openSpots(FISH, state.faction, state.level);
  const hourValue = Math.max(0, Number(state.hourValue) || 0) * 10000;
  const sec = Math.max(5, Number(state.castSec) || FISH_SECONDS);
  const unitCache = new Map();
  const unit = id => {
    if (unitCache.has(id)) return unitCache.get(id);
    const v = sales.value(id, 1, false);
    let u = sales.sell === "ah" ? v.ah : sales.sell === "vendor" ? v.vendor : 0;
    if (want?.get(id) > 0) { const c = [minPrice(BOOK0, id), ITEMS[id]?.v].filter(x => x != null); if (c.length) u = Math.max(u, Math.floor(Math.min(...c) * 0.9)); }
    unitCache.set(id, u); return u;
  };
  const yields = new Map(spots.map(sp => [sp, spotYield(sp)]));
  const cookLeft = new Map([...(cookWant || new Map())].map(([id, w]) => [id, w.n]));
  const bonus = id => (cookLeft.get(id) || 0) > 0 ? cookWant.get(id).v : 0;
  const perCatchNow = sp => yields.get(sp).reduce((a, [id, n]) => a + n * (unit(id) + bonus(id)), 0);
  const steps = []; let stuck = null, cost = 0;
  const ranks = [];
  for (const k of FISH.ranks) if (from < k.cap - 75 + 1 && end > k.cap - 75) { const c = fishRankCost(k, book); ranks.push({ ...k, at: k.cap - 75, cost: c }); cost += c; }
  if (from <= 1) cost += 100; // Apprentice Fishing
  let last = null;
  for (let s = from; s < end; s++) {
    const cpp = catchesPerPoint(FISH, s);
    const opts = lureOptions(FISH, book, s);
    let best = null, here = null;
    const perCatch = new Map(spots.map(sp => [sp, perCatchNow(sp)]));
    for (const sp of spots) for (const o of opts) {
      const p = catchChance(sp, s + Number(EFF_POLE ?? state.pole ?? 0) + o.bonus);
      if (p <= 0) continue;
      const casts = cpp / p, hours = casts * sec / 3600;
      const c = { sp, o, p, casts, hours, value: cpp * perCatch.get(sp), lure: hours * o.perHour };
      c.score = hours * hourValue + c.lure - c.value;
      if (!best || c.score < best.score) best = c;
      if (last && last.sp === sp && (!here || c.score < here.score)) here = c;
    }
    if (!best) { stuck = s; break; }
    // moving to another spot has to be worth it: 15% better per point, and at least half a minute of your time
    if (here && here.sp !== best.sp && here.score - best.score < Math.max(Math.abs(best.score) * FISH_STICK, hourValue / 120, 20)) best = here;
    const rankBreak = [75, 150, 225].includes(s) && last && last.from < s;
    if (!last || last.sp !== best.sp || (last.o.lure?.id ?? 0) !== (best.o.lure?.id ?? 0) || rankBreak) {
      last = { fish: true, sp: best.sp, o: best.o, from: s, to: s, casts: 0, catches: 0, hours: 0, lureCost: 0, lures: 0, p: best.p, items: new Map(), vendor: 0, ah: 0, onAh: 0, kept: 0, used: new Map() };
      steps.push(last);
    }
    last.to = s + 1; last.casts += best.casts; last.catches += cpp; last.hours += best.hours; last.lureCost += best.lure;
    if (best.o.lure) last.lures += best.hours * 60 / best.o.lure.mins;
    last.pEnd = best.p;
    for (const [id, n] of yields.get(best.sp)) if (cookLeft.has(id)) cookLeft.set(id, cookLeft.get(id) - n * cpp);
  }
  for (const st of steps) {
    st.lures = Math.ceil(st.lures); st.lureCost = st.o.lure ? st.lures * st.o.price : 0; cost += st.lureCost;
    for (const [id, n] of yields.get(st.sp)) { const u = Math.round(n * st.catches); if (u > 0) st.items.set(id, u); }
  }
  return { steps, ranks, cost, stuck, from, to, end, capped: end < to ? end : null, hours: steps.reduce((a, x) => a + x.hours, 0), casts: steps.reduce((a, x) => a + x.casts, 0), catches: steps.reduce((a, x) => a + x.catches, 0), sec };
}

// `future`: reagents (item id -> units) a first pass of the route used. Crafting those for skill-ups
// counts at what buying them would cost, and later steps use them up ("keep N for later"), like the
// written guides do with grinding stones, bolts and blasting powder.
// `usage`: skill points each recipe got in the first pass. A pattern or tool bought for a recipe is
// spread over those points (at least 1), so a pattern bought for 2 crafts carries its full price.
// `opts.deScore`: false picks recipes as if nothing could be disenchanted; what they make still is when that pays more.
// `opts.de`: false = disenchant nothing (what render() compares with).
// `opts.mode`: "afk" or "profit" (see AFK_STICK; render() also plans "profit" to compare). `opts.merge`: skill
// point -> recipe id, from the first pass: points of a tiny step that a neighbouring step's recipe takes over.
function plan(future = null, usage = null, cookWant = null, { mode = state.mode, merge = null, sell = null, deScore = true, de = true } = {}) {
  const afk = mode !== "profit", quick = mode === "quick", budget = mode === "budget"; // "quick" and "budget" use the "afk" step machinery
  sell = quick ? "ah" : sell ?? state.sell;
  const trace = afk ? new Map() : null; // skill point -> {runs: recipe id -> cost per point, penalty} (for merging)
  const spread = r => Math.max(1, usage ? usage.get(r.id) ?? ONCE_SPREAD : ONCE_SPREAD);
  const prof = profData();
  BOOK0 = makeBook(PRICES, state.faction, state.neutral);
  const book = makeBook(PRICES, state.faction, state.neutral);
  const makers = new Map();
  const helpers = state.mining && prof.name !== "Mining" ? REC.professions.find(p => p.name === "Mining").recipes.map(r => ({ ...r, helper: true })) : [];
  for (const r of [...prof.recipes, ...helpers]) if (r.item) (makers.get(r.item) || makers.set(r.item, []).get(r.item)).push(r);
  const learned = new Map(); // recipe id -> pattern info (charged once)
  const steps = []; const shopping = new Map(); let total = 0, stuck = null;
  const patterns = []; // patterns the route buys: [{r, pc, at}] (shopping list and export)
  const sales = saleModel(BOOK0, quick, de && sell === "ah"); // vendor / "ignore sales" plans don't disenchant
  sales.sell = sell;
  let resaleVendor = 0, resaleAh = 0;
  let ownedVend = 0, ownedAh = 0; // what the owned materials the route uses would have sold for (profit subtracts it)
  const demand = new Map(); // reagents this route uses (for the next pass)
  const futureLeft = future ? new Map(future) : null;
  const timeCost = budget ? 0 : Math.max(0, Number(state.time) || 0) * 100; // silver per craft -> copper ("Least gold": gold only)
  // Buying a reagent vs crafting it (a bolt from cloth) always counts the time per craft, in every mode, and at
  // least INTERMEDIATE_MIN: a craft that saves a copper over buying isn't worth the clicks. Skill-up steps that
  // craft bolts are separate and unaffected.
  const craftTime = Math.max(INTERMEDIATE_MIN, Math.max(0, Number(state.time) || 0) * 100);

  // --- inventory: what earlier steps made; later steps use it before buying more ---------------
  // Each lot remembers the sale credit already counted for it, so using it undoes that credit.
  const lots = new Map(); // item id -> [{st, n, vend, ah, onAh}] (credit per unit)
  seedOwned(lots); // "Materials I already have": first in line, so every step uses them before buying
  // They cost no gold, but using one gives up selling it: scoring counts what selling it would pay
  // (AH up to demand in AH mode, else vendor), so the route doesn't pick a recipe just to burn them.
  for (const [id, ls] of lots) for (const l of ls) if (l.owned) {
    const v = sales.value(id, l.n, false);
    l.wAh = v.ah / l.n; l.wVend = v.vendor / l.n;
    l.worth = sell === "ah" ? l.wAh : l.wVend;
  }
  const inv = {
    qty: id => (lots.get(id) || []).reduce((a, l) => a + l.n, 0),
    // what a unit is worth if kept and sold instead (the cost of using it)
    // Caught fish in "Fishing + Cooking" (with "cook what I catch" on) count at their vendor price, so the
    // route cooks them; the totals still subtract what selling them raw would have paid.
    value: id => { const l = (lots.get(id) || []).find(x => x.n > 0); return !l ? 0 : lotUnit(l); },
    // total value of the next n units, in the order takeInv uses them (owned lots first, then step output)
    valueOf: (id, n) => {
      let sum = 0;
      for (const l of lots.get(id) || []) { if (n <= 0) break; const k = Math.min(n, l.n); if (k > 0) { sum += k * lotUnit(l); n -= k; } }
      return sum;
    },
  };
  function lotUnit(l) { return l.owned ? l.worth || 0 : l.fish && state.cookCatch ? l.vend : sell === "ah" ? l.ah : sell === "vendor" ? l.vend : 0; }
  function takeInv(id, n, user) {
    for (const l of lots.get(id) || []) {
      if (n <= 0) break;
      const k = Math.min(n, l.n); if (!k) continue;
      l.n -= k; n -= k;
      l.st.vendor -= k * l.vend; l.st.ah -= k * l.ah; l.st.onAh -= k * l.onAh;
      resaleVendor -= k * l.vend; resaleAh -= k * l.ah;
      if (l.de && !l.owned) { l.st.de -= k * l.de; l.st.deGold -= k * l.deGold; }
      if (!l.owned) sales.unsell(id, k, k * l.onAh, k * (l.de || 0), k * (l.deGold || 0)); // your own materials were never counted as sold
      l.st.kept += k;
      if (l.owned) {
        takeOwned(l.st, user, id, k);
        ownedVend += k * l.wVend; ownedAh += k * l.wAh;
        if (user) { user.ownVend = (user.ownVend || 0) + k * l.wVend; user.ownAh = (user.ownAh || 0) + k * l.wAh; }
      }
      else if (user && user !== l.st) user.used.set(id, (user.used.get(id) || 0) + k);
    }
  }
  // the output of n crafts of a step goes to the inventory, counted as sold unless a later step uses it
  function sellOutput(st, n) {
    if (!st.r.item || n <= 0) return;
    const units = st.r.qty * n;
    const v = sales.value(st.r.item, units, true);
    st.vendor += v.vendor; st.ah += v.ah; st.onAh += v.onAh; st.de += v.de; st.deGold += v.deGold;
    resaleVendor += v.vendor; resaleAh += v.ah;
    (lots.get(st.r.item) || lots.set(st.r.item, []).get(st.r.item)).push({ st, n: units, vend: v.vendor / units, ah: v.ah / units, onAh: v.onAh / units, de: v.de / units, deGold: v.deGold / units });
    if (futureLeft?.has(st.r.item)) futureLeft.set(st.r.item, Math.max(0, futureLeft.get(st.r.item) - units));
  }
  // An intermediate the route needs later is worth what buying it would cost (slightly less).
  const replaceUnit = id => {
    const c = [minPrice(BOOK0, id), ITEMS[id]?.v].filter(x => x != null);
    return c.length ? Math.floor(Math.min(...c) * 0.9) : 0;
  };
  // Credit per craft for the result of n crafts of r costing `cost` each, in the chosen selling mode. Vendor
  // credit is capped so "almost free" crafts don't win with 100 green crafts per point; AH credit is limited
  // by what the market can absorb. An intermediate later steps need is worth what buying it would cost.
  function credit(r, cost, n) {
    let back = 0;
    if (r.item && sell !== "none") {
      const v = sales.value(r.item, r.qty * n, false, deScore);
      back = sell === "ah" && v.onAh + v.de > 0 ? v.ah / n : Math.min(v.vendor / n, cost * 0.75);
      // "quick": gold that comes back later is worth less; QUICK_SLOW of the AH sale per day it takes to sell
      if (quick && v.onAh > 0) back -= v.onAh * v.unit * QUICK_SLOW * v.days / n;
      if (quick && v.de > 0) back -= Math.min(v.deGold, v.deWait * QUICK_SLOW) / n;
      // "budget": material cost leads, sales count only BUDGET_CREDIT
      if (budget) back *= BUDGET_CREDIT;
    }
    const left = r.item ? futureLeft?.get(r.item) || 0 : 0;
    if (left > 0) {
      const units = r.qty * n, u = Math.min(units, left), rep = replaceUnit(r.item);
      if (rep) back = Math.max(back, Math.min(cost, (u * rep + (units - u) * (back / r.qty)) / n));
    }
    return back;
  }

  // --- tools -----------------------------------------------------------------------------
  const owned = new Set();
  const hasTool = c => toolOptions(c).some(id => owned.has(id));
  function toolGet(ctx, c) {
    let best = null;
    for (const id of toolOptions(c)) {
      if (!toolUsable(id, prof.name, ctx.skill)) continue;
      const a = acquire(ctx, id, 1, 0, !!REC.tools?.items?.[id]?.bop); // bind-on-pickup tools can't come from the AH
      if (a && (!best || a.cost < best.cost)) best = { ...a, id };
    }
    return best;
  }
  // one-time cost of the tools r needs that the route doesn't have yet; null = can't get one
  function toolsNeeded(ctx, r) {
    let cost = 0; const gets = [];
    for (const c of r.tools || []) {
      if (hasTool(c)) continue;
      const g = toolGet(ctx, c); if (!g) return null;
      cost += g.cost; gets.push([c, g]);
    }
    return { cost, gets };
  }

  // carry out an acquire() plan: take from inventory, buy from AH / vendor; returns the gold spent
  // (items from inventory cost no gold, their lost sale credit is handled by takeInv)
  function applyPlan(a, s, user) {
    let invCost = 0;
    for (const [kind, iid, qq, ic, via] of a.plan) { // via: the intermediate this part makes (a bolt from cloth)
      if (kind === "craft") { const st = recipeById(iid)?.needs; if (st && user) { const m = (user.subNeeds ||= new Map()); (m.get(st) || m.set(st, new Set()).get(st)).add(ITEMS[recipeById(iid).item]?.n || recipeById(iid).name); } continue; } // a bar smelted at a Forge
      if (kind === "inv") { takeInv(iid, qq, user); invCost += ic || 0; continue; }
      const e = shopping.get(iid) || { id: iid, ah: 0, vendor: 0, pre: 0, ahGold: 0, top: 0, vendGold: 0 };
      let paid = 0;
      if (kind === "ah") {
        // what these units cost and the dearest one: the "pay up to" price on the shopping list
        let left = qq;
        for (const [u, q, nt] of book[iid] || []) { const k = Math.min(left, q); paid += k * u; e.top = Math.max(e.top, u); if (nt) e.neutral = (e.neutral || 0) + k; left -= k; if (left <= 0) break; }
        e.ahGold += paid;
        consume(book, iid, qq);
      } else if (kind === "vendor") { paid = qq * (ITEMS[iid]?.v || 0); e.vendGold += paid; }
      // the step's own reagents: average price paid per unit, shown next to each reagent in the steps table
      if (user && via == null) { const m = (user.paid ||= new Map()), x = m.get(iid) || { n: 0, g: 0 }; x.n += qq; x.g += paid; m.set(iid, x); }
      e[kind] += qq; if (s < 225) e.pre += qq; // bought before Artisan (level 35)
      // what it's for: an intermediate made from it, or the step's own craft ("for Bolt of Silk Cloth, 100–118")
      // via: made inside this purchase (a bolt from cloth); else the step's own craft (counts only if later steps use it)
      const forId = via ?? user?.r?.item; if (forId) (e.for ||= new Map()).set(forId, (e.for.get(forId) || via != null));
      shopping.set(iid, e);
    }
    return a.cost - invCost;
  }
  // buy + consume reagents for n crafts of r at skill s; returns gold spent
  function craft(r, n, s, st) {
    let spent = 0;
    for (let k = 0; k < n; k++) {
      const ctx2 = { book, makers, skill: s, inv, hasTool, time: craftTime };
      for (const [id, q] of r.reagents) {
        const fromInv = Math.min(q, inv.qty(id)); // what the inventory covers isn't demand for the next pass
        if (q > fromInv) demand.set(id, (demand.get(id) || 0) + q - fromInv);
        const a = acquire(ctx2, id, q);
        if (a) spent += applyPlan(a, s, st);
      }
    }
    return spent;
  }
  // close a step: buy whatever whole crafts its expected count still needs
  function settle(st) {
    if (!st) return;
    const need = Math.max(1, Math.round(st.exp)) - st.crafts;
    if (need > 0) {
      const spent = craft(st.r, need, st.to - 1, st);
      st.crafts += need; st.cost += spent; total += spent; sellOutput(st, need);
    }
  }

  // --- fishing: the route's catches are sold like crafts, or kept for cooking ---------------------
  const fish = fishMode() ? fishRoute(sales, futureLeft, cookWant) : null;
  if (fish) {
    total += fish.cost;
    for (const st of fish.steps) for (const [id, units] of st.items) {
      if (units <= 0) continue;
      const v = sales.value(id, units, true);
      st.vendor += v.vendor; st.ah += v.ah; st.onAh += v.onAh;
      resaleVendor += v.vendor; resaleAh += v.ah;
      (lots.get(id) || lots.set(id, []).get(id)).push({ st, n: units, vend: v.vendor / units, ah: v.ah / units, onAh: v.onAh / units, fish: true });
    }
  }

  const end = state.prof === FISHING ? 0 : Math.min(300, state.to, levelCap());
  // points from s that r can be crafted for before it needs more than MAX_CRAFTS_PER_POINT crafts a point (at least 1)
  const reach = (r, s) => Math.max(1, Math.min(end, Math.ceil(r.grey - (r.grey - r.yellow) / (MAX_CRAFTS_PER_POINT * r.ups))) - s);
  const rankFees = []; // [{name, cap, fee}] rank training paid along the route (null = not a trainer fee, e.g. a book)
  if (state.from <= 1 && REC.ranks?.[prof.name]?.Apprentice) total += REC.ranks[prof.name].Apprentice;
  for (let s = Math.max(1, state.from); s < end; ) {
    const ctx = { book, makers, skill: s, inv, hasTool, time: craftTime };
    let best = null, bestFast = null, cur = null;
    const cands = []; // every usable recipe at this point (for the step's alternative)
    const prev = steps[steps.length - 1];
    for (const r of prof.recipes) {
      if (r.learn > s || s >= r.grey || !allowed(r)) continue;
      const c = chance(r, s); if (c <= 0) continue;
      let cost = 0, plan = [];
      for (const [id, q] of r.reagents) {
        const a = acquire(ctx, id, q);
        if (!a) { cost = null; break; }
        cost += a.cmp; plan = plan.concat(a.plan); // incl. the time of crafting intermediates
      }
      if (cost == null) continue;
      const tools = r.tools ? toolsNeeded(ctx, r) : null;
      if (r.tools && !tools) continue; // needs a tool the route can't get yet
      const back = credit(r, cost, 1);
      const pat = learned.has(r.id) ? 0 : patternCost(book, r).cost;
      // cost per skill point. A profitable craft (net < 0) is scored by its profit per craft, not divided by
      // the skill-up chance, otherwise low-chance green recipes would look "better" the less they level you.
      const net = cost - back;
      const once = pat + (tools?.cost || 0); // pattern + tools: paid once
      const run = ((net >= 0 ? net / c : net) + timeCost / c) / r.ups; // per point, without one-time costs
      const per = run + once / spread(r); // one-time costs spread over the points this recipe gets
      const cand = { r, per, run, once, cost, back, c, plan, tools, slow: 1 / (c * r.ups) > MAX_CRAFTS_PER_POINT };
      if (afk) {
        // The run this recipe can still cover (until it gets slow, at most AFK_HORIZON points) and its average
        // cost per point over it, buying the whole run's reagents from the order book at once: a recipe whose
        // reagents run out (or get dear) after a few crafts covers fewer points, and its output what the AH takes.
        const h = Math.min(reach(r, s), AFK_HORIZON);
        let n0 = 0; // expected crafts over those h points
        for (let k = s; k < s + h; k += r.ups) n0 += 1 / (k === s ? c : Math.max(chance(r, k), 1 / MAX_CRAFTS_PER_POINT / r.ups));
        let n = Math.max(1, Math.round(n0)), runCost = null;
        for (; n > 1; n = Math.floor(n / 2)) {
          runCost = 0;
          for (const [id, q] of r.reagents) { const a = acquire(ctx, id, q * n); if (!a) { runCost = null; break; } runCost += a.cmp; }
          if (runCost != null) break;
        }
        if (n <= 1) { n = 1; runCost = cost; }
        // AH sales are an estimate (and selling is work): in this mode they count AFK_RISK less
        const cred = credit(r, runCost / n, n), net1 = runCost / n - cred * (sell === "ah" ? 1 - AFK_RISK : 1), cpp = n0 / h; // per craft; crafts per point
        cand.len = n < n0 ? Math.max(1, Math.floor(h * n / n0)) : h;
        cand.avg = (net1 >= 0 ? net1 * cpp : net1 / r.ups) + timeCost * cpp;
        cand.gross = (runCost / n + timeCost) * cpp; // what you spend per point, before sale credit: the switching scale
        cand.onceShare = once / Math.max(1, usage?.get(r.id) ?? cand.len);
      }
      // made from fish you caught (Fishing + Cooking): every fish it needs is in the catch you're carrying
      cand.ownFish = !!fish && r.reagents.some(([id]) => FISH_IDS.has(id)) && r.reagents.every(([id, q]) => !FISH_IDS.has(id) || inv.qty(id) >= q);
      cands.push(cand);
      if (!best || per < best.per) best = cand;
      if (!cand.slow && (!bestFast || per < bestFast.per)) bestFast = cand;
      if (prev && prev.r === r) cur = cand;
    }
    // Skip recipes that need more than MAX_CRAFTS_PER_POINT crafts per point while a faster one exists.
    if (afk && bestFast) best = bestFast;
    // "Cook the fish I catch first": a recipe made from your catch beats anything bought, as long as it still
    // gives skill-ups (and isn't a slow one in "afk" mode)
    if (fish && state.cookCatch) {
      const own = cands.filter(x => x.ownFish && !(afk && x.slow));
      if (own.length) {
        best = own.reduce((a, x) => x.per < a.per ? x : a);
        if (cur && !cur.ownFish) cur = null;
      }
    }
    // "afk": pick by the average cost over the run a recipe can cover plus a switch penalty spread over that
    // run, and keep the current recipe unless another one is much cheaper for a long run (see AFK_STICK).
    const hinted = merge?.has(s) ? cands.find(x => x.r.id === merge.get(s)) : null;
    if (hinted) best = hinted; // the first pass merged a tiny step here
    else if (afk && best && !(fish && state.cookCatch && best.ownFish)) {
      // slow recipes are skipped while a fast one exists that costs at most AFK_SLOW times as much
      // Money is compared on the scale of what a point costs to craft (gross, before sale credit), so a
      // profitable recipe isn't dropped for one that makes a few silver more.
      const minOf = (list, f) => Math.min(...list.map(f));
      const fast = cands.filter(x => !x.slow);
      const all = minOf(cands, x => x.avg + x.onceShare), scale0 = Math.max(stickMin(s), minOf(cands, x => x.gross));
      const fastOnly = fast.length > 0 && minOf(fast, x => x.avg + x.onceShare) - all <= scale0 * (AFK_SLOW - 1);
      const pool = fastOnly ? fast : cands;
      const scale = Math.max(stickMin(s), minOf(pool, x => x.gross)); // what a point costs at this skill
      const penalty = scale * (budget ? BUDGET_SWITCH : AFK_SWITCH); // what one more step "costs"
      const score = x => x.avg + x.onceShare + penalty / x.len;
      best = pool.reduce((a, x) => score(x) < score(a) ? x : a);
      if (cur && cur !== best && !(cur.slow && fastOnly)) {
        const gain = cur.avg - (best.avg + best.onceShare); // saved per skill point by switching
        const worthIt = gain > scale * AFK_STICK && best.len >= Math.min(budget ? BUDGET_MIN_RUN : AFK_MIN_RUN, cur.len, end - s)
          && gain * best.len > penalty;
        if (!worthIt) best = cur;
      }
      trace.set(s, { runs: new Map(cands.map(x => [x.r.id, x.run])), penalty });
    }
    if (!best) {
      // which reagents ran out?
      const miss = new Map();
      for (const r of prof.recipes) {
        if (r.learn > s || s >= r.grey || !allowed(r)) continue;
        for (const [id, q] of r.reagents) if (!acquire(ctx, id, q)) miss.set(id, (miss.get(id) || 0) + 1);
      }
      stuck = { s, miss: [...miss.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id) };
      break;
    }
    const { r } = best;
    // runner-up at this point: the cheapest other recipe (a fast one in "afk" mode)
    const others = cands.filter(x => x.r !== r);
    const pool = afk && others.some(x => !x.slow) ? others.filter(x => !x.slow) : others;
    const alt = pool.reduce((a, x) => !a || x.per < a.per ? x : a, null);
    let patPaid = 0;
    if (!learned.has(r.id)) {
      const pc = patternCost(book, r); learned.set(r.id, pc);
      if (pc.cost) { total += pc.cost; patPaid = pc.cost; if (pc.how === "ah") consume(book, pc.id, 1); }
      if (pc.how === "ah" || pc.how === "vendor") patterns.push({ r, pc, at: s });
      if (pc.how === "owned") takeOwned(BAGS, null, pc.id, 1); // "have 1" on the list, not "not used"
    }
    // get the tools this recipe needs (once): buy them, or craft them with this profession
    const got = [];
    for (const [c, g] of best.tools?.gets || []) {
      if (hasTool(c)) continue;
      const cash = applyPlan(g, s, null);
      total += cash; owned.add(g.id);
      got.push({ id: g.id, c, cost: cash, how: g.plan.find(x => x[0] !== "inv")?.[0] || "inv" });
    }
    let last = steps[steps.length - 1];
    const rankBreak = last && last.from < s && RANKS.some(k => k.cap === s); // train here: start a new step
    for (const k of RANKS) if (s >= k.cap && state.from < k.cap && !rankFees.some(f => f.name === k.name)) {
      const bookRank = RANK_BOOKS[prof.name]?.[k.name];
      const fee = REC.ranks?.[prof.name]?.[k.name] ?? bookRank?.cost;
      rankFees.push({ name: k.name, cap: k.cap, fee: fee ?? null, book: bookRank?.id });
      if (fee) total += fee;
    }
    if (!last || last.r !== r || rankBreak) {
      settle(last);
      last = { r, from: s, to: s, crafts: 0, cost: 0, exp: 0, vendor: 0, ah: 0, onAh: 0, de: 0, deGold: 0, pattern: learned.get(r.id), kept: 0, used: new Map(), toolsGot: [], once: 0, patPaid: 0 };
      steps.push(last);
    }
    last.toolsGot.push(...got);
    // one-time costs belong to the step that pays them, so its cost and profit are honest
    const toolPaid = got.reduce((a, t) => a + t.cost, 0);
    last.cost += patPaid + toolPaid; last.once += patPaid + toolPaid; last.patPaid += patPaid;
    // the step's alternative: the runner-up at its first point; add up what it would cost over the step
    if (!last.alt && alt) last.alt = { r: alt.r, extra: 0, pts: 0, once: alt.once, slow: alt.slow, c: alt.c };
    if (last.alt) {
      const a = cands.find(x => x.r === last.alt.r);
      if (a) { last.alt.extra += (a.run - best.run) * r.ups; last.alt.pts += r.ups; }
    }
    // buy the whole crafts this step has "earned" so far, so later prices reflect what we bought
    last.exp += 1 / best.c; last.to = s + r.ups;
    const due = Math.floor(last.exp + 1e-9) - last.crafts;
    if (due > 0) {
      const spent = craft(r, due, s, last);
      last.crafts += due; last.cost += spent; total += spent; sellOutput(last, due);
    }
    s += r.ups;
  }
  settle(steps[steps.length - 1]);
  // "afk": a tiny step (under AFK_MERGE points) goes to the step before or after it when that recipe could
  // cover those points for less extra than a switch costs; the next pass crafts it there instead.
  let mergeOut = null;
  if (afk) {
    mergeOut = new Map(merge || []);
    steps.forEach((st, i) => {
      if (st.to - st.from >= AFK_MERGE) return;
      let pick = null;
      for (const nb of [steps[i - 1], steps[i + 1]]) {
        if (!nb || nb.r === st.r) continue;
        let extra = 0, pen = Infinity, pts = [];
        for (const [k, t] of trace) {
          if (k < st.from || k >= st.to) continue;
          const a = t.runs.get(nb.r.id), b = t.runs.get(st.r.id);
          if (a == null || b == null) { pts = null; break; }
          extra += (a - b) * st.r.ups; pen = Math.min(pen, t.penalty); pts.push(k);
        }
        if (pts?.length && extra <= pen && (!pick || extra < pick.extra)) pick = { extra, pts, id: nb.r.id };
      }
      if (pick) for (const k of pick.pts) mergeOut.set(k, pick.id);
    });
  }
  // Gold you need on hand: costs are paid as the route goes (rank fees when it reaches their cap), and each
  // step's sales (in the selling mode) come back before the next step starts. The highest point is the start-up gold.
  let peak = REC.ranks?.[prof.name]?.Apprentice && state.from <= 1 ? REC.ranks[prof.name].Apprentice : 0, cash = peak;
  const feesLeft = rankFees.filter(f => f.fee);
  for (const st of steps) {
    while (feesLeft.length && st.from >= feesLeft[0].cap) cash += feesLeft.shift().fee;
    cash += st.cost; peak = Math.max(peak, cash);
    cash -= sell === "ah" ? st.ah : sell === "vendor" ? st.vendor : 0;
  }
  for (const f of feesLeft) { cash += f.fee; peak = Math.max(peak, cash); }
  const sellList = [...sales.made.entries()].filter(([, m]) => m > 0).map(([id, made]) => {
    const n = sales.sold.get(id) || 0, unit = sales.ahUnit(id), vend = ITEMS[id]?.s || 0;
    const d = sales.deMade.get(id), de = Math.round(d?.n || 0), deGold = de ? d.gold : 0;
    return { id, made, n, de, deGold, unit, list: sales.listAt(id), vend, stat: sales.stat(id), value: n * (unit || 0) + deGold + (made - n - de) * vend };
  }).sort((a, b) => b.value - a.value);
  // what the disenchanted crafts turn into on average, and how much of it the AH takes
  const matList = [...sales.mats.entries()].filter(([, q]) => q >= 0.05).map(([id, qty]) => ({ id, qty, n: Math.min(qty, Math.max(0, sales.cap(id) - (sales.sold.get(id) || 0))), unit: sales.ahUnit(id), list: sales.listAt(id), stat: sales.stat(id) }))
    .sort((a, b) => b.n * (b.unit || 0) - a.n * (a.unit || 0));
  const deGold = sellList.reduce((a, e) => a + e.deGold, 0);
  // AH sales (within the selling time) and what is vendored, over everything the route sells
  const ahIncome = sellList.reduce((a, e) => a + e.n * (e.unit || 0), 0) + deGold, vendorRest = sellList.reduce((a, e) => a + (e.made - e.n - e.de) * e.vend, 0);
  const capped = state.prof === FISHING ? null : !stuck && end < Math.min(300, state.to) ? end : null; // character level stops the route
  const feeOf = name => rankFees.find(f => f.name === name);
  // Fishing + Cooking: cooking steps that buy their reagents where a fish recipe would also give skill-ups:
  // the fishing route of the next pass tries to catch those fish (see fishRoute's cookWant).
  let fishWant = null;
  if (fish && state.cookCatch) {
    fishWant = new Map();
    const fishRecipes = prof.recipes.filter(r => allowed(r) && r.reagents.some(([id]) => FISH_IDS.has(id)));
    for (const st of steps) {
      if (st.r.reagents.some(([id]) => FISH_IDS.has(id)) || !st.crafts) continue;
      const perCraft = st.cost / st.crafts;
      for (let k = st.from; k < st.to; k++) {
        let br = null, bc = 0;
        for (const r of fishRecipes) { if (r.learn > k || k >= r.grey) continue; const c = chance(r, k); if (c > bc) { bc = c; br = r; } }
        if (!br) continue;
        const [fid, q] = br.reagents.find(([id]) => FISH_IDS.has(id));
        const w = fishWant.get(fid) || fishWant.set(fid, { n: 0, v: 0 }).get(fid);
        w.v = (w.v * w.n + perCraft / bc) / (w.n + q / bc); w.n += q / bc;
      }
    }
  }
  return { fish, fishWant, merge: mergeOut, steps, shopping: [...shopping.values()], patterns, total, peak: fish ? total : peak, resaleVendor, resaleAh, ownedVend, ownedAh, ahIncome, vendorRest, matList, deGold, ahUnit: sales.ahUnit, rate: sales.rate, sell, stuck, capped, rankFees, feeOf, book, sellList, salesInfo: sales.info, stat: sales.stat, trend: sales.trend, supplyDays: sales.supplyDays, demand,
    usage: steps.reduce((m, st) => m.set(st.r.id, (m.get(st.r.id) || 0) + (st.to - st.from)), new Map()) };
}

// Profit / loss: positive (green, "+") when you make money, negative (red, "−") when you lose it.
const pl = c => c == null || !isFinite(c) ? "—"
  : `<span class="${Math.round(c) > 0 ? "pos" : Math.round(c) < 0 ? "neg" : ""}">${Math.round(c) > 0 ? "+" : ""}${gold(c)}</span>`;

// Vendor and AH value of a step's crafts, side by side, each with the step's profit / loss under it.
const perDay = n => n >= 10 ? Math.round(n).toLocaleString("en-GB") : n >= 1 ? n.toFixed(1) : n > 0 ? n.toFixed(2) : "0";
function sellInfo(st, p) {
  if (!st.r.item) return null;
  const ahBetter = st.ah > st.vendor;
  const made = st.r.qty * st.crafts, rate = p.stat(st.r.item).perDay;
  const de = Math.round(st.de || 0);
  const note = (de ? `${de}/${made} disenchanted · ` : "") + (!p.salesInfo.ok ? (st.onAh ? `${st.onAh}/${made} on AH · guess from listings${st.ah > st.cost ? ' · <span class="profit">profit</span>' : ""}` : "not listed")
    : st.onAh ? `${st.onAh}/${made} on AH · ~${perDay(rate)}/day off the AH${st.ah > st.cost ? ' · <span class="profit">profit</span>' : ""}`
    : rate > 0 ? `~${perDay(rate)}/day off the AH${de ? "" : ", not above vendor"}` : "none sold");
  const tr = p.trend(st.r.item);
  const falling = tr && tr.perDay < -0.03 ? ` · price falling ${trendLabel(tr, true)}, priced for when you'd sell` : "";
  return { ahBetter, vendorBetter: !ahBetter && st.vendor > 0, note: note + falling, speed: state.mode === "quick" ? sellSpeed(st, p) : "" };
}
// "Fast AH sales": how long the step's AH units take to sell at your share of what the AH takes a day
const sellHours = (n, rate) => { const h = n / rate * 24; return h < 1 ? "under an hour" : `~${Math.round(h)} h`; };
function sellSpeed(st, p) {
  const forSale = Math.round(st.r.qty * st.crafts - st.kept), onAh = Math.round(st.onAh), rate = p.rate(st.r.item), de = Math.round(st.de || 0);
  if (forSale <= 0) return "";
  if (!onAh && de) return de < forSale ? `vendor the other ${forSale - de}` : "";
  if (!onAh) return "vendor it: the AH won't take it within a day";
  const when = rate ? ` in ${sellHours(onAh, rate)}` : " (guess from listings)";
  if (de) return `${onAh} sell on the AH${when}${forSale - de - onAh > 0 ? `, vendor the other ${forSale - de - onAh}` : ""}`;
  return onAh < forSale ? `${onAh} of ${forSale} sell on the AH${when}, vendor the rest` : `sells on the AH${when}`;
}
// Steps whose crafts pay more disenchanted: the row says how many, the details what comes out and what each way pays.
const deShown = (st, p) => p.sell === "ah" && Math.round(st.de || 0) > 0;
function deAct(st) {
  const n = Math.round(st.de), all = n >= Math.round(st.r.qty * st.crafts - st.kept);
  return `<span class="act-keep">Disenchant ${all ? (n === 1 ? "it" : `all ${n}`) : `${n} of them`} for ${REC.disenchant[ITEMS[st.r.item].de].slice(0, 2).map(([m]) => esc(ITEMS[m]?.n || m)).join(" / ")}</span>`;
}
const deText = id => REC.disenchant[ITEMS[id].de].map(([m, pct, lo, hi]) => `${pct}% ${lo === hi ? lo : `${lo}–${hi}`} × ${wh(m, ITEMS[m]?.n || m)}`).join(", ");
function deFact(st, p) {
  const id = st.r.item, it = ITEMS[id], ah = p.ahUnit(id), onAh = Math.round(st.onAh);
  const vend = it.s ? `${gold(it.s)} at a vendor` : "no vendor price";
  const than = onAh ? `the AH should take only ${onAh} (${gold(ah)} each); the rest would get ${vend}` : `instead of ${ah != null ? `${gold(ah)} on the AH` : "no AH price"}, ${vend}`;
  return `<div class="better"><span class="k">Disenchant (est.)</span><span>${gold(st.deGold / st.de)} each on average</span>
    <small>${deText(id)}</small><small>${than}${it.bop ? " · binds to you, so this character must disenchant it" : ""}</small></div>`;
}
// "Alternative" fact in a step's details: the runner-up recipe and what using it would change.
function altFact(st) {
  const a = st.alt; if (!a || !a.pts) return "";
  const r = a.r;
  const reag = r.reagents.map(([id, q]) => `${q} × ${esc(ITEMS[id]?.n || id)}`).join(", ");
  const diff = Math.round(a.extra);
  const stepPts = st.to - st.from;
  const span = a.pts < stepPts ? `over the ${a.pts} of ${stepPts} points where it still gives skill-ups` : `over these ${a.pts} points`;
  const cost = diff >= 0 ? `about ${gold(diff)} more ${span}` : `about ${gold(-diff)} cheaper ${span}; the route stays on one recipe rather than switching for a small saving`;
  const extras = [
    a.once > 0 ? `+ ${gold(a.once)} once for its ${r.source === "item" ? "pattern" : "tools"}` : "",
    r.source === "item" && !(a.once > 0) ? patternText(r, patternCost(BOOK0, r)) : "",
    a.c < 1 ? `${(1 / a.c).toFixed(1)} crafts per point` : "",
  ].filter(Boolean).join(" · ");
  return `<div class="alt-fact"><span class="k">Alternative</span><span>${r.item ? wh(r.item, r.name) : esc(r.name)}</span>
    <small>${reag}</small><small>${cost}${extras ? " · " + extras : ""}</small>
    <button class="chip" data-ex="${st.r.id}" title="Excludes ${esc(st.r.name)} from the whole route and re-plans">Use it instead</button></div>`;
}
// How a step's recipe is learned. The row only tags patterns (something you have to get); trainer and
// starting recipes, and the skill a pattern is usable from, are in the details (learnText).
function learnTag(st) {
  const gate = gateText(st);
  return (gate ? ` <span class="tag gate" title="${esc(gate.long)}">⚠ ${esc(gate.short)}</span>` : "") + patTag(st);
}
// Steps you can't do by just paying: a quest-reward pattern, or a specialization learned from a quest chain.
function gateText(st) {
  const r = st.r;
  if (r.spec) return { short: `${specName(r.spec)} only`.toUpperCase(), long: `Needs the ${specName(r.spec)} specialization, learned from a quest chain` };
  if (r.teach) return { short: "SPECIAL TRAINER", long: `Ordinary trainers don't teach it: ${teachText(r)}` };
  const rep = r.source !== "item" ? null : st.pattern?.how === "vendor" ? r.src.rep : st.pattern?.how === "ah" ? ITEMS[st.pattern.id]?.rep : null;
  if (rep) return { short: `${rep[0]} ${rep[1]}`.toUpperCase(), long: `The pattern needs ${repText(rep)}` };
  if (r.source === "item" && st.pattern?.how === "quest") return { short: "QUEST", long: `The pattern is a reward from the quest "${r.src.quest}"` };
  return null;
}
// Crafting station the recipe needs (rare ones in red): you can't craft it anywhere else.
function stationTag(n) {
  return ` <span class="tag ${RARE_STATIONS.has(n) ? "gate" : "station"}" title="${esc(stationNote(n))}">⚠ ${esc(n)}</span>`;
}
function patTag(st) {
  const r = st.r;
  if (r.source !== "item" || st.pattern?.how === "quest") return "";
  const price = st.patPaid ? "pattern " + gold(st.patPaid) : st.pattern?.unknown ? "pattern: price unknown" : st.pattern?.how === "quest" ? "pattern: quest" : st.pattern?.how === "owned" ? "pattern: in your bags" : st.pattern?.how === "all" ? "pattern: you have it" : st.pattern?.cost ? "pattern: bought earlier" : "pattern";
  const lim = st.pattern?.how === "vendor" && st.patPaid ? stockNote(ITEMS[patItem(r)]) : "";
  return ` <span class="tag pat" title="${esc(patternText(r, st.pattern).replace(/<[^>]+>/g, ""))}">${price}</span>${lim ? ` <span class="tag gate" title="${esc(lim)} (Classic vendor data)">limited stock</span>` : ""}`;
}
// Recipes only one NPC per faction teaches (recipe.teach, TEACHERS in scripts/client-extras.mjs).
const teachText = r => (t => `${t.npc} (${t.at}) does, after the quest ${t.quest}`)(r.teach[state.faction]);
function learnText(st) {
  const r = st.r, at = r.learn;
  if (r.source === "auto") return "Known from the start (every character has it)";
  if (r.spec && r.source === "trainer") return `From a ${esc(specName(r.spec))} trainer at skill ${at}: you need the ${esc(specName(r.spec))} specialization (a quest chain) first${r.train ? `, costs ${gold(r.train)}` : ""}`;
  if (r.teach) return `At skill ${at}${r.train ? ` for ${gold(r.train)}` : ""}, but not from ordinary trainers: ${esc(teachText(r))}`;
  if (r.source === "trainer") return `From your ${esc(r.prof || state.prof)} trainer at skill ${at}${r.train ? `, costs ${gold(r.train)}` : ", fee not in our data"}${st.patPaid ? " (paid on this step)" : r.train ? " (learned on an earlier step)" : ""}`;
  if (r.source === "item") return `${patternText(r, st.pattern)}; usable from skill ${at}`;
  return `Learn at skill ${at}`;
}
const OPEN_STEPS = new Set(); // expanded step rows (not saved)
let CMP_TOKEN = 0; // render() count: a deferred comparison from an older render is dropped

const hrs = h => h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")} min`;
// Fishing route table: one row per spot (and lure), with "Train" rows at each rank.
function renderFish(p) {
  const f = p.fish, sell = sellMode(), retVendor = sell === "vendor";
  $("#fishRetHead").textContent = retVendor ? "Vendor value" : sell === "none" ? "Catch (not counted)" : "AH value (est.)";
  const worth = f.steps.reduce((a, st) => a + (retVendor ? st.vendor : st.ah), 0);
  const lures = f.steps.reduce((a, st) => a + st.lureCost, 0);
  $("#fishSummary").innerHTML = `
    <div class="pick sum-main"><span class="eyebrow">Fishing ${f.from} → ${f.stuck ?? f.end}</span><b>${hrs(f.hours)}</b><small>${Math.round(f.casts).toLocaleString("en-GB")} casts at ${f.sec} s, ${Math.round(f.catches).toLocaleString("en-GB")} catches</small></div>
    <div class="sum-stats">
      <div><span class="eyebrow">Catch worth</span><b>${sell === "none" ? "—" : gold(worth)}</b><small>${state.prof === FISH_COOK ? "after the fish kept for cooking" : retVendor ? "at the vendor" : "AH share + vendor (est.)"}</small></div>
      <div><span class="eyebrow">Lures + ranks</span><b>${gold(f.cost)}</b><small>lures ${gold(lures)}</small></div>
      <div><span class="eyebrow">Per hour</span><b>${sell === "none" || !f.hours ? "—" : pl((worth - f.cost) / f.hours)}</b><small>while leveling</small></div>
    </div>`;
  $("#fishStuck").innerHTML = f.stuck != null ? `<p class="warn">Stops at ${f.stuck}: no spot your character level allows catches anything at this skill.</p>`
    : f.capped ? `<p class="warn">Stops at ${f.capped}: the next fishing rank needs character level ${FISH.ranks.find(k => k.cap - 75 === f.capped)?.level}. Change "Character level" under More options.</p>` : "";
  const rankRow = k => `<tr class="train"><td class="num rng">${k.at}</td><td colspan="5"><b>${k.name} Fishing</b> before skill ${k.at} <span class="meta">needs skill ${k.skill} and level ${k.level} · ${esc(k.how)}${k.cost ? ` · ${gold(k.cost)}` : k.quest ? " · free" : ""}</span></td></tr>`;
  const done = new Set();
  // other spots with exactly the same catch at the same skill: fish whichever is convenient
  const open = openSpots(FISH, state.faction, state.level);

  $("#fishSteps").innerHTML = f.steps.map(st => {
    let pre = "";
    for (const k of f.ranks) if (!done.has(k.name) && st.from >= k.at) { done.add(k.name); pre += rankRow(k); }
    const sp = st.sp;
    const top = [...st.items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => `${n.toLocaleString("en-GB")} ${wh(id, ITEMS[id]?.n || FISH.items[id]?.n || id)}`).join(", ");
    const away = Math.round((1 - st.p) * 100), awayEnd = Math.round((1 - (st.pEnd ?? st.p)) * 100);
    const lure = st.o.lure ? `<span class="act-tool">Use ${wh(st.o.lure.id, ITEMS[st.o.lure.id]?.n || FISH.items[st.o.lure.id]?.n)} (+${st.o.bonus})</span>` : "";
    const kept = Math.round(st.kept);
    const val = retVendor ? st.vendor : st.ah;
    return pre + `<tr><td class="num rng">${st.from}–${st.to}</td>
      <td><b>${esc(sp.name)}</b> <span class="muted">level ${sp.levels[0]}–${sp.levels[1]}</span>
        ${lure || kept ? `<div class="meta step-act">${[lure, kept ? `<span class="act-keep">Keep ${kept} for cooking</span>` : ""].filter(Boolean).join(" · ")}</div>` : ""}
        <div class="meta">${away || awayEnd ? `${away === awayEnd ? away : `${away}→${awayEnd}`}% get away · ` : ""}none get away at ${sp.full}</div>
        <div class="meta">${top}</div>${(o => o.length ? `<div class="meta">Same catch: ${sameCatchText(FISH, ITEMS, o, esc)}</div>` : "")(sameCatch(open, sp))}</td>
      <td class="num">${Math.round(st.catches).toLocaleString("en-GB")}<small>${Math.round(st.casts).toLocaleString("en-GB")} casts</small></td>
      <td class="num">${hrs(st.hours)}</td>
      <td class="num">${st.lureCost ? gold(st.lureCost) : "—"}${st.lures ? `<small>${st.lures} × ${st.o.lure.mins} min</small>` : ""}</td>
      <td class="num">${sell === "none" ? "—" : gold(val)}${st.lureCost ? `<small>${pl(val - st.lureCost)}</small>` : ""}</td></tr>`;
  }).join("") + f.ranks.filter(k => !done.has(k.name)).map(rankRow).join("") || `<tr><td colspan="6" class="empty">Nothing to plan.</td></tr>`;
}

// Shopping-list export: an Auctionator import string (format in common.js aucList) and plain text.
let EXPORT = { auc: "", txt: "" };
const goldText = c => gold(c).replace(/<[^>]+>/g, "");
// Shopping list: what an item is for, when it's raw material for something the route crafts from it
// (Silk Cloth -> "for Bolt of Silk Cloth"); reagents used as they are say nothing
let REAGENT_IDS = { prof: null, ids: new Set() };
let KEPT = new Set(); // items a step made that later steps used (render sets it)
function forTag(e) {
  // intermediates: things this profession's recipes use as reagents (bolts, bars, thread…)
  const reag = REAGENT_IDS.prof === state.prof ? REAGENT_IDS.ids
    : (REAGENT_IDS = { prof: state.prof, ids: new Set(profData().recipes.flatMap(r => r.reagents.map(([id]) => id))) }).ids;
  const made = [...(e.for || [])].filter(([id, isVia]) => id !== e.id && reag.has(id) && (isVia || KEPT.has(id))).map(([id]) => ITEMS[id]?.n).filter(Boolean);
  return made.length ? `<small>to make ${made.slice(0, 2).map(esc).join(", ")}${made.length > 2 ? "…" : ""}</small>` : "";
}
// Shopping list: the AH supply, flagged when the route buys most of it (the last units cost the most)
const THIN_SUPPLY = 0.5;
const THIN_MARKET = 10; // sell table / summary: an item with this many or fewer listed is a thin market
function supplyCell(e, n) {
  const share = n ? e.ah / n : 1;
  return `${n.toLocaleString("en-GB")} listed${share >= THIN_SUPPLY ? `<small class="neg">you buy ${Math.round(share * 100)}% of it</small>` : ""}`;
}
// Shopping list: the patterns the route buys (AH or vendor), at the top
function patternRows(list) {
  return (list || []).map(({ r, pc, at }) => {
    const id = pc.how === "ah" ? pc.id : r.recipeItems?.[0];
    const name = id ? wh(id, ITEMS[id]?.n || "Pattern: " + r.name) : esc("Pattern: " + r.name);
    const where = pc.how === "ah" ? "AH" : `${esc(r.src?.npc || "vendor")}${r.src?.faction && r.src.faction !== "Both" ? ` (${esc(r.src.faction)})` : ""}`;
    return `<tr class="pattern-row"><td>${name}<small>pattern, needed at skill ${at}</small></td>
      <td class="num">${pc.how === "ah" ? 1 : ""}</td><td class="num">${pc.how === "ah" ? gold(pc.cost) : ""}</td>
      <td class="num">${pc.how === "vendor" ? `1<small>${where}</small>${r.src?.rep ? `<small class="neg">needs ${esc(repText(r.src.rep))}</small>` : ""}${(n => n ? `<small class="neg">${n}</small>` : "")(stockNote(ITEMS[patItem(r)]))}` : ""}</td><td class="num">${gold(pc.cost)}</td>
      <td class="num">${pc.how === "ah" ? "cheapest listing" : `<span class="muted">vendor</span>`}</td></tr>`;
  }).join("");
}
function shopExport(shop, listName, patterns = [], books = []) {
  const name = id => ITEMS[id]?.n;
  const ah = shop.filter(e => e.ah > 0 && name(e.id));
  const pats = patterns.filter(x => x.pc.how === "ah" && name(x.pc.id));
  const auc = aucList(listName, [...pats.map(x => [name(x.pc.id), 1]), ...ah.map(e => [name(e.id), e.ah, ITEMS[e.id].rnd])]);
  const lines = [
    ...patterns.map(x => `1x ${name(x.pc.how === "ah" ? x.pc.id : x.r.recipeItems?.[0]) || "Pattern: " + x.r.name} (${x.pc.how === "ah" ? "AH" : "vendor: " + (x.r.src?.npc || "?") + (x.r.src?.rep ? ", needs " + repText(x.r.src.rep) : "") + (stockNote(ITEMS[patItem(x.r)]) ? ", " + stockNote(ITEMS[patItem(x.r)]) : "")})`),
    ...books.map(b => `1x ${b.n} (vendor: ${b[state.faction]})`),
    ...ah.map(e => `${e.ah}x ${name(e.id)} (pay up to ${goldText(e.top)})`),
    ...shop.filter(e => e.vendor > 0).map(e => `${e.vendor}x ${name(e.id) || "item " + e.id} (vendor)`),
  ];
  return { auc, txt: lines.length ? `${listName}\n${lines.join("\n")}` : "" };
}

let copyTimer = 0;
async function copyText(text) {
  if (!text) return;
  const ok = await copyToClipboard(text);
  const msg = $("#copyMsg");
  msg.textContent = ok ? "Copied" : "Couldn't copy: press Ctrl+C on the selected text below";
  // Last resort: show the text (whichever button was pressed) in the box, selected, for a manual copy.
  if (!ok) { $("details.export").open = true; const box = $("#aucStr"); box.value = text; box.focus(); box.select(); }
  clearTimeout(copyTimer); copyTimer = setTimeout(() => { msg.textContent = ""; }, 2000);
}

function render() {
  if (!PRICES || !REC) return;
  // a pole the character level can't equip falls back to the best one it can
  // the pole this character can equip (the saved choice stays, so raising the level brings it back)
  EFF_POLE = fitPole($("#pole"), state.level, state.pole);
  syncHash(); // keep the address bar's share link in step with the settings
  const prof = profData();
  $("#market").textContent = `${PRICES.region} · ${PRICES.ruleset.name} · ${PRICES.factions[state.faction].house.name}${state.neutral ? " + Blackwater" : ""}`;
  // station toggles: only stations recipes of this profession in this range can use (none: the control is hidden)
  const stations = stationsFor(prof);
  SHOWN_STATIONS = new Set(stations);
  // specialization select: only for professions that have them (Blacksmithing, Leatherworking, Engineering)
  const specs = Object.entries(REC.specs || {}).filter(([, s]) => s.prof === state.prof);
  $("#specCtl").hidden = $("#specHint").hidden = !specs.length;
  if (specs.length) {
    const cur = Number(state.spec[state.prof]) || 0;
    $("#spec").innerHTML = `<option value="0">None (leave specialization recipes out)</option>` + specs.map(([id, s]) => `<option value="${id}" ${Number(id) === cur ? "selected" : ""}>${esc(s.name)}${s.parent ? ` (+ ${esc(REC.specs[s.parent]?.name || "")})` : ""}</option>`).join("");
  }
  $("#stations").innerHTML = stations.map(n => `<label class="chk"><input type="checkbox" data-station="${esc(n)}" ${state.stationsOff.has(n) ? "" : "checked"}> ${esc(n)}</label>`).join("");

  const t0 = performance.now();
  const netOf = x => x.sell === "ah" ? x.resaleAh - x.total - x.ownedAh : x.sell === "vendor" ? x.resaleVendor - x.total - x.ownedVend : -x.total - x.ownedVend;
  const twoPass = o => { const a = plan(null, null, null, o); return plan(a.demand, a.usage, a.fishWant, { ...o, merge: a.merge }); };
  // The route picks recipes point by point, so counting disenchanting there can end up slightly worse overall. When it
  // disenchants, also plan the route that ignores it while picking recipes and the one that disenchants nothing, and keep the
  // one that gets further, then nets more. deGain = what disenchanting adds; under DE_MIN_GAIN the route goes without.
  let firstMs = null; // how long the first two passes took: compare() is skipped on slow machines
  const reachOf = x => x.stuck ? x.stuck.s : 999;
  const bestPlan = o => {
    const a = twoPass(o); firstMs ??= performance.now() - t0;
    if (a.sell !== "ah" || a.deGold < 1) return a;
    let best = { x: a, keep: [BAGS, BOOK0] };
    const b = twoPass({ ...o, deScore: false });
    if (reachOf(b) > reachOf(a) || reachOf(b) === reachOf(a) && netOf(b) > netOf(a)) best = { x: b, keep: [BAGS, BOOK0] };
    const off = twoPass({ ...o, de: false }), gain = netOf(best.x) - netOf(off);
    if (reachOf(off) > reachOf(best.x) || reachOf(off) === reachOf(best.x) && gain < DE_MIN_GAIN) return off;
    [BAGS, BOOK0] = best.keep;
    best.x.deGain = reachOf(off) === reachOf(best.x) ? gain : null;
    return best.x;
  };
  const p = bestPlan({}); // second pass knows which intermediates the route needs later and how long each recipe is used
  const fishOnly = state.prof === FISHING, combined = state.prof === FISH_COOK;
  // "Fewer, longer steps": what the "Most profit" route would gain over it; "Fast AH sales": what both other
  // modes would gain, selling on the AH over "Time to sell" (two more passes each, skipped when slow)
  const sell = sellMode(), quickMode = state.mode === "quick", token = ++CMP_TOKEN;
  const compare = (mode, since) => {
    if (fishOnly || performance.now() - since > 300) return null; // about 50–150 ms a pass
    const keep = [BAGS, BOOK0]; // render reads both from the route it shows
    const q = bestPlan({ mode, sell });
    [BAGS, BOOK0] = keep;
    return { extra: netOf(q) - netOf(p), steps: q.steps.length, peak: q.peak };
  };
  const vsProfit = state.mode === "afk" ? compare("profit", performance.now() - firstMs) : null;
  // "Least gold": what the default route would need to start and net, for the "Gold to start" cell
  const budgetMode = state.mode === "budget", vsAfk = budgetMode ? compare("afk", performance.now() - firstMs) : null;
  // "Fast AH sales" compares with both other modes (four passes) after the page has drawn the route
  if (quickMode && !fishOnly) setTimeout(() => {
    if (token !== CMP_TOKEN) return; // settings changed since
    const t1 = performance.now(), vp = compare("profit", t1), va = compare("afk", t1), box = $("#vsOther");
    if (!vp || !box) return;
    box.innerHTML = `<span class="eyebrow">If you wait ${state.wait} day${state.wait > 1 ? "s" : ""} to sell instead</span><b>${pl(vp.extra)}</b><small>"Most profit", ${vp.steps} steps, sold over ${state.wait} day${state.wait > 1 ? "s" : ""}${va ? ` · ${pl(va.extra)} "Fewer, longer steps"` : ""}</small>`;
    box.hidden = false;
  }, 0);
  $("#fishPanel").hidden = !p.fish;
  $("#routePanel").hidden = $("#shopPanel").hidden = fishOnly;
  $("#fishCtl").hidden = !p.fish; $("#stationsCtl").hidden = fishOnly || !stations.length;
  $("#otCtl").hidden = $("#otPtsCtl").hidden = $("#otHint").hidden = fishOnly; $("#otPts").disabled = !state.otOn;
  document.querySelectorAll(".fish-both").forEach(e => { e.hidden = !combined; });
  $("#fromLbl").textContent = combined ? "Cooking from skill" : "From skill";
  $("#toLbl").textContent = combined ? "Cooking to skill" : "To skill";
  if (p.fish) renderFish(p);
  // "Fast AH sales" always sells on the AH within about a day: the selling controls show that and are locked
  $("#sellmode").disabled = $("#wait").disabled = quickMode;
  $("#sellmode").value = sell; $("#wait").value = quickMode ? "1" : String(state.wait);
  $("#quickHint").hidden = !quickMode;
  // "Disenchant crafts": only for professions that make something to disenchant, and when the plan sells on the AH
  $("#deCtl").hidden = $("#deHint").hidden = fishOnly || sell !== "ah" || !prof.recipes.some(r => ITEMS[r.item]?.de);
  $("#de").querySelector('[value="alt"]').hidden = prof.name === "Enchanting";
  $("#de").value = deMode();
  // "Least gold" weighs gold only, but the time box stays editable: the value is kept for the other routes
  // The answer for the chosen selling mode is the big number; the other totals sit beside it.
  const sums = {
    none: { big: `Materials${state.patterns !== "trainer" ? " + patterns" : ""} cost`, small: "Materials", val: pl(-p.total), sub: "what you spend" + (p.ownedVend ? `, plus your own materials (${gold(p.ownedVend)} at vendor)` : "") },
    vendor: { big: "Profit / loss if you vendor everything", small: "If you vendor", val: pl(p.resaleVendor - p.total - p.ownedVend), sub: `vendor sales ${gold(p.resaleVendor)}${p.ownedVend ? `, minus ${gold(p.ownedVend)} your materials would vendor for` : ""}` },
    ah: { big: "Profit / loss if you sell on the AH", small: "If you sell on AH", val: pl(p.resaleAh - p.total - p.ownedAh), sub: `AH + vendor sales ${gold(p.resaleAh)} (est.)${p.ownedAh ? `, minus ${gold(p.ownedAh)} your materials would sell for` : ""}` },
  };
  if (fishOnly) { sums.none.big = "Lures + ranks cost"; sums.vendor.big = "Profit if you vendor the catch"; sums.ah.big = "Profit if you sell the catch on the AH"; }
  if (quickMode) sums.ah.sub = `AH within a day ${gold(p.ahIncome)} + vendor ${gold(p.vendorRest)} (est.)`;
  // how much of the AH income rests on thin markets (few listed): that price may not hold
  const thin = (p.sellList || []).filter(e => e.n && listed(BOOK0, e.id) <= THIN_MARKET);
  const thinGold = thin.reduce((t, e) => t + e.n * (e.unit || 0), 0);
  if (sell === "ah" && thinGold >= 0.2 * Math.max(1, p.resaleAh)) sums.ah.sub += `<span class="neg"> · ${gold(thinGold)} of it from ${thin.length === 1 ? esc(ITEMS[thin[0].id]?.n || "one item") : thin.length + " items"} with ${THIN_MARKET} or fewer listed: the price may not hold</span>`;
  if (p.deGold >= 1) sums.ah.sub += ` · ${p.deGain != null ? `disenchanting adds ${gold(p.deGain)}` : "with disenchanting"}${deMode() === "alt" ? " (needs an alt or friend with Enchanting; change it under More options)" : ""}`;
  const main = sums[sell] || sums.none;
  const rest = ["none", "vendor", "ah"].filter(k => sums[k] !== main).map(k => sums[k]);
  $("#summary").innerHTML = `
    <div class="pick sum-main"><span class="eyebrow">${main.big}</span><b>${main.val}</b><small>${main.sub}</small></div>
    <div class="sum-stats">
      ${rest.map(x => `<div><span class="eyebrow">${x.small}</span><b>${x.val}</b><small>${x.sub}</small></div>`).join("")}
      ${fishOnly ? "" : `<div><span class="eyebrow">Steps</span><b>${p.steps.length}</b><small>${state.mode === "profit" ? "cheapest recipe at every point"
        : quickMode ? "fewer, longer steps that sell fast"
        : budgetMode ? "cheapest materials, then best resale"
        : vsProfit ? (vsProfit.extra > 0 ? `${gold(vsProfit.extra)} more than` : "no dearer than") + ` "Most profit" (${vsProfit.steps} steps)` : "fewer, longer steps"}</small></div>
      ${fishOnly ? "" : `<div><span class="eyebrow">Gold to start</span><b>${gold(p.peak)}</b><small>${vsAfk
        ? `"Fewer, longer steps" needs ${gold(vsAfk.peak)} and ${vsAfk.extra > 0 ? `nets ${gold(vsAfk.extra)} more` : "nets no more"}`
        : sell === "none" ? "everything you buy" : "most gold out at once, selling each step before the next"}</small></div>`}
      ${quickMode && !fishOnly ? `<div id="vsOther" hidden></div>` : ""}
      <div><span class="eyebrow">Crafts</span><b>${p.steps.reduce((a, s) => a + s.crafts, 0).toLocaleString("en-GB")}</b></div>
      <div><span class="eyebrow">${combined ? "Cooking" : "Skill"}</span><b>${state.from} → ${p.stuck ? p.stuck.s : p.capped ?? state.to}</b></div>`}
      ${p.fish ? `<div><span class="eyebrow">Fishing</span><b>${p.fish.from} → ${p.fish.stuck ?? p.fish.end}</b><small>${hrs(p.fish.hours)} · ${Math.round(p.fish.catches).toLocaleString("en-GB")} catches</small></div>` : ""}
    </div>`;
  const nextRank = p.capped ? RANKS.find(k => k.cap === p.capped) : null;
  $("#stuck").innerHTML = p.stuck ? `<p class="warn">Stopped at ${p.stuck.s}: the auction house doesn't have enough ${p.stuck.miss.map(id => wh(id, ITEMS[id]?.n || id)).join(", ") || "reagents"} for the remaining recipes. Try ${[
      ["Blacksmithing", "Engineering"].includes(prof.name) && !state.mining ? '"I can smelt"' : "", state.neutral ? "" : "Blackwater",
      state.patterns === "all" ? "" : "more recipes (Recipes I can use)", stationsFor(prof).length ? "stations" : ""].filter(Boolean).join(", ") || "another route"} — or farm those yourself.</p>`
    : nextRank ? `<p class="warn">Stops at ${p.capped}: ${nextRank.name} ${esc(prof.name)} ${TRAINERS[prof.name]?.[nextRank.name]?.both?.startsWith("quest") || TRAINERS[prof.name]?.[nextRank.name]?.[state.faction]?.startsWith("quest") ? "is a quest that needs" : "needs"} character level ${rankLevel(prof.name, nextRank)} (you set ${state.level}). Change "Character level" under More options to plan further.</p>` : "";

  const needSt = new Map();
  // each station with the skill ranges of the steps that need it (touching steps merged); a step's tag shows only where a
  // station starts (not on the step before), the box covers the rest
  const freshSt = new Map();
  p.steps.forEach((st, i) => {
    const prev = i ? stepStations(p.steps[i - 1]) : [];
    freshSt.set(st, stepStations(st).filter(n => !prev.includes(n)));
    for (const n of stepStations(st)) {
      const rs = needSt.get(n) || needSt.set(n, []).get(n), last = rs[rs.length - 1];
      if (last && last[1] === st.from) last[1] = st.to; else rs.push([st.from, st.to]);
    }
  });
  if (needSt.size) $("#stuck").innerHTML += `<div class="station-note"><b>⚠ Crafting stations this route needs</b> (you must stand next to one to craft):<ul>${[...needSt].map(([n, rs]) => `<li><b>${esc(n)}</b>, skill ${rs.map(([a, b]) => `${a}–${b}`).join(", ")}: ${esc(stationWhere(n))}</li>`).join("")}</ul></div>`;

  // Steps: the row shows what to craft, its reagents, cost and what you get back in the chosen mode.
  // Skill colours, the other selling mode, sales notes and recipe tags live in the expandable detail row.
  const retVendor = sell === "vendor";
  $("#retHead").textContent = retVendor ? "Vendor value" : "AH value (est.)";
  // When selling on the AH, the vendor value sits next to it so you can compare (the better one is green).
  const showVend = !retVendor;
  $("#vendHead").hidden = !showVend;
  $("#stepsTable").classList.toggle("with-vendor", showVend);
  const cols = showVend ? 6 : 5;
  const trained = new Set();
  // Special trainers want a quest first: say so one step ahead, so nobody gets stuck at the skill itself.
  const teachAt = new Map(), taught = new Set();
  p.steps.forEach((st, i) => { if (st.r.teach && !taught.size) { taught.add(st.r.id); teachAt.set(p.steps[Math.max(0, i - 1)], st); } });
  $("#steps").innerHTML = p.steps.map(st => {
    const r = st.r, key = `${r.id}@${st.from}`, open = OPEN_STEPS.has(key);
    // "Train the next rank" row before the first step past each rank cap
    let train = "";
    for (const k of RANKS) {
      if (trained.has(k.name) || st.from < k.cap || state.from >= k.cap) continue;
      trained.add(k.name);
      train += `<tr class="train"><td class="num rng">${k.cap}</td><td class="c-craft" colspan="${cols - 1}"><b>Train ${k.name} ${esc(prof.name)}</b> before skill ${k.cap}
        <span class="meta">needs skill ${k.skill}${rankLevel(prof.name, k) ? ` and level ${rankLevel(prof.name, k)}` : ", any level"} · ${esc(trainerFor(prof.name, k.name))}${(f => !f ? "" : f.book ? ` · costs ${gold(f.fee)}` : f.fee ? ` · fee ${gold(f.fee)}` : " · quest: its items and time are not in the costs")(p.feeOf(k.name))}</span></td></tr>`;
    }
    const next = teachAt.get(st);
    if (next) train += `<tr class="train"><td class="num rng">${next.from}</td><td class="c-craft" colspan="${cols - 1}"><b>Do the quest for ${esc(next.r.name)}</b> before skill ${next.from}
        <span class="meta">${esc((t => `${t.quest}. Then ${t.npc}, ${t.at}, teaches it; ordinary trainers don't`)(next.r.teach[state.faction]))}</span></td></tr>`;
    const reag = r.reagents.map(([id, q]) => { const x = st.paid?.get(id); return `${q} × ${wh(id, ITEMS[id]?.n || id)}${x?.n ? ` <span class="each">${gold(Math.round(x.g / x.n))}</span>` : ""}`; }).join(", ");
    const pattern = r.source === "item" ? patternText(r, st.pattern) : "";
    // tools: what this step needs, and which ones the route gets right here (first time they're needed)
    const toolsGot = st.toolsGot.map(t => `${t.how === "craft" ? "craft" : t.how === "vendor" ? "buy (vendor)" : t.how === "ah" ? "buy (AH)" : "use"} ${wh(t.id, ITEMS[t.id]?.n || toolName(t.c))}${t.cost ? " " + gold(t.cost) : ""}`);
    const toolsNeed = (r.tools || []).map(toolName);
    // inventory: made here and used later / made earlier and used here
    const used = [...st.used.entries()].map(([id, n]) => `${n} × ${esc(ITEMS[id]?.n || id)}`);
    const kept = Math.round(st.kept);
    const fromBags = bagsTag(st); // "Materials I already have" this step uses
    const name = r.item ? wh(r.item, r.name) : esc(r.name);
    const s = sellInfo(st, p);
    const vend = !showVend ? "" : !s ? `<td class="num c-vend"><span class="muted">—</span></td>`
      : `<td class="num c-vend${s.vendorBetter ? " better" : ""}" data-label="Vendor">${gold(st.vendor)}<small>${pl(st.vendor - st.cost - (st.ownVend || 0))}</small></td>`;
    const ret = !s ? `<td class="num c-ret"><span class="muted">—</span></td>`
      : `<td class="num c-ret${(retVendor ? s.vendorBetter : s.ahBetter) ? " better" : ""}" data-label="${retVendor ? "Vendor" : "AH"}">${gold(retVendor ? st.vendor : st.ah)}<small>${pl((retVendor ? st.vendor - (st.ownVend || 0) : st.ah - (st.ownAh || 0)) - st.cost)}</small></td>`;
    let html = train + `<tr class="row${open ? " open" : ""}" data-key="${key}" tabindex="0" aria-expanded="${open}">
      <td class="num rng">${st.from}–${st.to}</td>
      <td class="c-craft"><b>${st.crafts} × ${name}</b>${learnTag(st)}${(freshSt.get(st) || []).map(stationTag).join("")}${(g => g ? `<div class="meta gate-note">${esc(g.long)}</div>` : "")(gateText(st))}<div class="meta">${reag}${toolsNeed.length ? ` · needs ${toolsNeed.map(esc).join(", ")}` : ""}</div>${
        toolsGot.length || kept || deShown(st, p) ? `<div class="meta step-act">${[toolsGot.length ? `<span class="act-tool">First: ${toolsGot.join(", ")}</span>` : "", kept ? `<span class="act-keep">Keep ${kept} for later steps</span>` : "", deShown(st, p) ? deAct(st) : ""].filter(Boolean).join(" · ")}</div>` : ""}${used.length || fromBags ? `<div class="meta">${[fromBags ? "uses your bags" : "", used.length ? "uses earlier crafts" : ""].filter(Boolean).join(" · ")}</div>` : ""}${s?.speed ? `<div class="meta">${s.speed}</div>` : ""}</td>
      <td class="num c-cost" data-label="Cost">${gold(st.cost)}${st.once ? `<small>incl. ${[st.patPaid ? (r.source === "trainer" ? "training " : "pattern ") + gold(st.patPaid) : "", st.once - st.patPaid > 0 ? "tools " + gold(st.once - st.patPaid) : ""].filter(Boolean).join(", ")}</small>` : ""}</td>
      ${vend}${ret}
      <td class="num c-x"><button class="x" data-ex="${r.id}" title="Exclude this recipe and re-plan" aria-label="Exclude ${esc(r.name)} and re-plan">✕</button></td>
    </tr>`;
    if (open) {
      const tags = [
        r.isNew ? `<span class="tag new">new in Forever</span>` : "",
        r.est ? `<span class="tag">trainer skill est.</span>` : "",
      ].filter(Boolean).join(" ");
      html += `<tr class="detail"><td colspan="${cols}"><div class="facts">
        <div><span class="k">How to learn</span><span>${learnText(st)}</span></div>
        <div><span class="k">Skill-up colours</span><span>learn ${r.learn} · <span class="o">${r.yellow}</span> <span class="y">${r.green}</span> <span class="gr">${r.grey}</span></span></div>
        ${pattern ? `<div><span class="k">Pattern</span><span>${pattern}</span></div>` : ""}
        ${used.length || fromBags ? `<div><span class="k">Uses what you have</span><span>${[fromBags.replace(/<[^>]+>/g, "").trim(), used.length ? `${used.join(", ")} from earlier steps` : ""].filter(Boolean).join("; ")}</span><small>not bought again</small></div>` : ""}
        ${stepStations(st).map(n => `<div><span class="k">Crafting station</span><span>${esc(n)}${stationParts(st, n).length ? ` (to make ${stationParts(st, n).map(esc).join(", ")})` : ""}</span><small>${esc(stationWhere(n))}</small></div>`).join("")}
        ${toolsNeed.length ? `<div><span class="k">Tools</span><span>${toolsNeed.map(esc).join(", ")}</span><small>bought or made once, the first time a step needs them</small></div>` : ""}
        ${deShown(st, p) ? deFact(st, p) : ""}
        ${altFact(st)}
        <div><span class="k">Crafts per point</span><span>${(st.crafts / Math.max(1, st.to - st.from)).toFixed(1)}</span><small>${st.crafts} crafts for ${st.to - st.from} points</small></div>
        ${s ? `<div class="${s.vendorBetter ? "better" : ""}"><span class="k">Vendor everything</span><span>${gold(st.vendor)}</span><small>${pl(st.vendor - st.cost - (st.ownVend || 0))}</small></div>
        <div class="${s.ahBetter ? "better" : ""}"><span class="k">Sell on the AH (est.)</span><span>${gold(st.ah)}</span><small>${pl(st.ah - st.cost - (st.ownAh || 0))} · ${s.note}</small></div>` : ""}
        ${tags ? `<div><span class="k">Recipe</span><span>${tags}</span></div>` : ""}
      </div></td></tr>`;
    }
    return html;
  }).join("") || `<tr><td colspan="${cols}" class="empty">Nothing to plan.</td></tr>`;
  const si = p.salesInfo;
  const vendNote = p.sell === "vendor" ? `<b>This plan vendors everything</b> ("Plan the route for"), so nothing goes on the AH; "You get each" shows what the AH would pay instead. `
    : p.sell === "none" ? `<b>This plan ignores what crafts sell for</b> ("Plan the route for"), so nothing goes on the AH; Vendor and Value show what vendoring them would still pay. ` : "";
  const bwNote = state.neutral ? "Post on your own faction's AH: the sales data is for it (Blackwater listings only count when buying). " : "";
  $("#salesnote").innerHTML = vendNote + bwNote + (!SALES ? "Sales data could not be loaded, so everything is valued at vendor price."
    : si.ok ? `Sales measured over the last <b>${Math.round(si.hours)} h</b> of snapshots${si.hours < 48 ? " — still a short window, so treat daily rates as rough" : ""}.`
    : `<b>Not enough sales history yet</b> (${si.hours.toFixed(1)} of ${MIN_HOURS} h). Until then AH sales use the old guess: up to a quarter of what is listed now, at the cheapest listing. Measured sales per day take over automatically.`);
  const n0 = x => x.toLocaleString("en-GB");
  // disenchanted crafts get a column, and the materials they give get their own rows (only when the plan disenchants something)
  const withDe = p.sell === "ah" && p.sellList.some(e => e.de), mat = x => x < 1 ? "under 1" : "~" + n0(Math.round(x));
  $("#deHead").hidden = !withDe;
  const matRows = !withDe ? "" : `<tr><td colspan="9"><b>What disenchanting gives, on average</b><small>sell these on the AH; their value is already in the crafts above</small></td></tr>` + p.matList.map(e => `<tr><td>${wh(e.id, ITEMS[e.id]?.n || e.id)}</td><td class="num">${mat(e.qty)}</td>
          <td class="num">${si.ok ? perDay(e.stat.perDay) : '<span class="muted">collecting</span>'}<small>${n0(listed(BOOK0, e.id))} listed</small></td>
          <td class="num${e.n ? " better" : ""}">${e.n ? mat(e.n) : "0"}</td><td class="num${e.n ? " better" : ""}">${e.n && e.list != null ? gold(e.list) : '<span class="muted">—</span>'}</td>
          <td class="num">${e.unit == null ? "—" : gold(e.unit)}${trendLabel(p.trend(e.id), true)}</td><td></td>
          <td class="num">${e.qty - e.n >= 1 ? `${mat(e.qty - e.n)}<small>more than the AH takes: keep or sell later</small>` : ""}</td>
          <td class="num"><span class="muted">${gold(e.n * (e.unit || 0))}</span></td></tr>`).join("");
  $("#sell").innerHTML = p.sellList.length
    ? p.sellList.map(e => {
        // "Vendoring crafts" / "Ignoring sales": the plan vendors everything, so nothing goes on the AH here
        // an item with no vendor price can only go on the AH, whatever the plan's selling mode
        const ahPlan = p.sell === "ah" || !e.vend, n = ahPlan ? e.n : 0, de = withDe ? e.de : 0;
        const days = n && e.stat.perDay ? n / (e.stat.perDay * SHARE) : 0, rate = p.rate(e.id);
        const low = minPrice(BOOK0, e.id), lone = n && e.list != null && low != null && low < e.list * 0.8;
        return `<tr><td>${wh(e.id, ITEMS[e.id]?.n || e.id)}</td><td class="num">${n0(e.made)}</td>
          <td class="num">${si.ok ? perDay(e.stat.perDay) : '<span class="muted">collecting</span>'}<small>${n0(listed(BOOK0, e.id))} listed</small></td>
          <td class="num${n ? " better" : ""}">${n0(n)}${n && si.ok ? `<small>${state.mode === "quick" && rate ? sellHours(e.n, rate) : `~${days < 1 ? "<1" : days.toFixed(1)} days`}</small>` : ""}</td>
          <td class="num${n ? " better" : ""}">${n && e.list != null ? gold(e.list) : '<span class="muted">—</span>'}${lone ? `<small>a few cheap listings from ${gold(low)} sell first; post at this price, not under them</small>` : ""}${n && listed(BOOK0, e.id) <= THIN_MARKET ? `<small class="neg">only ${n0(listed(BOOK0, e.id))} listed: the price may not hold</small>` : ""}</td>
          <td class="num">${e.unit == null ? "—" : n ? gold(e.unit) : `<span class="muted">${gold(e.unit)}</span><small>AH would pay</small>`}${trendLabel(p.trend(e.id), true)}${e.stat.avg != null ? `<small>sold avg ${gold(Math.round(e.stat.avg))}</small>` : ""}${si.ok && p.supplyDays(e.id) > CROWD_DAYS ? `<small class="neg">${p.supplyDays(e.id) === Infinity ? "nothing sold" : Math.round(p.supplyDays(e.id)) + " days of supply listed"}</small>` : ""}</td>
          ${withDe ? `<td class="num${de ? " better" : ""}">${de ? `${n0(de)}<small>${gold(e.deGold / de)} each</small>` : "0"}</td>` : ""}
          <td class="num${e.made - n - de ? " better" : ""}">${n0(e.made - n - de)}<small>${e.vend ? `${gold(e.vend)} each` : "no vendor price"}</small></td>
          <td class="num">${p.sell === "none" ? `<span class="muted">${gold(ahPlan ? e.value : e.made * e.vend)}</span><small>not counted</small>` : gold(ahPlan ? e.value : e.made * e.vend)}</td></tr>`;
      }).join("") + matRows
    : `<tr><td colspan="8" class="empty">This route makes nothing that can be sold.</td></tr>`;

  const shop = p.shopping.filter(e => e.ah || e.vendor).sort((a, b) => (b.ah + b.vendor) - (a.ah + a.vendor));
  // Artisan (past 225) needs level 35, so say how much of each item is needed before that.
  const split = state.from < 225 && p.steps.some(st => st.to > 225);
  const book1 = makeBook(PRICES, state.faction, state.neutral), n1 = x => x.toLocaleString("en-GB");
  KEPT = new Set(p.steps.filter(st => st.kept > 0 && st.r?.item).map(st => st.r.item));
  $("#shop").innerHTML = bookRows(routeBooks(p)) + patternRows(p.patterns) + shop.map(e => `<tr><td>${wh(e.id, ITEMS[e.id]?.n || e.id)}${forTag(e)}${split ? `<small>${e.pre === e.ah + e.vendor ? "all before skill 225" : e.pre ? `${e.pre.toLocaleString("en-GB")} of them before skill 225` : "only after 225"}</small>` : ""}</td>
      <td class="num">${e.ah ? n1(e.ah) : ""}</td>
      <td class="num">${e.ah ? `${gold(e.top)}<small>avg ${gold(Math.round(e.ahGold / e.ah))}</small>${e.neutral ? `<small>${e.neutral === e.ah ? "all" : n1(e.neutral)} from Blackwater</small>` : ""}` : ""}</td>
      <td class="num">${e.vendor ? `${n1(e.vendor)}<small>${gold(ITEMS[e.id]?.v)} each · <a href="https://www.wowhead.com/forever/item=${e.id}#sold-by" target="_blank" rel="noopener">who sells it</a></small>` : ""}</td>
      <td class="num">${gold(e.ahGold + e.vendGold)}</td>
      <td class="num">${e.ah ? supplyCell(e, listed(book1, e.id)) : `<span class="muted">vendor</span>`}</td></tr>`).join("");
  const last = p.steps.length ? Math.min(p.steps[p.steps.length - 1].to, state.to) : state.from;
  EXPORT = shopExport(shop, `WFF ${prof.name} ${state.from}-${last}`, p.patterns, routeBooks(p));
  $("#aucStr").value = EXPORT.auc;
  $("#copyAuc").disabled = !EXPORT.auc; $("#copyTxt").disabled = !EXPORT.txt;
  renderOwned(); // "have N" on the shopping list, owned items the route needs but doesn't buy, the box's hint
  const mySpec = Number(state.spec[state.prof]) || 0;
  const specNote = REC.specs?.[mySpec]?.prof === state.prof && !fishMode()
    ? `Specialization: <b>${esc(specName(mySpec))}</b> (steps marked ⚠ need it; change it under More options). ` : "";
  $("#excl").innerHTML = specNote + (state.excluded.size ? `Excluded: ${[...state.excluded].map(id => { const r = prof.recipes.find(x => x.id === id); return r ? `<button class="chip" data-unex="${id}">${esc(r.name)} ✕</button>` : ""; }).join(" ")}` : "");
  $("#perf").textContent = `Planned in ${Math.round(performance.now() - t0)} ms`;
}

function bind() {
  bindFaction(state, render);
  const sel = $("#prof");
  const set = (k, v) => { state[k] = v; store.set(k === "neutral" ? "neutral" : "lv:" + k, v); render(); };
  sel.onchange = () => set("prof", sel.value);
  $("#from").oninput = e => set("from", Math.max(1, Math.min(299, Number(e.target.value) || 1)));
  $("#to").oninput = e => set("to", Math.max(2, Math.min(300, Number(e.target.value) || 300)));
  $("#patterns").onchange = e => { store.set("lv:patternsV2", true); set("patterns", e.target.value); };
  $("#spec").onchange = e => { state.spec = { ...state.spec, [state.prof]: Number(e.target.value) || 0 }; store.set("lv:spec", state.spec); render(); };
  $("#time").oninput = e => set("time", Math.max(0, Number(e.target.value) || 0));
  $("#level").oninput = e => set("level", Math.max(1, Math.min(60, Number(e.target.value) || 60)));
  $("#mode").onchange = e => set("mode", e.target.value);
  $("#sellmode").onchange = e => set("sell", e.target.value);
  $("#de").onchange = e => set("de", e.target.value);
  $("#wait").onchange = e => set("wait", Number(e.target.value));
  $("#mining").onchange = e => set("mining", e.target.checked);
  $("#ffrom").oninput = e => set("ffrom", Math.max(1, Math.min(299, Number(e.target.value) || 1)));
  $("#fto").oninput = e => set("fto", Math.max(2, Math.min(300, Number(e.target.value) || 300)));
  $("#pole").onchange = e => set("pole", Number(e.target.value));
  $("#castsec").oninput = e => set("castSec", Math.max(5, Math.min(40, Number(e.target.value) || FISH_SECONDS)));
  $("#hourval").oninput = e => set("hourValue", Math.max(0, Number(e.target.value) || 0));
  $("#cookcatch").onchange = e => set("cookCatch", e.target.checked);
  $("#otOn").onchange = e => set("otOn", e.target.checked);
  $("#otPts").onchange = e => set("otPts", Number(e.target.value));
  $("#neutral").onchange = e => set("neutral", e.target.checked);
  $("#stations").onchange = e => {
    const n = e.target.dataset.station; if (!n) return;
    e.target.checked ? state.stationsOff.delete(n) : state.stationsOff.add(n);
    store.set("lv:stationsOff", [...state.stationsOff]); render();
  };
  const toggle = tr => { const k = tr.dataset.key; OPEN_STEPS.has(k) ? OPEN_STEPS.delete(k) : OPEN_STEPS.add(k); render(); $(`#steps tr.row[data-key="${k}"]`)?.focus(); };
  $("#steps").onclick = e => {
    const id = Number(e.target.dataset?.ex);
    if (id) { state.excluded.add(id); store.set("lv:excluded", [...state.excluded]); render(); return; }
    const tr = e.target.closest("tr.row");
    if (tr && !e.target.closest("a, button")) toggle(tr);
  };
  $("#steps").onkeydown = e => { const tr = e.target.closest("tr.row"); if (tr && e.target === tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(tr); } };
  $("#copyAuc").onclick = () => copyText(EXPORT.auc);
  $("#copyTxt").onclick = () => copyText(EXPORT.txt);
  $("#excl").onclick = e => { const id = Number(e.target.dataset?.unex); if (id) { state.excluded.delete(id); store.set("lv:excluded", [...state.excluded]); render(); } };
}

// --- materials I already have ---------------------------------------------------------------
// Pasted lines ("20x Linen Cloth", "Linen Cloth x20", "Linen Cloth 20", "20 Linen Cloth") become inventory
// lots worth nothing (you own them already), put first in line by plan(), so steps use them before vendor,
// AH or crafting. BAGS records what the last plan() took from them (render's second pass, the one shown).
let NAME_IDX = null, OWNED_CACHE = null, BAGS = null;
const normName = s => String(s).toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim();
function nameIndex() {
  if (NAME_IDX) return NAME_IDX;
  const reagents = new Set(REC.professions.flatMap(p => p.recipes.flatMap(r => r.reagents.map(([id]) => id))));
  NAME_IDX = new Map();
  for (const [k, it] of Object.entries(ITEMS)) {
    if (!it?.n) continue;
    const id = Number(k), key = normName(it.n), cur = NAME_IDX.get(key);
    if (cur == null || (!reagents.has(cur) && reagents.has(id))) NAME_IDX.set(key, id); // same name twice: the one recipes use
  }
  return NAME_IDX;
}
// -> {items: Map(item id -> units), bad: [lines that match no item]}
function parseOwned(text) {
  const idx = nameIndex(), items = new Map(), bad = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.replace(/^[\s\-*•·]+/, "").replace(/[[\]]/g, "").trim();
    if (!line) continue;
    const tries = [
      [/^(\d+)\s*[x×*]\s*(.+)$/i, 2, 1], // 20x Linen Cloth
      [/^(\d+)\s+(.+)$/, 2, 1], // 20 Linen Cloth
      [/^(.+?)\s*[x×*]\s*(\d+)$/i, 1, 2], // Linen Cloth x20
      [/^(.+?)(?:\s*[:,;=\t]\s*|\s+)(\d+)$/, 1, 2], // Linen Cloth 20, Linen Cloth: 20
    ];
    let hit = null;
    for (const [re, ni, qi] of tries) {
      const m = line.match(re); if (!m) continue;
      const id = idx.get(normName(m[ni])), q = Number(m[qi]);
      if (id != null && q > 0) { hit = [id, Math.min(q, 1e6)]; break; }
    }
    if (!hit && idx.has(normName(line))) hit = [idx.get(normName(line)), 1]; // a name alone counts as 1
    if (hit) items.set(hit[0], (items.get(hit[0]) || 0) + hit[1]);
    else bad.push(raw.trim());
  }
  return { items, bad };
}
function ownedParsed() {
  if (!ITEMS || !REC) return { items: new Map(), bad: [] };
  if (OWNED_CACHE?.text !== state.owned) OWNED_CACHE = { text: state.owned, ...parseOwned(state.owned) };
  return OWNED_CACHE;
}
// plan(): put the owned units in the inventory before anything else (no sale credit to give up)
function seedOwned(lots) {
  BAGS = { bags: true, vendor: 0, ah: 0, onAh: 0, kept: 0, used: new Map(), taken: new Map() };
  for (const [id, n] of ownedParsed().items) lots.set(id, [{ st: BAGS, n, vend: 0, ah: 0, onAh: 0, owned: true }]);
}
// plan()'s takeInv: k owned units of id went to step `user` (null for tools)
function takeOwned(bags, user, id, k) {
  bags.taken.set(id, (bags.taken.get(id) || 0) + k);
  if (user) (user.bags ||= new Map()).set(id, (user.bags.get(id) || 0) + k);
}
function bagsTag(st) {
  if (!st.bags?.size) return "";
  return `<span class="tag bags">uses ${[...st.bags].map(([id, n]) => `${n.toLocaleString("en-GB")} × ${esc(ITEMS[id]?.n || id)}`).join(", ")} from your bags</span> `;
}
// Shopping list: "have N" next to bought items, rows for owned items the route needs but doesn't buy;
// and the hint under the box (what was recognised, what the route uses, lines that match nothing).
function renderOwned() {
  const { items, bad } = ownedParsed();
  const taken = BAGS?.taken || new Map();
  const tbody = $("#shop");
  const cols = tbody.closest("table")?.querySelectorAll("thead th").length || 4;
  const n0 = x => x.toLocaleString("en-GB");
  const extra = [];
  for (const [id, n] of taken) {
    const have = items.get(id) || 0;
    const note = `<small class="pos">have ${n0(have)}${n < have ? `, the route uses ${n0(n)}` : ""}</small>`;
    const a = tbody.querySelector(`a[href="https://www.wowhead.com/forever/item=${id}"]`);
    if (a) a.closest("td").insertAdjacentHTML("beforeend", note);
    else extra.push(`<tr class="owned-row"><td>${wh(id, ITEMS[id]?.n || id)}${note}</td><td colspan="${cols - 1}"><span class="muted">nothing to buy</span></td></tr>`);
  }
  tbody.insertAdjacentHTML("beforeend", extra.join(""));
  const unused = [...items.keys()].filter(id => !taken.has(id)).map(id => esc(ITEMS[id]?.n || id));
  const more = (list, k) => list.slice(0, k).join(", ") + (list.length > k ? ` and ${list.length - k} more` : "");
  const parts = [];
  if (items.size) parts.push(`${items.size} item${items.size === 1 ? "" : "s"} recognised, ${taken.size ? `${taken.size} used by this route` : "none used by this route"}.`);
  if (unused.length && taken.size) parts.push(`Not used: ${more(unused, 8)}.`);
  if (bad.length) parts.push(`<span class="neg">No item called: ${more(bad.map(esc), 6)}.</span>`);
  $("#ownedHint").innerHTML = parts.join(" ");
}

// --- share link: the plan's settings in the address (#p=Tailoring&from=1&to=300&…) -----------------
// Opening such a link overrides the saved settings (and saves them). Owned materials go in only while the
// list is short; without "own" in the link the reader's own list stays. Crafting stations aren't included.
const POLES = [0, 5, 15, 20, 25, 35];
const isPlanHash = h => /(^|&)p=/.test(h);
let HASH_LIVE = false; // the first render writes the address only when the page was opened with a plan link
function ownedHashPart() {
  const s = [...ownedParsed().items].map(([id, n]) => `${id}x${n}`).join(".");
  return s && s.length <= 600 ? s : null;
}
function planHash() {
  const q = new URLSearchParams({ p: state.prof, from: state.from, to: state.to, sell: state.sell, pat: state.patterns, f: state.faction,
    lvl: state.level, t: state.time, wait: state.wait, m: state.mode, mine: +state.mining, bw: +state.neutral, ot: state.otOn ? state.otPts : 0, de: state.de });
  if (fishMode()) { q.set("ff", state.ffrom); q.set("ft", state.fto); q.set("pole", state.pole); q.set("cast", state.castSec); q.set("hv", state.hourValue); q.set("cook", +state.cookCatch); }
  if (state.excluded.size) q.set("ex", [...state.excluded].join("."));
  if (state.spec[state.prof]) q.set("sp", state.spec[state.prof]);
  const own = ownedHashPart(); if (own) q.set("own", own);
  return q.toString();
}
function syncHash() {
  if (!HASH_LIVE) { HASH_LIVE = true; if (!isPlanHash(location.hash.slice(1))) return; }
  const h = "#" + planHash();
  if (location.hash !== h) history.replaceState(history.state, "", h); // no history entry per change
}
function applyHash() {
  const raw = location.hash.slice(1);
  if (!isPlanHash(raw)) return;
  const q = new URLSearchParams(raw);
  const has = k => q.has(k) && q.get(k) !== "";
  const num = (k, lo, hi, int = true) => { if (!has(k)) return null; const v = Number(q.get(k)); return isFinite(v) ? Math.max(lo, Math.min(hi, int ? Math.round(v) : v)) : null; };
  const pick = (k, list) => list.includes(q.get(k)) ? q.get(k) : null;
  const bool = k => has(k) ? q.get(k) === "1" : null;
  const put = (k, v, key = "lv:" + k) => { if (v == null) return; state[k] = v; store.set(key, v); };
  const names = [...REC.professions.filter(p => p.name !== "Mining").map(p => p.name), FISHING, FISH_COOK];
  put("prof", pick("p", names));
  put("from", num("from", 1, 299)); put("to", num("to", 2, 300));
  put("sell", pick("sell", ["ah", "vendor", "none"]));
  const pat = pick("pat", ["buyable", "quest", "vendor", "trainer", "all"]);
  if (pat) { store.set("lv:patternsV2", true); put("patterns", pat); }
  put("faction", pick("f", ["alliance", "horde"]), "faction");
  put("level", num("lvl", 1, 60)); put("time", num("t", 0, 1e6, false));
  const w = num("wait", 1, 7); put("wait", [1, 3, 7].includes(w) ? w : null);
  put("mode", pick("m", ["afk", "profit", "quick", "budget"])); put("mining", bool("mine")); put("de", pick("de", ["alt", "self", "off"])); put("neutral", bool("bw"), "neutral");
  const ot = num("ot", 0, 5); if (ot != null) { put("otOn", ot > 0); if (ot > 0) put("otPts", ot); }
  put("ffrom", num("ff", 1, 299)); put("fto", num("ft", 2, 300));
  const pole = num("pole", 0, 35); put("pole", POLES.includes(pole) ? pole : null);
  // a link without sp keeps the reader's own specialization
  if (has("sp")) { const sp = num("sp", 0, 1e7) || 0; state.spec = { ...state.spec, [state.prof]: REC.specs?.[sp]?.prof === state.prof ? sp : 0 }; store.set("lv:spec", state.spec); }
  put("castSec", num("cast", 5, 40)); put("hourValue", num("hv", 0, 1e6, false)); put("cookCatch", bool("cook"));
  if (state.from >= state.to) { if (has("to") && !has("from")) state.from = Math.max(1, state.to - 1); else state.to = Math.min(300, state.from + 1); store.set("lv:from", state.from); store.set("lv:to", state.to); }
  const known = new Set(); // only exclusions that name a recipe of this profession (or the Mining helper)
  for (const r of profData()?.recipes || []) known.add(r.id);
  for (const r of REC.professions.find(p => p.name === "Mining")?.recipes || []) known.add(r.id);
  state.excluded = new Set((q.get("ex") || "").split(".").map(Number).filter(n => n > 0 && known.has(n))); // the link's exclusions, or none
  store.set("lv:excluded", [...state.excluded]);
  // the link's materials are shown but not saved over your own list until you edit the box
  if (has("own")) state.owned = q.get("own").split(".").map(x => x.split("x").map(Number))
    .filter(([id, n]) => ITEMS[id]?.n && n > 0).map(([id, n]) => `${n}x ${ITEMS[id].n}`).join("\n");
}
async function copyPlanLink() {
  const url = location.href.split("#")[0] + "#" + planHash();
  HASH_LIVE = true; history.replaceState(history.state, "", url);
  let ok = false;
  try { await navigator.clipboard.writeText(url); ok = true; } catch { /* no clipboard access: show the link instead */ }
  const ownNote = ownedParsed().items.size && !ownedHashPart() ? " Your materials list is too long for a link, so it isn't included." : "";
  $("#shareMsg").innerHTML = ok ? `Link copied: it opens this plan, priced with the auction house of that moment.${ownNote}`
    : `Copy this link: <a href="${esc(url)}">${esc(url)}</a>${ownNote}`;
}
// the "Materials I already have" box, the share button, and pasted plan links in the same tab
function bindPlanExtras() {
  const box = $("#owned");
  box.value = state.owned;
  let timer = 0;
  box.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.owned = box.value; store.set("lv:owned", box.value); render(); }, 400);
  };
  $("#shareLink").onclick = copyPlanLink;
  addEventListener("hashchange", () => { const h = location.hash.slice(1); if (isPlanHash(h) && h !== planHash()) location.reload(); });
}

// The bot publishes new prices about hourly. Re-planning by itself would move the route under the
// reader, so offer it instead.
async function checkForNewPrices() {
  try {
    const fresh = await loadPrices();
    if (!PRICES || fresh.updated === PRICES.updated) return;
    $("#status").innerHTML = `New prices are in (${ago(fresh.updated)}). <button class="chip" id="replan">Re-plan with them</button>`;
    $("#replan").onclick = async () => {
      [SALES, TRENDS] = await Promise.all([loadJson("data/sales.json?t=" + Date.now()).catch(() => SALES), loadJson("data/trends.json?t=" + Date.now()).catch(() => TRENDS)]);
      PRICES = fresh;
      $("#status").innerHTML = `Prices updated <b>${ago(PRICES.updated)}</b> · recipes from client build ${esc(REC.build)}`;
      render();
    };
  } catch { /* offline: try again next time */ }
}

async function load() {
  try {
    [PRICES, REC, SALES, FISH] = await Promise.all([loadPrices(), loadJson("data/recipes.json"), loadJson("data/sales.json?t=" + Date.now()).catch(() => null), loadJson("data/fishing.json")]);
    TRENDS = await loadJson("data/trends.json?t=" + Date.now()).catch(() => null);
    setInterval(checkForNewPrices, 10 * 60e3);
    ITEMS = REC.items;
    for (const [id, it] of Object.entries(FISH.items)) ITEMS[id] ||= it; // fish, lures and junk that no recipe uses
    FISH_IDS = new Set([...FISH.spots.flatMap(sp => sp.fish.map(f => f[0])), 13755, 13756]);
    applyHash(); bindPlanExtras(); // a shared link's settings override the saved ones
    $("#wait").value = state.wait;
    const names = [...REC.professions.filter(p => p.name !== "Mining").map(p => p.name), FISHING, FISH_COOK];
    if (!names.includes(state.prof)) state.prof = names[0];
    $("#prof").innerHTML = names.map(n => `<option ${n === state.prof ? "selected" : ""}>${esc(n)}</option>`).join("");
    $("#ffrom").value = state.ffrom; $("#fto").value = state.fto; $("#pole").value = String(state.pole); $("#castsec").value = state.castSec; $("#hourval").value = state.hourValue; $("#cookcatch").checked = state.cookCatch;
    $("#from").value = state.from; $("#to").value = state.to;
    $("#patterns").value = state.patterns; $("#time").value = state.time; $("#level").value = state.level; $("#mode").value = state.mode; $("#sellmode").value = state.sell; $("#mining").checked = state.mining; $("#neutral").checked = state.neutral;
    $("#otOn").checked = state.otOn; $("#otPts").value = String(state.otPts);
    $("#status").innerHTML = `Prices updated <b>${ago(PRICES.updated)}</b> · recipes from client build ${esc(REC.build)}`;
    bind(); render();
  } catch (e) {
    console.error(e);
    $("#status").textContent = "Could not load data. Try again shortly.";
    $("#status").classList.add("err");
  }
}
load();
