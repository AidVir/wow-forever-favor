import { CRATES, ITEMS, RECIPES, ITEM_ID, VENDOR } from "./data/crates.js";
import { evalCrate as evalCrateWith } from "./favor-cost.js";
import { $, store, esc, gold, makeBook, listed, ago, aucList, copyToClipboard } from "./common.js"; // common.js also remembers the "More options" drawer

const state = {
  faction: store.get("faction", "horde"),
  level: store.get("level", 60),
  bonus: store.get("bonus", 0),
  crateMode: store.get("crateMode", "buy"),
  profs: new Set(store.get("profs", [])),
  cat: store.get("cat", "All"),
  goal: store.get("goal", 1000),
  reward: store.get("reward", ""),
  have: store.get("have", 0),
  neutral: store.get("neutral", false),
  open: new Set(),
};
let DATA = null, LIVE = {};
const short = c => c.name.replace("Waylaid Crate: ", "");
const goldText = c => gold(c).replace(/<[^>]+>/g, "");
// where each faction turns sealed crates in (see "How Waylaid Crates work" on the page)
// Favor rewards to plan for (guides: Forever Mastery, warcraft.wiki.gg; see docs/IDEAS.md). Favor isn't the only
// gate: "needs" lists the rest. REP is the camp faction whose reputation they ask for.
const REWARDS = [
  { id: "kodo", name: "Reins of the Pack Kodo", favor: 6000, needs: "Exalted with {rep}, level 60 and Journeyman Riding" },
  { id: "mule", name: "Packmule Treat", favor: 1500, needs: "Revered with {rep}" },
  { id: "ad", name: "Advertising License Application", favor: 1200, needs: "Honored with {rep}" },
  { id: "cert", name: "Profession certification title", favor: 1000, needs: "skill 300 in that profession" },
  { id: "recipe", name: "Favor recipe (30–360, about 180)", favor: 180, needs: "a reputation rank that depends on the recipe; check its price at the vendor" },
];
const REP = { alliance: "Azeroth Commerce Authority", horde: "Durotar Supply and Logistics" };
const TURN_IN = { alliance: "Marcy Baker, Three Corners (Redridge)", horde: "Dokimi, west of the Crossroads (The Barrens)" };

// ---------- pricing against a (mutable) order book: favor-cost.js
const evalCrate = (book, c) => evalCrateWith(book, c, { profs: state.profs, crateMode: state.crateMode, bonus: state.bonus, crateIds: DATA?.crateIds });

// ---------- render
const bookFor = faction => makeBook(DATA, faction, state.neutral);
function available(c) { return c.level <= state.level; }

function render() {
  if (!DATA) return;
  document.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-checked", b.dataset.faction === state.faction));
  document.body.dataset.faction = state.faction;
  const f = DATA.factions[state.faction];
  $("#market").textContent = `${DATA.region} · ${DATA.ruleset.name} · ${f ? f.house.name : "—"}${state.neutral ? " + Blackwater" : ""}`;

  const book = bookFor(state.faction);
  LIVE = bookFor(state.faction);
  const all = CRATES.map(c => evalCrate(book, c));
  const rows = all.filter(r => available(r.c) && (state.cat === "All" || r.c.cat === state.cat))
    .sort((a, b) => (a.perFavor ?? Infinity) - (b.perFavor ?? Infinity));

  renderHero(all.filter(r => available(r.c) && r.perFavor != null).sort((a, b) => a.perFavor - b.perFavor));
  renderCats();
  $("#rows").innerHTML = rows.map(rowHtml).join("") || `<tr><td colspan="5" class="empty">No crates for this filter.</td></tr>`;
  renderPlan();
}

function tierBadge(c) { return `<span class="tier t-${c.tier.toLowerCase()}">${c.tier}</span>`; }
function favorCell(r) {
  const est = r.c.favorEstimated ? ` <span class="est" title="Not published yet; estimated">est.</span>` : "";
  const exp = state.bonus ? `<small>${r.fav.toFixed(1)} avg</small>` : "";
  return `${r.c.favor}${est}${exp}`;
}
const craftTag = `<span class="craft" title="Cheaper to craft from raw materials">craft</span>`;
function bundleLabel(bd) {
  if (!bd) return `<span class="muted">Not enough listed</span>`;
  return `${bd.qty} × ${bd.name}${bd.acq?.how === "craft" ? " " + craftTag : ""}`;
}
const fmtFav = f => f % 1 ? f.toFixed(1) : String(f);

function rowHtml(r) {
  const key = r.c.name;
  const open = state.open.has(key);
  const crateTxt = state.crateMode === "own" ? `<span class="muted">owned</span>` : (r.crateCost == null ? `<span class="muted">none listed</span>` : gold(r.crateCost));
  let html = `<tr class="row${open ? " open" : ""}" data-key="${esc(key)}" tabindex="0" aria-expanded="${open}">
    <td class="c-name"><div class="crate"><span class="caret" aria-hidden="true">▸</span><div><b>${esc(short(r.c))}</b><div class="meta">${tierBadge(r.c)} · ${r.c.cat} · lvl ${r.c.level}</div></div></div></td>
    <td class="num c-fav" data-label="Favor">${favorCell(r)}</td>
    <td class="c-fill">${bundleLabel(r.best)}</td>
    <td class="num c-total" data-label="Total"><b>${gold(r.total)}</b></td>
    <td class="num pf">${gold(r.perFavor)}</td>
  </tr>`;
  if (open) {
    html += `<tr class="detail"><td colspan="5">
    <p class="breakdown"><span>Fill <b>${gold(r.best?.cost)}</b></span><span>+ crate <b>${crateTxt}</b></span><span>= <b>${gold(r.total)}</b> for ${fmtFav(r.fav)} Favor</span>${r.crateId ? `<span><a href="https://www.wowhead.com/forever/item=${r.crateId}" target="_blank" rel="noopener">Crate item</a> · ${listed(LIVE, r.crateId)} listed</span>` : ""}</p>
    <div class="bundles">${r.bundles.map(bd => {
      const id = bd.id;
      const unit = (LIVE[id] || [])[0]?.[0];
      const craft = bd.acq?.how === "craft"
        ? `<div class="via">Craft with ${bd.acq.prof}: ${bd.acq.mats.map(([k, m, q]) => `${q} × ${ITEMS[m]}${k === "vendor" ? " (vendor)" : ""}`).join(", ")}</div>` : "";
      return `<div class="bd${bd === r.best ? " best" : ""}">
        <div class="bd-name">${bd.qty} × <a href="https://www.wowhead.com/forever/item=${id}" target="_blank" rel="noopener">${bd.name}</a></div>
        <div class="bd-cost">${gold(bd.cost)}</div>
        <div class="bd-meta">from ${gold(unit)} each · ${bd.listed.toLocaleString("en-GB")} listed${trend(id)}</div>${craft}
      </div>`;
    }).join("")}</div>
    </td></tr>`;
  }
  return html;
}

function trend(id) {
  const h = DATA.history?.[state.faction]?.[id];
  if (!h || h.length < 2) return "";
  const now = h[h.length - 1][1];
  const dayAgo = (h.find(([t]) => Date.parse(t + ":00Z") >= Date.now() - 864e5) || h[0])[1];
  if (!dayAgo) return "";
  const pct = Math.round(((now - dayAgo) / dayAgo) * 100);
  if (Math.abs(pct) < 3) return "";
  return ` · <span class="${pct > 0 ? "up" : "down"}">${pct > 0 ? "▲" : "▼"} ${Math.abs(pct)}% 24h</span>`;
}

function renderHero(sorted) {
  const el = $("#hero");
  if (!sorted.length) { el.hidden = true; return; }
  el.hidden = false;
  const [b, ...rest] = sorted;
  el.innerHTML = `
    <div class="hero-main">
      <div class="eyebrow">Cheapest Favor right now</div>
      <div class="hero-val">${gold(b.perFavor)} <span>per Favor</span></div>
      <div class="hero-what">${esc(short(b.c))} filled with <b>${b.best.qty} × ${b.best.name}</b>${b.best.acq.how === "craft" ? " (crafted)" : ""}
        — ${gold(b.total)} for ${fmtFav(b.fav)} Favor${state.crateMode === "buy" ? ", crate included" : ""}</div>
    </div>
    <div class="hero-alt">
      <div class="eyebrow">Next cheapest</div>
      ${rest.slice(0, 3).map(r => `<div class="alt"><span>${esc(short(r.c))}<small>${r.best.qty} × ${r.best.name}</small></span><b>${gold(r.perFavor)}</b></div>`).join("")}
    </div>`;
}

function renderCats() {
  const cats = ["All", ...new Set(CRATES.map(c => c.cat))];
  $("#cats").innerHTML = cats.map(c => `<button class="chip${c === state.cat ? " on" : ""}" aria-pressed="${c === state.cat}" data-cat="${c}">${c}</button>`).join("");
}

// ---------- goal plan
// Every item a crate's price depends on: re-price only those crates after buying something.
function depsOf(c) {
  const ids = new Set(c.bundles.map(bd => bd.id));
  const cid = DATA.crateIds?.[c.name]; if (cid) ids.add(cid);
  for (const bd of c.bundles) for (const [m] of RECIPES[ITEMS[bd.id]]?.mats || []) ids.add(ITEM_ID[m]);
  return ids;
}
// Buy qty from the cheapest listings and remember what it took: units, gold, dearest unit, Blackwater units.
function take(book, id, qty, line) {
  const l = book[id] || []; let left = qty;
  while (left > 0 && l.length) {
    const [u, q, bw] = l[0], n = Math.min(left, q);
    line.q += n; line.cost += n * u; line.top = Math.max(line.top, u); if (bw) line.bw += n;
    l[0][1] -= n; left -= n;
    if (l[0][1] <= 0) l.shift();
  }
}

const MAX_CRATES = 3000;
// Greedy: fill the crate with the lowest gold per Favor at the prices still left after the crates before it,
// so buying out the cheap stock raises the price of the next crate. Near the goal it picks the crate that
// finishes it for the least gold instead (5 Favor short: an Apprentice crate, not a dearer 40-Favor one).
function planGoal(goal) {
  const book = bookFor(state.faction);
  const crates = CRATES.filter(available), deps = new Map(crates.map(c => [c, depsOf(c)]));
  const cur = new Map(crates.map(c => [c, evalCrate(book, c)]));
  const plan = new Map(), shop = { ah: new Map(), vendor: new Map(), craft: new Map() };
  let favor = 0, cost = 0, n = 0;
  while (favor < goal - 1e-9 && n < MAX_CRATES) {
    const opts = [...cur.values()].filter(r => r.perFavor != null);
    if (!opts.length) break;
    const left = goal - favor;
    const finish = r => r.fav >= left ? r.total : r.total + (left - r.fav) * r.perFavor;
    const r = opts.reduce((a, b) => (left <= 40 ? finish(b) < finish(a) : b.perFavor < a.perFavor) ? b : a);
    const key = r.c.name + "|" + r.best.name + "|" + r.best.acq.how;
    const p = plan.get(key) || { r, n: 0, cost: 0, favor: 0 };
    p.n++; p.cost += r.total; p.favor += r.fav; plan.set(key, p);
    favor += r.fav; cost += r.total; n++;
    const touched = new Set();
    const ahLine = id => { if (!shop.ah.has(id)) shop.ah.set(id, { q: 0, cost: 0, top: 0, bw: 0 }); return shop.ah.get(id); };
    if (r.crateId && state.crateMode === "buy") { take(book, r.crateId, 1, ahLine(r.crateId)); touched.add(r.crateId); }
    for (const [k, id, q] of r.best.acq.mats) {
      if (k === "ah") { take(book, id, q, ahLine(id)); touched.add(id); }
      else shop.vendor.set(id, (shop.vendor.get(id) || 0) + q);
    }
    if (r.best.acq.how === "craft") {
      const c = shop.craft.get(r.best.id) || { q: 0, prof: r.best.acq.prof };
      c.q += r.best.qty; shop.craft.set(r.best.id, c);
    }
    for (const c of crates) if ([...touched].some(id => deps.get(c).has(id))) cur.set(c, evalCrate(book, c));
  }
  // why it stopped short: no empty crates left, or nothing left to fill them with
  const stuck = [...cur.values()];
  const why = { noCrate: stuck.some(r => r.crateCost == null), noFill: stuck.some(r => !r.best) };
  return { lines: [...plan.values()], shop, favor, cost, n, capped: n >= MAX_CRATES && favor < goal - 1e-9, why };
}

let EXPORT = { auc: "", txt: "" }, shopOpen = false, copyTimer = 0;
function renderPlan() {
  if (!DATA) return;
  const target = Math.max(0, Number(state.goal) || 0), have = Math.max(0, Number(state.have) || 0);
  const goal = Math.max(0, target - have); // Favor still to earn
  const rw = REWARDS.find(r => r.id === state.reward);
  const note = $("#rewardNote");
  note.hidden = !rw;
  if (rw) note.textContent = `${rw.name} also needs ${rw.needs.replace("{rep}", REP[state.faction] || "the camp faction")}. Favor amounts come from community guides.`;
  EXPORT = { auc: "", txt: "" };
  if (!target) { $("#plan").innerHTML = `<p class="muted">Pick a goal or enter how much Merchant's Favor it costs.</p>`; return; }
  if (!goal) { $("#plan").innerHTML = `<p class="pos">You have ${have.toLocaleString("en-GB")} Favor: enough for this goal (${target.toLocaleString("en-GB")}). No crates needed.</p>`; return; }
  const { lines, shop, favor, cost, n, capped, why } = planGoal(goal);
  if (!CRATES.some(available)) { $("#plan").innerHTML = `<p class="warn">Waylaid Crates start at level ${Math.min(...CRATES.map(c => c.level))}.</p>`; return; }
  if (!lines.length) {
    $("#plan").innerHTML = `<p class="warn">Nothing on the auction house can fill a crate right now${why.noCrate && state.crateMode === "buy" ? ": no empty Waylaid Crates are listed. If you have your own, set Empty crates to \"I already have them\"" : ""}.</p>`;
    return;
  }
  const shortBy = favor < goal - 1e-9;
  const runOut = capped ? ""
    : why.noCrate && state.crateMode === "buy" && !why.noFill ? `The auction house runs out of empty Waylaid Crates you can fill.`
    : why.noCrate && state.crateMode === "buy" ? `The auction house runs out of empty Waylaid Crates and of the bundles to fill the rest.`
    : `The auction house runs out of every bundle the crates accept.`;
  const warn = shortBy && capped ? `<p class="warn">This page plans at most ${MAX_CRATES.toLocaleString("en-GB")} crates at a time, which get about ${Math.floor(favor).toLocaleString("en-GB")} Favor. Plan the rest after these, with the prices then.</p>`
    : shortBy ? `<p class="warn">Can't earn the ${goal.toLocaleString("en-GB")} Favor you still need at today's listings: this plan gets about ${Math.floor(favor).toLocaleString("en-GB")}, ${Math.ceil(goal - favor).toLocaleString("en-GB")} short. ${runOut} New listings appear every hour; ${state.crateMode === "buy" ? "crates you loot yourself also count. " : ""}${state.neutral ? "" : "Ticking Blackwater AH under More options adds its stock."}</p>` : "";

  // shopping list, merged over every crate in the plan
  const name = id => ITEMS[id] || Object.keys(DATA.crateIds || {}).find(k => DATA.crateIds[k] === id) || "item " + id;
  const link = id => `<a href="https://www.wowhead.com/forever/item=${id}" target="_blank" rel="noopener">${esc(name(id))}</a>`;
  const ah = [...shop.ah].filter(([, e]) => e.q > 0).sort(([, a], [, b]) => b.cost - a.cost);
  const thin = (id, e) => { const left = listed(LIVE, id); return left && e.q / left >= 0.5 ? ` <small class="neg">· you buy ${Math.round(e.q / left * 100)}% of what is listed</small>` : ""; };
  const ahLi = ([id, e]) => `<li>${e.q.toLocaleString("en-GB")} × ${link(id)} <span class="muted">${gold(e.cost)}, pay up to ${gold(e.top)} each</span>${e.bw ? ` <small>· ${e.bw === e.q ? "all" : e.bw.toLocaleString("en-GB")} from Blackwater</small>` : ""}${thin(id, e)}</li>`;
  const list = (title, items, li) => items.length ? `<div><h4 class="eyebrow">${title}</h4><ul>${items.map(li).join("")}</ul></div>` : "";
  const vend = [...shop.vendor], crafts = [...shop.craft];
  // Engineering parts are priced from ore (data/crates.js RECIPES): the bars in between need Mining
  const smelt = id => /Engineering/.test(shop.craft.get(id).prof) && RECIPES[name(id)]?.mats.some(([m]) => / Ore$/.test(m));
  const smeltTxt = "smelt the ore into bars first (Mining)";
  const vendCost = vend.reduce((a, [id, q]) => a + VENDOR[id] * q, 0);
  const shopHtml = list("Auction house", ah, ahLi)
    + list("Trade-supply vendor", vend, ([id, q]) => `<li>${q.toLocaleString("en-GB")} × ${link(id)} <span class="muted">${gold(VENDOR[id] * q)}</span></li>`)
    + list("Then craft", crafts, ([id, c]) => `<li>${c.q.toLocaleString("en-GB")} × ${link(id)} <span class="muted">${esc(c.prof)}${smelt(id) ? ", " + smeltTxt : ""}</span></li>`);
  const fills = lines.map(p => `${p.n}x ${short(p.r.c)} with ${p.r.best.qty}x ${p.r.best.name}${p.r.best.acq.how === "craft" ? " (crafted)" : ""} each`);
  const listName = `WFF Favor ${goal}`;
  EXPORT.auc = aucList(listName, ah.map(([id, e]) => [name(id), e.q]));
  EXPORT.txt = [listName,
    ...ah.map(([id, e]) => `${e.q}x ${name(id)} (AH, pay up to ${goldText(e.top)})`),
    ...vend.map(([id, q]) => `${q}x ${name(id)} (vendor)`),
    ...crafts.map(([id, c]) => `craft ${c.q}x ${name(id)} (${c.prof}${smelt(id) ? "; " + smeltTxt : ""})`),
    "", "Fill:", ...fills, `Turn in: ${TURN_IN[state.faction] || ""}`].join("\n");

  $("#plan").innerHTML = `
    <p class="plan-need">You need <b>${goal.toLocaleString("en-GB")} more Favor</b>${have ? ` (${target.toLocaleString("en-GB")} − ${have.toLocaleString("en-GB")} you have)` : ""}${shortBy ? "" : `: about <b>${gold(cost)}</b> in crates at today's prices${lines.some(p => p.r.c.favorEstimated) ? " (some crates pay an estimated Favor)" : ""}`}.${rw ? ` Any gold price at the vendor comes on top.` : ""}</p>
    <div class="plan-sum"><div class="pick"><span class="eyebrow">Total gold</span><b>${gold(cost)}</b><small>${vendCost ? `${goldText(vendCost)} of it at a vendor` : "all on the auction house"}</small></div>
    <div><span class="eyebrow">Crates</span><b>${n.toLocaleString("en-GB")}</b><small>${state.crateMode === "buy" ? "empty crates bought too" : "your own empty crates"}</small></div>
    <div><span class="eyebrow">Favor</span><b>${Math.floor(favor).toLocaleString("en-GB")}</b><small>${state.bonus ? "average with Performance Bonus" : have ? `goal ${target.toLocaleString("en-GB")}, you have ${have.toLocaleString("en-GB")}` : `goal ${target.toLocaleString("en-GB")}`}</small></div>
    <div><span class="eyebrow">Avg per Favor</span><b>${gold(cost / favor)}</b></div></div>
    ${warn}
    <div class="table-scroll"><table class="plan"><thead><tr><th>Fill</th><th>With</th><th class="num">Favor</th><th class="num">Cost</th></tr></thead><tbody>
    ${lines.map(p => `<tr><td>${p.n} × ${esc(short(p.r.c))}${p.r.c.favorEstimated ? ` <span class="est" title="Favor not published yet; estimated">est.</span>` : ""}</td>
      <td>${p.r.best.qty} × ${p.r.best.name} each${p.r.best.acq.how === "craft" ? " " + craftTag : ""}</td>
      <td class="num">${Math.round(p.favor).toLocaleString("en-GB")}</td><td class="num">${gold(p.cost)}</td></tr>`).join("")}
    </tbody></table></div>
    <details class="more" id="favorShop"${shopOpen ? " open" : ""}><summary>Shopping list <small>everything this plan buys, merged</small></summary>
      <div class="rt-shop">${shopHtml}</div>
      <div class="export-btns rt-export">
        <button type="button" class="chip" data-copy="auc"${EXPORT.auc ? "" : " disabled"} title="Paste in Auctionator: Shopping tab → Import">Copy for Auctionator</button>
        <button type="button" class="chip" data-copy="txt">Copy as text</button>
        <span class="copy-msg" role="status" aria-live="polite" data-copy-msg></span></div>
      <p class="hint">Auctionator gets the AH items only: in game open its Shopping tab, click Import and paste. "Copy as text" adds the vendor items, the crafts and which bundle goes in which crate. Turn the sealed crates in to ${esc(TURN_IN[state.faction] || "your faction's quartermaster")}.</p>
      <textarea readonly rows="4" spellcheck="false" hidden data-copy-box aria-label="Shopping list to copy by hand"></textarea>
    </details>
    <p class="fine">Buys each crate from the cheapest listings still left after the previous ones, so the price rises as the cheap stock runs out. Salt, Weak Flux and Coal count at the vendor price when that is cheaper (Classic vendor data).${state.bonus ? " Favor is the average with Performance Bonus, so you may need a few more or fewer crates." : ""}${lines.some(p => p.r.c.favorEstimated) ? " Crates marked est. pay an estimated Favor (not published yet), so the total may differ." : ""}</p>`;
  $("#favorShop").ontoggle = e => { shopOpen = e.target.open; };
}

async function copyShop(kind) {
  const text = EXPORT[kind], msg = $("[data-copy-msg]"); if (!text || !msg) return;
  const ok = await copyToClipboard(text);
  msg.textContent = ok ? "Copied" : "Couldn't copy: press Ctrl+C on the selected text below";
  // last resort: show the text, selected, for a manual copy
  const box = $("[data-copy-box]");
  if (ok) box.hidden = true; else { box.hidden = false; box.value = text; box.focus(); box.select(); }
  clearTimeout(copyTimer); copyTimer = setTimeout(() => { const m = $("[data-copy-msg]"); if (m) m.textContent = ""; }, 2000);
}

// ---------- events
function bind() {
  document.querySelectorAll(".seg button").forEach(b => b.onclick = () => { state.faction = b.dataset.faction; store.set("faction", state.faction); render(); });
  const lvl = $("#level"); lvl.value = state.level;
  lvl.oninput = () => { state.level = Number(lvl.value) || 60; store.set("level", state.level); render(); };
  const bonus = $("#bonus"); bonus.value = state.bonus;
  bonus.onchange = () => { state.bonus = Number(bonus.value); store.set("bonus", state.bonus); render(); };
  const cm = $("#crateMode"); cm.value = state.crateMode;
  cm.onchange = () => { state.crateMode = cm.value; store.set("crateMode", state.crateMode); render(); };
  document.querySelectorAll(".profs input").forEach(i => {
    i.checked = state.profs.has(i.value);
    i.onchange = () => { i.checked ? state.profs.add(i.value) : state.profs.delete(i.value); store.set("profs", [...state.profs]); render(); };
  });
  $("#cats").onclick = e => { const c = e.target.dataset?.cat; if (c) { state.cat = c; store.set("cat", c); render(); } };
  const toggle = tr => { const k = tr.dataset.key; state.open.has(k) ? state.open.delete(k) : state.open.add(k); render(); };
  $("#rows").onclick = e => { const tr = e.target.closest("tr.row"); if (tr && !e.target.closest("a")) toggle(tr); };
  $("#rows").onkeydown = e => { const tr = e.target.closest("tr.row"); if (tr && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(tr); } };
  const nt = $("#neutral"); nt.checked = state.neutral;
  nt.onchange = () => { state.neutral = nt.checked; store.set("neutral", state.neutral); render(); };
  const goal = $("#goal"), have = $("#have"), reward = $("#reward");
  reward.innerHTML = `<option value="">Custom amount</option>` + REWARDS.map(r => `<option value="${r.id}">${esc(r.name)} · ${r.favor.toLocaleString("en-GB")}</option>`).join("");
  if (!REWARDS.some(r => r.id === state.reward)) state.reward = "";
  reward.value = state.reward; goal.value = state.goal; have.value = state.have;
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(renderPlan, 150); };
  goal.oninput = () => {
    state.goal = Math.max(0, Math.round(Number(goal.value) || 0)); store.set("goal", state.goal);
    if (state.reward && REWARDS.find(r => r.id === state.reward).favor !== state.goal) { state.reward = ""; reward.value = ""; store.set("reward", ""); $("#rewardNote").hidden = true; }
    later();
  };
  have.oninput = () => { state.have = Math.max(0, Math.round(Number(have.value) || 0)); store.set("have", state.have); later(); };
  reward.onchange = () => {
    state.reward = reward.value; store.set("reward", state.reward);
    const r = REWARDS.find(x => x.id === state.reward);
    if (r) { goal.value = r.favor; state.goal = r.favor; store.set("goal", r.favor); }
    renderPlan();
  };
  $("#plan").onclick = e => { const b = e.target.closest("[data-copy]"); if (b) copyShop(b.dataset.copy); };
}

async function load() {
  bind();
  try {
    const r = await fetch("data/prices.json?t=" + Math.floor(Date.now() / 300000), { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    DATA = await r.json();
    const f = Object.values(DATA.factions);
    $("#status").innerHTML = `Prices updated <b>${ago(DATA.updated)}</b>`;
    $("#updated").textContent = `Scanned ${new Date(DATA.updated).toLocaleString("en-GB")} · ${f.map(x => x.totalAuctions.toLocaleString("en-GB")).join(" / ")} auctions`;
    render();
  } catch (e) {
    $("#status").textContent = "Could not load price data yet. The hourly scan may not have run; try again shortly.";
    $("#status").classList.add("err");
  }
}
load();
