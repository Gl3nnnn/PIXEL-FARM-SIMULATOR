import type {
  ActionResult,
  SaveData,
  Season,
  SeasonTrackRungDef,
  SeasonTrackSave,
  Stats
} from '../types';

/*
 * The season reward track.
 *
 * A long ladder of prizes that fills up from ordinary farm work: every
 * harvest, catch, sale and day played adds season points, and the next prize
 * is always a little closer. One ladder per season, so it resets with the
 * festival calendar rather than with the week.
 */

/**
 * How many season points each piece of farm work is worth. Coins are left out
 * on purpose so the ladder is not bought outright with one big sale.
 */
export const SEASON_TRACK_WEIGHTS: Array<[keyof Stats, number]> = [
  ['harvests', 3],
  ['planted', 2],
  ['waters', 1],
  ['tills', 1],
  ['cropsSold', 2],
  ['productsCollected', 2],
  ['fishCaught', 4],
  ['rocksMined', 2],
  ['foragePicked', 3],
  ['itemsShipped', 3],
  ['crafts', 4],
  ['monstersDefeated', 5],
  ['artifactsFound', 8],
  ['goldHarvests', 4],
  ['luckyHarvests', 6],
  ['buildingsBuilt', 10],
  ['daysPlayed', 5]
];

/** The ladder itself: twenty prizes from a small purse to the season trophy. */
export const SEASON_TRACK: SeasonTrackRungDef[] = [
  { id: 'st_1', points: 60, coins: 80, xp: 10, title: 'A small purse' },
  { id: 'st_2', points: 130, coins: 110, xp: 12, title: 'Seed money' },
  { id: 'st_3', points: 210, coins: 150, xp: 14, title: 'A bag of feed' },
  { id: 'st_4', points: 300, coins: 190, xp: 16, title: 'Market tips' },
  { id: 'st_5', points: 400, coins: 240, xp: 18, title: 'A cut gem', itemId: 'gem', itemQty: 1 },
  { id: 'st_6', points: 510, coins: 290, xp: 20, title: 'Fair takings' },
  { id: 'st_7', points: 630, coins: 350, xp: 24, title: 'A tidy barn' },
  { id: 'st_8', points: 760, coins: 420, xp: 28, title: 'Greenhouse money' },
  { id: 'st_9', points: 900, coins: 500, xp: 32, title: 'A good harvest' },
  { id: 'st_10', points: 1050, coins: 580, xp: 36, title: 'Gold in the seams', itemId: 'gold_ore', itemQty: 2 },
  { id: 'st_11', points: 1210, coins: 670, xp: 40, title: 'A festival purse' },
  { id: 'st_12', points: 1380, coins: 760, xp: 44, title: 'A prized plot' },
  { id: 'st_13', points: 1560, coins: 860, xp: 48, title: 'A bigger cellar' },
  { id: 'st_14', points: 1750, coins: 960, xp: 52, title: 'An honest wage' },
  { id: 'st_15', points: 1950, coins: 1080, xp: 56, title: 'An old scroll', itemId: 'artifact_scroll', itemQty: 1 },
  { id: 'st_16', points: 2160, coins: 1200, xp: 62, title: 'The town notices' },
  { id: 'st_17', points: 2380, coins: 1340, xp: 68, title: 'A fine season' },
  { id: 'st_18', points: 2610, coins: 1480, xp: 74, title: 'The judges nod' },
  { id: 'st_19', points: 2850, coins: 1640, xp: 82, title: 'A rare heirloom' },
  {
    id: 'st_20',
    points: 3100,
    coins: 1850,
    xp: 95,
    title: "The season's crown",
    itemId: 'artifact_doll',
    itemQty: 1
  }
];

export function readSeasonTrackRung(id: string): SeasonTrackRungDef | undefined {
  return SEASON_TRACK.find((rung) => rung.id === id);
}

export function defaultSeasonTrack(season: Season, year: number): SeasonTrackSave {
  return { season, year, claimed: [] };
}

/** The ladder for this season, starting a fresh one when the season turns. */
export function seasonTrackFor(save: SaveData): SeasonTrackSave {
  const current = save.seasonTrack;
  if (!current || current.season !== save.season || current.year !== save.year) {
    save.seasonTrack = defaultSeasonTrack(save.season, save.year);
  }
  const track = save.seasonTrack;
  if (!Array.isArray(track.claimed)) track.claimed = [];
  return track;
}

/** Season points earned so far. Only this season's work counts. */
export function seasonTrackPoints(save: SaveData): number {
  const start = save.seasonal?.startStats ?? null;
  const now = save.stats;
  let total = 0;
  for (const [key, weight] of SEASON_TRACK_WEIGHTS) {
    const gained = Math.max(0, (now?.[key] ?? 0) - (start ? start[key] ?? 0 : 0));
    total += gained * weight;
  }
  return Math.floor(total);
}

/**
 * The nearest prize that is still out of reach, used by the small progress bar
 * that always shows what the farm is working towards.
 */
export function nextSeasonRung(save: SaveData): { rung: SeasonTrackRungDef; points: number } | null {
  const points = seasonTrackPoints(save);
  for (const rung of SEASON_TRACK) {
    if (points < rung.points) return { rung, points };
  }
  return null;
}

/** Hands over one prize. Kept here so the rule lives with the ladder. */
export function claimSeasonRung(save: SaveData, rungId: string): ActionResult {
  const rung = readSeasonTrackRung(rungId);
  if (!rung) return { ok: false, message: 'Unknown season prize.' };
  const track = seasonTrackFor(save);
  if (track.claimed.includes(rung.id)) return { ok: false, message: 'That prize is already claimed.' };
  if (seasonTrackPoints(save) < rung.points) {
    return { ok: false, message: `${rung.points} season points are needed for that prize.` };
  }
  return { ok: true };
}
