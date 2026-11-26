import type { PlaceSave } from '../types';

/**
 * The places beyond the farm. Each one unlocks as the farm proves itself, and
 * each holds its own finds. A trip costs energy once, then pays out a handful
 * of goods - no menus to click through, the reward is instant.
 */

export interface PlaceFind {
  itemId: string;
  name: string;
  min: number;
  max: number;
  weight: number;
}

export interface PlaceDef {
  id: string;
  name: string;
  blurb: string;
  /** What the farmer must have done before this place opens. */
  unlockLabel: string;
  unlockStat: keyof PlaceProgress;
  unlockAt: number;
  energy: number;
  /** Trips allowed per day. */
  trips: number;
  /** Coins paid on top of the goods. */
  coins: [number, number];
  finds: PlaceFind[];
  color: string;
  color2: string;
}

/** The slice of the save that gates the places. */
export interface PlaceProgress {
  daysPlayed: number;
  harvests: number;
  rocksMined: number;
  fishCaught: number;
  artifactsFound: number;
  monstersDefeated: number;
}

export const PLACES: PlaceDef[] = [
  {
    id: 'forest',
    name: 'Dense Forest',
    blurb: 'Old trees, deep shade, and mushrooms worth a walk.',
    unlockLabel: 'Open from the start',
    unlockStat: 'daysPlayed',
    unlockAt: 0,
    energy: 6,
    trips: 2,
    coins: [8, 24],
    color: '#2f5a34',
    color2: '#7aa05a',
    finds: [
      { itemId: 'mushroom', name: 'Mushroom', min: 1, max: 2, weight: 5 },
      { itemId: 'bait', name: 'Bait', min: 1, max: 2, weight: 3 },
      { itemId: 'stone', name: 'Stone', min: 1, max: 3, weight: 3 },
      { itemId: 'grapes', name: 'Wild Grapes', min: 1, max: 1, weight: 2 }
    ]
  },
  {
    id: 'coast',
    name: 'Fishing Coast',
    blurb: 'Salt wind, wet sand, and tackle the tide leaves behind.',
    unlockLabel: 'Harvest 10 crops',
    unlockStat: 'harvests',
    unlockAt: 10,
    energy: 7,
    trips: 2,
    coins: [14, 32],
    color: '#27607a',
    color2: '#8ec0d0',
    finds: [
      { itemId: 'bait', name: 'Bait', min: 2, max: 3, weight: 5 },
      { itemId: 'copper_ore', name: 'Copper Ore', min: 1, max: 2, weight: 2 },
      { itemId: 'artifact_coin', name: 'Old Coin', min: 1, max: 1, weight: 2 },
      { itemId: 'stone', name: 'Smooth Stone', min: 1, max: 2, weight: 3 }
    ]
  },
  {
    id: 'mountain',
    name: 'Mountain Region',
    blurb: 'Cold air, hard rock, and veins nobody has worked yet.',
    unlockLabel: 'Mine 15 rocks',
    unlockStat: 'rocksMined',
    unlockAt: 15,
    energy: 8,
    trips: 2,
    coins: [20, 44],
    color: '#4a4a5a',
    color2: '#a8a8b8',
    finds: [
      { itemId: 'iron_ore', name: 'Iron Ore', min: 1, max: 2, weight: 4 },
      { itemId: 'copper_ore', name: 'Copper Ore', min: 1, max: 3, weight: 3 },
      { itemId: 'stone', name: 'Stone', min: 2, max: 4, weight: 3 },
      { itemId: 'artifact_bone', name: 'Fossil Bone', min: 1, max: 1, weight: 1 }
    ]
  },
  {
    id: 'desert',
    name: 'Desert Flats',
    blurb: 'Heat, dust, and shards of things that used to be towns.',
    unlockLabel: 'Catch 5 fish',
    unlockStat: 'fishCaught',
    unlockAt: 5,
    energy: 9,
    trips: 2,
    coins: [26, 52],
    color: '#8a6a3a',
    color2: '#e0c088',
    finds: [
      { itemId: 'gold_ore', name: 'Gold Ore', min: 1, max: 2, weight: 3 },
      { itemId: 'artifact_pottery', name: 'Ancient Pottery', min: 1, max: 1, weight: 3 },
      { itemId: 'stone', name: 'Sandstone', min: 2, max: 4, weight: 3 },
      { itemId: 'artifact_scroll', name: 'Sealed Scroll', min: 1, max: 1, weight: 1 }
    ]
  },
  {
    id: 'ruins',
    name: 'Ancient Ruins',
    blurb: 'Broken walls, buried rooms, and a curator who will pay.',
    unlockLabel: 'Find 2 artifacts',
    unlockStat: 'artifactsFound',
    unlockAt: 2,
    energy: 10,
    trips: 1,
    coins: [30, 60],
    color: '#5a4a6a',
    color2: '#b8a0c8',
    finds: [
      { itemId: 'artifact_pottery', name: 'Ancient Pottery', min: 1, max: 2, weight: 4 },
      { itemId: 'artifact_doll', name: 'Porcelain Doll', min: 1, max: 1, weight: 3 },
      { itemId: 'artifact_scroll', name: 'Sealed Scroll', min: 1, max: 1, weight: 2 },
      { itemId: 'artifact_seed', name: 'Ancient Seed', min: 1, max: 1, weight: 1 }
    ]
  },
  {
    id: 'caves',
    name: 'Hidden Caves',
    blurb: 'No light, no map, and something moving further in.',
    unlockLabel: 'Defeat 10 monsters',
    unlockStat: 'monstersDefeated',
    unlockAt: 10,
    energy: 12,
    trips: 1,
    coins: [40, 80],
    color: '#2a2a38',
    color2: '#7a6aa0',
    finds: [
      { itemId: 'gold_ore', name: 'Gold Ore', min: 1, max: 3, weight: 3 },
      { itemId: 'iron_ore', name: 'Iron Ore', min: 2, max: 3, weight: 3 },
      { itemId: 'artifact_bone', name: 'Fossil Bone', min: 1, max: 1, weight: 2 },
      { itemId: 'artifact_seed', name: 'Ancient Seed', min: 1, max: 1, weight: 1 }
    ]
  }
];

export function placeById(id: string): PlaceDef | undefined {
  return PLACES.find((place) => place.id === id);
}

export function defaultPlaces(dayKey = ''): PlaceSave {
  return { dayKey, trips: {} };
}

/** How far along the unlock is, as a whole number. */
export function placeProgress(place: PlaceDef, progress: PlaceProgress): number {
  const have = Math.max(0, progress[place.unlockStat] ?? 0);
  return Math.min(have, place.unlockAt);
}

export function placeUnlocked(place: PlaceDef, progress: PlaceProgress): boolean {
  return placeProgress(place, progress) >= place.unlockAt;
}

/** Trips already used on a place today. */
export function tripsUsed(save: PlaceSave | undefined, placeId: string): number {
  return Math.max(0, Math.floor((save?.trips ?? {})[placeId] ?? 0));
}

function pickFind(place: PlaceDef, roll: () => number): PlaceFind {
  const total = place.finds.reduce((sum, find) => sum + find.weight, 0);
  let cursor = roll() * total;
  for (const find of place.finds) {
    cursor -= find.weight;
    if (cursor <= 0) return find;
  }
  return place.finds[place.finds.length - 1];
}

/**
 * What one trip turns up. Two or three goods, at least one of the place's
 * headline finds, plus a little loose coin.
 */
export function explorePlace(
  place: PlaceDef,
  roll: () => number = Math.random
): { coins: number; loot: Array<{ itemId: string; name: string; qty: number }> } {
  const loot: Array<{ itemId: string; name: string; qty: number }> = [];
  const picks = 2 + (roll() < 0.4 ? 1 : 0);
  for (let i = 0; i < picks; i++) {
    const find = pickFind(place, roll);
    const qty = find.min + Math.floor(roll() * (find.max - find.min + 1));
    const existing = loot.find((entry) => entry.itemId === find.itemId);
    if (existing) existing.qty += qty;
    else loot.push({ itemId: find.itemId, name: find.name, qty });
  }
  const span = Math.max(0, place.coins[1] - place.coins[0]);
  const coins = place.coins[0] + Math.floor(roll() * (span + 1));
  return { coins, loot };
}
