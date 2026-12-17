// Craftsman's Writs (WoW Forever). Each writ starts a quest: deliver the item to an NPC for
// Azeroth Commerce Authority (Alliance) / Durotar Supply and Logistics (Horde) reputation.
// Writs drop from Sealed Journeyman's / Expert's / Artisan's Writ envelopes (world drops, level 10+)
// and are tradeable. Since the December 8, 2026 hotfix each writ is a one-time quest per character (was daily), with
// higher reputation; Expert writs need level 20 and Artisan writs level 35 (WRIT_LEVEL).
// Data: live client build 1.60.1.70862 (writ items rechecked in 1.60.1.71427) via foreverchanges.pro/quests/crafting, Wowhead Forever quest pages.
// Writ item ID = quest ID + 169800 (Ogre Strength: quest 94004 -> item 264011).

export const WRIT_REP = { Journeyman: 175, Expert: 225, Artisan: 300 }; // Blizzard hotfix notes, December 8, 2026
export const WRIT_LEVEL = { Journeyman: 10, Expert: 20, Artisan: 35 };
export const ENVELOPES = { Journeyman: 262888, Expert: 262889, Artisan: 262890 };

// Forged Delivery Receipt: bought with Merchant's Favor from the forger at the faction camp, used on an empty
// Waylaid Crate, which becomes a Notarized Shipping Container worth reputation (and 1 silver) at the camp.
// Source: forevermastery.com/en/guides/wow-forever-merchants-favor (beta data, updated 2026-11-19); one guide only.
// NOT VERIFIED IN GAME: the numbers, whether any empty crate works, and any daily limit.
export const RECEIPT = {
  favor: 15, rep: 50, coin: 100, standing: "Friendly",
  seller: { horde: "Kurvelk Shadowhoof", alliance: "Dianne Softstep" },
};

// [writItemId, profession, rank, requiredItemId, qty, yellowSkill, side?]
const J = "Journeyman", E = "Expert", A = "Artisan";
const AL = "Alchemy", BS = "Blacksmithing", EN = "Engineering", LW = "Leatherworking", TA = "Tailoring";
export const WRITS = [
  [264011, AL, J, 3391, 1, 175, "Alliance"], [264012, AL, J, 3383, 1, 120], [264013, AL, J, 3385, 1, 145, "Horde"],
  [264014, AL, J, 6048, 1, 160], [264015, AL, J, 5634, 1, 175, "Alliance"], [264016, AL, J, 3390, 1, 165, "Horde"],
  [264017, AL, J, 3388, 1, 150], [264018, AL, J, 8951, 1, 215], [264019, AL, J, 5996, 1, 120],
  [264020, BS, J, 5540, 1, 115, "Horde"], [264021, BS, J, 11128, 1, 130], [264022, BS, J, 5541, 1, 145],
  [264023, BS, J, 15869, 1, 75], [264024, BS, J, 3491, 1, 135, "Alliance"], [264025, BS, J, 2865, 1, 120, "Alliance"],
  [264026, BS, J, 3485, 1, 155], [264027, BS, J, 3848, 1, 110, "Alliance"], [264028, BS, J, 3484, 1, 150, "Horde"],
  [264029, EN, J, 5507, 1, 160, "Horde"], [264030, EN, J, 4384, 1, 175, "Alliance"], [264031, EN, J, 4383, 1, 170, "Horde"],
  [264032, EN, J, 4381, 1, 165], [264033, EN, J, 6712, 1, 115, "Alliance"], [264034, EN, J, 4373, 1, 145],
  [264035, EN, J, 7506, 1, 150], [264036, EN, J, 4380, 1, 140], [264037, EN, J, 8069, 200, 125],
  [264038, LW, J, 18662, 1, 125], [264039, LW, J, 5958, 1, 105, "Horde"], [264040, LW, J, 7349, 1, 135],
  [264041, LW, J, 2317, 1, 100], [264042, LW, J, 7358, 1, 140], [264043, LW, J, 7371, 1, 145, "Horde"],
  [264044, LW, J, 4252, 1, 140, "Horde"], [264045, LW, J, 4254, 1, 150], [264046, LW, J, 7284, 1, 120],
  [264047, TA, J, 5766, 1, 130, "Horde"], [264048, TA, J, 6263, 1, 100], [264049, TA, J, 7048, 1, 130],
  [264050, TA, J, 4245, 1, 145, "Horde"], [264051, TA, J, 4317, 1, 125], [264052, TA, J, 4313, 1, 80],
  [264053, TA, J, 10048, 1, 95], [264054, TA, J, 6264, 1, 115, "Alliance"], [264055, TA, J, 4321, 1, 135, "Horde"],

  [264056, AL, E, 6050, 1, 205], [264057, AL, E, 3823, 1, 185], [264058, AL, E, 4623, 1, 230], [264059, AL, E, 6052, 1, 210],
  [264060, AL, E, 10592, 1, 220], [264061, AL, E, 5633, 1, 195], [264062, AL, E, 3827, 1, 180], [264063, AL, E, 6049, 1, 210],
  [264064, AL, E, 3824, 1, 190], [264065, AL, E, 9061, 1, 225], [264066, AL, E, 8949, 1, 205], [264067, AL, E, 9144, 1, 225],
  [264068, BS, E, 7922, 1, 210], [264069, BS, E, 9060, 1, 200], [264070, BS, E, 6041, 1, 190], [264071, BS, E, 7928, 1, 220],
  [264072, BS, E, 7942, 1, 220], [264073, BS, E, 3853, 1, 180], [264074, BS, E, 3837, 1, 190], [264075, BS, E, 7964, 1, 175],
  [264076, BS, E, 7943, 1, 225], [264077, BS, E, 11144, 1, 180], [264078, BS, E, 9366, 1, 200], [264079, BS, E, 7941, 1, 210],
  [264080, EN, E, 4396, 1, 220], [264081, EN, E, 4392, 1, 185], [264082, EN, E, 4393, 1, 205], [264083, EN, E, 4395, 1, 215],
  [264084, EN, E, 10501, 1, 240], [264085, EN, E, 10560, 1, 200], [264086, EN, E, 4852, 1, 185], [264087, EN, E, 10500, 1, 225],
  [264088, EN, E, 10514, 1, 215], [264089, EN, E, 10498, 1, 175], [264090, EN, E, 11590, 1, 200], [264091, EN, E, 16005, 1, 305],
  [264092, LW, E, 8174, 1, 195], [264093, LW, E, 5965, 1, 180], [264094, LW, E, 7378, 1, 180], [264095, LW, E, 8214, 1, 220],
  [264096, LW, E, 8210, 1, 215], [264097, LW, E, 8217, 1, 220], [264098, LW, E, 7391, 1, 195], [264099, LW, E, 8192, 1, 205],
  [264100, LW, E, 8201, 1, 215], [264101, LW, E, 8200, 1, 210], [264102, LW, E, 8189, 1, 205], [264103, LW, E, 8218, 1, 220],
  [264104, TA, E, 10050, 1, 205], [264105, TA, E, 10023, 1, 205], [264106, TA, E, 7063, 1, 185], [264107, TA, E, 10004, 1, 195],
  [264108, TA, E, 22246, 1, 205], [264109, TA, E, 4329, 1, 185], [264110, TA, E, 9998, 1, 185], [264111, TA, E, 10009, 1, 195],
  [264112, TA, E, 10052, 1, 190], [264113, TA, E, 10008, 1, 185], [264114, TA, E, 10042, 1, 205], [264115, TA, E, 7061, 1, 180],

  [264116, AL, A, 9224, 1, 265], [264117, AL, A, 12190, 1, 245], [264118, AL, A, 13457, 1, 305], [264119, AL, A, 9233, 1, 265],
  [264120, AL, A, 9088, 1, 255], [264121, AL, A, 13513, 1, 315], [264122, AL, A, 3387, 1, 275], [264123, AL, A, 18253, 1, 310],
  [264124, AL, A, 246948, 1, 260],
  [264125, BS, A, 12417, 1, 290], [264126, BS, A, 12416, 1, 255], [264127, BS, A, 7929, 1, 225], [264128, BS, A, 7969, 1, 230],
  [264129, BS, A, 12422, 1, 295], [264130, BS, A, 20549, 1, 320], [264131, BS, A, 12775, 1, 280], [264132, BS, A, 15872, 1, 250],
  [264133, BS, A, 7947, 1, 255],
  [264134, EN, A, 16023, 1, 295], [264135, EN, A, 10504, 1, 265], [264136, EN, A, 15996, 1, 285], [264137, EN, A, 18645, 1, 275],
  [264138, EN, A, 18587, 1, 285], [264139, EN, A, 18232, 1, 320], [264140, EN, A, 18631, 1, 270], [264141, EN, A, 10548, 1, 260],
  [264142, EN, A, 21277, 1, 320],
  [264143, LW, A, 15087, 1, 285], [264144, LW, A, 18258, 1, 285], [264145, LW, A, 15053, 1, 280], [264146, LW, A, 15094, 1, 285],
  [264147, LW, A, 15084, 1, 260], [264148, LW, A, 15075, 1, 285], [264149, LW, A, 15080, 1, 290], [264150, LW, A, 15092, 1, 270],
  [264151, LW, A, 15071, 1, 270],
  [264152, TA, A, 14130, 1, 275], [264153, TA, A, 14046, 1, 230], [264154, TA, A, 13864, 1, 250], [264155, TA, A, 10036, 1, 155],
  [264156, TA, A, 14108, 1, 255], [264157, TA, A, 22251, 1, 245], [264158, TA, A, 10025, 1, 215], [264159, TA, A, 14141, 1, 240],
  [264160, TA, A, 21340, 1, 230],
].map(([id, prof, rank, item, qty, skill, side]) => ({ id, prof, rank, item, qty, skill, side: side || null, rep: WRIT_REP[rank] }));

export const WRIT_ITEM_IDS = [...WRITS.flatMap(w => [w.id, w.item]), ...Object.values(ENVELOPES)];
