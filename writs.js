import { $, store, esc, gold, makeBook, buyCost, listed, minPrice, loadPrices, loadJson, ago, bindFaction, wh } from "./common.js";
import { WRITS, ENVELOPES, WRIT_REP, WRIT_LEVEL, RECEIPT } from "./data/writs.js";
import { CRATES } from "./data/crates.js";
import { evalCrate } from "./favor-cost.js";
import { setupRoute, drawRoute, turnIn, doneWrits, setDone, charLevel } from "./writ-route.js";

const PROFS = ["Alchemy", "Blacksmithing", "Engineering", "Leatherworking", "Tailoring"];
const state = {
  faction: store.get("faction", "horde"),
  neutral: store.get("neutral", false),
  own: store.get("wr:own", "have"),
  profs: new Set(store.get("wr:profs", [])),
  rank: store.get("wr:rank", "All"),
  prof: store.get("wr:prof", "All"),
  tab: store.get("wr:tab", "writs"),
  bonus: store.get("bonus", 0), // shared with the Merchant's Favor page
};
let PRICES, REC, ITEMS, MAKERS;

// Cheapest way to get qty of an item: AH or vendor; one level of crafting for reagents.
function obtain(book, id, qty, depth = 0) {
  let best = null;
  const ah = buyCost(book, id, qty);
  if (ah != null) best = { cost: ah, how: "buy" };
  const v = ITEMS[id]?.v;
  if (v != null && (!best || v * qty < best.cost)) best = { cost: v * qty, how: "vendor" };
  if (depth < 2) for (const { r, prof } of MAKERS.get(id) || []) {
    if (prof !== "Mining" && !state.profs.has(prof)) continue;
    const crafts = Math.ceil(qty / r.qty);
    let cost = 0;
    for (const [rid, rq] of r.reagents) {
      const o = obtain(book, rid, rq * crafts, depth + 1);
      if (!o) { cost = null; break; }
      cost += o.cost;
    }
    if (cost != null && (!best || cost < best.cost)) best = { cost, how: "craft", r, prof };
  }
  return best;
}

function rows(book) {
  return WRITS.map(w => {
    const fill = obtain(book, w.item, w.qty);
    const writCost = state.own === "have" ? 0 : buyCost(book, w.id, 1);
    const total = fill && writCost != null ? fill.cost + writCost : null;
    return { w, fill, writCost, total, per100: total != null ? total / w.rep * 100 : null };
  });
}

// Forged Delivery Receipt: 15 Favor (priced at the cheapest crate to fill now) + the cheapest empty crate -> 50 rep.
// Crate level: the "Character level" box on this page (lv:level); Performance Bonus: More options (shared "bonus").
function receipt(book) {
  const level = store.get("lv:level", 60), bonus = state.bonus, ids = PRICES.crateIds || {};
  const profs = new Set([...state.profs, "Mining"]); // smelting is free, as for writ items
  const fav = CRATES.filter(c => c.level <= level)
    .map(c => evalCrate(book, c, { profs, bonus, crateIds: ids }))
    .filter(r => r.perFavor != null).sort((a, b) => a.perFavor - b.perFavor)[0] || null;
  let empty = null;
  for (const [name, id] of Object.entries(ids)) {
    const p = minPrice(book, id);
    if (p != null && (!empty || p < empty.price)) empty = { name, id, price: p, n: listed(book, id) };
  }
  const favorGold = fav ? RECEIPT.favor * fav.perFavor : null;
  const total = favorGold != null && empty ? favorGold + empty.price : null;
  return { fav, empty, favorGold, total, per100: total != null ? total / RECEIPT.rep * 100 : null,
    ownPer100: empty ? empty.price / RECEIPT.rep * 100 : null };
}

const FACTION = { alliance: "Azeroth Commerce Authority", horde: "Durotar Supply and Logistics" };
const CAMP = { alliance: "Three Corners, Redridge Mountains", horde: "west of the Crossroads, The Barrens" };
const per = n => (100 / RECEIPT.rep) * n; // receipts per 100 reputation
function favorPane(rc, cheapestWrit) {
  const crateName = n => n.replace("Waylaid Crate: ", "");
  const r = rc.fav, e = rc.empty;
  let cmp = "";
  if (rc.per100 != null && cheapestWrit) {
    const d = rc.per100 - cheapestWrit.per100;
    cmp = Math.abs(d) <= 0.05 * Math.max(rc.per100, cheapestWrit.per100) ? "about the same as writs" : d < 0 ? `<span class="pos">${gold(-d)} cheaper than writs</span>` : `<span class="neg">${gold(d)} dearer than writs</span>`;
  }
  const missing = !e ? `<p class="warn">No empty Waylaid Crates are listed right now, so a receipt has nothing to go on. Crates you loot yourself work too.</p>`
    : !r ? `<p class="warn">No crate can be filled from the auction house right now, so Favor can't be priced. With Favor you already have, 100 reputation costs only the empty crates below.</p>` : "";
  return `<div class="panel-head"><div><h2>${FACTION[state.faction]} reputation for Merchant's Favor</h2>
      <p>A Forged Delivery Receipt turns an empty Waylaid Crate into a Notarized Shipping Container, worth ${RECEIPT.rep} reputation. Each writ pays only once per character, so receipts are for reputation beyond your writs, or when the open writs cost more.</p></div></div>
    <div class="plan-sum">
      <div class="pick"><span class="eyebrow">Per 100 rep</span><b>${gold(rc.per100)}</b><small>${per(RECEIPT.favor)} Favor earned with gold + ${per(1)} empty crates</small></div>
      <div><span class="eyebrow">Cheapest single writ</span><b>${gold(cheapestWrit?.per100)}</b><small>once per character${state.own === "have" ? ", writ you already have" : ", writ bought too"}${cmp ? " · " + cmp : ""}</small></div>
      <div><span class="eyebrow">Only the empty crates</span><b>${gold(rc.ownPer100)}</b><small>per 100 rep, spending ${per(RECEIPT.favor)} Favor you already have</small></div>
    </div>
    ${missing}
    <p class="breakdown"><span>${RECEIPT.favor} Favor <b>${gold(rc.favorGold)}</b></span><span>+ empty crate <b>${gold(e?.price)}</b></span><span>= <b>${gold(rc.total)}</b> for ${RECEIPT.rep} rep</span></p>
    <ol class="steps-list">
      <li>At <b>${RECEIPT.standing}</b> with the ${FACTION[state.faction]}, buy a Forged Delivery Receipt from <b>${esc(RECEIPT.seller[state.faction])}</b>, the forger at your faction's camp (${CAMP[state.faction]}), for ${RECEIPT.favor} Merchant's Favor.</li>
      <li>Buy the cheapest empty crate${e ? `: ${wh(e.id, crateName(e.name))} at ${gold(e.price)} (${e.n.toLocaleString("en-GB")} listed)` : ""}. An empty crate of any kind should do.</li>
      <li>Use the receipt on the crate, then hand the Notarized Shipping Container in at the camp: ${RECEIPT.rep} reputation and ${gold(RECEIPT.coin)}.</li>
    </ol>
    <p class="hint">${r ? `Favor is priced at what earning it costs now: ${esc(crateName(r.c.name))} filled with ${r.best.qty} × ${esc(r.best.name)}${r.best.acq.how === "craft" ? " (crafted)" : ""}, crate included, at ${gold(r.perFavor)} per Favor${state.bonus ? ` with Performance Bonus rank ${state.bonus} (average)` : ""} (${RECEIPT.favor} Favor ≈ ${Math.ceil(RECEIPT.favor / r.fav - 1e-9)} of those crates). Buying a lot raises that price as the cheap stock runs out. ` : ""}With Favor you already have, it costs only the empty crate, but that Favor could buy recipes instead. For 1,000 reputation: ${per(10)} receipts, ${per(10 * RECEIPT.favor)} Favor and ${per(10)} empty crates; the <a href="favor.html">Merchant's Favor page</a> plans that much Favor as the cheap stock runs out.</p>
    <p class="fine">Not checked in game: the cost, the reputation, the sellers and whether any empty crate works come from one beta guide (Forever Mastery). Whether there is a daily limit isn't known.</p>`;
}

function render() {
  if (!PRICES) return;
  drawRoute({ PRICES, REC, faction: state.faction, neutral: state.neutral, own: state.own, profs: state.profs });
  $("#market").textContent = `${PRICES.region} · ${PRICES.ruleset.name} · ${PRICES.factions[state.faction].house.name}${state.neutral ? " + Blackwater" : ""}`;
  const book = makeBook(PRICES, state.faction, state.neutral);
  const all = rows(book);
  const other = state.faction === "horde" ? "Alliance" : "Horde";
  const done = doneWrits(state.faction), open = x => !done.has(x.w.id) && WRIT_LEVEL[x.w.rank] <= charLevel();
  const shown = all.filter(x => x.w.side !== other && (state.rank === "All" || x.w.rank === state.rank) && (state.prof === "All" || x.w.prof === state.prof))
    .sort((a, b) => (a.per100 ?? Infinity) - (b.per100 ?? Infinity));

  // envelopes: buy a sealed envelope, get a random writ of that rank, fill it with the cheapest way
  const envHtml = Object.entries(ENVELOPES).map(([rank, id]) => {
    const pool = all.filter(x => x.w.rank === rank && x.w.side !== other && x.fill && !done.has(x.w.id));
    const avgFill = pool.length ? pool.reduce((a, x) => a + x.fill.cost, 0) / pool.length : null;
    const env = minPrice(book, id);
    const tot = env != null && avgFill != null ? env + avgFill : null;
    return `<div class="alt"><span>Sealed ${rank}'s Writ<small>${env != null ? `envelope ${gold(env)}` : "no envelopes listed"} · avg fill ${gold(avgFill)} · ${WRIT_REP[rank]} rep</small></span>
      <b class="env-val">${tot != null ? gold(tot / WRIT_REP[rank] * 100) : "—"}</b></div>`;
  }).join("");

  const best = shown.find(x => x.per100 != null && open(x));
  const cheapestWrit = all.filter(x => x.w.side !== other && open(x) && x.per100 != null).sort((a, b) => a.per100 - b.per100)[0];
  const rc = receipt(book);
  $("#pane-favor").innerHTML = favorPane(rc, cheapestWrit);
  const rcHtml = `<div class="alt"><span>Forged Delivery Receipt<small>${RECEIPT.favor} Favor + an empty crate · ${RECEIPT.rep} rep</small></span><b class="env-val">${gold(rc.per100)}</b></div>`;
  $("#hero").innerHTML = best ? `<div class="hero-main"><div class="eyebrow">Cheapest reputation right now</div>
      <div class="hero-val">${gold(best.per100)} <span>per 100 rep</span></div>
      <div class="hero-what">${esc(ITEMS[best.w.id]?.n || "")} — ${best.fill.how === "craft" ? `craft it (${esc(best.fill.prof)})` : "buy"} ${best.w.qty > 1 ? best.w.qty + " × " : ""}${wh(best.w.item, ITEMS[best.w.item]?.n || best.w.item)} for ${gold(best.total)}, ${best.w.rep} rep${state.own === "have" ? `, if you already hold the writ${minPrice(book, best.w.id) != null ? ` (${gold(minPrice(book, best.w.id))} on the AH)` : ""}` : ""}</div></div>
      <div class="hero-alt"><div class="eyebrow">Or open sealed envelopes · per 100 rep</div>${envHtml}${rcHtml}</div>` : "";

  const row = x => {
    const w = x.w, name = (ITEMS[w.id]?.n || "").replace(/^Craftsman's Writ: /, "");
    const how = !x.fill ? `<span class="muted">not available</span>`
      : x.fill.how === "craft" ? `<span class="craft">craft</span> ${x.fill.r.reagents.map(([id, q]) => `${q * Math.ceil(w.qty / x.fill.r.qty)} × ${esc(ITEMS[id]?.n || id)}`).join(", ")}`
      : x.fill.how === "vendor" ? "vendor" : `buy · ${listed(book, w.item)} listed`;
    return `<tr>
      <td class="c-name"><b>${wh(w.id, name)}</b><div class="meta"><span class="tier t-${w.rank.toLowerCase()}">${w.rank}</span> · ${w.prof} · skill ${w.skill} · ${turnIn(w.id) ? esc(turnIn(w.id).zone) : "turn-in unknown"}${w.side ? ` · <span class="side ${w.side.toLowerCase()}">${w.side} only</span>` : ""}${WRIT_LEVEL[w.rank] > charLevel() ? ` · <span class="neg">needs level ${WRIT_LEVEL[w.rank]}</span>` : ""} · <button class="linkbtn" data-done-writ="${w.id}">${done.has(w.id) ? "not done" : "mark done"}</button></div></td>
      <td class="num c-rep" data-label="Rep">${w.rep}</td>
      <td class="c-fill">${w.qty > 1 ? w.qty + " × " : ""}${wh(w.item, ITEMS[w.item]?.n || w.item)}<div class="meta">${how}</div></td>
      <td class="num c-cost" data-label="Item">${gold(x.fill?.cost)}</td>
      <td class="num c-writ" data-label="Writ">${state.own === "have" ? `<span class="muted">${gold(minPrice(book, w.id))}</span>` : gold(x.writCost)}</td>
      <td class="num pf">${gold(x.per100)}</td>
    </tr>`;
  };
  // Writs that can't be priced right now (nothing listed to fill them) are folded away behind one row.
  const todo = shown.filter(x => !done.has(x.w.id)), did = shown.filter(x => done.has(x.w.id));
  const priced = todo.filter(x => x.per100 != null), unpriced = todo.filter(x => x.per100 == null);
  const fold = !unpriced.length ? ""
    : `<tr class="more-row"><td colspan="6"><button class="linkbtn" id="toggleUnpriced" aria-expanded="${showUnpriced}">${showUnpriced ? "Hide" : "Show"} ${unpriced.length} writ${unpriced.length > 1 ? "s" : ""} that can't be priced right now</button></td></tr>`;
  const foldDone = !did.length ? ""
    : `<tr class="more-row"><td colspan="6"><button class="linkbtn" id="toggleDone" aria-expanded="${showDone}">${showDone ? "Hide" : "Show"} ${did.length} writ${did.length > 1 ? "s" : ""} you have done</button></td></tr>`;
  $("#rows").innerHTML = (priced.map(row).join("") + fold + (showUnpriced ? unpriced.map(row).join("") : "") + foldDone + (showDone ? did.map(row).join("") : ""))
    || `<tr><td colspan="6" class="empty">No writs for this filter.</td></tr>`;
}
let showUnpriced = false, showDone = false;

function chips(el, values, key) {
  el.innerHTML = values.map(v => `<button class="chip${v === state[key] ? " on" : ""}" aria-pressed="${v === state[key]}" data-v="${v}">${v}</button>`).join("");
  el.onclick = e => { const v = e.target.dataset?.v; if (v) { state[key] = v; store.set("wr:" + key, v); chips(el, values, key); render(); } };
}

function bind() {
  bindFaction(state, render);
  const own = $("#own"); own.value = state.own;
  own.onchange = () => { state.own = own.value; store.set("wr:own", state.own); render(); };
  const bonus = $("#bonus"); bonus.value = state.bonus;
  bonus.onchange = () => { state.bonus = Number(bonus.value); store.set("bonus", state.bonus); render(); };
  const nt = $("#neutral"); nt.checked = state.neutral;
  nt.onchange = () => { state.neutral = nt.checked; store.set("neutral", state.neutral); render(); };
  document.querySelectorAll(".profs input").forEach(i => {
    i.checked = state.profs.has(i.value);
    i.onchange = () => { i.checked ? state.profs.add(i.value) : state.profs.delete(i.value); store.set("wr:profs", [...state.profs]); render(); };
  });
  $("#rows").onclick = e => { if (e.target.id === "toggleUnpriced") { showUnpriced = !showUnpriced; render(); $("#toggleUnpriced")?.focus(); }
    else if (e.target.id === "toggleDone") { showDone = !showDone; render(); $("#toggleDone")?.focus(); }
    else if (e.target.dataset.doneWrit) { const id = +e.target.dataset.doneWrit; setDone(state.faction, id, !doneWrits(state.faction).has(id)); render(); } };
  const tabs = [...document.querySelectorAll("[data-tab]")];
  const showTab = t => {
    state.tab = t; store.set("wr:tab", t);
    for (const b of tabs) { const on = b.dataset.tab === t; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; $("#pane-" + b.dataset.tab).hidden = !on; }
  };
  for (const b of tabs) {
    b.onclick = () => showTab(b.dataset.tab);
    b.onkeydown = e => {
      const i = tabs.indexOf(b), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (j == null) return;
      e.preventDefault(); const n = tabs[(j + tabs.length) % tabs.length]; showTab(n.dataset.tab); n.focus();
    };
  }
  showTab(tabs.some(b => b.dataset.tab === state.tab) ? state.tab : "writs");
  chips($("#ranks"),["All", "Journeyman", "Expert", "Artisan"], "rank");
  chips($("#profFilter"), ["All", ...PROFS], "prof");
}

async function load() {
  try {
    let turnins;
    [PRICES, REC, turnins] = await Promise.all([loadPrices(), loadJson("data/recipes.json"), loadJson("data/writ-turnins.json")]);
    ITEMS = REC.items;
    MAKERS = new Map();
    for (const p of REC.professions) for (const r of p.recipes) if (r.item) (MAKERS.get(r.item) || MAKERS.set(r.item, []).get(r.item)).push({ r, prof: p.name });
    $("#status").innerHTML = `Prices updated <b>${ago(PRICES.updated)}</b>`;
    setupRoute(turnins, render); bind(); render();
  } catch (e) {
    console.error(e);
    $("#status").textContent = "Could not load data. Try again shortly.";
    $("#status").classList.add("err");
  }
}
load();
