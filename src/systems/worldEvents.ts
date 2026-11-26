import { ITEMS } from '../data/definitions';
import type {
  ActionResult,
  SaveData,
  Season,
  WorldEventDef,
  WorldEventSave,
  WorldEventTaskDef
} from '../types';

/*
 * Roaming world events.
 *
 * The festival calendar already covers the four seasonal judging days, so this
 * layer is about everything that shows up unannounced: a meteor shower, a
 * travelling merchant, a fishing derby, a village farming contest, an animal
 * show, a treasure tide, a rare aurora and an odd-job posted at the board.
 *
 * One event rolls per day and it is picked from the calendar itself, so every
 * player sees the same event on the same day and a reload never rerolls it.
 * Tasks count what the farmer does *today*: progress is the difference between
 * the day's starting stats and the stats now.
 */

/** Days that carry no event at all, so events feel occasional rather than daily. */
const QUIET_DAYS = new Set([11, 26]);

function dayKey(save: { season: Season; year: number; day: number }): string {
  return `${save.year}-${save.season}-${save.day}`;
}

function dayNumber(season: Season, year: number, day: number): number {
  const seasons: Season[] = ['spring', 'summer', 'fall', 'winter'];
  const index = Math.max(0, seasons.indexOf(season));
  return (Math.max(1, year) - 1) * 112 + index * 28 + Math.max(1, day);
}

/** The events that can roll, in roll order. */
export const WORLD_EVENTS: WorldEventDef[] = [
  {
    id: 'meteor_shower',
    name: 'Meteor Shower',
    kind: 'shower',
    desc: 'Streaks of light fall over the valley. Broken star-metal sits in the grass until noon.',
    tasks: [
      {
        id: 'meteor_gather',
        label: 'Pick up 4 fallen shards',
        hint: 'Mine 4 rocks or pick 4 forage spots today.',
        stats: ['rocksMined', 'foragePicked'],
        target: 4,
        coins: 180,
        xp: 22,
        itemId: 'gem',
        itemQty: 1
      }
    ]
  },
  {
    id: 'treasure_tide',
    name: 'Treasure Tide',
    kind: 'treasure',
    desc: 'The river drops and leaves old things in the mud along the banks.',
    tasks: [
      {
        id: 'treasure_dig',
        label: 'Dig up 3 finds',
        hint: 'Pick forage or mine a rock 3 times today.',
        stats: ['foragePicked', 'rocksMined'],
        target: 3,
        coins: 140,
        xp: 18,
        itemId: 'artifact_scroll',
        itemQty: 1
      }
    ]
  },
  {
    id: 'fishing_derby',
    name: 'Fishing Derby',
    kind: 'contest',
    desc: 'The dock crowd is counting catches. Land three fish before the boats go in.',
    tasks: [
      {
        id: 'derby_catch',
        label: 'Catch 3 fish',
        hint: 'Select the Fishing Rod and cast at the pond edge.',
        stats: ['fishCaught'],
        target: 3,
        coins: 200,
        xp: 26
      }
    ]
  },
  {
    id: 'farming_contest',
    name: 'Village Farming Contest',
    kind: 'contest',
    desc: 'The grange is comparing baskets. Bring in five harvests to be counted.',
    tasks: [
      {
        id: 'contest_harvest',
        label: 'Harvest 5 crops',
        hint: 'Any crop counts, whatever its quality.',
        stats: ['harvests'],
        target: 5,
        coins: 220,
        xp: 28
      }
    ]
  },
  {
    id: 'animal_show',
    name: 'Animal Show',
    kind: 'contest',
    desc: 'Ribbons for the best-kept coop and barn. Collect four products to enter.',
    tasks: [
      {
        id: 'show_products',
        label: 'Collect 4 animal products',
        hint: 'Feed and pet your animals, then collect what they leave.',
        stats: ['productsCollected'],
        target: 4,
        coins: 210,
        xp: 24,
        itemId: 'feed',
        itemQty: 3
      }
    ]
  },
  {
    id: 'aurora',
    name: 'Rare Aurora',
    kind: 'weather',
    desc: 'The sky turns green and the whole valley stays up late. The farm wakes rested.',
    tasks: [
      {
        id: 'aurora_rest',
        label: 'Watch the aurora and rest',
        hint: 'A free gift: no work needed, just claim it.',
        stats: [],
        target: 0,
        coins: 90,
        xp: 12,
        energy: 25
      }
    ]
  },
  {
    id: 'odd_job',
    name: 'Odd Job at the Board',
    kind: 'quest',
    desc: 'Someone in town pinned a note: a hand with the hauling, paid in coins.',
    tasks: [
      {
        id: 'job_ship',
        label: 'Ship 3 goods',
        hint: 'Leave goods in the shipping bin at the farmhouse.',
        stats: ['itemsShipped'],
        target: 3,
        coins: 160,
        xp: 20
      }
    ]
  },
  {
    id: 'wandering_merchant',
    name: 'Wandering Merchant',
    kind: 'merchant',
    desc: 'A cart with foreign crates parks by the road. The trader sells one rare lot.',
    tasks: [
      {
        id: 'merchant_buy',
        label: 'Buy the rare lot',
        hint: 'Pay the trader in coins for a gem and a pouch of feed.',
        stats: [],
        target: 0,
        coins: 0,
        xp: 0,
        price: 240,
        itemId: 'gem',
        itemQty: 2
      }
    ]
  }
];

export function readWorldEvent(id: string): WorldEventDef | undefined {
  return WORLD_EVENTS.find((event) => event.id === id);
}

/** The event that belongs to this date, or null on a quiet day. */
export function worldEventForDay(season: Season, year: number, day: number): WorldEventDef | null {
  if (QUIET_DAYS.has(day)) return null;
  const n = dayNumber(season, year, day);
  // Skip a couple more days per season so events feel occasional, not routine.
  if (n % 9 === 0) return null;
  return WORLD_EVENTS[n % WORLD_EVENTS.length];
}

export function defaultWorldEvents(save: SaveData): WorldEventSave {
  return { key: dayKey(save), claimed: [], baseline: { ...save.stats } };
}

/**
 * The date-stamped event record. Rolled forward whenever the calendar moves on,
 * which also snapshots the day's starting stats for the task counters.
 */
export function worldEventsFor(save: SaveData): WorldEventSave {
  const record = save.worldEvents;
  if (!record || typeof record !== 'object') {
    save.worldEvents = defaultWorldEvents(save);
  }
  const current = save.worldEvents;
  if (current.key !== dayKey(save)) {
    current.key = dayKey(save);
    current.claimed = [];
    current.baseline = { ...save.stats };
  }
  if (!Array.isArray(current.claimed)) current.claimed = [];
  return current;
}

/** How much of a task is done today. Empty stat lists are instantly complete. */
export function worldEventProgress(save: SaveData, task: WorldEventTaskDef): number {
  if (task.stats.length === 0 || task.target <= 0) return task.target;
  const record = worldEventsFor(save);
  const baseline = record.baseline ?? save.stats;
  let progress = 0;
  for (const key of task.stats) {
    const now = (save.stats as unknown as Record<string, number>)[key] ?? 0;
    const before = (baseline as unknown as Record<string, number>)[key] ?? 0;
    progress += Math.max(0, now - before);
  }
  return Math.min(task.target, progress);
}

export interface WorldEventTaskState {
  def: WorldEventTaskDef;
  progress: number;
  target: number;
  ready: boolean;
  claimed: boolean;
  price: number;
  itemName: string | null;
}

export interface WorldEventState {
  event: WorldEventDef;
  tasks: WorldEventTaskState[];
  ready: number;
  claimed: number;
}

/** Everything the panel and the morning report need about today's event. */
export function worldEventState(save: SaveData): WorldEventState | null {
  const event = worldEventForDay(save.season, save.year, save.day);
  if (!event) return null;
  const record = worldEventsFor(save);
  const tasks = event.tasks.map((task) => {
    const progress = worldEventProgress(save, task);
    return {
      def: task,
      progress,
      target: task.target,
      ready: progress >= task.target,
      claimed: record.claimed.includes(task.id),
      price: task.price ?? 0,
      itemName: task.itemId ? ITEMS[task.itemId]?.name ?? task.itemId : null
    };
  });
  return {
    event,
    tasks,
    ready: tasks.filter((task) => task.ready && !task.claimed).length,
    claimed: tasks.filter((task) => task.claimed).length
  };
}

/** Rewards waiting today, used by the reminder dot on the More button. */
export function worldEventReadyCount(save: SaveData): number {
  const state = worldEventState(save);
  return state ? state.ready : 0;
}

/**
 * Recording a claimed task. The caller pays the reward, because only the game
 * state knows about coins, experience, energy and backpack space.
 */
export function markWorldEventTask(save: SaveData, taskId: string): ActionResult {
  const event = worldEventForDay(save.season, save.year, save.day);
  if (!event) return { ok: false, message: 'No event today.' };
  if (!event.tasks.some((task) => task.id === taskId)) {
    return { ok: false, message: 'Unknown event task.' };
  }
  const record = worldEventsFor(save);
  if (record.claimed.includes(taskId)) {
    return { ok: false, message: 'That prize is already claimed.' };
  }
  record.claimed.push(taskId);
  return { ok: true };
}

/** A one-line description of today's event for the morning report. */
export function worldEventLine(save: SaveData): string | null {
  const state = worldEventState(save);
  if (!state) return null;
  return `${state.event.name}: ${state.event.desc}`;
}
