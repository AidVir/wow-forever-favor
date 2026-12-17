// Route for Craftsman's Writs: which of the cheapest open writs to hand in and in what order. Each writ counts once per
// character (hotfix December 8, 2026), so ticks are kept for good.
// Data: data/writ-turnins.json (scripts/build-writ-turnins.mjs). The constants below are the rules; the
// "How the route works" block on writs.html repeats them, so change both together.
import { $, store, esc, gold, makeBook, buyCost, consume, acquire, wh, aucList, copyToClipboard } from "./common.js";
import { WRITS, WRIT_LEVEL } from "./data/writs.js";

export const RUN_SPEED = 7;        // yards per second on foot
export const MOUNT = [[40, 1.6]]; // character level -> ground speed factor (Apprentice Riding; 100% riding costs 1,000g, so it is not assumed)
export const FLY_SPEED = 32;       // yards per second on a flight path
export const DETOUR = 1.3, DETOUR_BORDER = 1.5; // real path ÷ straight line, inside a zone / into the next zone
export const FLY_STOP = 30;        // seconds at a flight master before each flight
export const HANDIN = 20;          // seconds per writ: use it, find the NPC, hand in
export const HEARTH = 10;         // seconds to cast the hearthstone; its 1 hour cooldown allows one use per route
export const HEARTH_MIN = 180;    // seconds the hearthstone must save on the way; below that it is kept for going home

// Where a route can start: a flight master by name
export const STARTS = { horde: ["Orgrimmar", "Undercity", "Thunder Bluff", "Crossroads", "Grom'gol", "Booty Bay", "Gadgetzan"],
  alliance: ["Stormwind", "Ironforge", "Auberdine", "Theramore", "Booty Bay", "Gadgetzan"] };

const ground = level => RUN_SPEED * (MOUNT.find(([l]) => level >= l)?.[1] || 1);
const yards = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]);

// Travel time of an NPC order from start, using the hearthstone (to point `hearth`, -1 = not used) on the one
// leg where it saves most. at = index in order of the NPC reached through the hearthstone, or -1.
export function tour(net, start, hearth, order) {
  const legs = order.map((n, i) => net.time(i ? order[i - 1] : start, n));
  let at = -1, save = 0;
  if (hearth >= 0) order.forEach((n, i) => { const s = legs[i] - HEARTH - net.time(hearth, n); if (s > save && s >= HEARTH_MIN) { save = s; at = i; } });
  if (at >= 0) legs[at] = HEARTH + net.time(hearth, order[at]);
  return { t: legs.reduce((x, y) => x + y, 0), at, save };
}

// Travel network for one faction and riding speed: points (NPCs, flight masters, docks) and timed edges.
export function network(T, faction, level) {
  const f = faction[0], speed = ground(level), pts = T.npcs.map(n => ({ ...n, npc: true }));
  const taxiAt = new Map(), edges = [];
  const border = new Set(T.borders.flatMap(([a, b]) => [a + "|" + b, b + "|" + a]));
  for (const [id, t] of Object.entries(T.taxi)) if (t.f.includes(f)) taxiAt.set(+id, pts.push({ ...t, taxi: true }) - 1);
  const docks = T.ships.filter(s => s.f.includes(f)).map(s => s.stops.map(d => pts.push({ ...d, dock: s.kind }) - 1));
  for (let i = 0; i < pts.length; i++) edges.push([]);
  // ground. Feathermoon is an island without a dock in the data: no walking from its flight master.
  const island = p => p.n === "Feathermoon";
  for (let i = 0; i < pts.length; i++) for (let j = 0; j < pts.length; j++) {
    const a = pts[i], b = pts[j];
    if (i === j || a.p[0] !== b.p[0] || island(a) || island(b)) continue;
    const k = a.zone === b.zone ? DETOUR : border.has(a.zone + "|" + b.zone) ? DETOUR_BORDER : 0;
    if (k) edges[i].push([j, yards(a.p, b.p) * k / speed, "ground"]);
  }
  // flights: a direct path is always used when there is one; otherwise connected paths are flown through without landing
  const hops = new Map([...taxiAt.keys()].map(id => [id, []]));
  for (const [a, b, d] of T.flights) if (taxiAt.has(a) && taxiAt.has(b)) hops.get(a).push([b, d / FLY_SPEED]);
  for (const a of taxiAt.keys()) {
    const { dist } = dijkstra(a, id => hops.get(id));
    const direct = new Map(hops.get(a));
    for (const [b, t] of dist) if (b !== a) edges[taxiAt.get(a)].push([taxiAt.get(b), (direct.get(b) ?? t) + FLY_STOP, "fly"]);
  }
  // ships: wait half a round on average, then ride (through stops in between when there are three)
  T.ships.filter(s => s.f.includes(f)).forEach((s, si) => s.stops.forEach((_, i) => {
    let t = s.cycle / 2;
    for (let k = 1; k < s.stops.length; k++) {
      t += s.stops[(i + k - 1) % s.stops.length].ride + (k > 1 ? s.stay : 0);
      edges[docks[si][i]].push([docks[si][(i + k) % s.stops.length], t, s.kind]);
    }
  }));
  const memo = new Map();
  const from = i => memo.get(i) || memo.set(i, dijkstra(i, k => edges[k])).get(i);
  return {
    pts,
    start: name => pts.findIndex(p => p.taxi && p.n === name),
    time: (a, b) => a === b ? 0 : from(a).dist.get(b) ?? Infinity,
    legs(a, b) {
      const out = [], { prev } = from(a);
      for (let k = b; k !== a; k = prev.get(k)[0]) out.unshift({ to: pts[k], secs: prev.get(k)[2], how: prev.get(k)[1] });
      return out.reduce((l, x) => { const p = l.at(-1); if (p && p.how === "ground" && x.how === "ground") { p.secs += x.secs; p.to = x.to; } else l.push(x); return l; }, []);
    },
  };
}
function dijkstra(src, next) {
  const dist = new Map([[src, 0]]), prev = new Map(), done = new Set();
  for (;;) {
    let u = null, best = Infinity;
    for (const [k, d] of dist) if (d < best && !done.has(k)) { best = d; u = k; }
    if (u == null) return { dist, prev };
    done.add(u);
    for (const [v, t, how] of next(u)) if (best + t < (dist.get(v) ?? Infinity)) { dist.set(v, best + t); prev.set(v, [u, how, t]); }
  }
}

// cands: [{ id, npc, rep, cost, zone }]. Picks writs reaching `goal` reputation with the lowest
// cost + travel time × perSec (copper per second), and the order of the NPCs. The route ends at the last NPC.
export function planRoute(net, cands, { start, goal, perSec, hearth = -1 }) {
  const travel = order => tour(net, start, hearth, order).t;
  cands = cands.filter(c => isFinite(net.time(start, c.npc)));
  const zones = [...Map.groupBy(cands, c => c.zone).values()].map(l => l.sort((a, b) => a.cost / a.rep - b.cost / b.rep));
  const insert = (order, npc) => { // cheapest place for one more NPC
    if (order.includes(npc)) return order;
    let best = null, bt = Infinity;
    for (let i = 0; i <= order.length; i++) { const o = order.toSpliced(i, 0, npc), t = travel(o); if (t < bt) { bt = t; best = o; } }
    return best;
  };
  const polish = order => { // move or reverse runs of NPCs while that saves time
    for (let better = true; better;) {
      better = false;
      let t = travel(order);
      for (let i = 0; i < order.length; i++) for (let n = 1; n <= 5 && i + n <= order.length; n++) {
        const run = order.slice(i, i + n), rest = order.toSpliced(i, n);
        for (let j = 0; j <= rest.length; j++) for (const r of [run, run.toReversed()]) {
          const o = rest.toSpliced(j, 0, ...r), ot = travel(o);
          if (ot < t - 0.5) { order = o; t = ot; better = true; }
        }
      }
    }
    return order;
  };
  const total = r => r.set.reduce((s, c) => s + c.cost, 0) + (travel(r.order) + HANDIN * r.set.length) * perSec;
  const rep = r => r.set.reduce((s, c) => s + c.rep, 0);
  const withSet = (order, set) => ({ set, order: order.filter(n => set.some(c => c.npc === n)) });
  // best next bundle: the k cheapest open writs of a zone, by added cost per reputation still needed
  const grow = (r, target) => {
    const have = rep(r), base = total(r);
    let best = null, bs = Infinity;
    for (const l of zones) {
      const open = l.filter(c => !r.set.includes(c));
      let order = r.order;
      for (let k = 0; k < open.length; k++) {
        order = insert(order, open[k].npc);
        const n = { set: [...r.set, ...open.slice(0, k + 1)], order };
        const s = (total(n) - base) / Math.min(rep(n) - have, target - have);
        if (s < bs) { bs = s; best = n; }
      }
    }
    return best;
  };
  const fill = r => { while (rep(r) < goal) { const n = grow(r, goal); if (!n) break; r = n; } return trim({ set: r.set, order: polish(r.order) }); };
  const trim = r => { // drop the writ that saves most while the goal still holds
    for (;;) {
      const spare = rep(r) - goal, opts = r.set.filter(c => c.rep <= spare).map(c => withSet(r.order, r.set.filter(x => x !== c)));
      if (!opts.length) return r;
      r = opts.reduce((a, b) => total(a) <= total(b) ? a : b);
    }
  };
  // start once from nothing and once from each zone, then try dropping each zone and refilling
  let best = null;
  const take = r => { if (r.set.length && (!best || rep(r) >= Math.min(goal, rep(best)) && total(r) < total(best) - 1 || rep(r) > rep(best) && rep(best) < goal)) { best = r; return true; } };
  take(fill({ set: [], order: [] }));
  for (const l of zones) take(fill({ set: [l[0]], order: [l[0].npc] }));
  for (let again = !!best; again;) {
    again = false;
    for (const z of new Set(best.set.map(c => c.zone))) if (take(fill(withSet(best.order, best.set.filter(c => c.zone !== z))))) { again = true; break; }
  }
  if (!best) return null;
  best.order = polish(best.order);
  return { ...describe(net, best, start, hearth), next: rep(best) >= goal ? extra(best) : null };

  // the cheapest way to go on past the goal, to show what one more stop would cost
  function extra(r) {
    const n = grow(r, Infinity);
    if (!n) return null;
    const add = n.set.filter(c => !r.set.includes(c));
    return { zone: add[0].zone, count: add.length, rep: rep(n) - rep(r), cost: add.reduce((s, c) => s + c.cost, 0), secs: travel(n.order) - travel(r.order) + HANDIN * add.length };
  }
}

// Turns a set of writs + NPC order into stops (neighbouring NPCs in one zone are one stop) with legs, totals and
// what each stop adds compared to the same route without it.
export function describe(net, { set, order }, start, hearth = -1) {
  const time = o => tour(net, start, hearth, o).t, { at, save } = tour(net, start, hearth, order);
  const stops = [];
  order.forEach((n, i) => {
    const zone = net.pts[n].zone, prev = i ? order[i - 1] : start;
    if (stops.at(-1)?.zone !== zone) stops.push({ zone, npcs: [] });
    const [legs, secs] = i === at ? [[{ to: net.pts[hearth], secs: HEARTH, how: "hearth" }, ...net.legs(hearth, n)], HEARTH + net.time(hearth, n)] : [net.legs(prev, n), net.time(prev, n)];
    stops.at(-1).npcs.push({ npc: n, p: net.pts[n], legs, secs, writs: set.filter(c => c.npc === n) });
  });
  const all = time(order);
  for (const s of stops) {
    const w = s.npcs.flatMap(n => n.writs), mine = new Set(s.npcs.map(n => n.npc));
    s.writs = w; s.rep = w.reduce((a, c) => a + c.rep, 0); s.cost = w.reduce((a, c) => a + c.cost, 0);
    s.secs = s.npcs.reduce((a, n) => a + n.secs, 0) + HANDIN * w.length;
    s.adds = all - time(order.filter(n => !mine.has(n))) + HANDIN * w.length;
  }
  return { set, order, stops, hearthAt: at, hearthSave: save, travel: all, secs: all + HANDIN * set.length, rep: set.reduce((a, c) => a + c.rep, 0), cost: set.reduce((a, c) => a + c.cost, 0) };
}

// Prices writs in order on one shrinking order book, so two writs can't use the same cheap listing.
export function priceSet(ids, { PRICES, REC, faction, neutral, own, profs }) {
  const book = makeBook(PRICES, faction, neutral), ctx = costContext(REC, book, profs), out = new Map();
  for (const id of ids) {
    const w = WRITS.find(x => x.id === id), writ = own === "buy" ? buyCost(book, id, 1) : 0;
    const fill = acquire(ctx, w.item, w.qty);
    if (!fill || writ == null) { out.set(id, null); continue; }
    const plan = own === "buy" ? [["ah", id, 1], ...fill.plan] : fill.plan;
    for (const [kind, item, qty] of plan) if (kind === "ah") consume(book, item, qty);
    out.set(id, { cost: fill.cost + writ, writ, fill: fill.cost, plan });
  }
  return out;
}
function costContext(REC, book, profs) {
  const makers = new Map(), prof = new Map();
  for (const p of REC.professions) for (const r of p.recipes) if (r.item) { prof.set(r, p.name); (makers.get(r.item) || makers.set(r.item, []).get(r.item)).push(r); }
  return { book, makers, items: REC.items, can: r => prof.get(r) === "Mining" || profs.has(prof.get(r)) };
}

// --- page --------------------------------------------------------------------------------------
const S = {
  goal: store.get("wr:goal", 1000), start: store.get("wr:start", {}), hearth: store.get("wr:hearth", {}), level: store.get("lv:level", 60),
  hour: store.get("lv:hourValue", 10), skip: new Set(store.get("wr:skip", [])),
};
let T, LAST, NETS = new Map();
const mins = s => { const m = Math.round(s / 60); return m < 1 ? "&lt;1 min" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const about = s => mins(s).replace(/^(?!&)/, "~"); // "~5 min" or "under 1 min" sign
const startName = f => STARTS[f].includes(S.start[f]) ? S.start[f] : STARTS[f][0];
// hearthstone: any town of the faction with a flight master; the inn is taken to be at the flight master
const towns = f => [...new Set(Object.values(T.taxi).filter(t => t.f.includes(f[0]) && t.n !== "Feathermoon").map(t => t.n))].sort();
const hearthName = f => towns(f).includes(S.hearth[f]) ? S.hearth[f] : "";
// Writs done on this character: one-time quests, so they stay ticked and are never planned again.
const doneKey = f => "wr:done:" + f;
export const doneWrits = f => new Set(store.get(doneKey(f), []));
export function setDone(f, id, on) { const d = doneWrits(f); on ? d.add(id) : d.delete(id); store.set(doneKey(f), [...d]); }
export const charLevel = () => S.level;
// A route with ticks is kept as it was until it is finished, so new prices don't reshuffle it half way.
const runKey = f => "wr:run:" + f;
function savedRun(f) {
  const r = store.get(runKey(f), null); if (!r) return null;
  if (r.day != null) { // saved while writs were daily: ticks since the change count for good, the old route doesn't
    if (r.day * 864e5 >= Date.UTC(2026, 11, 9)) for (const id of r.done || []) setDone(f, id, true);
    store.set(runKey(f), null); return null;
  }
  return r.ids?.length ? r : null;
}

export const turnIn = id => { const w = T?.writs[id]; return w ? T.npcs[w[0]] : null; };

export function setupRoute(turnins, redraw) {
  T = turnins;
  const num = (id, key, storeKey, lo, hi) => {
    const el = $(id); el.value = S[key];
    el.onchange = () => { const v = Math.round(+el.value); S[key] = Math.min(hi, Math.max(lo, isFinite(v) ? v : lo)); el.value = S[key]; store.set(storeKey, S[key]); redraw(); };
  };
  num("#rtLevel", "level", "lv:level", 10, 60);
  num("#rtHour", "hour", "lv:hourValue", 0, 1000);
  const g = $("#rtGoal"); g.value = S.goal; if (!g.value) g.value = S.goal = 1000;
  g.onchange = () => { S.goal = +g.value; store.set("wr:goal", S.goal); redraw(); };
  $("#rtStart").onchange = e => { S.start[LAST.faction] = e.target.value; store.set("wr:start", S.start); redraw(); };
  $("#rtHearth").onchange = e => { S.hearth[LAST.faction] = e.target.value; store.set("wr:hearth", S.hearth); redraw(); };
  $("#route").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.copy) { copyShop(b.dataset.copy); return; }
    const f = LAST.faction;
    if (b.dataset.skip) S.skip.add(+b.dataset.skip);
    else if (b.id === "rtUnskip") S.skip.clear();
    else if (b.id === "rtNew") store.set(runKey(f), null);
    else if (b.id === "rtClear") { store.set(runKey(f), null); store.set(doneKey(f), []); }
    else return;
    store.set("wr:skip", [...S.skip]); redraw();
  };
  $("#route").onchange = e => {
    const id = +e.target.dataset.done; if (!id) return;
    const f = LAST.faction;
    if (!savedRun(f)) store.set(runKey(f), { ids: LAST.route.set.map(c => c.id), order: LAST.route.order });
    setDone(f, id, e.target.checked); redraw();
    document.querySelector(`#route [data-done="${id}"]`)?.focus();
  };
}

// ctx: { PRICES, REC, faction, neutral, own, profs } from writs.js
export function drawRoute(ctx) {
  const { faction, REC, own } = ctx, name = id => REC.items[id]?.n || String(id);
  const other = faction === "horde" ? "Alliance" : "Horde";
  $("#rtStart").innerHTML = STARTS[faction].map(s => `<option${s === startName(faction) ? " selected" : ""}>${esc(s)}</option>`).join("");
  const key = faction + ground(S.level), net = NETS.get(key) || NETS.set(key, network(T, faction, S.level)).get(key);
  const hb = hearthName(faction);
  $("#rtHearth").innerHTML = `<option value="">Not used</option>` + towns(faction).map(s => `<option${s === hb ? " selected" : ""}>${esc(s)}</option>`).join("");
  const hearth = hb ? net.start(hb) : -1;
  const start = net.start(startName(faction)), perSec = S.hour * 10000 / 3600;
  const run = savedRun(faction), done = doneWrits(faction); // savedRun first: it may move old ticks
  const cand = (w, p) => ({ id: w.id, w, npc: T.writs[w.id][0], zone: turnIn(w.id).zone, rep: w.rep, cost: p.cost, p });

  let route = null, locked = !!run;
  const mine = WRITS.filter(w => w.side !== other), placed = mine.filter(w => T.writs[w.id]);
  const tooHigh = w => T.levels[turnIn(w.id).zone] > S.level || WRIT_LEVEL[w.rank] > S.level;
  const lowLevel = placed.filter(tooHigh).length;
  if (locked) {
    const ps = priceSet(run.ids, ctx);
    const set = run.ids.map(id => cand(WRITS.find(w => w.id === id), ps.get(id) || { cost: 0, plan: [], gone: true }));
    route = describe(net, { set, order: run.order }, start, hearth);
  } else {
    const bad = new Set();
    for (let tries = 0; tries < 5; tries++) {
      const cands = [];
      for (const w of placed) {
        if (tooHigh(w) || S.skip.has(w.id) || done.has(w.id) || bad.has(w.id)) continue;
        const p = single(w.id, ctx);
        if (p) cands.push(cand(w, p));
      }
      route = planRoute(net, cands, { start, goal: S.goal, perSec, hearth });
      if (!route) break;
      // price the whole set together; a writ the AH can't fill any more is left out and the route planned again
      const ps = priceSet(route.set.map(c => c.id), ctx), gone = route.set.filter(c => !ps.get(c.id));
      if (gone.length) { gone.forEach(c => bad.add(c.id)); route = null; continue; }
      const next = route.next;
      route = { ...describe(net, { set: route.set.map(c => ({ ...c, p: ps.get(c.id), cost: ps.get(c.id).cost })), order: route.order }, start, hearth), next };
      break;
    }
  }
  SINGLES = null;
  LAST = { faction, route };

  const skipNote = S.skip.size ? ` <button class="linkbtn" id="rtUnskip">Bring back ${S.skip.size} skipped writ${S.skip.size > 1 ? "s" : ""}</button>` : "";
  const doneNote = done.size ? ` <button class="linkbtn" id="rtClear">Clear all ${done.size} done (new character)</button>` : "";
  if (!route) { $("#route").innerHTML = `<p class="empty">${lowLevel === placed.length ? `No route at level ${S.level}: every writ with a known turn-in needs a higher level.` : mine.every(w => done.has(w.id)) ? "Every writ is done." : "No route: no writ with a known turn-in can be priced with these settings."}${skipNote}${doneNote}</p>`; return; }

  const short = !locked && route.rep < S.goal ? `<p class="warn">Only ${route.rep} reputation can be reached with these settings${done.size ? ` and the ${done.size} writ${done.size > 1 ? "s" : ""} you already did` : ""}. Each writ counts only once per character.</p>` : "";
  const own1 = own === "have" ? `<p class="hint">This assumes you hold every writ below. Press ✕ on the ones you don't have, or set Writs to "Buy them on the AH" at the top.</p>` : "";
  const how = { ground: S.level >= 40 ? "ride" : "run", fly: "fly", boat: "boat", zeppelin: "zeppelin" };
  const leg = l => l.how === "hearth" ? `<b>hearthstone</b> to ${esc(l.to.n)} <span class="muted">${mins(l.secs)}</span>` : `${how[l.how]} to ${esc(l.to.n)}${l.to.npc ? "" : l.how === "ground" ? l.to.taxi ? " flight master" : ` ${l.to.dock} dock` : ""} <span class="muted">${mins(l.secs)}</span>`;
  const writRow = c => `<li class="rt-writ${done.has(c.id) ? " done" : ""}">
      <label><input type="checkbox" data-done="${c.id}"${done.has(c.id) ? " checked" : ""} aria-label="${esc(name(c.w.item))} writ done"></label>
      <div><b>${c.w.qty > 1 ? c.w.qty + " × " : ""}${wh(c.w.item, name(c.w.item))}</b>
        <div class="meta"><span class="tier t-${c.w.rank.toLowerCase()}">${c.w.rank}</span> · ${c.rep} rep · ${wh(c.id, "writ")}${own === "buy" && c.p.writ != null ? ` ${gold(c.p.writ)}` : ""}</div></div>
      <span class="num">${c.p.gone ? `<span class="muted">not listed now</span>` : gold(c.cost)}</span>
      ${locked ? "" : `<button class="x" data-skip="${c.id}" title="Skip this writ" aria-label="Skip the ${esc(name(c.w.item))} writ">✕</button>`}</li>`;
  const stop = (s, i) => `<li class="rt-stop">
      <div class="rt-head"><h3>${i + 1}. ${esc(s.zone)}</h3><div class="meta">${s.rep} rep · ${gold(s.cost)} · ${about(s.secs)} with travel${route.stops.length > 1 ? ` · leaving it out saves ${about(s.adds)}` : ""}</div></div>
      ${s.npcs.map(n => `<div class="rt-npc"><div class="rt-legs">${n.legs.map(leg).join(" → ") || "you are there"}</div>
        <div class="rt-who">Hand in to <b>${esc(n.p.n)}</b> <span class="muted">${n.p.x}, ${n.p.y}</span>${T.writs[n.writs[0].id][1] === "ch" && n.writs.every(c => T.writs[c.id][1] === "ch") ? ` <span class="est" title="From the Craftman's Helper addon; not yet on the writ's foreverchanges.pro page">1 source</span>` : ""}</div>
        <ul class="rt-writs">${n.writs.map(writRow).join("")}</ul></div>`).join("")}</li>`;

  // shopping list: everything the open writs need, merged by item
  const sum = { ah: new Map(), vendor: new Map(), craft: new Map() };
  for (const c of route.set) if (!done.has(c.id)) for (const [k, id, q] of c.p.plan) sum[k]?.set(id, (sum[k].get(id) || 0) + q);
  const recipes = new Map(REC.professions.flatMap(p => p.recipes.map(r => [r.id, r])));
  const profOf = new Map(REC.professions.flatMap(p => p.recipes.map(r => [r.id, p.name])));
  // crafts in making order: an intermediate (a bolt) before the craft that uses it (the mask)
  const crafts = [...sum.craft].map(([id]) => recipes.get(id));
  const depth = (r, seen = new Set()) => seen.has(r) ? 0 : 1 + Math.max(0, ...crafts.filter(u => u.reagents.some(([rid]) => rid === r.item)).map(u => depth(u, new Set([...seen, r]))));
  sum.craft = new Map([...sum.craft].sort(([a], [b]) => depth(recipes.get(b)) - depth(recipes.get(a))));
  const list =(title, m, item) => m.size ? `<div><h4 class="eyebrow">${title}</h4><ul>${[...m].map(([id, q]) => item(id, q)).join("")}</ul></div>` : "";
  const line = (id, q) => `<li>${q} × ${wh(id, name(id))}</li>`;
  const shop = list("Auction house", sum.ah, line) + list("Vendor", sum.vendor, line)
    + list("Craft, in this order", sum.craft,(id, q) => { const r = recipes.get(id); return line(r.item, q * r.qty); });
  // export: Auctionator gets the AH items (writs included when bought), the text gets everything
  const listName = `WFF Writs ${startName(faction)}`;
  EXPORT.auc = aucList(listName, [...sum.ah].map(([id, q]) => [REC.items[id]?.n, q, REC.items[id]?.rnd]));
  const txt = [...[...sum.ah].map(([id, q]) => `${q}x ${name(id)} (AH)`), ...[...sum.vendor].map(([id, q]) => `${q}x ${name(id)} (vendor)`),
    ...[...sum.craft].map(([id, q]) => { const r = recipes.get(id); return `craft ${q * r.qty}x ${name(r.item)} (${profOf.get(id)})`; })];
  EXPORT.txt = txt.length ? `${listName}\n${txt.join("\n")}` : "";
  const exportBox = shop ? `<div class="export-btns rt-export">
      <button type="button" class="chip" data-copy="auc"${EXPORT.auc ? "" : " disabled"} title="Paste in Auctionator: Shopping tab → Import">Copy for Auctionator</button>
      <button type="button" class="chip" data-copy="txt">Copy as text</button>
      <span class="copy-msg" role="status" aria-live="polite" data-copy-msg></span></div>
    <p class="hint">Auctionator gets the AH items only: in game open its Shopping tab, click Import and paste. "Copy as text" lists vendor items and crafts too.</p>
    <textarea readonly rows="3" spellcheck="false" hidden data-copy-box aria-label="Shopping list to copy by hand"></textarea>` : "";

  const nx = route.next, hourly = S.hour * 10000 / 3600;
  const next = nx ? `<p class="hint">Not in the route: the best extra stop is <b>${esc(nx.zone)}</b>, +${nx.rep} rep (${nx.count} writ${nx.count > 1 ? "s" : ""}) for ${gold(nx.cost)} and ${about(nx.secs)}. Counting your time that is ${gold((nx.cost + nx.secs * hourly) / nx.rep * 100)} per 100 rep; this route is ${gold((route.cost + route.secs * hourly) / route.rep * 100)}. Raise the goal to add it.</p>` : "";
  const left = route.set.filter(c => !done.has(c.id)).length;
  const unknown = mine.length - placed.length;
  $("#route").innerHTML = `
    <div class="plan-sum">
      <div class="pick"><span class="eyebrow">Reputation</span><b>${route.rep}</b><small>${route.set.length} writs, ${route.stops.length} stop${route.stops.length > 1 ? "s" : ""}${locked ? `, ${left} left` : ""}</small></div>
      <div><span class="eyebrow">Cost</span><b>${gold(route.cost)}</b><small>${gold(route.cost / route.rep * 100)} per 100 rep</small></div>
      <div><span class="eyebrow">Time (estimate)</span><b>${about(route.secs)}</b><small>${mins(route.travel)} of it travel, one way</small></div>
    </div>
    ${short}${own1}${done.size ? "" : `<p class="hint">First writ or crate on this character? It also completes Shipping Label: +2,000 reputation, so you may need fewer writs. 3 more crates (You're Hired!) give +3,000, then 3 writs (Special Deliveries) +4,000.</p>`}
    <details class="more" data-route-shop${shopOpen ? " open" : ""}><summary>Shopping list <small>before you leave ${esc(startName(faction))}</small></summary><div class="rt-shop">${shop || `<p class="hint">Nothing left to get.</p>`}</div>${exportBox}</details>
    <ol class="rt-stops">${route.stops.map(stop).join("")}</ol>
    ${next}
    ${hb ? `<p class="hint">${route.hearthAt >= 0 ? `The hearthstone at stop ${route.stops.findIndex(s => s.npcs.some(n => n.npc === route.order[route.hearthAt])) + 1} saves ${isFinite(route.hearthSave) ? about(route.hearthSave) : "the only way there"}. It is then on cooldown for an hour, so you can't hearth home from ${esc(route.stops.at(-1).zone)}.` : `The hearthstone doesn't save 3 minutes anywhere on the way: keep it to go back to ${esc(hb)} at the end.`}</p>` : ""}
    <p class="hint">${locked ? `${left ? "Route kept from your first tick." : "Route finished."} <button class="linkbtn" id="rtNew">Plan another without the done ones</button>` : ""}${doneNote}${skipNote}</p>
    <p class="hint">Left out: ${unknown} writ${unknown === 1 ? "" : "s"} whose turn-in nobody has published yet${lowLevel ? `, ${lowLevel} that need a higher level than ${S.level}` : ""}. Ticks are kept: each writ counts once per character.</p>`;
  $("[data-route-shop]").ontoggle = e => { shopOpen = e.target.open; };
}
let shopOpen = false, SINGLES = null, EXPORT = { auc: "", txt: "" }, copyTimer = 0;
async function copyShop(kind) {
  const text = EXPORT[kind], msg = $("[data-copy-msg]"); if (!text || !msg) return;
  const ok = await copyToClipboard(text);
  msg.textContent = ok ? "Copied" : "Couldn't copy: press Ctrl+C on the selected text below";
  // last resort: show the text, selected, for a manual copy
  const box = $("[data-copy-box]");
  if (ok) box.hidden = true; else { box.hidden = false; box.value = text; box.focus(); box.select(); }
  clearTimeout(copyTimer); copyTimer = setTimeout(() => { const m = $("[data-copy-msg]"); if (m) m.textContent = ""; }, 2000);
}
// price of one writ on its own (fresh order book), used to choose
function single(id, ctx) {
  SINGLES ||= costContext(ctx.REC, makeBook(ctx.PRICES, ctx.faction, ctx.neutral), ctx.profs);
  const w = WRITS.find(x => x.id === id), writ = ctx.own === "buy" ? buyCost(SINGLES.book, id, 1) : 0, fill = acquire(SINGLES, w.item, w.qty);
  return fill && writ != null ? { cost: fill.cost + writ } : null;
}
