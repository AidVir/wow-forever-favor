// What Merchant's Favor costs in gold: the price of one Waylaid Crate filled from the AH.
// Shared by the Favor page (app.js) and the Writs page (writs.js, Forged Delivery Receipt tab).
import { ITEMS, RECIPES, ITEM_ID, VENDOR } from "./data/crates.js";
import { buyCost, listed } from "./common.js";

// Cheapest way to get qty of one reagent: the whole quantity from the AH, or a trade-supply vendor.
export function source(book, id, qty) {
  const ah = buyCost(book, id, qty), v = VENDOR[id] != null ? VENDOR[id] * qty : null;
  if (v != null && (ah == null || v <= ah)) return { cost: v, kind: "vendor" };
  return ah == null ? null : { cost: ah, kind: "ah" };
}

// Cheapest way to obtain `qty` of item `name`: buy it, or craft it from raw mats with a profession in `profs`.
// mats: [[kind "ah" | "vendor", itemId, qty]]
export function acquire(book, name, qty, profs) {
  const id = ITEM_ID[name];
  const s = source(book, id, qty);
  let best = s && { cost: s.cost, how: "buy", mats: [[s.kind, id, qty]] };
  const r = RECIPES[name];
  if (r && profs.has(r.prof)) {
    let cost = 0; const mats = [];
    for (const [m, per] of r.mats) {
      const need = Math.ceil(per * qty - 1e-9), ms = source(book, ITEM_ID[m], need);
      if (!ms) { cost = null; break; }
      cost += ms.cost; mats.push([ms.kind, ITEM_ID[m], need]);
    }
    if (cost != null && (!best || cost < best.cost)) best = { cost, how: "craft", prof: r.prof, mats };
  }
  return best;
}

// Performance Bonus: 5% per rank chance of double Favor
export const expectedFavor = (c, bonus) => c.favor * (1 + 0.05 * bonus);

// One crate: cheapest bundle, plus the empty crate from the AH unless crateMode is "own".
export function evalCrate(book, c, { profs, crateMode = "buy", bonus = 0, crateIds = {} }) {
  const crateId = crateIds[c.name];
  const crateCost = crateMode === "own" ? 0 : (crateId ? buyCost(book, crateId, 1) : null);
  const bundles = c.bundles.map(bd => {
    const name = ITEMS[bd.id];
    const a = acquire(book, name, bd.qty, profs);
    return { ...bd, name, listed: listed(book, bd.id), acq: a, cost: a?.cost ?? null };
  }).sort((x, y) => (x.cost ?? Infinity) - (y.cost ?? Infinity));
  const best = bundles[0]?.cost != null ? bundles[0] : null;
  const total = best && crateCost != null ? best.cost + crateCost : null;
  const fav = expectedFavor(c, bonus);
  return { c, crateId, crateCost, bundles, best, total, perFavor: total != null ? total / fav : null, fav };
}
