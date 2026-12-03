// Builds data/writ-turnins.json: where each Craftsman's Writ is handed in, plus the travel network
// (flight paths, boats, zeppelins, zone borders) the daily route planner (writ-route.js) uses.
//   node scripts/build-writ-turnins.mjs [--build 1.60.1.71139] [--cache .cache/writ-turnins]
// Sources:
//  - turn-ins "fc": foreverchanges.pro quest pages (NPC, zone, coordinates seen in game by its addon's users)
//  - turn-ins "ch": GAPS below, for quests whose page has no turn-in yet: NPC and coordinates as listed by the
//    Craftman's Helper addon (github.com/emsw0rth/craftmanshelper, itself from Questie, Wowhead and player reports)
//  - flight paths, boats, zeppelins, map bounds: the client's DB2 tables via wago.tools
//  - zone borders and zone levels: hand lists below
// A writ in neither turn-in source is left out of `writs`: the page shows it as unknown. Never guess one.
import fs from "node:fs";
import path from "node:path";
import { WRITS } from "../data/writs.js";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const BUILD = arg("build", "1.60.1.71139"), CACHE = arg("cache", ".cache/writ-turnins");
const root = path.resolve(import.meta.dirname, "..");
fs.mkdirSync(CACHE, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// quest id: [npc, zone, x, y]
const GAPS = {
  94222: ["Cowardly Peon","Ashenvale",78.5,68.9], // Iridescent Hammer
  94240: ["Murache","Ashenvale",64.8,80.2], // Herbalist's Gloves
  94242: ["Kris Legace","Hillsbrad Foothills",80.1,38.9], // Pilferer's Gloves
  94246: ["Kixxle","Wetlands",50.2,37.7], // Red Whelp Gloves
  94261: ["Dendrite Starblaze","Moonglade",56.2,30.6], // Great Rage Potion
  94262: ["Spek","Riverglades",76.9,54.1], // Mana Potion
  94271: ["Taronn Redfeather","Felwood",50.8,81.6], // Ornate Mithril Shoulders
  94272: ["Scout Raroul","Feralas",72.4,52.5], // Blue Glittering Axe
  94278: ["Gilveradin Sunchaser","The Hinterlands",26.7,48.6], // Golden Scale Gauntlets
  94283: ["Jessir Moonbow","Felwood",51.3,82.1], // Goblin Land Mine
  94285: ["Narianna","Moonglade",53.3,42.7], // Unstable Trigger
  94287: ["Durganon","Searing Gorge",41,58.4], // Fire Goggles
  94288: ["Bullets Bigblast","Swamp of Sorrows",70.1,41.7], // Mithril Frag Bomb
  94291: ["Gibbert","Un'Goro Crater",44.1,7.2], // Dark Iron Bomb
  94307: ["Eridan Bluewind","Felwood",51.2,81.4], // Shadoweave Robe
  94308: ["Impsy","Felwood",41.4,44.8], // Enchanted Mageweave Pouch
  94310: ["Spek","Riverglades",76.9,54.1], // Black Mageweave Vest
  94311: ["Lookout Captain Lolo Longstriker","Searing Gorge",37.7,26.6], // Red Mageweave Pants
  94313: ["Vizzklick","Tanaris",51,27.4], // White Bandit Mask
  94315: ["Petra Grossen","Un'Goro Crater",43.2,7.3], // Earthen Silk Belt
  94316: ["Archmage Xylem","Azshara",29.5,40.5], // Potion of Demonslaying
  94319: ["Hastings","Deadwind Pass",47,75.3], // Draught of Detect Demon
  94320: ["Adon","Eastern Plaguelands",50.9,11.5], // Gift of Arthas
  94323: ["Kirala Fairgrass","Western Plaguelands",59.6,53.2], // Major Rejuvenation Potion
  94325: ["Rayan Dawnrisen","Azshara",30,40.2], // Radiant Circlet
  94326: ["Kum'isha the Collector","Blasted Lands",51.9,35.5], // Radiant Belt
  94327: ["Ugkragg","Burning Steppes",38.4,35.4], // Orcish War Leggings
  94329: ["Injured Soldier","Eastern Plaguelands",63,43.3], // Imperial Plate Chest
  94333: ["Xizzer Fizzbolt","Winterspring",60.8,38.6], // Ebon Shiv
  94334: ["Rayan Dawnrisen","Azshara",30,40.2], // Masterwork Target Dummy
  94336: ["Ugkragg","Burning Steppes",38.4,35.4], // Lifelike Mechanical Toad
  94339: ["Kaylaena Springwhisper","Mount Hyjal",60.1,61.2], // Field Repair Bot 74A
  94340: ["Khur Hornstriker","Silithus",48.7,37], // Truesilver Transformer
  94341: ["Suspicious Adventurer","Western Plaguelands",65.7,76.1], // Sniper Scope
  94347: ["Quartermaster Miranda Breechlock","Eastern Plaguelands",71.8,50.3], // Wicked Leather Bracers
  94348: ["Earthcaller Franzahl","Winterspring",54,90.4], // Chimeric Vest
  94350: ["Fallen Adventurer","Western Plaguelands",38.2,72.4], // Runic Leather Bracers
  94351: ["Blixxrak","Winterspring",61.7,37.8], // Frostsaber Boots
  94352: ["Joy Ar'nareth","Azshara",30,40.1], // Wizardweave Turban
  94353: ["Kum'isha the Collector","Blasted Lands",51.9,35.5], // Runecloth Bag
  94354: ["Gorzeeki Wildeyes","Burning Steppes",12.6,31.4], // Runecloth Boots
  94355: ["Hastings","Deadwind Pass",47,75.3], // Tuxedo Jacket
  94356: ["Egan","Eastern Plaguelands",11.4,26.6], // Felcloth Boots
  94358: ["Hermit Ortell","Silithus",67,69.6], // Shadoweave Mask
  94359: ["An Old Tombstone","Western Plaguelands",49.9,77.5], // Ghostweave Vest
  94360: ["Zelizax","Winterspring",57.6,88.1], // Soul Pouch
};

// Zones that touch by road, pass, tunnel or lift. Walking is only planned inside a zone or across one of these.
// Classic geography; compared with the crossings players recorded for the Craftman's Helper addon.
const BORDERS = `Durotar-The Barrens, Durotar-Orgrimmar, Orgrimmar-The Barrens, Mulgore-The Barrens, Mulgore-Thunder Bluff,
The Barrens-Dustwallow Marsh, The Barrens-Thousand Needles, The Barrens-Stonetalon Mountains, The Barrens-Ashenvale,
Ashenvale-Stonetalon Mountains, Ashenvale-Darkshore, Ashenvale-Felwood, Ashenvale-Azshara, Stonetalon Mountains-Desolace,
Desolace-Feralas, Feralas-Thousand Needles, Thousand Needles-Tanaris, Tanaris-Un'Goro Crater, Un'Goro Crater-Silithus,
Felwood-Moonglade, Felwood-Winterspring, Moonglade-Winterspring,
Tirisfal Glades-Undercity, Tirisfal Glades-Silverpine Forest, Tirisfal Glades-Western Plaguelands, Silverpine Forest-Hillsbrad Foothills,
Hillsbrad Foothills-Alterac Mountains, Hillsbrad Foothills-Arathi Highlands, Hillsbrad Foothills-The Hinterlands,
Alterac Mountains-Western Plaguelands, The Hinterlands-Western Plaguelands, Western Plaguelands-Eastern Plaguelands,
Arathi Highlands-Wetlands, Wetlands-Loch Modan, Loch Modan-Dun Morogh, Dun Morogh-Ironforge, Loch Modan-Badlands,
Badlands-Searing Gorge, Searing Gorge-Burning Steppes, Burning Steppes-Redridge Mountains, Redridge Mountains-Elwynn Forest,
Redridge Mountains-Duskwood, Elwynn Forest-Stormwind City, Elwynn Forest-Westfall, Westfall-Duskwood, Duskwood-Deadwind Pass,
Duskwood-Stranglethorn Vale, Deadwind Pass-Swamp of Sorrows, Swamp of Sorrows-Blasted Lands,
Riverglades-Badlands, Riverglades-Redridge Mountains`.split(",").map(s => s.trim().split("-"));

// Lowest level a zone is made for: same numbers as scripts/build-fishing.mjs where it has the zone, else Classic's usual range; Riverglades 35 (warcrafttavern.com
// "How to get to the Riverglades"), Deadwind Pass 55 (Classic), Moonglade 48 (reached through Felwood), Mount Hyjal 60 (zone guides, pre-launch).
const LEVEL = { "Ashenvale": 18, "Duskwood": 18, "Hillsbrad Foothills": 20, "Wetlands": 20, "Stonetalon Mountains": 15, "Thousand Needles": 25,
  "Alterac Mountains": 30, "Arathi Highlands": 30, "Desolace": 30, "Stranglethorn Vale": 30, "Dustwallow Marsh": 35, "Badlands": 35,
  "Swamp of Sorrows": 35, "Riverglades": 35, "Feralas": 40, "The Hinterlands": 40, "Tanaris": 40, "Searing Gorge": 43, "Azshara": 45,
  "Blasted Lands": 45, "Un'Goro Crater": 48, "Felwood": 48, "Moonglade": 48, "Burning Steppes": 50, "Western Plaguelands": 51,
  "Eastern Plaguelands": 53, "Winterspring": 53, "Deadwind Pass": 55, "Silithus": 55, "Mount Hyjal": 60 };

// Boats and zeppelins: TaxiPath id -> who can use it. Stop names in the order the path visits them.
const SHIPS = [
  { path: 302, kind: "zeppelin", f: "h", stops: ["Orgrimmar", "Undercity"] },
  { path: 285, kind: "zeppelin", f: "h", stops: ["Grom'gol", "Orgrimmar"] },
  { path: 301, kind: "zeppelin", f: "h", stops: ["Grom'gol", "Undercity"] },
  { path: 241, kind: "boat", f: "ah", stops: ["Ratchet", "Booty Bay"] },
  { path: 11391, kind: "boat", f: "ah", stops: ["Steamwheedle Port", "Powderfuse Port"] },
  { path: 292, kind: "boat", f: "a", stops: ["Menethil Harbor", "Theramore"] },
  { path: 11167, kind: "boat", f: "a", stops: ["Menethil Harbor", "Southshore", "Auberdine"] },
  { path: 11616, kind: "boat", f: "a", stops: ["Auberdine", "Stormwind"] },
  { path: 293, kind: "boat", f: "a", stops: ["Rut'theran Village", "Auberdine"] },
];
const SHIP_SPEED = 30; // yards per second, Classic server data; not in the client tables

// --- client tables -------------------------------------------------------------------------
async function get(url, file) {
  const f = path.join(CACHE, file);
  if (fs.existsSync(f)) return fs.readFileSync(f, "utf8");
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`); // refused or missing: stop, don't retry
  const t = await r.text();
  fs.writeFileSync(f, t);
  await sleep(1500);
  return t;
}
async function table(name) {
  const [head, ...rows] = (await get(`https://wago.tools/db2/${name}/csv?build=${BUILD}`, `${name}-${BUILD}.csv`)).trim().split(/\r?\n/);
  const split = l => { const out = []; l.replace(/("(?:[^"]|"")*"|[^,]*)(,|$)/g, (m, v) => (out.push(v.replace(/^"|"$/g, "").replaceAll('""', '"')), "")); return out; };
  const h = split(head);
  return rows.map(l => { const v = split(l); return Object.fromEntries(h.slice(0, -1).map((k, i) => [k, v[i]])); });
}
const [uiMap, assign, nodes, paths, points] = [await table("UiMap"), await table("UiMapAssignment"), await table("TaxiNodes"), await table("TaxiPath"), await table("TaxiPathNode")];

const zoneMap = new Map(uiMap.filter(m => m.Type === "3").map(m => [m.Name_lang, m.ID]));
const bounds = {};
for (const a of assign) if (a.OrderIndex === "0" && !bounds[a.UiMapID]) bounds[a.UiMapID] = { cont: +a.MapID, x0: +a.Region_0, y0: +a.Region_1, x1: +a.Region_3, y1: +a.Region_4 };
// 0-100 map coordinates -> world position (world x grows north, world y grows west)
function world(zone, mx, my) {
  const b = bounds[zoneMap.get(zone)];
  if (!b) throw new Error("no map bounds for " + zone);
  return [b.cont, Math.round(b.x1 - my / 100 * (b.x1 - b.x0)), Math.round(b.y1 - mx / 100 * (b.y1 - b.y0))];
}
const dist = (a, b) => Math.hypot(a.Loc_0 - b.Loc_0, a.Loc_1 - b.Loc_1, a.Loc_2 - b.Loc_2);
const byPath = Map.groupBy(points, p => p.PathID);
for (const l of byPath.values()) l.sort((a, b) => a.NodeIndex - b.NodeIndex);
// Node flag 1 = the ship teleports to the next node (zeppelins do this inside a continent too); a jump over 3,000 yards is one as well.
const flown = l => { let d = 0; for (let i = 1; i < l.length; i++) { const s = dist(l[i - 1], l[i]); if (l[i].ContinentID === l[i - 1].ContinentID && !(+l[i - 1].Flags & 1) && s < 3000) d += s; } return d; };

// Flight masters players can discover have a CharacterBitNumber; Flags bit 1 = Alliance, bit 2 = Horde.
// Powderfuse Port has neither bit (guides disagree on its flights), so it is left out.
const ZONE_OF = { "Moonglade": "Moonglade", "Stormwind, Elwynn": "Stormwind City", "Ironforge, Dun Morogh": "Ironforge", "Undercity, Tirisfal": "Undercity",
  "Thunder Bluff, Mulgore": "Thunder Bluff", "Orgrimmar, Durotar": "Orgrimmar", "Tidegear Coast, Dun Morogh": "Dun Morogh" };
const ALIAS = { "Westfall": "Westfall", "Redridge": "Redridge Mountains", "Stranglethorn": "Stranglethorn Vale", "Hillsbrad": "Hillsbrad Foothills", "Arathi": "Arathi Highlands" };
const taxi = {}, skipped = [];
for (const n of nodes) {
  if (!(+n.CharacterBitNumber > 0) || !(+n.Flags & 3) || /^zz/.test(n.Name_lang) || +n.ContinentID > 1) continue;
  const f = (+n.Flags & 1 ? "a" : "") + (+n.Flags & 2 ? "h" : "");
  const tail = n.Name_lang.split(", ").pop(), zone = ZONE_OF[n.Name_lang] || ALIAS[tail] || tail;
  if (!zoneMap.has(zone)) { skipped.push(n.Name_lang); continue; }
  taxi[n.ID] = { n: n.Name_lang.split(",")[0], zone, f, p: [+n.ContinentID, Math.round(n.Pos_0), Math.round(n.Pos_1)] };
}
const flights = [];
for (const p of paths) {
  const a = taxi[p.FromTaxiNode], b = taxi[p.ToTaxiNode], l = byPath.get(p.ID);
  if (!a || !b || !l || a.p[0] !== b.p[0] || ![...a.f].some(c => b.f.includes(c))) continue;
  flights.push([+p.FromTaxiNode, +p.ToTaxiNode, Math.round(flown(l))]);
}
for (const id of Object.keys(taxi)) if (!flights.some(f => f[0] === +id)) { skipped.push(taxi[id].n + " (no paths)"); delete taxi[id]; }

// Which zone a dock is in (docks sit at the water's edge, sometimes just outside every zone rectangle)
const DOCK_ZONE = { "Orgrimmar": "Durotar", "Undercity": "Tirisfal Glades", "Grom'gol": "Stranglethorn Vale", "Ratchet": "The Barrens", "Booty Bay": "Stranglethorn Vale",
  "Steamwheedle Port": "Tanaris", "Powderfuse Port": "Riverglades", "Menethil Harbor": "Wetlands", "Theramore": "Dustwallow Marsh", "Southshore": "Hillsbrad Foothills",
  "Auberdine": "Darkshore", "Stormwind": "Stormwind City", "Rut'theran Village": "Teldrassil" };
const ships = SHIPS.map(s => {
  const l = byPath.get(String(s.path));
  const at = l.map((p, i) => +p.Delay > 0 ? i : -1).filter(i => i >= 0);
  if (at.length !== s.stops.length) throw new Error(`path ${s.path}: ${at.length} stops, expected ${s.stops.length}`);
  const loop = [...l, l[0]];
  // ride[i] = seconds from leaving stop i to arriving at the next stop
  const ride = at.map((i, k) => Math.round((k + 1 < at.length ? flown(l.slice(i, at[k + 1] + 1)) : flown(loop.slice(i)) + flown(l.slice(0, at[0] + 1))) / SHIP_SPEED));
  const cycle = ride.reduce((a, b) => a + b, 0) + at.reduce((t, i) => t + +l[i].Delay, 0);
  return { kind: s.kind, f: s.f, cycle, stay: +l[at[0]].Delay, stops: at.map((i, k) => ({ n: s.stops[k], zone: DOCK_ZONE[s.stops[k]], p: [+l[i].ContinentID, Math.round(l[i].Loc_0), Math.round(l[i].Loc_1)], ride: ride[k] })) };
});

// --- turn-ins ------------------------------------------------------------------------------
const npcs = [], writs = {}, unknown = [];
const sitemap = await get("https://foreverchanges.pro/quest/sitemap.xml", "sitemap.xml");
for (const w of WRITS) {
  const quest = w.id === 264011 ? 94004 : w.id - 169800; // ItemSparse StartQuestID
  const url = sitemap.match(new RegExp(`https://foreverchanges\\.pro/quest/${quest}/[a-z0-9-]+`))?.[0];
  const html = url ? (await get(url, quest + ".html")).replaceAll("<!-- -->", "").replaceAll("&#x27;", "'").replaceAll("&quot;", '"').replaceAll("&amp;", "&") : "";
  const m = html.match(/>End<\/dt><dd><span>([^<]+)(?:<\/a>)?<span class="qp-coord">\s*(.+?)\s+([\d.]+), ([\d.]+)<\/span>/);
  const t = m ? [m[1].trim(), m[2].trim(), +m[3], +m[4]] : GAPS[quest];
  if (!t) { unknown.push(w.id); continue; }
  const [n, zone, x, y] = t;
  if (LEVEL[zone] == null) throw new Error("no level for zone " + zone);
  let i = npcs.findIndex(q => q.n === n && q.zone === zone); // pages differ by a fraction of a point for the same NPC
  if (i < 0) i = npcs.push({ n, zone, x, y, p: world(zone, x, y) }) - 1;
  writs[w.id] = [i, m ? "fc" : "ch"];
}

const data = {
  note: "Built by scripts/build-writ-turnins.mjs. p = [continent 0 Eastern Kingdoms / 1 Kalimdor, world x, world y] in yards. writs: item id -> [npc index, source]; a writ missing here has no known turn-in. flights: [from, to, yards flown]. ships: stops in order, ride = seconds to the next stop, cycle = seconds per round.",
  build: BUILD, built: new Date().toISOString().slice(0, 10),
  sources: { fc: "https://foreverchanges.pro/quests/crafting", ch: "https://github.com/emsw0rth/craftmanshelper", travel: "https://wago.tools/db2/TaxiPathNode?build=" + BUILD },
  levels: LEVEL, borders: BORDERS, npcs, writs, taxi, flights, ships,
};
fs.writeFileSync(path.join(root, "data/writ-turnins.json"), JSON.stringify(data).replace(/"(npcs|writs|taxi|flights|ships|levels|borders)":/g, '\n"$1":') + "\n");
const n = s => Object.values(writs).filter(w => w[1] === s).length;
console.log(`${Object.keys(writs).length} of ${WRITS.length} writs placed (fc ${n("fc")}, ch ${n("ch")}), ${npcs.length} NPCs, ${Object.keys(taxi).length} flight masters, ${flights.length} flights`);
console.log("unknown:", unknown.join(" "), "\nskipped flight nodes:", skipped.join("; "));
for (const s of ships) console.log(s.kind, s.f, s.stops.map(x => `${x.n} (${x.ride}s)`).join(" > "), `cycle ${s.cycle}s`);
