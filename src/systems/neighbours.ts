import type {
  NeighbourFarmDef,
  NeighbourGardenSave,
  NeighbourGardenState,
  NeighbourVisitSave,
  SaveData
} from '../types';

/*
 * Neighbour farms.
 *
 * Three farms sit along the same valley road. Their layouts are drawn from a
 * fixed seed, so a neighbour's farm looks the same each time you drop by, and
 * a hello once a day brings back a small gift. Think of a postcard from next
 * door that you can walk into.
 */

export const NEIGHBOUR_FARMS: NeighbourFarmDef[] = [
  {
    id: 'n_hazel',
    farmer: 'Hazel',
    farmName: 'Clover Hollow',
    specialty: 'Berries and beehives',
    seed: 4821,
    tints: ['#6f9b3a', '#c84a5a', '#8a5a2a', '#3f7d8a']
  },
  {
    id: 'n_bram',
    farmer: 'Bram',
    farmName: 'Stonebridge Acres',
    specialty: 'Roots and cattle',
    seed: 9137,
    tints: ['#6f9b3a', '#d8a84a', '#7a5a3a', '#94a2b8']
  },
  {
    id: 'n_opal',
    farmer: 'Opal',
    farmName: 'Willow Bend',
    specialty: 'Flowers and pond fish',
    seed: 2764,
    tints: ['#7fae4f', '#e8a0c0', '#5a7a3a', '#4f8ca8']
  }
];

export type NeighbourCell = 'grass' | 'soil' | 'crop' | 'water' | 'building' | 'path';

export interface NeighbourFarmView {
  def: NeighbourFarmDef;
  /** 12 columns of cells for the mini-map. */
  cells: NeighbourCell[][];
  /** What is growing right now, in plain words. */
  growing: string[];
  /** A line of news from the farm. */
  news: string;
  /** Real day of the last hello, 0 when never. */
  lastVisitDay: number;
  /** True when a hello is still available today. */
  canGreet: boolean;
}

const CROPS = ['Wheat', 'Carrots', 'Pumpkins', 'Strawberries', 'Corn', 'Kale', 'Turnips'];

/** Small deterministic random maker, so the layout never changes. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WIDTH = 12;
const HEIGHT = 9;

/** Builds the mini-map for one neighbour from its seed. */
export function neighbourLayout(def: NeighbourFarmDef): NeighbourCell[][] {
  const rand = seeded(def.seed);
  const cells: NeighbourCell[][] = [];
  for (let y = 0; y < HEIGHT; y++) {
    const row: NeighbourCell[] = [];
    for (let x = 0; x < WIDTH; x++) row.push('grass');
    cells.push(row);
  }

  // A path running down the middle, with two side spurs.
  for (let y = 0; y < HEIGHT; y++) cells[y][5] = 'path';
  const spur = 2 + Math.floor(rand() * 4);
  for (let x = 3; x < 5; x++) cells[spur][x] = 'path';

  // A pond in one corner.
  const pondX = rand() < 0.5 ? 1 : WIDTH - 4;
  const pondY = HEIGHT - 3;
  for (let y = pondY; y < pondY + 2; y++) {
    for (let x = pondX; x < pondX + 3; x++) cells[y][x] = 'water';
  }

  // The farmhouse and a barn either side of the path.
  cells[1][2] = 'building';
  cells[1][3] = 'building';
  cells[1][8] = 'building';
  cells[1][9] = 'building';

  // Tilled fields filled with crops, kept clear of the path and pond.
  for (let y = 3; y < HEIGHT - 3; y++) {
    for (let x = 1; x < WIDTH - 1; x++) {
      if (cells[y][x] !== 'grass') continue;
      if (rand() < 0.62) cells[y][x] = rand() < 0.72 ? 'crop' : 'soil';
    }
  }
  return cells;
}

/** What is growing on that farm today. */
export function neighbourGrowing(def: NeighbourFarmDef): string[] {
  const rand = seeded(def.seed + 11);
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    const pick = CROPS[Math.floor(rand() * CROPS.length)];
    if (!out.includes(pick)) out.push(pick);
  }
  return out;
}

const NEWS = [
  'Their scarecrow needs a new coat before the wind picks up.',
  'A delivery cart came by at dawn and left with three crates.',
  'The bees are out early this week, and so is everyone else.',
  'They are building a little greenhouse behind the barn.',
  'Someone spotted the neighbour\u2019s dog asleep in the pumpkin patch again.',
  'The pond is unusually clear, and the fish know it.'
];

export function neighbourNews(def: NeighbourFarmDef, day: number): string {
  const index = Math.abs((def.seed + day * 37) % NEWS.length);
  return NEWS[index];
}

/** How far along a hello to this farm is. */
export function neighbourVisit(save: SaveData, id: string): NeighbourVisitSave | undefined {
  return save.neighbourVisits?.find((entry) => entry.id === id);
}

/** True when no hello has been said today. */
export function canGreetToday(save: SaveData, id: string, day: number): boolean {
  const visit = neighbourVisit(save, id);
  return !visit || visit.lastVisitDay < day;
}

/** Picks the farm view for every neighbour. */
export function neighbourFarms(save: SaveData, day: number): NeighbourFarmView[] {
  return NEIGHBOUR_FARMS.map((def) => {
    const visit = neighbourVisit(save, def.id);
    return {
      def,
      cells: neighbourLayout(def),
      growing: neighbourGrowing(def),
      news: neighbourNews(def, day),
      lastVisitDay: visit?.lastVisitDay ?? 0,
      canGreet: canGreetToday(save, def.id, day)
    };
  });
}

/** The small gift a hello brings back: coins and a heart for the valley. */
export function greetingGift(): { coins: number; xp: number } {
  return { coins: 45, xp: 8 };
}

/*
 * The garden you can walk into.
 *
 * Each farm has six beds and a pond. Every in-game day the beds get a fresh
 * crop: some are ripe and ready to pick, the rest need watering first, and a
 * little of what you pick or catch goes home with you. The beds are stored by
 * index in the save, so the farm you left is the farm you come back to.
 */

const BEDS = 6;
const CROP_IDS = ['wheat', 'carrot', 'pumpkin', 'strawberry', 'corn', 'kale', 'turnip'];

/** Which crops the seeds of this farm can grow, filtered to ones the game knows. */
function bedCrops(known: string[]): string[] {
  const valid = CROP_IDS.filter((id) => known.includes(id));
  return valid.length > 0 ? valid : known.slice(0, 4);
}

/** Where the six beds sit on the map, in tile coordinates. */
export const GARDEN_BEDS: Array<{ x: number; y: number }> = [
  { x: 4, y: 7 },
  { x: 6, y: 7 },
  { x: 8, y: 7 },
  { x: 4, y: 10 },
  { x: 6, y: 10 },
  { x: 8, y: 10 }
];

/** Builds today's garden for a neighbour. Same seed and day, same garden. */
export function neighbourGarden(
  def: NeighbourFarmDef,
  day: number,
  saved: NeighbourGardenSave | undefined,
  knownCrops: string[]
): NeighbourGardenState {
  const crops = bedCrops(knownCrops);
  const rand = seeded(def.seed + day * 733);

  const beds = GARDEN_BEDS.map((spot, index) => {
    const planted = rand() < 0.82;
    const cropId = crops[Math.floor(rand() * crops.length)];
    const ripe = planted && rand() < 0.45;
    return {
      index,
      x: spot.x,
      y: spot.y,
      cropId,
      planted,
      ripe,
      watered: false,
      picked: false
    };
  });

  if (saved && saved.day === day) {
    for (const bed of beds) {
      const entry = saved.beds.find((item) => item.index === bed.index);
      if (!entry) continue;
      bed.watered = entry.watered === true;
      bed.picked = entry.picked === true;
      if (bed.picked) bed.ripe = false;
    }
  }

  const caught = saved && saved.day === day ? saved.fishCaught : 0;
  return {
    day,
    beds,
    fishLeft: Math.max(0, 2 - caught),
    fishCaught: caught,
    visited: Boolean(saved)
  };
}

/** The save record for a garden, in the shape the save file keeps. */
export function gardenSave(
  state: NeighbourGardenState,
  previous: NeighbourGardenSave | undefined
): NeighbourGardenSave {
  return {
    day: state.day,
    fishCaught: state.fishCaught,
    beds: state.beds.map((bed) => ({
      index: bed.index,
      watered: bed.watered,
      picked: bed.picked
    }))
  };
}
