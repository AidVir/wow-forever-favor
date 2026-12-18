import { $, store, esc, gold, makeBook, listed, minPrice, loadPrices, loadJson, ago, bindFaction, wh, stockNote, repText, RARE_STATIONS, stationNote, stationWhere, acquire, salesStats, marketTrend, projectPrice } from "./common.js";
import { FISH_SECONDS, catchChance, spotYield, lureOptions, openSpots, sameCatch, sameCatchText, fitPole } from "./fishing.js";

// --- rules (explained on the page under "How this is calculated") -------------------------
const AH_CUT = 0.95;          // the AH keeps 5% of the sale price
const DEPOSIT = 0.15;         // deposit per listing as a share of the vendor sell price (Classic faction AH, 12 h)
const CRAFT_HOURS = 8;       // most hours a day anyone crafts one thing; caps crafts per day
const MIN_HOURS = 6;          // sales history needed before measured rates replace the listing-based guess
const GUESS_ABSORB = 0.25;    // without history: the market absorbs a quarter of what is listed, per day
const CROWD_DAYS = 2;         // above this many days of supply your share shrinks in proportion
const OVER_DAYS = 3;          // above this many days of supply the market is flagged oversupplied
const THIN = 1.15;            // a day's reagents costing 15%+ more than the top listings = thin reagent market
const SPIKE = 1.5;            // recent price 50%+ above the earlier average = possible manipulation
const SELL_DAYS = 1;          // a day's crafts sell over about a day: falling prices are projected this far
const FALLING = -0.05;        // price falling 5%+ a day = flagged
const SUPPLY_UP = 0.5;        // 50%+ more units listed than 24 h ago = flagged (competition piling up)
const VENDOR_CRAFTS = 20;     // crafts/day assumed when the vendor is the buyer (no demand limit)
const MAX_DEPTH = 200;        // never walk the order book for more than this many crafts
const SHOW_MAX = 200;         // rows rendered
const REFRESH_MS = 10 * 60e3; // reload prices and sales this often while the page is open

// Raw materials a player can gather, for "I gather my own". Crafted items are never treated as gathered.
const HERBS = new Set([2447, 765, 2449, 785, 2450, 2452, 2453, 3355, 3356, 3357, 3358, 3369, 3818, 3819, 3820, 3821, 4625, 8153, 8831, 8836, 8838, 8839, 8845, 8846, 13463, 13464, 13465, 13466, 13467, 13468, 19726, 248821, 248822, 248823, 249274, 249399, 249424]);
const STONES_GEMS = new Set([2835, 2836, 2838, 7912, 12365, 774, 818, 1206, 1210, 1529, 1705, 3864, 7909, 7910, 12361, 12364, 12799, 12800]);
const CLOTH = new Set([2589, 2592, 4306, 4338, 14047, 14256]);
let EFF_POLE = null; // fishing pole bonus usable at the character level (fitPole)
let FISH = null, FISHED = new Set(); // data/fishing.json; item ids that fishing catches
function gatherKind(id) {
  const n = ITEMS[id]?.n || "";
  if (FISHED.has(+id)) return "fish";
  if (HERBS.has(+id)) return "herb";
  if (STONES_GEMS.has(+id) || / Ore$/.test(n)) return "ore";
  if (CLOTH.has(+id)) return "cloth";
  if (/(Leather|Hide|hide|Scale|Leather Scraps)$/.test(n) && !/^(Cured|Enchanted) /.test(n)) return "leather";
  return null;
}

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const state = {
  faction: store.get("faction", "horde"),
  neutral: store.get("neutral", false),
  profs: (v => v && typeof v === "object" ? v : {})(store.get("mm:profs", {})), // name -> skill (missing = don't have it)
  share: (v => [0.1, 0.25, 0.5, 0.75, 1].includes(v) ? v : 0.5)(store.get("mm:share", 0.5)),
  // the default used to be 10s; an old saved 10 moves to 0 once
  minProfit: (v => v === 10 && !store.get("mm:minProfitV2", false) ? 0 : v)(num(store.get("mm:minProfit", 0), 0)),
  minMargin: num(store.get("mm:minMargin", 5), 5),
  hourValue: Math.max(0, num(store.get("lv:hourValue", 10), 10)), // gold an hour of your time is worth (shared with leveling and writs)
  minSales: num(store.get("mm:minSales", 5), 5),
  // "all" used to be the default; old saved "all" choices move to "buyable" once
  patterns: (v => ["all", "buyable", "trainer"].includes(v) && !(v === "all" && !store.get("mm:patternsV2", false)) ? v : "buyable")(store.get("mm:patterns", "buyable")),
  sort: (v => ["daily", "hour", "craft", "margin"].includes(v) ? v : "daily")(store.get("mm:sort", "daily")),
  ownMode: (v => ["market", "free"].includes(v) ? v : "market")(store.get("mm:ownMode", "market")),
  own: new Set(store.get("mm:own", [])),
  rare: store.get("mm:rare", false),
  risky: store.get("mm:risky", false),
  all: store.get("mm:all", false),
  open: new Set(),
  // fishing spots
  fishHours: num(store.get("mm:fishHours", 2), 2),
  castSec: num(store.get("mm:castSec", FISH_SECONDS), FISH_SECONDS),
  pole: num(store.get("mm:pole", 0), 0),
  level: num(store.get("mm:level", 60), 60),
  // what to do with the catch: best outlet per fish, cook everything you can, or sell everything raw
  fishUse: (v => ["best", "cook", "raw"].includes(v) ? v : store.get("mm:fishCook", true) === false ? "raw" : "best")(store.get("mm:fishUse", "best")),
  fishOpen: new Set(),
  lookup: store.get("mm:lookup", ""), // item name in the lookup box
};
let PRICES, REC, ITEMS, SALES = null, RECIPE = new Map(), loadedAt = 0;

const pl = c => c == null || !isFinite(c) ? "—"
  : `<span class="${Math.round(c) > 0 ? "pos" : Math.round(c) < 0 ? "neg" : ""}">${Math.round(c) > 0 ? "+" : ""}${gold(c)}</span>`;
const rate = n => !isFinite(n) ? "∞" : n >= 10 ? Math.round(n).toLocaleString("en-GB") : n >= 1 ? n.toFixed(1) : n > 0 ? n.toFixed(2) : "0";
const n0 = x => Math.round(x).toLocaleString("en-GB");
const pct = x => !isFinite(x) ? "∞" : `${Math.round(x * 100)}%`;

// Which professions count: the ones ticked, or all at 300 when none are.
function myProfs() {
  const picked = Object.entries(state.profs).filter(([, s]) => s > 0);
  return picked.length ? new Map(picked) : new Map([...REC.professions.map(p => [p.name, 300]), ["Fishing", 300]]);
}
// A pattern whose vendor or quest is only for the other faction can only be bought on the AH.
const otherFaction = r => { const f = r.src?.faction; return !!f && f !== "Both" && f.toLowerCase() !== state.faction; };
function patternCost(book, r) {
  if (r.source !== "item") return null;
  let best = null;
  // patterns that need reputation count only with "every pattern" (you own it then)
  const repOk = rep => !rep || state.patterns === "all";
  const vendorOk = !otherFaction(r) && repOk(r.src?.rep);
  for (const id of r.recipeItems) if (repOk(ITEMS[id]?.rep)) for (const c of [minPrice(book, id), vendorOk ? ITEMS[id]?.v : null]) if (c != null && (!best || c < best.cost)) best = { cost: c, id };
  // a bind-on-pickup pattern a vendor sells isn't in recipeItems: use the vendor's price
  if (!best && vendorOk && r.src?.k === "vendor" && r.src.cost != null) best = { cost: r.src.cost, id: r.src.item };
  // "every pattern (I already own them)": yours already; `buy` = what it would cost, for the details
  if (state.patterns === "all" && (best || !otherFaction(r))) return { cost: 0, owned: true, id: best?.id ?? r.src?.item ?? r.recipeItems[0], buy: best?.cost ?? null };
  return best || { cost: null, unknown: true };
}
// A red tag on crafts that need a quest first: a specialization (Armorsmith, Gnomish Engineer, ...) or a
// quest-reward pattern nobody sells on the AH. Shown only; the list doesn't filter them.
function gateText(r, pat) {
  if (r.spec) { const n = REC.specs?.[r.spec]?.name || "a specialization"; return { short: `${n} only`.toUpperCase(), long: `Needs the ${n} specialization, learned from a quest chain` }; }
  if (r.teach) { const t = r.teach[state.faction]; return { short: "SPECIAL TRAINER", long: `Ordinary trainers don't teach it: ${t.npc} (${t.at}) does, after the quest ${t.quest}` }; }
  if (r.src?.k === "quest" && (!pat || pat.unknown) && !pat?.owned) return { short: "QUEST", long: `The pattern is a reward from the quest "${r.src.quest}"` };
  return null;
}
// "every pattern": the details still say what getting it would take
const ownedPat = (r, pat) => {
  const rep = pat.id === r.src?.item ? r.src?.rep : ITEMS[pat.id]?.rep;
  const how = r.src?.k === "quest" && pat.buy == null ? `a reward from the quest "${esc(r.src.quest)}"` : pat.buy != null ? `costs ${gold(pat.buy)}` : r.src?.k === "drop" ? `drops${r.src.from ? ` from ${esc(r.src.from)}` : ""}, not on the AH now` : "not on the AH or a vendor now";
  return `counted as yours, no cost. If you don't have it: ${pat.id ? wh(pat.id, ITEMS[pat.id]?.n || "pattern") + ", " : ""}${how}${rep ? ` · <span class="neg">needs ${esc(repText(rep))}</span>` : ""}`;
};
const gateTag = (r, pat) => (g => g ? ` <span class="tag gate" title="${esc(g.long)}">⚠ ${esc(g.short)}</span>` : "")(gateText(r, pat));
function usable(r, profs, book) {
  if ((profs.get(r.prof) ?? 0) < r.learn) return "skill";
  if (r.needs && RARE_STATIONS.has(r.needs) && !state.rare) return "station";
  if (r.source === "item") {
    if (state.patterns === "trainer") return "pattern";
    if (otherFaction(r) && patternCost(book, r).unknown) return "faction";
    if (state.patterns === "buyable" && patternCost(book, r).unknown) return "pattern";
  }
  return null;
}

// Price trend of an item: the bot's market history (data/trends.json: robust price 24 h / 72 h ago and
// units listed), falling back to the average sold price of the last 6 h against the hours before.
let TRENDS = null;
const trend = id => marketTrend(TRENDS, SALES, state.faction, id);
const arrow = t => !t || Math.abs(t.pct) < 0.1 ? ""
  : `<span class="mm-trend ${t.pct > 0 ? "up" : "down"}" title="${esc(t.src)}: ${t.pct > 0 ? "+" : ""}${Math.round(t.pct * 100)}%">${t.pct > 0 ? "▲" : "▼"}${Math.abs(Math.round(t.pct * 100))}%</span>`;

// Crafting stations a row needs: its own craft's and those of parts it makes (a bar smelted at a Forge).
const subCrafts = e => e.deep.parts.flatMap(p => p.plan.filter(x => x[0] === "craft").map(x => RECIPE.get(x[1])).filter(Boolean));
const rowStations = e => [...new Set([e.r.needs, ...subCrafts(e).map(r => r.needs)].filter(Boolean))];
// one chip for all of a row's stations ("⚠ Anvil + Forge"), red when one is rare
const stationChip = ns => !ns.length ? "" : ` <span class="tag ${ns.some(n => RARE_STATIONS.has(n)) ? "gate" : "station"}" title="${esc(ns.map(stationNote).join(" "))}">⚠ ${ns.map(esc).join(" + ")}</span>`;

// Reagents for n crafts of r. Returns { cost, parts:[{id, q, cost, plan}] } or null if unavailable.
function reagentCost(r, n, env) {
  let cost = 0; const parts = [];
  for (const [id, q] of r.reagents) {
    const a = acquire(env.ctx, id, q * n);
    if (!a) return null;
    cost += a.cost; parts.push({ id, q, cost: a.cost / n, plan: a.plan });
  }
  return { cost, parts };
}

// Time: recipe.t is the client's cast time in seconds. A craft takes its own plus that of the parts you make for it.
const craftSecs = (r, parts, n) => (r.t || 0) + parts.reduce((a, p) => a + p.plan.reduce((b, x) => b + (x[0] === "craft" ? (RECIPE.get(x[1])?.t || 0) * x[2] : 0), 0), 0) / n;
const timeCost = secs => state.hourValue * 10000 / 3600 * secs; // copper
const dur = s => s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min${s < 600 && Math.round(s % 60) ? ` ${Math.round(s % 60)} s` : ""}` : `${(s / 3600).toFixed(1)} h`;

function evaluate(r, env) {
  const id = r.item, it = ITEMS[id] || {};
  const st = env.sales.stat(id);
  const minList = minPrice(env.sellBook, id), nListed = listed(env.sellBook, id), levels = env.sellBook[id]?.length || 0;
  const vend = it.s > 0 ? it.s : null;
  if (minList == null && st.avg == null && !vend) return { r, skip: "nomarket" };
  const tr = trend(id);
  const today = minList != null && st.avg != null ? Math.min(minList, st.avg) : (minList ?? st.avg);
  const gross = projectPrice(today, tr, SELL_DAYS); // falling prices keep falling while you sell
  const guess = !env.sales.ok;
  const perDay = guess ? nListed * GUESS_ABSORB : st.perDay;
  const supplyDays = guess ? null : perDay > 0 ? nListed / perDay : nListed > 0 ? Infinity : 0;
  const over = supplyDays != null && supplyDays > OVER_DAYS;
  const deposit = vend ? Math.round(vend * DEPOSIT) * (over ? 2 : 1) : 0;
  const ahNet = gross != null ? Math.floor(gross * AH_CUT) - deposit : null;
  const toVendor = vend != null && (ahNet == null || ahNet <= vend);
  const sellUnit = toVendor ? vend : ahNet;
  let share = state.share;
  if (!toVendor && supplyDays != null && supplyDays > CROWD_DAYS) share *= CROWD_DAYS / supplyDays;
  let crafts = toVendor ? VENDOR_CRAFTS : perDay * share / r.qty;

  const top = reagentCost(r, 1, env);
  if (!top) return { r, skip: "noreagents" };
  let n = Math.min(MAX_DEPTH, Math.max(1, Math.ceil(crafts))), deep = n === 1 ? top : reagentCost(r, n, env), supplyCap = null;
  if (!deep) { // the AH can't supply a full day: find how many crafts it can supply
    let lo = 1, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (reagentCost(r, m, env)) lo = m; else hi = m; }
    n = supplyCap = lo; deep = lo === 1 ? top : reagentCost(r, lo, env);
    crafts = Math.min(crafts, lo);
  }
  const cost = deep.cost / n;
  const secs = craftSecs(r, deep.parts, n), time = timeCost(secs);
  const timeCap = secs > 0 && crafts * secs > CRAFT_HOURS * 3600; // more than you could craft in a day
  if (timeCap) crafts = CRAFT_HOURS * 3600 / secs;
  const gain = sellUnit * r.qty - cost, profit = gain - time; // gold you end up with; the same minus your time
  const perHour = secs > 0 ? gain * 3600 / secs : 0;
  const margin = cost > 0 ? profit / cost : profit > 0 ? Infinity : 0;
  const daily = profit * crafts;
  const pat = patternCost(env.book, r);

  const flags = [];
  if (!toVendor) {
    if (guess) flags.push(["guess", "info", "No measured sales yet: demand guessed from what is listed"]);
    if (!guess && st.units < state.minSales) flags.push(["few sales", "risk", `Only ${n0(st.units)} sold in ${Math.round(env.sales.hours)} h of history`]);
    if (st.units === 0 && levels <= 1) flags.push(["one listing", "risk", "The price rests on a single listing and nothing has sold"]);
    if (tr && tr.pct > SPIKE - 1) flags.push(["price spike", "risk", `Price is up ${Math.round(tr.pct * 100)}% (${tr.src}), possibly manipulated`]);
    else if (minList != null && st.avg != null && st.units >= 3 && minList > st.avg * SPIKE) flags.push(["listed high", "info", "Listings sit well above what it actually sold for; priced at the sold average"]);
    if (over) flags.push(["oversupplied", "warn", `${supplyDays === Infinity ? "Nothing sold" : rate(supplyDays) + " days of supply"} on the AH`]);
    if (tr && tr.perDay <= FALLING) flags.push(["price falling", "warn", `Down about ${Math.round(-tr.perDay * 100)}% a day (${tr.src}); priced for selling over the next day`]);
    if (tr?.supply != null && tr.supply >= SUPPLY_UP) flags.push(["supply rising", "warn", `${Math.round(tr.supply * 100)}% more listed than 24 h ago: others are making it too`]);
  } else if (gross != null) flags.push(["vendor it", "info", "The AH pays less than the vendor after the cut and deposit"]);
  if (deep.cost / n > top.cost * THIN && deep.cost / n - top.cost > 100) flags.push(["thin reagents", "warn", `A day's reagents cost ${Math.round((deep.cost / n / top.cost - 1) * 100)}% more than the cheapest listings`]);
  if (supplyCap != null) flags.push(["reagent supply", "warn", `The AH only has reagents for ${supplyCap} craft${supplyCap === 1 ? "" : "s"} right now`]);
  if (timeCap) flags.push(["slow craft", "warn", `Takes ${dur(secs)} each: capped at ${CRAFT_HOURS} hours of crafting a day`]);
  const risky = flags.some(f => f[1] === "risk");

  return { r, id, it, st, minList, nListed, levels, vend, gross, today, guess, perDay, supplyDays, over, deposit, ahNet, toVendor, sellUnit, share,
    crafts, n, top, deep, cost, secs, time, gain, perHour, profit, margin, daily, tr, pat, flags, risky, supplyCap };
}

// --- fishing spots ------------------------------------------------------------------------------
// What a unit sells for on your faction's AH after a falling price, the cut and a lost deposit, and how many a
// day you can sell at your share (the same rules as crafts). net null = no AH price.
function sellModel(id, env) {
  const it = ITEMS[id] || {}, st = env.sales.stat(id);
  const minList = minPrice(env.sellBook, id), nListed = listed(env.sellBook, id);
  const vend = it.s > 0 ? it.s : 0;
  if (minList == null && st.avg == null) return { net: null, vend, demand: 0 };
  const tr = trend(id);
  const today = minList != null && st.avg != null ? Math.min(minList, st.avg) : (minList ?? st.avg);
  const gross = projectPrice(today, tr, SELL_DAYS);
  const guess = !env.sales.ok;
  const perDay = guess ? nListed * GUESS_ABSORB : st.perDay;
  const supplyDays = guess ? null : perDay > 0 ? nListed / perDay : nListed > 0 ? Infinity : 0;
  const over = supplyDays != null && supplyDays > OVER_DAYS;
  const net = Math.floor(gross * AH_CUT) - (vend ? Math.round(vend * DEPOSIT) * (over ? 2 : 1) : 0);
  let share = state.share;
  if (supplyDays != null && supplyDays > CROWD_DAYS) share *= CROWD_DAYS / supplyDays;
  const unreliable = !guess && st.units < state.minSales && !state.risky;
  return { net, vend, demand: unreliable ? 0 : perDay * share, today, tr, guess, perDay, nListed, unreliable };
}
// Ways to turn one fish into money, best first: sell raw on the AH (up to demand), cook it and sell the dish
// on the AH (up to the dish's demand), cook and vendor the dish, or vendor it raw. Cooking costs the other
// reagents and your time value per craft.
// mode "cook": cooking comes first (dish on the AH, then the dish at the vendor), raw only for what can't be cooked.
function fishOutlets(id, env, cookers, mode = "best") {
  const outs = [];
  const raw = sellModel(id, env);
  if (raw.net != null && raw.net > raw.vend && raw.demand > 0) outs.push({ how: "AH", unit: raw.net, cap: raw.demand, m: raw });
  for (const c of cookers.get(id) || []) {
    const dish = sellModel(c.r.item, env);
    const per = (u, qty) => (u * c.r.qty - c.other - timeCost(c.r.t || 0)) / c.fishQty;
    if (dish.net != null && dish.net > dish.vend && dish.demand > 0) outs.push({ how: "cook", r: c.r, unit: per(dish.net), cap: dish.demand / c.r.qty * c.fishQty, m: dish });
    if (dish.vend) outs.push({ how: "cook-vendor", r: c.r, unit: per(dish.vend), cap: Infinity });
  }
  outs.push({ how: "vendor", unit: raw.vend, cap: Infinity });
  const cookFirst = o => mode === "cook" && o.how.startsWith("cook") ? 0 : 1;
  return outs.filter(o => o.unit > 0 || o.how === "vendor" || (mode === "cook" && o.how.startsWith("cook")))
    .sort((a, b) => cookFirst(a) - cookFirst(b) || b.unit - a.unit);
}
function fishCompute(res) {
  const skill = res.profs.get("Fishing");
  if (!skill || !FISH) return null;
  const env = { book: res.book, sellBook: res.sellBook, sales: res.sales };
  // cooking recipes you can make that use a fish (other reagents bought at today's prices)
  const cookers = new Map();
  if (res.profs.has("Cooking")) {
    for (const p of REC.professions) if (p.name === "Cooking") for (const r of p.recipes) {
      if (!r.item || usable(r, res.profs, res.book)) continue;
      const fishR = r.reagents.find(([id]) => FISHED.has(id));
      if (!fishR) continue;
      let other = 0, ok = true;
      for (const [id, q] of r.reagents) {
        if (id === fishR[0]) continue;
        const a = acquire(res.ctx, id, q);
        if (!a) { ok = false; break; }
        other += a.cost;
      }
      if (ok) (cookers.get(fishR[0]) || cookers.set(fishR[0], []).get(fishR[0])).push({ r, fishQty: fishR[1], other });
    }
  }
  const hours = Math.max(0.25, state.fishHours), sec = Math.max(5, state.castSec);
  const outlets = new Map();
  const noCook = new Map();
  const outOf = (id, mode) => { const k = mode + id; return outlets.get(k) || outlets.set(k, fishOutlets(id, env, mode === "raw" ? noCook : cookers, mode)).get(k); };
  // a day's catch at a spot, each fish sent to its outlets in order (AH and dish sales capped at your share)
  const sell = (yieldPer, catches, mode) => {
    const items = []; let gross = 0;
    for (const [id, n] of yieldPer) {
      let left = n * catches; const parts = [];
      for (const out of outOf(id, mode)) {
        if (left <= 0) break;
        const k = Math.min(left, out.cap);
        if (k <= 0) continue;
        parts.push({ ...out, units: k }); gross += k * out.unit; left -= k;
      }
      items.push({ id, units: n * catches, parts, value: parts.reduce((a, x) => a + x.units * x.unit, 0) });
    }
    return { items: items.sort((a, b) => b.value - a.value), gross };
  };
  // Spots that catch exactly the same fish at the same skill are one row: pick whichever is convenient.
  const groups = new Map();
  for (const sp of openSpots(FISH, state.faction, state.level)) {
    const k = sp.base + "|" + JSON.stringify(sp.fish) + "|" + sp.seasonal;
    (groups.get(k) || groups.set(k, []).get(k)).push(sp);
  }
  const rows = []; let tooLow = 0;
  for (const spots of groups.values()) {
    spots.sort((a, b) => a.levels[0] - b.levels[0] || a.name.localeCompare(b.name));
    const sp = spots[0], yieldPer = spotYield(sp);
    let best = null;
    for (const o of lureOptions(FISH, res.book, skill)) {
      const p = catchChance(sp, skill + (EFF_POLE ?? state.pole) + o.bonus);
      if (p <= 0) continue;
      const catches = 3600 / sec * p * hours; // per day
      const { items, gross } = sell(yieldPer, catches, state.fishUse);
      const lure = o.perHour * hours;
      const daily = gross - lure;
      if (!best || daily > best.daily) best = { sp, spots, o, p, catches, items, gross, lure, daily, perHour: daily / hours };
    }
    if (!best) { tooLow += spots.length; continue; }
    // the same catch handled the other ways, for comparison
    best.alt = Object.fromEntries(["best", "cook", "raw"].map(m => [m, sell(yieldPer, best.catches, m).gross - best.lure]));
    rows.push(best);
  }
  rows.sort((a, b) => b.daily - a.daily);
  return { rows, tooLow, skill, hours, cooking: cookers.size > 0 };
}

function compute() {
  const book = makeBook(PRICES, state.faction, state.neutral);
  const sellBook = makeBook(PRICES, state.faction, false);
  const sales = salesStats(SALES, [state.faction], MIN_HOURS);
  const profs = myProfs();
  const recipes = REC.professions.flatMap(p => p.recipes);
  const makers = new Map();
  for (const r of recipes) if (r.item && !usable(r, profs, book)) (makers.get(r.item) || makers.set(r.item, []).get(r.item)).push(r);
  // What your own gathered units would have earned instead: the AH (after cut, deposit and a falling price) for
  // as many as the market takes a day at your share, the vendor for the rest. Selling 8,000 raw fish a day at
  // the cheapest listing isn't possible, so a day's worth of reagents is mostly worth the vendor price.
  const ownUnit = (id, qty) => {
    if (state.ownMode === "free") return 0;
    const m = sellModel(id, env);
    if (m.net == null || m.net <= m.vend) return m.vend;
    const k = Math.min(qty, m.demand);
    return (k * m.net + (qty - k) * m.vend) / qty;
  };
  const ctx = { book, makers, items: ITEMS, can: () => true, timeCost: r => timeCost(r.t || 0), own: (id, qty = 1) => state.own.has(gatherKind(id)) ? ownUnit(id, Math.max(1, qty)) : null };
  const env = { book, sellBook, sales, ctx };
  const hidden = { enchant: 0, skill: 0, station: 0, pattern: 0, faction: 0, nomarket: 0, noreagents: 0, risky: 0, low: 0, loss: 0 };
  const rows = [];
  for (const r of recipes) {
    if (!profs.has(r.prof) || !r.prof) continue;
    const why = usable(r, profs, book);
    if (why) { hidden[why]++; continue; }
    if (!r.item) { hidden.enchant++; continue; }
    const e = evaluate(r, env);
    if (e.skip) { hidden[e.skip]++; continue; }
    if (!state.all) {
      if (e.profit <= 0) { hidden.loss++; continue; }
      if (e.profit < state.minProfit * 100 || e.margin * 100 < state.minMargin) { hidden.low++; continue; }
    }
    if (e.risky && !state.risky) { hidden.risky++; continue; }
    rows.push(e);
  }
  const key = { daily: e => e.daily, hour: e => e.perHour, craft: e => e.profit, margin: e => e.margin }[state.sort];
  rows.sort((a, b) => key(b) - key(a) || b.profit - a.profit);
  return { rows, hidden, sales, profs, book, sellBook, ctx };
}

function sourceText(p, part, n) {
  const [kind, id] = p.plan[0];
  if (kind === "ah") return `AH · ${gold(part.cost / part.q)} each for ${n0(part.q * n)}`;
  if (kind === "vendor") return "vendor";
  if (kind === "own") return state.ownMode === "free" ? "own · free" : "own · valued at what selling them would get (AH up to demand, then vendor)";
  if (kind === "craft") return `craft · ${esc(RECIPE.get(id)?.name || "recipe")}`;
  return kind;
}

// time spent per craft on each part you make yourself
function partTimes(e) {
  const m = new Map();
  for (const p of e.deep.parts) for (const x of p.plan) if (x[0] === "craft") m.set(x[1], (m.get(x[1]) || 0) + x[2] / e.n);
  return [...m].map(([id, q]) => { const r = RECIPE.get(id); return `<li><span>${q >= 1.05 || q <= 0.95 ? rate(q) + " × " : ""}${esc(r.name)}</span><b>${dur(q * (r.t || 0))}</b></li>`; }).join("");
}

function detail(e, sales) {
  const r = e.r;
  const reag = e.deep.parts.map(p => `<li><span>${p.q} × ${wh(p.id, ITEMS[p.id]?.n || p.id)}<small class="muted"> — ${sourceText({ plan: p.plan }, p, e.n)}</small></span><b>${gold(p.cost)}</b></li>`).join("");
  const sell = e.toVendor
    ? `<li>Vendor sell price<b>${gold(e.vend)}</b></li>${e.gross != null ? `<li class="muted"><span>AH would net (after cut, deposit)</span><b>${gold(e.ahNet)}</b></li>` : ""}`
    : `<li>Cheapest listing${e.levels ? ` (${n0(e.nListed)} listed)` : ""}<b>${e.minList != null ? gold(e.minList) : "none"}</b></li>
       <li>Average sold price${e.st.units ? ` (${n0(e.st.units)} sold)` : ""}<b>${e.st.avg != null ? gold(Math.round(e.st.avg)) : "no sales yet"}</b></li>
       ${e.today !== e.gross ? `<li>Today (the lower)<b>${gold(e.today)}</b></li>
       <li>Falling ${Math.round(-e.tr.perDay * 100)}%/day: price when it sells<b>${gold(e.gross)}</b></li>` : `<li>Price used (the lower)<b>${gold(e.gross)}</b></li>`}
       <li>AH cut 5%<b>−${gold(e.gross - Math.floor(e.gross * AH_CUT))}</b></li>
       <li>Lost deposit${e.over ? " ×2 (oversupplied)" : ""}<b>${e.deposit ? "−" + gold(e.deposit) : gold(0)}</b></li>
       <li>Net per unit<b>${gold(e.ahNet)}</b></li>
       ${e.vend ? `<li class="muted"><span>Vendor would pay</span><b>${gold(e.vend)}</b></li>` : ""}`;
  const market = e.toVendor ? `<li>Vendors buy any amount; assumed ${VENDOR_CRAFTS} crafts/day${e.supplyCap != null ? `, capped at ${e.supplyCap} by AH reagents` : ""}.</li>`
    : `<li>${e.guess ? "Guessed demand (¼ of listed)" : `Taken off the AH per day: bought or cancelled (${Math.round(sales.hours)} h of history)`}<b>${rate(e.perDay)}</b></li>
       ${e.supplyDays != null ? `<li>Days of supply on the AH<b>${rate(e.supplyDays)}</b></li>` : ""}
       <li>Your share${e.share < state.share ? " (reduced by competition)" : ""}<b>${pct(e.share)}</b></li>
       <li>Crafts per day<b>${rate(e.crafts)}</b></li>`;
  const pat = e.pat ? `<p class="fine">Pattern: ${e.pat.owned ? ownedPat(r, e.pat) : e.pat.unknown ? `not on the AH or a vendor (Merchant's Favor vendor, drop or quest)${r.recipeItems.length ? " · " + r.recipeItems.map(id => wh(id, ITEMS[id]?.n || "pattern")).join(", ") : ""}`
    : `${wh(e.pat.id, ITEMS[e.pat.id]?.n || "pattern")} costs ${gold(e.pat.cost)}${r.src?.k === "vendor" && stockNote(ITEMS[r.src.item ?? e.pat.id]) ? ` · <span class="neg">the vendor (${esc(r.src.npc || "?")}) has ${stockNote(ITEMS[r.src.item ?? e.pat.id])}</span>` : ""}${e.profit > 0 ? ` · pays back after ${n0(Math.ceil(e.pat.cost / e.profit))} crafts${e.daily > 0 ? ` (~${rate(e.pat.cost / e.daily)} days)` : ""}` : ""}`}</p>` : "";
  const flags = e.flags.length ? `<ul class="mm-flaglist">${e.flags.map(([t, k, why]) => `<li><span class="mm-flag ${k}">${t}</span> ${esc(why)}</li>`).join("")}</ul>` : "";
  return `<tr class="detail"><td colspan="8">
    <div class="mm-detail">
      <div><h3>Reagents per craft</h3><ul class="mm-kv">${reag}<li class="tot">Total${e.n > 1 ? ` (bought for ${n0(e.n)} crafts)` : ""}<b>${gold(e.cost)}</b></li>${e.n > 1 ? `<li class="muted"><span>Top listings only</span><b>${gold(e.top.cost)}</b></li>` : ""}</ul>
        <h3>Time per craft</h3><ul class="mm-kv"><li>${esc(r.name)}<b>${dur(r.t || 0)}</b></li>${partTimes(e)}<li class="tot">Total<b>${dur(e.secs)}</b></li><li class="muted"><span>Worth, at ${state.hourValue}g an hour</span><b>${e.time >= 1 ? "−" + gold(e.time) : gold(0)}</b></li></ul></div>
      <div><h3>Selling${r.qty > 1 ? ` (${r.qty} per craft)` : ""}</h3><ul class="mm-kv">${sell}</ul></div>
      <div><h3>Market</h3><ul class="mm-kv">${market}</ul></div>
    </div>
    ${flags}${pat}${(g => g ? `<p class="fine gate-note">⚠ ${esc(g.long)}</p>` : "")(gateText(r, e.pat))}
    <p class="fine">${esc(r.prof)}${r.isNew ? " · new in Forever" : ""} · learn ${r.learn}${r.est ? " (est.)" : ""} · <span class="o">${r.yellow}</span> <span class="y">${r.green}</span> <span class="gr">${r.grey}</span></p>
    ${rowStations(e).map(n => (parts => `<p class="fine"><b>⚠ Crafting station: ${esc(n)}</b>${n !== r.needs && parts.length ? ` (to make ${parts.map(esc).join(", ")})` : ""} · ${esc(stationWhere(n))}</p>`)([...new Set(subCrafts(e).filter(x => x.needs === n).map(x => ITEMS[x.item]?.n || x.name))])).join("")}
  </td></tr>`;
}

function render() {
  if (!PRICES || !REC) return;
  const t0 = performance.now();
  $("#market").textContent = `${PRICES.region} · ${PRICES.ruleset.name} · ${PRICES.factions[state.faction].house.name}${state.neutral ? " + Blackwater" : ""}`;
  // a pole the character level can't equip falls back to the best one it can
  // the pole this character can equip (the saved choice stays, so raising the level brings it back)
  EFF_POLE = fitPole($("#pole"), state.level, state.pole);
  const res = compute();
  const { rows, hidden, sales } = res;
  paintStatus();
  renderFish(res);
  renderLookup();

  const best = rows.find(e => e.profit > 0);
  const profitable = rows.filter(e => e.profit > 0).length;
  $("#summary").innerHTML = `
    <div class="pick"><span class="eyebrow">Best by ${{ daily: "profit per day", hour: "gold per hour", craft: "profit per craft", margin: "margin" }[state.sort]}</span><b>${best ? (state.sort === "daily" ? pl(best.daily) : state.sort === "hour" ? pl(best.perHour) : state.sort === "craft" ? pl(best.profit) : pct(best.margin)) : "—"}</b><small>${best ? esc(best.r.name) : "nothing profitable with these settings"}</small></div>
    <div><span class="eyebrow">Profitable crafts</span><b>${profitable}</b><small>${state.all ? "showing all" : `above ${state.minProfit}s and ${state.minMargin}%`}</small></div>
    <div><span class="eyebrow">Sales history</span><b>${SALES ? `${sales.hours < 10 ? sales.hours.toFixed(1) : Math.round(sales.hours)} h` : "—"}</b><small>${sales.ok ? "measured sales per day" : `guessing until ${MIN_HOURS} h`}</small></div>`;
  $("#salesnote").innerHTML = !SALES ? `<p class="warn">Sales data could not be loaded, so demand is guessed from listings.</p>`
    : sales.ok ? (sales.hours < 48 ? `<p class="hint">Sales measured over ${Math.round(sales.hours)} h of snapshots — still a short window, treat daily rates as rough.</p>` : "")
    : `<p class="warn"><b>Not enough sales history yet</b> (${sales.hours.toFixed(1)} of ${MIN_HOURS} h). Demand is guessed as a quarter of the units listed per day and every row is marked <i>guess</i>. Measured sales take over automatically.</p>`;

  const shown = rows.slice(0, SHOW_MAX);
  $("#rows").innerHTML = shown.map(e => {
    const r = e.r, open = state.open.has(r.id);
    // One quiet line under the name; only warnings get a chip. Info flags and "new in Forever" are in the details.
    const tags = [
      esc(r.prof),
      r.qty > 1 ? `makes ${r.qty}` : "",
      e.pat ? `<span class="pat-txt" title="Learned from a pattern">${e.pat.owned ? "pattern: you have it" : e.pat.unknown ? "pattern: no price" : "pattern " + gold(e.pat.cost, { short: true })}</span>` : "",
    ].filter(Boolean).join(" · ") + e.flags.filter(f => f[1] !== "info").map(([t, k, why]) => ` <span class="mm-flag ${k}" title="${esc(why)}">${t}</span>`).join("");
    const market = e.toVendor ? `<span class="muted">vendor</span>`
      : `<span title="Units taken off the AH per day: bought, or cancelled by the seller (the API can't tell them apart)">${rate(e.perDay)}/day off AH</span>${e.guess ? "*" : ""}<small>${n0(e.nListed)} listed${e.supplyDays != null && e.nListed ? ` · ${rate(e.supplyDays)} d` : ""}</small>`;
    return `<tr class="row${open ? " open" : ""}${e.profit <= 0 ? " mm-loss" : ""}" data-id="${r.id}" tabindex="0" aria-expanded="${open}">
      <td><div class="crate"><span class="caret">▸</span><div><b>${wh(e.id, r.name)}</b>${gateTag(r, e.pat)}${stationChip(rowStations(e))}<div class="meta mm-sub">${tags}</div></div></div></td>
      <td class="num">${gold(e.sellUnit)}${arrow(e.tr)}<small>${e.toVendor ? "vendor price" : `you get · ${e.st.avg != null && e.minList != null && e.st.avg < e.minList ? "sold avg" : e.minList != null ? "listed" : "sold avg"} ${gold(e.today)}`}</small></td>
      <td class="num">${gold(e.cost)}${e.flags.some(f => f[0] === "thin reagents") ? `<small>top ${gold(e.top.cost)}</small>` : ""}</td>
      <td class="num">${pl(e.profit)}<small>${e.cost > 0 ? pct(e.margin) + " margin" : ""}</small></td>
      <td class="num">${market}</td>
      <td class="num">${e.toVendor ? `${n0(e.crafts * r.qty)}` : rate(e.crafts * r.qty)}<small>${rate(e.crafts)} craft${e.crafts === 1 ? "" : "s"} · ${dur(e.crafts * e.secs)}</small></td>
      <td class="num">${pl(e.perHour)}<small>${dur(e.secs)} each</small></td>
      <td class="num mm-daily">${pl(e.daily)}</td>
    </tr>${open ? detail(e, sales) : ""}`;
  }).join("") || `<tr><td colspan="8" class="empty">No crafts match. Raise your skill, or lower the filters under More options.</td></tr>`;

  const h = [];
  if (rows.length > SHOW_MAX) h.push(`top ${SHOW_MAX} of ${rows.length} shown`);
  if (hidden.loss) h.push(`${hidden.loss} lose money${state.hourValue ? " or pay less than your time" : ""}`);
  if (hidden.low) h.push(`${hidden.low} below your minimum profit or margin`);
  if (hidden.risky) h.push(`${hidden.risky} unreliable markets`);
  if (hidden.nomarket) h.push(`${hidden.nomarket} never listed or sold (no price; may be bind-on-pickup)`);
  if (hidden.noreagents) h.push(`${hidden.noreagents} with reagents not available right now`);
  if (hidden.station) h.push(`${hidden.station} need a rare station`);
  if (hidden.pattern) h.push(`${hidden.pattern} need a pattern you excluded`);
  if (hidden.faction) h.push(`${hidden.faction} need a pattern only the other faction can buy (none on the AH now)`);
  if (hidden.skill) h.push(`${hidden.skill} above your skill`);
  if (hidden.enchant) h.push(`${hidden.enchant} enchantments (can't be sold)`);
  $("#hidden").innerHTML = h.length ? `Hidden: ${h.join(" · ")}.` : "";
  $("#perf").textContent = `Priced ${rows.length + Object.values(hidden).reduce((a, b) => a + b, 0)} recipes in ${Math.round(performance.now() - t0)} ms. Click a row for the breakdown.${rows.some(e => e.guess) ? " * guessed demand." : ""}`;
}

const fishPart = x => x.how === "AH" ? "AH" : x.how === "cook" ? `cooked → AH (${esc(x.r.name)})` : x.how === "cook-vendor" ? `cooked → vendor (${esc(x.r.name)})` : "vendor";
function renderFish(res) {
  const f = fishCompute(res);
  $("#fishPanel").hidden = !f;
  if (!f) return;
  $("#fishuse").disabled = !res.profs.has("Cooking");
  const best = f.rows[0];
  $("#fishSummary").innerHTML = `
    <div class="pick"><span class="eyebrow">Best spot at fishing ${f.skill}</span><b>${best ? pl(best.perHour) + "/h" : "—"}</b><small>${best ? esc(best.sp.name) : "no spot you can fish"}</small></div>
    <div><span class="eyebrow">Per day</span><b>${best ? pl(best.daily) : "—"}</b><small>${f.hours} h of fishing</small></div>
    <div><span class="eyebrow">Catch</span><b>${best ? Math.round(best.catches).toLocaleString("en-GB") : "—"}</b><small>fish a day at ${state.castSec} s a cast</small></div>
    <div><span class="eyebrow">Cooking</span><b>${!f.cooking || state.fishUse === "raw" ? "off" : state.fishUse === "cook" ? "everything" : "when it pays"}</b><small>${!f.cooking ? (res.profs.has("Cooking") ? "no fish recipe at your skill" : "tick Cooking to cook the catch") : best ? `raw only ${pl(best.alt.raw)} · cook all ${pl(best.alt.cook)} a day` : ""}</small></div>`;
  $("#fishRows").innerHTML = f.rows.slice(0, 40).map((e, i) => {
    const sp = e.sp, open = state.fishOpen.has(sp.name);
    const others = e.spots.slice(1);
    const similar = sameCatch(openSpots(FISH, state.faction, state.level), sp); // incl. spots that differ only in the seasonal fish
    const away = Math.round((1 - e.p) * 100);
    const top = e.items.filter(x => x.value > 0).slice(0, 3).map(x => `${esc(ITEMS[x.id]?.n || x.id)}`).join(", ");
    const ah = e.items.reduce((a, x) => a + x.parts.filter(p => p.how === "AH").reduce((b, p) => b + p.units, 0), 0);
    const cooked = e.items.reduce((a, x) => a + x.parts.filter(p => p.how.startsWith("cook")).reduce((b, p) => b + p.units, 0), 0);
    const vend = e.items.reduce((a, x) => a + x.units, 0) - ah - cooked;
    const how = [ah >= 1 ? `${n0(ah)} AH` : "", cooked >= 1 ? `${n0(cooked)} cooked` : "", vend >= 1 ? `${n0(vend)} vendor` : ""].filter(Boolean).join(" · ");
    const key = sp.name;
    return `<tr class="row${open ? " open" : ""}" data-fish="${esc(key)}" tabindex="0" aria-expanded="${open}">
      <td><div class="crate"><span class="caret">▸</span><div><b>${esc(sp.name)}</b>${others.length ? ` <small class="muted">or ${others.length} more</small>` : ""}<div class="meta">${[`level ${sp.levels[0]}–${sp.levels[1]}`, e.o.lure ? `<span class="act-tool">${esc(ITEMS[e.o.lure.id]?.n || "lure")} (+${e.o.bonus})</span>` : "", away ? `${away}% get away` : ""].filter(Boolean).join(" · ")}</div><div class="meta">${top}</div>${similar.length ? `<div class="meta">Same catch: ${sameCatchText(FISH, ITEMS, similar, esc)}</div>` : ""}</div></div></td>
      <td class="num">${n0(e.catches)}<small>${Math.round(e.p * 100)}% catch</small></td>
      <td class="num">${how || "—"}</td>
      <td class="num">${e.lure ? gold(e.lure) : "—"}</td>
      <td class="num">${pl(e.perHour)}</td>
      <td class="num mm-daily">${pl(e.daily)}</td>
    </tr>${open ? `<tr class="detail"><td colspan="6"><ul class="mm-kv">${e.items.filter(x => x.units >= 0.5).map(x => `<li><span>${n0(x.units)} × ${wh(x.id, ITEMS[x.id]?.n || x.id)}<small class="muted"> — ${x.parts.map(p => `${n0(p.units)} ${fishPart(p)} at ${gold(Math.round(p.unit))}`).join(", ")}</small></span><b>${gold(Math.round(x.value))}</b></li>`).join("")}
      ${e.lure ? `<li><span>Lures: ${esc(ITEMS[e.o.lure.id]?.n)} every ${e.o.lure.mins} min</span><b>−${gold(Math.round(e.lure))}</b></li>` : ""}
      <li class="tot">Per day<b>${pl(e.daily)}</b></li>
      ${f.cooking ? `<li class="muted"><span>Same catch: best of raw / cooked · cook everything · sell raw</span><b>${pl(e.alt.best)} · ${pl(e.alt.cook)} · ${pl(e.alt.raw)}</b></li>` : ""}</ul>
      <p class="fine">Nothing gets away from skill ${sp.full} (with pole and lure). AH sales are capped at your share of each fish's measured daily sales; the rest is cooked or vendored.</p></td></tr>` : ""}`;
  }).join("") || `<tr><td colspan="6" class="empty">No spot catches anything at fishing ${f.skill}.</td></tr>`;
  $("#fishHidden").textContent = f.tooLow ? `${f.tooLow} spots need more fishing skill (or a better lure).` : "";
}

// --- item lookup --------------------------------------------------------------------------------
// Any item the bot prices or tracks: its price, listings and units off the AH per day on each house,
// what you'd get selling it on yours, and the recipes that make or use it.
let NAMES = null; // lowercased name -> item id
function lookupIndex() {
  if (NAMES) return NAMES;
  NAMES = new Map();
  const ids = new Set();
  for (const src of [PRICES?.factions, SALES?.factions]) for (const f of Object.values(src || {})) for (const id of Object.keys(f.items || {})) ids.add(+id);
  for (const id of ids) { const n = ITEMS[id]?.n; if (n && !NAMES.has(n.toLowerCase())) NAMES.set(n.toLowerCase(), id); }
  $("#lookupList").innerHTML = [...NAMES.values()].map(id => ITEMS[id].n).sort().map(n => `<option value="${esc(n)}">`).join("");
  return NAMES;
}
function renderLookup() {
  const out = $("#lookupOut"), q = state.lookup.trim();
  if (!PRICES) return;
  lookupIndex(); // fills the suggestions
  if (!q) { out.innerHTML = ""; return; }
  const id = lookupIndex().get(q.toLowerCase());
  if (!id) { out.innerHTML = `<p class="hint">Pick an item from the list. Only items the price bot tracks (reagents, crafted items, fish) are in it.</p>`; return; }
  const it = ITEMS[id] || {};
  const houses = [state.faction, state.faction === "horde" ? "alliance" : "horde", "neutral"].filter(f => PRICES.factions[f]);
  const vs = (now, then, fmt) => then == null ? "" : `${fmt(then)}${now != null && then > 0 ? ` <span class="${now >= then ? "pos" : "neg"}">${now >= then ? "▲" : "▼"}${Math.abs(Math.round((now / then - 1) * 100))}%</span>` : ""}`;
  const rowsH = houses.map(f => {
    const book = makeBook(PRICES, f, false), ss = salesStats(SALES, [f], MIN_HOURS), s = ss.stat(id);
    const t = TRENDS?.factions?.[f]?.[id] || [];
    const min = minPrice(book, id), n = listed(book, id);
    const days = ss.ok ? (s.perDay > 0 ? n / s.perDay : n > 0 ? Infinity : 0) : null;
    const g = c => gold(Math.round(c));
    return `<tr${f === state.faction ? ` class="you"` : ""}>
      <td>${esc(PRICES.factions[f].house.name)}${f === state.faction ? " <small class=\"muted\">yours</small>" : ""}</td>
      <td class="num">${min != null ? gold(min) : "—"}</td>
      <td class="num">${t[0] != null ? g(t[0]) : "—"}${t[1] != null || t[2] != null ? `<small>24 h ago ${vs(t[0], t[1], g) || "—"}</small><small>3 d ago ${vs(t[0], t[2], g) || "—"}</small>` : ""}</td>
      <td class="num">${n0(n)}${t[4] != null || t[5] != null ? `<small>24 h ago ${vs(n, t[4], n0) || "—"}</small><small>3 d ago ${vs(n, t[5], n0) || "—"}</small>` : ""}</td>
      <td class="num">${ss.hours ? rate(s.perDay) : "—"}<small>${n0(s.units)} in ${Math.round(ss.hours)} h</small></td>
      <td class="num">${s.avg != null ? g(s.avg) : "—"}</td>
      <td class="num">${days == null ? "—" : rate(days)}</td></tr>`;
  }).join("");

  const env = { sellBook: makeBook(PRICES, state.faction, false), sales: salesStats(SALES, [state.faction], MIN_HOURS) };
  const m = sellModel(id, env), ahWins = m.net != null && m.net > m.vend;
  const tr = trend(id);
  const tiles = `<div class="plan-sum">
    <div class="pick"><span class="eyebrow">You get each</span><b>${ahWins ? gold(m.net) : m.vend ? gold(m.vend) : "—"}</b><small>${ahWins ? `on your AH after the cut and deposits${m.tr && m.tr.perDay < 0 ? `, ${m.tr.src.includes("3 days") ? "3-day" : "recent"} fall projected a day ahead` : ""}` : m.vend ? "vendor price (pays more than the AH)" : "no price"}</small></div>
    <div><span class="eyebrow">You could sell / day</span><b>${ahWins ? rate(m.demand) : m.vend ? "any" : "—"}</b><small>${ahWins ? (m.unreliable ? "too few units off the AH to trust" : `at your ${pct(state.share)} share${m.guess ? ", guessed from listings" : ""}`) : m.vend ? "to the vendor" : ""}</small></div>
    <div><span class="eyebrow">Off your AH / day</span><b>${env.sales.hours ? rate(env.sales.stat(id).perDay) : "—"}</b><small>bought or cancelled, at most this many sold</small></div>
    <div><span class="eyebrow">Price trend</span><b>${tr ? `${tr.pct > 0 ? "+" : tr.pct < 0 ? "−" : ""}${Math.abs(Math.round(tr.pct * 100))}%` : "—"}</b><small>${!tr ? "no history yet" : tr.src.startsWith("market price, last 3") ? `in 24 h · ${tr.perDay > 0 ? "+" : tr.perDay < 0 ? "−" : ""}${Math.abs(Math.round(tr.perDay * 100))}%/day over 3 days` : esc(tr.src)}</small></div></div>`;

  const made = [], used = [];
  for (const r of RECIPE.values()) {
    if (r.item === id) made.push(r);
    const q2 = r.reagents.find(([x]) => x === id);
    if (q2) used.push([r, q2[1]]);
  }
  const byProf = (a, b) => a.prof.localeCompare(b.prof) || a.learn - b.learn;
  const MAX = 14, more = n => n > MAX ? `<li class="muted"><span>and ${n - MAX} more</span></li>` : "";
  const recipe = (r, q3) => `<li><span>${r.item ? wh(r.item, r.name) : esc(r.name)}${q3 ? ` <small class="muted">needs ${q3}</small>` : ""}</span><b>${esc(r.prof)} ${r.learn}</b></li>`;
  const uses = made.length || used.length ? `<div class="mm-detail mm-lookup-uses">
    ${made.length ? `<div><h3>Made by</h3><ul class="mm-kv">${made.sort(byProf).slice(0, MAX).map(r => `<li><span>${r.reagents.map(([x, k]) => `${k} ${esc(ITEMS[x]?.n || x)}`).join(", ")}${r.qty > 1 ? ` → ${r.qty}` : ""}</span><b>${esc(r.prof)} ${r.learn}</b></li>`).join("")}${more(made.length)}</ul></div>` : ""}
    ${used.length ? `<div><h3>Used in (${used.length})</h3><ul class="mm-kv">${used.sort((a, b) => byProf(a[0], b[0])).slice(0, MAX).map(([r, k]) => recipe(r, k)).join("")}${more(used.length)}</ul></div>` : ""}
  </div>` : "";

  out.innerHTML = `<h3 class="mm-lookup-name">${wh(id, it.n || String(id))}${it.s ? ` <small class="muted">vendor sells for ${gold(it.s)}</small>` : ""}</h3>
    ${tiles}
    <div class="table-scroll"><table class="mm mm-ah">
      <thead><tr><th>Auction house</th><th class="num">Cheapest</th><th class="num" title="Average of the cheapest 10% of listed units">Market price</th><th class="num">Listed</th>
      <th class="num" title="Listings that vanished before they could expire: bought, or cancelled by the seller">Off the AH / day</th><th class="num" title="Average price of the units taken off the AH">Avg price taken</th><th class="num" title="Units listed ÷ units off the AH per day">Days of supply</th></tr></thead>
      <tbody>${rowsH}</tbody></table></div>
    ${uses}`;
}

function paintStatus() {
  const s = SALES?.updated ? ` · sales ${ago(SALES.updated)}` : "";
  $("#status").classList.remove("err");
  $("#status").innerHTML = `Prices updated <b>${ago(PRICES.updated)}</b>${s} · rechecked every 10 min`;
  $("#status").title = `Last checked ${ago(new Date(loadedAt).toISOString())}. Blizzard publishes a new auction snapshot about once an hour.`;
  const up = $("#updated");
  if (up) up.textContent = `Prices from the ${PRICES.region} ${PRICES.ruleset.name} auction houses, updated ${ago(PRICES.updated)}.`;
}

function paintProfs() {
  const picked = Object.keys(state.profs).filter(k => state.profs[k] > 0);
  $("#profs").innerHTML = [...REC.professions, { name: "Fishing" }].map(p => {
    const on = state.profs[p.name] > 0;
    return `<label class="mm-prof${on ? " on" : ""}"><input type="checkbox" data-prof="${esc(p.name)}" ${on ? "checked" : ""}> <span>${esc(p.name === "Mining" ? "Mining (smelting)" : p.name)}</span>
      <input type="number" min="1" max="300" data-skill="${esc(p.name)}" value="${on ? state.profs[p.name] : 300}" ${on ? "" : "disabled"} aria-label="${esc(p.name)} skill"></label>`;
  }).join("");
  $("#profhint").textContent = picked.length ? "Only recipes you can craft at these skills are listed. Smelting and other intermediates are used when they are cheaper than buying."
    : "None picked: showing every profession at 300. Tick yours and set your skill.";
}

function bind() {
  bindFaction(state, render);
  const set = (k, v, key = "mm:" + k) => { state[k] = v; store.set(key, v); render(); };
  $("#lookup").oninput = e => { state.lookup = e.target.value; store.set("mm:lookup", state.lookup); renderLookup(); };
  $("#share").onchange = e => set("share", Number(e.target.value));
  $("#minprofit").oninput = e => store.set("mm:minProfitV2", true) || set("minProfit", Math.max(0, Number(e.target.value) || 0));
  $("#minmargin").oninput = e => set("minMargin", Math.max(0, Number(e.target.value) || 0));
  $("#hourval").oninput = e => set("hourValue", Math.max(0, Number(e.target.value) || 0), "lv:hourValue");
  $("#minsales").oninput = e => set("minSales", Math.max(0, Number(e.target.value) || 0));
  $("#patterns").onchange = e => { store.set("mm:patternsV2", true); set("patterns", e.target.value); };
  $("#sort").onchange = e => set("sort", e.target.value);
  $("#ownmode").onchange = e => set("ownMode", e.target.value);
  $("#neutral").onchange = e => set("neutral", e.target.checked, "neutral");
  $("#rare").onchange = e => set("rare", e.target.checked);
  $("#risky").onchange = e => set("risky", e.target.checked);
  $("#all").onchange = e => set("all", e.target.checked);
  $("#fishhours").oninput = e => set("fishHours", Math.max(0.25, Math.min(24, Number(e.target.value) || 2)));
  $("#castsec").oninput = e => set("castSec", Math.max(5, Math.min(40, Number(e.target.value) || FISH_SECONDS)));
  $("#pole").onchange = e => set("pole", Number(e.target.value));
  $("#level").oninput = e => set("level", Math.max(1, Math.min(60, Number(e.target.value) || 60)));
  $("#fishuse").onchange = e => set("fishUse", e.target.value);
  const ftoggle = tr => { const k = tr.dataset.fish; state.fishOpen.has(k) ? state.fishOpen.delete(k) : state.fishOpen.add(k); render(); };
  $("#fishRows").onclick = e => { if (e.target.closest("a")) return; const tr = e.target.closest("tr.row"); if (tr) ftoggle(tr); };
  $("#fishRows").onkeydown = e => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ftoggle(tr); } };
  document.querySelectorAll("[data-own]").forEach(c => {
    c.checked = state.own.has(c.dataset.own);
    c.onchange = () => { c.checked ? state.own.add(c.dataset.own) : state.own.delete(c.dataset.own); store.set("mm:own", [...state.own]); render(); };
  });
  $("#profs").onchange = e => {
    const t = e.target;
    if (t.dataset.prof) {
      const sk = $(`[data-skill="${CSS.escape(t.dataset.prof)}"]`);
      if (t.checked) state.profs[t.dataset.prof] = Math.max(1, Math.min(300, Number(sk.value) || 300)); else delete state.profs[t.dataset.prof];
      store.set("mm:profs", state.profs); paintProfs(); render();
    }
  };
  $("#profs").oninput = e => {
    const t = e.target;
    if (t.dataset.skill && state.profs[t.dataset.skill] > 0) {
      state.profs[t.dataset.skill] = Math.max(1, Math.min(300, Number(t.value) || 1));
      store.set("mm:profs", state.profs); render();
    }
  };
  const toggle = tr => { const id = Number(tr.dataset.id); state.open.has(id) ? state.open.delete(id) : state.open.add(id); render(); };
  $("#rows").onclick = e => { if (e.target.closest("a")) return; const tr = e.target.closest("tr.row"); if (tr) toggle(tr); };
  $("#rows").onkeydown = e => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(tr); } };
}

async function fetchData() {
  const t = "?t=" + Date.now();
  const [prices, sales, trends] = await Promise.all([loadPrices(), loadJson("data/sales.json" + t).catch(() => null), loadJson("data/trends.json" + t).catch(() => null)]);
  PRICES = prices; SALES = sales; TRENDS = trends; loadedAt = Date.now();
}
// Keep the numbers live: recheck prices and sales every 10 minutes, and when a stale tab becomes visible.
async function refresh() {
  if (document.hidden) return;
  const before = PRICES?.updated;
  try { await fetchData(); } catch (e) { console.warn("refresh failed", e); return; }
  if (PRICES.updated !== before) { NAMES = null; render(); } else paintStatus();
}

async function load() {
  try {
    const [rec, fish] = await Promise.all([loadJson("data/recipes.json"), loadJson("data/fishing.json").catch(() => null), fetchData()]);
    REC = rec; ITEMS = REC.items; FISH = fish;
    if (FISH) {
      for (const [id, it] of Object.entries(FISH.items)) ITEMS[id] ||= it;
      for (const sp of FISH.spots) for (const [id] of sp.fish) FISHED.add(id);
      FISHED.add(13755); FISHED.add(13756);
    }
    for (const p of REC.professions) for (const r of p.recipes) { r.prof = p.name; RECIPE.set(r.id, r); }
    $("#share").value = String(state.share);
    $("#minprofit").value = state.minProfit; $("#minmargin").value = state.minMargin; $("#hourval").value = state.hourValue; $("#minsales").value = state.minSales;
    $("#patterns").value = state.patterns; $("#sort").value = state.sort; $("#ownmode").value = state.ownMode;
    $("#neutral").checked = state.neutral; $("#rare").checked = state.rare; $("#risky").checked = state.risky; $("#all").checked = state.all;
    $("#fishhours").value = state.fishHours; $("#castsec").value = state.castSec; $("#pole").value = String(state.pole); $("#level").value = state.level; $("#fishuse").value = state.fishUse; $("#lookup").value = state.lookup;
    paintProfs(); bind(); render();
    setInterval(refresh, REFRESH_MS);
    setInterval(() => PRICES && paintStatus(), 60e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - loadedAt > REFRESH_MS) refresh(); });
  } catch (e) {
    console.error(e);
    $("#status").textContent = "Could not load data. Try again shortly.";
    $("#status").classList.add("err");
  }
}
load();
