import {
  isPatternId,
  isPersonalityId,
  personalityForUid
} from './animalTraits';
import {
  APPEARANCE_DEFAULT,
  ARMORS,
  AUTOMATION,
  BASE_MAX_ENERGY,
  BUFFS,
  BUILDS,
  BUNDLE_SETS,
  COLLECTION_SETS,
  CURRENT_SAVE_VERSION,
  DEFAULT_SETTINGS,
  FESTIVAL_RIBBONS,
  FURNITURE,
  ACCESSORIES,
  BOOT_COLORS,
  EYE_COLORS,
  EYE_STYLES,
  FACE_DETAILS,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_COLORS,
  HAT_STYLES,
  ITEMS,
  LETTERS,
  LOST_ITEM_MAX,
  MINE_MAX_FLOOR,
  MUSEUM_REWARDS,
  NPCS,
  OUTFIT_STYLES,
  PANTS_COLORS,
  PROFESSIONS,
  PRONOUNS,
  SHIRT_COLORS,
  SHIRT_PATTERNS,
  SKIN_TONES,
  TOOLS,
  WEAPONS,
  levelFromXp
} from '../data/definitions';
import {
  DEFAULT_FLOORING,
  DEFAULT_WALLPAPER,
  FLOORING_IDS,
  STARTING_ROOM_STYLES,
  WALLPAPER_IDS,
  emptyHouse
} from './roomDecor';
import { createMineRun } from './adventure';
import { defaultEngagement } from './engagement';
import { SEASON_TRACK, defaultSeasonTrack } from './seasonTrack';
import { defaultLegacy } from './legacy';
import { MINE_NODES } from './world';
import { MINE_BOSSES } from './mineBosses';
import { NEIGHBOUR_FARMS } from './neighbours';
import type {
  AppearanceSave,
  AutomationSave,
  ChildSave,
  CollectionSave,
  FestivalGameSave,
  FestivalSave,
  InventoryStack,
  MineRunSave,
  MuseumSave,
  LegacySave,
  NpcSave,
  OrdersSave,
  PetSave,
  PlaceSave,
  Quality,
  SaveData,
  SaveSlotInfo,
  SeasonalSave,
  SeasonTrackSave,
  Season,
  Settings,
  Stats,
  EngagementSave,
  WeeklySave
} from '../types';

const DB_NAME = 'pixel-farm-simulator';
const DB_STORE = 'saves';
const DB_VERSION = 1;
const LAST_SLOT_KEY = 'pfs:lastSlot';
const SETTINGS_KEY = 'pfs:settings';
export const SLOT_COUNT = 3;
export const MAX_SAVE_FILE_BYTES = 1_000_000;

const COLLECTION_ITEM_IDS = new Set(COLLECTION_SETS.flatMap((set) => set.itemIds));
const COLLECTION_REWARD_IDS = new Set(
  COLLECTION_SETS.flatMap((set) => set.milestones.map((milestone) => milestone.id))
);
const AUTOMATION_IDS = new Set(AUTOMATION.map((entry) => entry.id));
const RIBBON_IDS = new Set(FESTIVAL_RIBBONS.map((ribbon) => ribbon.id));
const MINE_NODE_IDS = new Set(MINE_NODES.map((node) => node.id));
const TOOL_IDS = new Set(TOOLS.map((tool) => tool.id));

interface StoredRecord {
  slot: number;
  data: SaveData;
}

function hasIndexedDB(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDB()) {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'slot' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open save database.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Save transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('Save transaction aborted.'));
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFinite(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function toBool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;

function sanitizeWealthHistory(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .map((v) => Math.max(0, Math.floor(v)))
    .slice(-112);
}

function sanitizeStats(raw: unknown): Stats {
  const stats: Record<string, unknown> = isRecord(raw) ? raw : {};
  return {
    harvests: Math.max(0, toFinite(stats.harvests, 0)),
    cropsSold: Math.max(0, toFinite(stats.cropsSold, 0)),
    productsCollected: Math.max(0, toFinite(stats.productsCollected, 0)),
    coinsEarned: Math.max(0, toFinite(stats.coinsEarned, 0)),
    buildingsBuilt: Math.max(0, toFinite(stats.buildingsBuilt, 0)),
    crafts: Math.max(0, toFinite(stats.crafts, 0)),
    waters: Math.max(0, toFinite(stats.waters, 0)),
    tills: Math.max(0, toFinite(stats.tills, 0)),
    planted: Math.max(0, toFinite(stats.planted, 0)),
    animalsOwned: Math.max(0, toFinite(stats.animalsOwned, 0)),
    goldHarvests: Math.max(0, toFinite(stats.goldHarvests, 0)),
    luckyHarvests: Math.max(0, toFinite(stats.luckyHarvests, 0)),
    daysPlayed: Math.max(0, toFinite(stats.daysPlayed, 0)),
    carrotsHarvested: Math.max(0, toFinite(stats.carrotsHarvested, 0)),
    eggsCollected: Math.max(0, toFinite(stats.eggsCollected, 0)),
    fishCaught: Math.max(0, toFinite(stats.fishCaught, 0)),
    fishingCasts: Math.max(0, toFinite(stats.fishingCasts, 0)),
    rocksMined: Math.max(0, toFinite(stats.rocksMined, 0)),
    oresMined: Math.max(0, toFinite(stats.oresMined, 0)),
    foragePicked: Math.max(0, toFinite(stats.foragePicked, 0)),
    cropsLost: Math.max(0, toFinite(stats.cropsLost, 0)),
    monstersDefeated: Math.max(0, toFinite(stats.monstersDefeated, 0)),
    artifactsFound: Math.max(0, toFinite(stats.artifactsFound, 0)),
    itemsShipped: Math.max(0, toFinite(stats.itemsShipped, 0))
  };
}

function sanitizeCollection(raw: unknown): CollectionSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const entries = Array.isArray(record.entries)
    ? record.entries
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => {
          const qualities = Array.isArray(entry.qualities)
            ? entry.qualities.filter(
                (q): q is Quality =>
                  q === 'normal' || q === 'silver' || q === 'gold' || q === 'iridium'
              )
            : [];
          return {
            itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
            qualities
          };
        })
        .filter((entry) => COLLECTION_ITEM_IDS.has(entry.itemId))
    : [];
  const claimedRewards = Array.isArray(record.claimedRewards)
    ? record.claimedRewards.filter(
        (id): id is string => typeof id === 'string' && COLLECTION_REWARD_IDS.has(id)
      )
    : [];
  return { entries, claimedRewards };
}

function sanitizeAutomation(raw: unknown): AutomationSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  return {
    purchased: Array.isArray(record.purchased)
      ? record.purchased.filter((id): id is string => typeof id === 'string' && AUTOMATION_IDS.has(id))
      : [],
    disabled: Array.isArray(record.disabled)
      ? record.disabled.filter((id): id is string => typeof id === 'string' && AUTOMATION_IDS.has(id))
      : []
  };
}

function sanitizeFestival(raw: unknown): FestivalSave | null {
  if (!isRecord(raw)) return null;
  if (!SEASONS.includes(raw.season as never)) return null;
  const tier = raw.tier === 'bronze' || raw.tier === 'silver' || raw.tier === 'gold' ? raw.tier : 'none';
  return {
    season: raw.season as FestivalSave['season'],
    year: Math.max(1, Math.floor(toFinite(raw.year, 1))),
    submitted: toBool(raw.submitted, false),
    score: Math.max(0, toFinite(raw.score, 0)),
    tier,
    claimed: toBool(raw.claimed, false)
  };
}

function sanitizeNpcs(raw: unknown): Record<string, NpcSave> {
  const result: Record<string, NpcSave> = {};
  if (!isRecord(raw)) return result;
  for (const [id, value] of Object.entries(raw)) {
    if (!isRecord(value) || !NPCS[id]) continue;
    result[id] = {
      id,
      friendship: Math.max(0, Math.min(1000, toFinite(value.friendship, 0))),
      talkedDay: Math.max(0, toFinite(value.talkedDay, 0)),
      giftedDay: Math.max(0, toFinite(value.giftedDay, 0)),
      met: toBool(value.met, false),
      requestWeek: Math.max(0, Math.floor(toFinite(value.requestWeek, 0))),
      heartEvents: Array.isArray(value.heartEvents)
        ? value.heartEvents
            .filter((threshold): threshold is number => typeof threshold === 'number')
            .map((threshold) => Math.floor(threshold))
            .filter((threshold) => [200, 400, 600, 800, 1000].includes(threshold))
        : []
    };
  }
  return result;
}

function sanitizeMineNodes(raw: unknown): SaveData['mineNodes'] {
  const result: SaveData['mineNodes'] = {};
  if (!isRecord(raw)) return result;
  for (const [id, value] of Object.entries(raw)) {
    if (!isRecord(value) || !MINE_NODE_IDS.has(id)) continue;
    result[id] = {
      hp: Math.max(0, Math.min(3, Math.floor(toFinite(value.hp, 3)))),
      respawnDay: Math.max(0, Math.floor(toFinite(value.respawnDay, 0)))
    };
  }
  return result;
}

function sanitizeEngagement(raw: unknown): EngagementSave {
  if (!isRecord(raw)) return defaultEngagement();
  return {
    loginDate: typeof raw.loginDate === 'string' ? raw.loginDate : '',
    loginStreak: Math.max(0, Math.floor(toFinite(raw.loginStreak, 0))),
    loginClaimDate: typeof raw.loginClaimDate === 'string' ? raw.loginClaimDate : '',
    weekly: sanitizeWeekly(raw.weekly)
  };
}

function sanitizeSeasonTrack(raw: unknown, season: SaveData['season'], year: number): SeasonTrackSave {
  if (!isRecord(raw) || raw.season !== season || toFinite(raw.year, 0) !== year) {
    return defaultSeasonTrack(season, year);
  }
  const ids = new Set(SEASON_TRACK.map((rung) => rung.id));
  return {
    season,
    year,
    claimed: Array.isArray(raw.claimed)
      ? raw.claimed.filter((id): id is string => typeof id === 'string' && ids.has(id))
      : []
  };
}

function sanitizeLegacy(raw: unknown): LegacySave {
  const fallback = defaultLegacy();
  if (!isRecord(raw)) return fallback;
  const ledger = Array.isArray(raw.ledger)
    ? raw.ledger
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => ({
          name: typeof entry.name === 'string' ? entry.name.slice(0, 40) : 'The old farmer',
          year: Math.max(1, Math.floor(toFinite(entry.year, 1))),
          coins: Math.max(0, Math.floor(toFinite(entry.coins, 0))),
          level: Math.max(1, Math.floor(toFinite(entry.level, 1))),
          note: typeof entry.note === 'string' ? entry.note.slice(0, 80) : '',
          at: Math.max(0, toFinite(entry.at, 0))
        }))
    : [];
  return {
    generations: Math.max(0, Math.floor(toFinite(raw.generations, 0))),
    bonusCoins: Math.max(0, Math.min(5000, Math.floor(toFinite(raw.bonusCoins, 0)))),
    bonusSlots: Math.max(0, Math.min(8, Math.floor(toFinite(raw.bonusSlots, 0)))),
    energyDiscount: Math.max(0, Math.min(0.2, toFinite(raw.energyDiscount, 0))),
    luckBonus: Math.max(0, Math.min(0.03, toFinite(raw.luckBonus, 0))),
    ledger: ledger.slice(-12)
  };
}

function sanitizeWorldEvents(raw: unknown): SaveData['worldEvents'] {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  return {
    key: typeof record.key === 'string' ? record.key : '1-spring-1',
    claimed: Array.isArray(record.claimed)
      ? record.claimed.filter((id): id is string => typeof id === 'string')
      : [],
    baseline: sanitizeStats(record.baseline)
  };
}

function sanitizeOrders(raw: unknown): OrdersSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  return {
    dayKey: typeof record.dayKey === 'string' ? record.dayKey : '',
    week: Math.max(0, Math.floor(toFinite(record.week, 0))),
    done: Array.isArray(record.done)
      ? record.done.filter((id): id is string => typeof id === 'string')
      : [],
    delivered: Math.max(0, Math.floor(toFinite(record.delivered, 0))),
    earned: Math.max(0, Math.floor(toFinite(record.earned, 0)))
  };
}

function sanitizePlaces(raw: unknown): PlaceSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const rawTrips: Record<string, unknown> = isRecord(record.trips) ? record.trips : {};
  const trips: Record<string, number> = {};
  for (const [id, value] of Object.entries(rawTrips)) {
    const count = Math.max(0, Math.floor(toFinite(value, 0)));
    if (count > 0) trips[id] = count;
  }
  return {
    dayKey: typeof record.dayKey === 'string' ? record.dayKey : '',
    trips
  };
}

function sanitizeNeighbourVisits(raw: unknown): SaveData['neighbourVisits'] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(NEIGHBOUR_FARMS.map((farm) => farm.id));
  const out: SaveData['neighbourVisits'] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === 'string' ? entry.id : '';
    if (!ids.has(id) || out.some((visit) => visit.id === id)) continue;
    out.push({ id, lastVisitDay: Math.max(0, Math.floor(toFinite(entry.lastVisitDay, 0))) });
  }
  return out;
}

/** Today's gardens for the three neighbour farms; anything malformed is dropped. */
function sanitizeNeighbourGardens(raw: unknown): SaveData['neighbourGardens'] {
  if (!isRecord(raw)) return {};
  const ids = new Set(NEIGHBOUR_FARMS.map((farm) => farm.id));
  const out: SaveData['neighbourGardens'] = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!ids.has(id) || !isRecord(value)) continue;
    const beds = Array.isArray(value.beds)
      ? value.beds
          .filter((bed): bed is Record<string, unknown> => isRecord(bed))
          .map((bed) => ({
            index: Math.min(5, Math.max(0, Math.floor(toFinite(bed.index, 0)))),
            watered: toBool(bed.watered, false),
            picked: toBool(bed.picked, false)
          }))
      : [];
    out[id] = {
      day: Math.max(0, Math.floor(toFinite(value.day, 0))),
      fishCaught: Math.min(2, Math.max(0, Math.floor(toFinite(value.fishCaught, 0)))),
      beds,
      pettedToday: toBool(value.pettedToday, false)
    };
  }
  return out;
}

function sanitizeWeekly(raw: unknown): WeeklySave | null {
  if (!isRecord(raw)) return null;
  if (!Array.isArray(raw.list)) return null;
  const list = raw.list
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === 'string' ? entry.id : '',
      claimed: toBool(entry.claimed, false)
    }))
    .filter((entry) => entry.id.length > 0);
  if (list.length === 0) return null;
  return {
    week: Math.max(0, Math.floor(toFinite(raw.week, 0))),
    list,
    startStats: sanitizeStats(raw.startStats),
    bonusClaimed: toBool(raw.bonusClaimed, false)
  };
}

function sanitizeSeasonal(raw: unknown): SeasonalSave | null {
  if (!isRecord(raw)) return null;
  if (!SEASONS.includes(raw.season as never)) return null;
  if (!Array.isArray(raw.list)) return null;
  const list = raw.list
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .map((entry) => ({
      id: typeof entry.id === 'string' ? entry.id : '',
      target: Math.max(1, Math.floor(toFinite(entry.target, 1))),
      coins: Math.max(0, Math.floor(toFinite(entry.coins, 0))),
      xp: Math.max(0, Math.floor(toFinite(entry.xp, 0))),
      claimed: toBool(entry.claimed, false)
    }))
    .filter((entry) => entry.id.length > 0);
  if (list.length === 0) return null;
  return {
    season: raw.season as SeasonalSave['season'],
    year: Math.max(1, Math.floor(toFinite(raw.year, 1))),
    list,
    startStats: sanitizeStats(raw.startStats),
    bonusCoins: Math.max(0, Math.floor(toFinite(raw.bonusCoins, 0))),
    bonusXp: Math.max(0, Math.floor(toFinite(raw.bonusXp, 0))),
    bonusClaimed: toBool(raw.bonusClaimed, false)
  };
}

function sanitizeProfessions(raw: unknown): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  if (!isRecord(raw)) return result;
  for (const [skill, value] of Object.entries(raw)) {
    if (!Array.isArray(value)) continue;
    const ids = value.filter(
      (id): id is string =>
        typeof id === 'string' && PROFESSIONS.some((p) => p.id === id && p.skill === skill)
    );
    const perTier = new Map<number, string>();
    for (const id of ids) {
      const def = PROFESSIONS.find((p) => p.id === id);
      if (def && !perTier.has(def.level)) perTier.set(def.level, id);
    }
    if (perTier.size > 0) result[skill] = [...perTier.values()];
  }
  return result;
}

function sanitizeForage(raw: unknown): SaveData['forage'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .filter((entry) => typeof entry.itemId === 'string' && !!ITEMS[entry.itemId as string])
    .map((entry) => ({
      uid: typeof entry.uid === 'string' ? entry.uid : 'f',
      itemId: entry.itemId as string,
      x: Math.max(0, Math.floor(toFinite(entry.x, 0))),
      y: Math.max(0, Math.floor(toFinite(entry.y, 0))),
      day: Math.max(0, Math.floor(toFinite(entry.day, 0)))
    }));
}

function sanitizeMail(raw: unknown): SaveData['mail'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .filter((entry) => typeof entry.id === 'string' && LETTERS.some((l) => l.id === entry.id))
    .map((entry) => ({
      id: entry.id as string,
      read: toBool(entry.read, false),
      claimed: toBool(entry.claimed, false),
      day: Math.max(0, Math.floor(toFinite(entry.day, 0)))
    }));
}

function sanitizeLostItems(raw: unknown): SaveData['lostItems'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .filter((entry) => typeof entry.itemId === 'string' && !!ITEMS[entry.itemId as string])
    .map((entry) => {
      const quality =
        entry.quality === 'silver' || entry.quality === 'gold' || entry.quality === 'iridium'
          ? entry.quality
          : 'normal';
      return {
        itemId: entry.itemId as string,
        qty: Math.max(1, Math.floor(toFinite(entry.qty, 1))),
        quality: quality as Quality,
        day: Math.max(0, Math.floor(toFinite(entry.day, 0)))
      };
    })
    .slice(0, LOST_ITEM_MAX);
}

function sanitizeEvaluation(raw: unknown): SaveData['evaluation'] {
  if (!isRecord(raw)) return null;
  const reasons = Array.isArray(raw.reasons)
    ? raw.reasons.filter((r): r is string => typeof r === 'string').slice(0, 12)
    : [];
  return {
    candles: Math.max(0, Math.min(4, Math.floor(toFinite(raw.candles, 0)))),
    reasons,
    day: Math.max(0, Math.floor(toFinite(raw.day, 0)))
  };
}

function sanitizeSummit(raw: unknown): SaveData['summitClaimed'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => Math.floor(toFinite(entry, 0)))
    .filter((floor) => floor >= 1 && floor <= MINE_MAX_FLOOR);
}

function sanitizeBundles(raw: unknown): SaveData['bundles'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .filter((entry) => typeof entry.id === 'string' && BUNDLE_SETS.some((b) => b.id === entry.id))
    .map((entry) => {
      const donated: Record<string, number> = {};
      const saved = isRecord(entry.donated) ? entry.donated : {};
      for (const [itemId, qty] of Object.entries(saved)) {
        donated[itemId] = Math.max(0, Math.floor(toFinite(qty, 0)));
      }
      return { id: entry.id as string, donated, claimed: toBool(entry.claimed, false) };
    });
}

function sanitizeBuffs(raw: unknown): SaveData['buffs'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isRecord(entry))
    .filter((entry) => typeof entry.id === 'string' && BUFFS.some((b) => b.id === entry.id))
    .map((entry) => ({
      id: entry.id as string,
      day: Math.max(0, Math.floor(toFinite(entry.day, 0)))
    }));
}

const WEAPON_IDS = new Set(WEAPONS.map((weapon) => weapon.id));
const ARMOR_IDS = new Set(ARMORS.map((armor) => armor.id));
const FURNITURE_IDS = new Set(FURNITURE.map((entry) => entry.id));
const MUSEUM_REWARD_IDS = new Set(MUSEUM_REWARDS.map((reward) => reward.id));

function sanitizeMineRun(raw: unknown): MineRunSave {
  const fallback = createMineRun();
  if (!isRecord(raw)) return fallback;
  const floor = Math.max(1, Math.min(MINE_MAX_FLOOR, Math.floor(toFinite(raw.floor, 1))));
  const maxFloor = Math.max(
    floor,
    Math.min(MINE_MAX_FLOOR, Math.floor(toFinite(raw.maxFloor, floor)))
  );
  const weapons = Array.isArray(raw.weapons)
    ? raw.weapons.filter((id): id is string => typeof id === 'string' && WEAPON_IDS.has(id))
    : [];
  if (!weapons.includes('rusty_sword')) weapons.unshift('rusty_sword');
  const weapon =
    typeof raw.weapon === 'string' && weapons.includes(raw.weapon) ? raw.weapon : 'rusty_sword';
  const maxHp = Math.max(1, Math.floor(toFinite(raw.maxHp, fallback.maxHp)));
  const elevator = Array.isArray(raw.elevator)
    ? raw.elevator
        .map((value) => Math.floor(toFinite(value, 0)))
        .filter((value) => value >= 1 && value <= maxFloor && value % 5 === 1)
    : [];
  if (!elevator.includes(1)) elevator.unshift(1);
  const bossesBeaten = Array.isArray(raw.bossesBeaten)
    ? raw.bossesBeaten
        .map((value) => Math.floor(toFinite(value, 0)))
        .filter((value) => MINE_BOSSES.some((boss) => boss.floor === value))
    : [];
  const armors = Array.isArray(raw.armors)
    ? raw.armors.filter((id): id is string => typeof id === 'string' && ARMOR_IDS.has(id))
    : [];
  if (!armors.includes('farm_clothes')) armors.unshift('farm_clothes');
  const armor =
    typeof raw.armor === 'string' && armors.includes(raw.armor) ? raw.armor : 'farm_clothes';
  return {
    floor,
    maxFloor,
    hp: Math.max(0, Math.min(maxHp, Math.floor(toFinite(raw.hp, maxHp)))),
    maxHp,
    weapon,
    weapons: [...new Set(weapons)],
    armor,
    armors: [...new Set(armors)],
    elevator: [...new Set(elevator)].sort((a, b) => a - b),
    monstersDefeated: Math.max(0, Math.floor(toFinite(raw.monstersDefeated, 0))),
    bossesBeaten: [...new Set(bossesBeaten)].sort((a, b) => a - b)
  };
}

function sanitizeShipping(raw: unknown): SaveData['shipping'] {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const items: InventoryStack[] = [];
  if (Array.isArray(record.items)) {
    for (const entry of record.items) {
      if (!isRecord(entry)) continue;
      const itemId = typeof entry.itemId === 'string' ? entry.itemId : '';
      const def = ITEMS[itemId];
      if (!def || def.type === 'tool') continue;
      const qty = Math.max(0, Math.min(def.stack, Math.floor(toFinite(entry.qty, 0))));
      if (qty <= 0) continue;
      const quality: Quality =
        entry.quality === 'silver' || entry.quality === 'gold' || entry.quality === 'iridium'
          ? entry.quality
          : 'normal';
      items.push({ itemId, qty, quality });
    }
  }
  return { items };
}

function sanitizeFamily(raw: unknown): SaveData['family'] {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const children: ChildSave[] = [];
  if (Array.isArray(record.children)) {
    for (const entry of record.children) {
      if (!isRecord(entry)) continue;
      const id = typeof entry.id === 'string' ? entry.id : '';
      if (!id) continue;
      children.push({
        id,
        name: typeof entry.name === 'string' && entry.name ? entry.name.slice(0, 24) : 'Little One',
        ageDays: Math.max(0, Math.floor(toFinite(entry.ageDays, 0)))
      });
      if (children.length >= 2) break;
    }
  }
  return { children };
}

function sanitizeHouse(raw: unknown): SaveData['house'] {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const furniture = Array.isArray(record.furniture)
    ? [...new Set(record.furniture.filter((id): id is string => typeof id === 'string' && FURNITURE_IDS.has(id)))]
    : [];
  const ownedStyles = Array.isArray(record.styles)
    ? record.styles.filter((id): id is string => typeof id === 'string' && (WALLPAPER_IDS.has(id) || FLOORING_IDS.has(id)))
    : [];
  const owned = [...new Set([...ownedStyles, ...STARTING_ROOM_STYLES])];
  const wallpaper =
    typeof record.wallpaper === 'string' && WALLPAPER_IDS.has(record.wallpaper) && owned.includes(record.wallpaper)
      ? record.wallpaper
      : DEFAULT_WALLPAPER;
  const flooring =
    typeof record.flooring === 'string' && FLOORING_IDS.has(record.flooring) && owned.includes(record.flooring)
      ? record.flooring
      : DEFAULT_FLOORING;
  return { furniture, wallpaper, flooring, styles: owned };
}

function sanitizeMuseum(raw: unknown): MuseumSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const artifactIds = Object.values(ITEMS)
    .filter((item) => item.type === 'artifact')
    .map((item) => item.id);
  const artifactSet = new Set(artifactIds);
  const donated = Array.isArray(record.donated)
    ? [...new Set(record.donated.filter((id): id is string => typeof id === 'string' && artifactSet.has(id)))]
    : [];
  const claimed = Array.isArray(record.claimed)
    ? [...new Set(record.claimed.filter((id): id is string => typeof id === 'string' && MUSEUM_REWARD_IDS.has(id)))]
    : [];
  return { donated, claimed };
}

function sanitizeAnimals(raw: unknown[]): SaveData['animals'] {
  const out: SaveData['animals'] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.species !== 'string') continue;
    const uidValue = typeof entry.uid === 'string' ? entry.uid : 'a_unknown';
    const parents = Array.isArray(entry.parents)
      ? entry.parents.filter((p): p is string => typeof p === 'string').slice(0, 2)
      : undefined;
    out.push({
      ...(entry as unknown as SaveData['animals'][number]),
      uid: uidValue,
      personality: isPersonalityId(entry.personality)
        ? entry.personality
        : personalityForUid(uidValue),
      pattern: isPatternId(entry.pattern) ? entry.pattern : 'plain',
      quality: Math.max(1, Math.min(5, Math.floor(toFinite(entry.quality, 1)))),
      ...(parents && parents.length === 2 ? { parents } : {})
    });
  }
  return out;
}

function sanitizePet(raw: unknown): PetSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const type = record.type === 'dog' || record.type === 'cat' ? record.type : null;
  return {
    type,
    name: typeof record.name === 'string' && record.name ? record.name.slice(0, 24) : type ? 'Pip' : '',
    affection: Math.max(0, Math.min(100, Math.floor(toFinite(record.affection, type ? 20 : 0)))),
    lastPetDay: Math.max(0, Math.floor(toFinite(record.lastPetDay, 0)))
  };
}

function sanitizeFestivalGame(raw: unknown): FestivalGameSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  return {
    season: SEASONS.includes(record.season as never)
      ? (record.season as FestivalGameSave['season'])
      : 'spring',
    year: Math.max(1, Math.floor(toFinite(record.year, 1))),
    played: toBool(record.played, false),
    score: Math.max(0, Math.floor(toFinite(record.score, 0)))
  };
}

/** The farmer's look, clamped to the colours that actually exist. */
function sanitizeAppearance(raw: unknown): AppearanceSave {
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  const pick = (value: unknown, max: number, fallback: number): number => {
    const n = Math.floor(toFinite(value, fallback));
    return n >= 0 && n < max ? n : fallback;
  };
  const rawFace = Math.floor(toFinite(record.face, APPEARANCE_DEFAULT.face));
  let face = pick(record.face, FACE_DETAILS.length, APPEARANCE_DEFAULT.face);
  let facialHair = pick(record.facialHair, FACIAL_HAIR.length, APPEARANCE_DEFAULT.facialHair);
  if (record.facialHair === undefined || record.facialHair === null) {
    if (rawFace === 3) {
      face = APPEARANCE_DEFAULT.face;
      facialHair = 4;
    } else if (rawFace === 4) {
      face = APPEARANCE_DEFAULT.face;
      facialHair = 1;
    } else if (rawFace === 5) {
      face = APPEARANCE_DEFAULT.face;
      facialHair = 2;
    } else if (rawFace === 6) {
      face = APPEARANCE_DEFAULT.face;
      facialHair = 3;
    }
  }
  return {
    skin: pick(record.skin, SKIN_TONES.length, APPEARANCE_DEFAULT.skin),
    hairStyle: pick(record.hairStyle, HAIR_STYLES.length, APPEARANCE_DEFAULT.hairStyle),
    hair: pick(record.hair, HAIR_COLORS.length, APPEARANCE_DEFAULT.hair),
    eye: pick(record.eye, EYE_COLORS.length, APPEARANCE_DEFAULT.eye),
    eyeStyle: pick(record.eyeStyle, EYE_STYLES.length, APPEARANCE_DEFAULT.eyeStyle),
    face,
    facialHair,
    build: pick(record.build, BUILDS.length, APPEARANCE_DEFAULT.build),
    name: sanitizeName(record.name),
    pronouns: pick(record.pronouns, PRONOUNS.length, APPEARANCE_DEFAULT.pronouns),
    shirt: pick(record.shirt, SHIRT_COLORS.length, APPEARANCE_DEFAULT.shirt),
    pattern: pick(record.pattern, SHIRT_PATTERNS.length, APPEARANCE_DEFAULT.pattern),
    outfit: pick(record.outfit, OUTFIT_STYLES.length, APPEARANCE_DEFAULT.outfit),
    pants: pick(record.pants, PANTS_COLORS.length, APPEARANCE_DEFAULT.pants),
    boots: pick(record.boots, BOOT_COLORS.length, APPEARANCE_DEFAULT.boots),
    hat: pickHat(record.hat),
    hatStyle: pickHatStyle(record.hatStyle, record.hat),
    accessory: pick(record.accessory, ACCESSORIES.length, APPEARANCE_DEFAULT.accessory)
  };
}

function sanitizeName(value: unknown): string {
  if (typeof value !== 'string') return APPEARANCE_DEFAULT.name;
  return value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

/** Hat index: -1 is no hat, otherwise a real hat colour. */
function pickHat(value: unknown): number {
  const n = Math.floor(toFinite(value, APPEARANCE_DEFAULT.hat));
  if (n === -1) return -1;
  return n >= 0 && n < HAT_COLORS.length ? n : APPEARANCE_DEFAULT.hat;
}

/** v12 added hat styles. Older saves only stored a hat colour, with -1 for none. */
function pickHatStyle(rawStyle: unknown, rawHat: unknown): number {
  const style = Math.floor(toFinite(rawStyle, NaN));
  if (style >= 0 && style < HAT_STYLES.length) return style;
  const legacyHat = Math.floor(toFinite(rawHat, APPEARANCE_DEFAULT.hat));
  return legacyHat === -1 || legacyHat < 0 || legacyHat >= HAT_COLORS.length
    ? 0
    : APPEARANCE_DEFAULT.hatStyle;
}

/** Upgrades older save shapes. Exported for tests. */
export function migrateSave(raw: unknown): SaveData {
  if (!isRecord(raw)) throw new Error('Save data is not an object.');
  const data: Record<string, unknown> = { ...raw };
  const version = toFinite(data.version, 1);

  if (version < 2) {
    // v1 stored inventory as a plain list of { itemId, qty } with no quality.
    if (Array.isArray(data.inventory)) {
      data.inventory = (data.inventory as unknown[]).map((entry) => {
        if (!isRecord(entry)) return null;
        return {
          itemId: String(entry.itemId ?? entry.id ?? ''),
          qty: Math.max(1, toFinite(entry.qty ?? entry.quantity, 1)),
          quality: 'normal'
        };
      });
    }
    if (!isRecord(data.upgrades)) data.upgrades = { hoe: 0, can: 0, boots: 0, backpack: 0 };
    if (!isRecord(data.xp)) data.xp = { farming: 0, animal: 0, crafting: 0, business: 0 };
    if (!Array.isArray(data.claimedQuests)) data.claimedQuests = [];
    if (!Array.isArray(data.achievements)) data.achievements = [];
    if (typeof data.tutorialDone !== 'boolean') data.tutorialDone = false;
    if (typeof data.tutorialStep !== 'number') data.tutorialStep = 0;
    data.version = 2;
  }

  if (version < 3) {
    if (!isRecord(data.seasonal)) data.seasonal = null;
    data.version = 3;
  }
  if (version < 4) {
    if (!isRecord(data.collection)) data.collection = { entries: [], claimedRewards: [] };
    data.version = 4;
  }
  if (version < 5) {
    if (!isRecord(data.automation)) data.automation = { purchased: [], disabled: [] };
    data.version = 5;
  }
  if (version < 6) {
    if (!isRecord(data.festival)) data.festival = null;
    if (!Array.isArray(data.ribbons)) data.ribbons = [];
    data.version = 6;
  }
  if (version < 7) {
    data.version = 7;
  }
  if (version < 8) {
    if (!isRecord(data.mineNodes)) data.mineNodes = {};
    data.version = 8;
  }
  if (version < 9) {
    if (!isRecord(data.npcs)) data.npcs = {};
    if (typeof data.spouseId !== 'string') data.spouseId = null;
    data.version = 9;
  }
  if (version < 10) {
    if (typeof data.energy !== 'number') data.energy = BASE_MAX_ENERGY;
    if (!isRecord(data.professions)) data.professions = {};
    if (!Array.isArray(data.forage)) data.forage = [];
    if (!Array.isArray(data.mail)) data.mail = [];
    if (!Array.isArray(data.bundles)) data.bundles = [];
    if (!Array.isArray(data.buffs)) data.buffs = [];
    data.version = 10;
  }
  if (version < 11) {
    if (!isRecord(data.mineRun)) data.mineRun = createMineRun();
    if (!isRecord(data.shipping)) data.shipping = { items: [] };
    if (!isRecord(data.family)) data.family = { children: [] };
    if (!isRecord(data.house)) data.house = emptyHouse();
    if (!isRecord(data.museum)) data.museum = { donated: [], claimed: [] };
    if (!isRecord(data.pet)) data.pet = { type: null, name: '', affection: 0, lastPetDay: 0 };
    if (typeof data.horseOwned !== 'boolean') data.horseOwned = false;
    if (!isRecord(data.festivalGame)) {
      data.festivalGame = { season: 'spring', year: 1, played: false, score: 0 };
    }
    data.version = 11;
  }
  if (version < 12) {
    // v12 expands the farmer look; sanitizeAppearance fills the new choices.
    data.version = 12;
  }
  if (version < 13) {
    // v13 adds face details and more hair/accessory choices.
    data.version = 13;
  }
  if (version < 14) {
    // v14 adds eye shapes, outfit styles and shirt patterns.
    data.version = 14;
  }
  if (version < 15) {
    // v15 splits facial hair out of the face-detail slot.
    data.version = 15;
  }
  if (version < 16) {
    // v16 adds body build, a player name and pronouns.
    data.version = 16;
  }

  if (version < 17) {
    // v17 adds wallpaper and flooring. Older saves keep the free styles.
    data.version = 17;
  }

  if (version < 18) {
    // v18 adds roaming world events. They roll on the next morning.
    if (!isRecord(data.worldEvents)) {
      data.worldEvents = {
        key: `${Math.max(1, Math.floor(toFinite(data.year, 1)))}-${
          typeof data.season === 'string' ? data.season : 'spring'
        }-${Math.max(1, Math.floor(toFinite(data.day, 1)))}`,
        claimed: [],
        baseline: data.stats
      };
    }
    data.version = 18;
  }

  if (version < 19) {
    // v19 adds standing orders: the town buys goods off the farmer.
    if (!isRecord(data.orders)) {
      data.orders = { dayKey: '', week: 0, done: [], delivered: 0, earned: 0 };
    }
    data.version = 19;
  }

  if (version < 20) {
    // v20 adds animal traits: personality, coat pattern and breeding quality.
    // Animals from older saves get them filled in by sanitizeAnimals.
    data.version = 20;
  }

  data.version = CURRENT_SAVE_VERSION;
  return sanitizeSave(data);
}

/** Repairs and validates a save object, filling defaults and clamping values. */
export function sanitizeSave(raw: Record<string, unknown>): SaveData {
  const now = Date.now();
  const d = raw as Partial<SaveData> & Record<string, unknown>;
  const inventory: (InventoryStack | null)[] = Array.isArray(d.inventory)
    ? d.inventory.map((entry) => {
        if (!isRecord(entry)) return null;
        const itemId = typeof entry.itemId === 'string' ? entry.itemId : '';
        if (!itemId) return null;
        const quality: Quality =
          entry.quality === 'silver' || entry.quality === 'gold' || entry.quality === 'iridium'
            ? entry.quality
            : 'normal';
        return {
          itemId,
          qty: Math.max(0, Math.floor(toFinite(entry.qty, 0))),
          locked: entry.locked === true ? true : undefined,
          quality
        };
      })
    : [];

  const weathers = ['sunny', 'cloudy', 'rain', 'storm', 'snow', 'wind', 'fog'] as const;
  const facings = ['down', 'up', 'left', 'right'] as const;
  const playerRecord: Record<string, unknown> = isRecord(d.player) ? d.player : {};
  const facingValue = playerRecord.facing;
  const seasonValue: SaveData['season'] = SEASONS.includes(d.season as never)
    ? (d.season as SaveData['season'])
    : 'spring';
  const yearValue = Math.max(1, Math.floor(toFinite(d.year, 1)));

  const save: SaveData = {
    version: CURRENT_SAVE_VERSION,
    createdAt: toFinite(d.createdAt, now),
    savedAt: toFinite(d.savedAt, now),
    player: {
      x: toFinite(playerRecord.x, 6 * 32),
      y: toFinite(playerRecord.y, 7 * 32),
      facing: facings.includes(facingValue as never)
        ? (facingValue as SaveData['player']['facing'])
        : 'down'
    },
    coins: Math.max(0, Math.floor(toFinite(d.coins, 250))),
    day: Math.min(28, Math.max(1, Math.floor(toFinite(d.day, 1)))),
    season: seasonValue,
    year: yearValue,
    minute: Math.min(1439, Math.max(0, Math.floor(toFinite(d.minute, 360)))),
    weather: weathers.includes(d.weather as never)
      ? (d.weather as SaveData['weather'])
      : 'sunny',
    tiles: isRecord(d.tiles) ? (d.tiles as SaveData['tiles']) : {},
    buildings: Array.isArray(d.buildings)
      ? d.buildings.filter((b): b is SaveData['buildings'][number] => isRecord(b) && typeof b.id === 'string')
      : [],
    animals: Array.isArray(d.animals) ? sanitizeAnimals(d.animals) : [],
    inventory,
    unlockedPlots: Math.max(1, Math.floor(toFinite(d.unlockedPlots, 1))),
    farmhouseLevel: Math.max(1, Math.floor(toFinite(d.farmhouseLevel, 1))),
    xp: {
      farming: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.farming : 0, 0)),
      animal: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.animal : 0, 0)),
      crafting: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.crafting : 0, 0)),
      business: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.business : 0, 0)),
      fishing: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.fishing : 0, 0)),
      mining: Math.max(0, toFinite(isRecord(d.xp) ? d.xp.mining : 0, 0))
    },
    upgrades: {
      hoe: Math.max(0, Math.floor(toFinite(isRecord(d.upgrades) ? d.upgrades.hoe : 0, 0))),
      can: Math.max(0, Math.floor(toFinite(isRecord(d.upgrades) ? d.upgrades.can : 0, 0))),
      boots: Math.max(0, Math.floor(toFinite(isRecord(d.upgrades) ? d.upgrades.boots : 0, 0))),
      backpack: Math.max(0, Math.floor(toFinite(isRecord(d.upgrades) ? d.upgrades.backpack : 0, 0)))
    },
    stats: sanitizeStats(d.stats),
    wealthHistory: sanitizeWealthHistory(d.wealthHistory),
    claimedQuests: Array.isArray(d.claimedQuests)
      ? d.claimedQuests.filter((q): q is string => typeof q === 'string')
      : [],
    achievements: Array.isArray(d.achievements)
      ? d.achievements.filter((q): q is string => typeof q === 'string')
      : [],
    daily: isRecord(d.daily) && Array.isArray(d.daily.list)
      ? (d.daily as unknown as SaveData['daily'])
      : null,
    seasonal: sanitizeSeasonal(d.seasonal),
    collection: sanitizeCollection(d.collection),
    automation: sanitizeAutomation(d.automation),
    festival: sanitizeFestival(d.festival),
    ribbons: Array.isArray(d.ribbons)
      ? d.ribbons.filter((id): id is string => typeof id === 'string' && RIBBON_IDS.has(id))
      : [],
    mineNodes: sanitizeMineNodes(d.mineNodes),
    npcs: sanitizeNpcs(d.npcs),
    spouseId:
      typeof d.spouseId === 'string' && NPCS[d.spouseId]?.romanceable ? d.spouseId : null,
    tutorialStep: Math.max(0, Math.floor(toFinite(d.tutorialStep, 0))),
    tutorialDone: toBool(d.tutorialDone, false),
    selectedItemId: typeof d.selectedItemId === 'string' ? d.selectedItemId : 'hoe',
    toolsOwned: Array.isArray(d.toolsOwned)
      ? d.toolsOwned.filter((id): id is string => typeof id === 'string' && TOOL_IDS.has(id))
      : [],
    energy: Math.max(0, toFinite(d.energy, BASE_MAX_ENERGY)),
    professions: sanitizeProfessions(d.professions),
    forage: sanitizeForage(d.forage),
    mail: sanitizeMail(d.mail),
    bundles: sanitizeBundles(d.bundles),
    buffs: sanitizeBuffs(d.buffs),
    mineRun: sanitizeMineRun(d.mineRun),
    shipping: sanitizeShipping(d.shipping),
    lostItems: sanitizeLostItems(d.lostItems),
    summitClaimed: sanitizeSummit(d.summitClaimed),
    evaluation: sanitizeEvaluation(d.evaluation),
    family: sanitizeFamily(d.family),
    house: sanitizeHouse(d.house),
    museum: sanitizeMuseum(d.museum),
    pet: sanitizePet(d.pet),
    horseOwned: toBool(d.horseOwned, false),
    festivalGame: sanitizeFestivalGame(d.festivalGame),
    appearance: sanitizeAppearance(d.appearance),
    dailyLuck: Math.max(-0.05, Math.min(0.05, toFinite(d.dailyLuck, 0))),
    dailyForecast: typeof d.dailyForecast === 'string' ? d.dailyForecast : '',
    daysAway: Math.max(0, Math.floor(toFinite(d.daysAway, 0))),
    engagement: sanitizeEngagement(d.engagement),
    seasonTrack: sanitizeSeasonTrack(d.seasonTrack, seasonValue, yearValue),
    legacy: sanitizeLegacy(d.legacy),
    neighbourVisits: sanitizeNeighbourVisits(d.neighbourVisits),
    neighbourGardens: sanitizeNeighbourGardens(d.neighbourGardens),
    worldEvents: sanitizeWorldEvents(d.worldEvents),
    orders: sanitizeOrders(d.orders),
    places: sanitizePlaces(d.places)
  };

  return save;
}

export function serializeSave(data: SaveData): string {
  return JSON.stringify(data);
}

export function deserializeSave(text: string): SaveData {
  const parsed: unknown = JSON.parse(text);
  return migrateSave(parsed);
}

export function exportSaveText(data: SaveData): string {
  return JSON.stringify(data, null, 2);
}

export function importSaveText(text: string): SaveData {
  if (text.trim().length === 0) throw new Error('The save file is empty.');
  if (text.length > MAX_SAVE_FILE_BYTES) {
    throw new Error('The save file is too large.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (!isRecord(parsed)) throw new Error('The save file is not valid.');
  const version = toFinite(parsed.version, 0);
  if (version > CURRENT_SAVE_VERSION) {
    throw new Error('This save was created by a newer version of the game.');
  }
  const looksLikeSave =
    version > 0 || ('player' in parsed && ('inventory' in parsed || 'coins' in parsed));
  if (!looksLikeSave) throw new Error('This file does not look like a Pixel Farm save.');
  return migrateSave(parsed);
}

export class SaveManager {
  static available(): boolean {
    return hasIndexedDB();
  }

  static async save(slot: number, data: SaveData): Promise<void> {
    const db = await openDb();
    const record: StoredRecord = { slot, data: { ...data, savedAt: Date.now() } };
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(record);
    await txDone(tx);
    db.close();
    localStorage.setItem(LAST_SLOT_KEY, String(slot));
  }

  static async load(slot: number): Promise<SaveData | null> {
    const db = await openDb();
    const tx = db.transaction(DB_STORE, 'readonly');
    const request = tx.objectStore(DB_STORE).get(slot);
    const result = await new Promise<StoredRecord | undefined>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result as StoredRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    await txDone(tx);
    db.close();
    if (!result || !result.data) return null;
    const loaded = migrateSave(result.data);
    // Count the days the farm sat unplayed, for the welcome-back gift.
    const storedAt = Number(result.data.savedAt ?? loaded.savedAt);
    const dayMs = 24 * 60 * 60 * 1000;
    const away = Number.isFinite(storedAt) ? Math.floor((Date.now() - storedAt) / dayMs) : 0;
    loaded.daysAway = Math.max(loaded.daysAway ?? 0, away > 0 ? away : 0);
    return loaded;
  }

  static async listSlots(): Promise<SaveSlotInfo[]> {
    const slots: SaveSlotInfo[] = [];
    if (!hasIndexedDB()) {
      for (let i = 1; i <= SLOT_COUNT; i++) slots.push({ slot: i, exists: false });
      return slots;
    }
    let records: StoredRecord[] = [];
    try {
      const db = await openDb();
      const tx = db.transaction(DB_STORE, 'readonly');
      const request = tx.objectStore(DB_STORE).getAll();
      records = await new Promise<StoredRecord[]>((resolve, reject) => {
        request.onsuccess = () => resolve((request.result as StoredRecord[]) ?? []);
        request.onerror = () => reject(request.error);
      });
      await txDone(tx);
      db.close();
    } catch {
      records = [];
    }
    for (let i = 1; i <= SLOT_COUNT; i++) {
      const rec = records.find((r) => r.slot === i);
      if (!rec) {
        slots.push({ slot: i, exists: false });
      } else {
        let data = rec.data;
        try {
          data = migrateSave(rec.data);
        } catch {
          /* keep raw */
        }
        slots.push({
          slot: i,
          exists: true,
          savedAt: data.savedAt,
          day: data.day,
          season: data.season,
          year: data.year,
          coins: data.coins,
          level: levelFromXp(
            Object.values(data.xp ?? {}).reduce((a, b) => a + (b ?? 0), 0) as number
          )
        });
      }
    }
    return slots;
  }

  static async remove(slot: number): Promise<void> {
    const db = await openDb();
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(slot);
    await txDone(tx);
    db.close();
  }

  static lastSlot(): number | null {
    const raw = localStorage.getItem(LAST_SLOT_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n >= 1 && n <= SLOT_COUNT ? n : null;
  }

  // ------------------------------------------------------------- backups

  /** Backup slots live beside the saves, numbered past the playable slots. */
  static readonly BACKUP_BASE = 100;
  static readonly BACKUP_COUNT = 3;

  static async saveBackup(index: number, data: SaveData): Promise<void> {
    const db = await openDb();
    const record: StoredRecord = {
      slot: SaveManager.BACKUP_BASE + index,
      data: { ...data, savedAt: Date.now() }
    };
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(record);
    await txDone(tx);
    db.close();
  }

  static async loadBackup(index: number): Promise<SaveData | null> {
    const db = await openDb();
    const tx = db.transaction(DB_STORE, 'readonly');
    const request = tx.objectStore(DB_STORE).get(SaveManager.BACKUP_BASE + index);
    const result = await new Promise<StoredRecord | undefined>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result as StoredRecord | undefined);
      request.onerror = () => reject(request.error);
    });
    await txDone(tx);
    db.close();
    if (!result || !result.data) return null;
    return migrateSave(result.data);
  }

  static async listBackups(): Promise<
    Array<{
      index: number;
      exists: boolean;
      savedAt?: number;
      day?: number;
      season?: Season;
      year?: number;
      coins?: number;
      name?: string;
    }>
  > {
    const out: Array<{
      index: number;
      exists: boolean;
      savedAt?: number;
      day?: number;
      season?: Season;
      year?: number;
      coins?: number;
      name?: string;
    }> = [];
    let records: StoredRecord[] = [];
    if (hasIndexedDB()) {
      try {
        const db = await openDb();
        const tx = db.transaction(DB_STORE, 'readonly');
        const request = tx.objectStore(DB_STORE).getAll();
        records = await new Promise<StoredRecord[]>((resolve, reject) => {
          request.onsuccess = () => resolve((request.result as StoredRecord[]) ?? []);
          request.onerror = () => reject(request.error);
        });
        await txDone(tx);
        db.close();
      } catch {
        records = [];
      }
    }
    for (let i = 1; i <= SaveManager.BACKUP_COUNT; i++) {
      const rec = records.find((entry) => entry.slot === SaveManager.BACKUP_BASE + i);
      if (!rec) {
        out.push({ index: i, exists: false });
        continue;
      }
      const data = rec.data;
      out.push({
        index: i,
        exists: true,
        savedAt: Number(data.savedAt ?? 0),
        day: data.day,
        season: data.season,
        year: data.year,
        coins: data.coins,
        name: data.appearance?.name ?? ''
      });
    }
    return out;
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      music: typeof parsed.music === 'boolean' ? parsed.music : DEFAULT_SETTINGS.music,
      sfx: typeof parsed.sfx === 'boolean' ? parsed.sfx : DEFAULT_SETTINGS.sfx,
      volume:
        typeof parsed.volume === 'number' && parsed.volume >= 0 && parsed.volume <= 1
          ? parsed.volume
          : DEFAULT_SETTINGS.volume,
      reduceFlashing: parsed.reduceFlashing === true
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable */
  }
}
