import { ITEMS } from '../data/definitions';
import type { ItemType, OrderBuyerDef, OrdersSave, SaveData } from '../types';
import { weekDaysLeft, weekNumber } from './engagement';

/*
 * Standing orders: the town buys from the farmer, not just the other way round.
 *
 * Every morning each buyer pins what they want on the board and pays well over
 * the market price for it. A buyer only asks for the kinds of goods their trade
 * burns through, so the bakery wants grain products while the smith wants ore.
 *
 * On top of that sits one standing contract per week: a big quantity, a
 * deadline, and a purse worth planning two days of planting around.
 */

/** Tiny seeded hash, so the same date always posts the same orders. */
function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function dayKey(save: Pick<SaveData, 'year' | 'season' | 'day'>): string {
  return `${save.year}-${save.season}-${save.day}`;
}

/* ------------------------------------------------------------------ buyers */

export const ORDER_BUYERS: OrderBuyerDef[] = [
  {
    id: 'copper_kettle',
    name: 'The Copper Kettle',
    trade: 'Inn kitchen',
    wants: ['crop', 'product'],
    /** Multiplier over the item's normal sale price. */
    premium: 1.55,
    blurb: 'Feeds the whole valley at lunch, and buys whatever is ripe.'
  },
  {
    id: 'millers_bakehouse',
    name: "Miller's Bakehouse",
    trade: 'Bakery',
    wants: ['crafted', 'crop'],
    premium: 1.7,
    blurb: 'Pays extra for anything that can go straight into an oven.'
  },
  {
    id: 'saltworks',
    name: 'The Saltworks',
    trade: 'Fishmonger',
    wants: ['fish', 'crafted'],
    premium: 1.65,
    blurb: 'Smokes and salts whatever comes off the pond that morning.'
  },
  {
    id: 'ridge_forge',
    name: 'Ridge Forge',
    trade: 'Blacksmith',
    wants: ['ore', 'material'],
    premium: 1.8,
    blurb: 'Buys stone and metal by the crate for the winter rush.'
  },
  {
    id: 'willow_tailor',
    name: 'Willow Tailor',
    trade: 'Clothier',
    wants: ['crafted', 'product', 'material'],
    premium: 1.6,
    blurb: 'Collects fibre and finished cloth for the festival stalls.'
  },
  {
    id: 'museum',
    name: 'Valley Museum',
    trade: 'Collector',
    wants: ['artifact', 'fish', 'ore'],
    premium: 1.9,
    blurb: 'Pays a collector price for anything odd or old.'
  }
];

export const ORDER_DEFAULTS = {
  /** Orders posted each morning. */
  ordersPerDay: 2,
  /** Quantity range for a daily order, in stage one and stage two of the farm. */
  minQty: 2,
  maxQty: 6,
  /** Experience handed out per item delivered. */
  xpPerItem: 3,
  /** The weekly standing contract. */
  contractQty: 12,
  contractBonusCoins: 340,
  contractXp: 45
};

/* ------------------------------------------------------------ daily orders */

export interface OrderLine {
  id: string;
  buyer: OrderBuyerDef;
  itemId: string;
  itemName: string;
  qty: number;
  coins: number;
  xp: number;
  /** Why this buyer wants it, shown under the line. */
  note: string;
}

/** Every item the board is allowed to ask for. */
function buyableItems(buyer: OrderBuyerDef): string[] {
  return Object.values(ITEMS)
    .filter((item) => buyer.wants.includes(item.type) && item.sell > 0)
    .map((item) => item.id);
}

/**
 * What this buyer takes that the farm can plausibly get its hands on yet.
 * A brand-new farm should never be asked for golden carp or duck eggs it has
 * no way of producing, so the pool is filtered by value and grows with the
 * number of fields the farmer has unlocked.
 */
function reachableItems(buyer: OrderBuyerDef, save: SaveData): string[] {
  const pool = buyableItems(buyer);
  const cap = 26 + Math.max(1, save.unlockedPlots) * 18;
  const tools = Array.isArray(save.toolsOwned) ? save.toolsOwned : [];
  const hasAnimals = Array.isArray(save.animals) && save.animals.length > 0;
  const reachable = pool.filter((id) => {
    const item = ITEMS[id];
    if (!item || item.sell > cap) return false;
    // Never post an order for goods the farm has no way of producing yet.
    if (item.type === 'ore' || item.type === 'material') {
      if (item.id !== 'bait' && !tools.includes('pickaxe')) return false;
    }
    if (item.type === 'fish' && !tools.includes('fishing_rod')) return false;
    if (item.type === 'product' && !hasAnimals) return false;
    return true;
  });
  if (reachable.length > 0) return reachable;
  // Nothing in this trade can be produced yet. Posting an order the farm cannot
  // fill would just be a broken button, so the buyer sits this one out.
  return [];
}

/** How many of an item a daily order wants, scaled gently by farm size. */
function orderQty(rng: number, save: SaveData): number {
  const span = ORDER_DEFAULTS.maxQty - ORDER_DEFAULTS.minQty + 1;
  const base = ORDER_DEFAULTS.minQty + (rng % span);
  const growth = Math.min(3, Math.floor(save.unlockedPlots / 6));
  return base + growth;
}

/**
 * The two orders hanging on the board today. Deterministic: the same date
 * always asks for the same goods, so closing the panel never rerolls them.
 */
export function dailyOrders(save: SaveData): OrderLine[] {
  const key = dayKey(save);
  const out: OrderLine[] = [];
  const usedBuyers = new Set<string>();
  for (let i = 0; i < ORDER_DEFAULTS.ordersPerDay; i++) {
    // Pick a buyer that has something this farm can actually deliver today, and
    // never post the same trader twice on one board.
    const buyerIndex = hash(`${key}:buyer:${i}`) % ORDER_BUYERS.length;
    let buyer: OrderBuyerDef | null = null;
    let pool: string[] = [];
    for (let step = 0; step < ORDER_BUYERS.length; step++) {
      const candidate = ORDER_BUYERS[(buyerIndex + step) % ORDER_BUYERS.length];
      if (usedBuyers.has(candidate.id)) continue;
      const goods = reachableItems(candidate, save);
      if (goods.length > 0) {
        buyer = candidate;
        pool = goods;
        break;
      }
    }
    if (!buyer || pool.length === 0) continue;
    usedBuyers.add(buyer.id);
    const itemId = pool[hash(`${key}:item:${i}`) % pool.length];
    const item = ITEMS[itemId];
    if (!item) continue;
    const qty = orderQty(hash(`${key}:qty:${i}`), save);
    const coins = Math.round(item.sell * qty * buyer.premium);
    out.push({
      id: `${key}:${buyer.id}:${itemId}:${qty}`,
      buyer,
      itemId,
      itemName: item.name,
      qty,
      coins,
      xp: qty * ORDER_DEFAULTS.xpPerItem,
      note: buyer.blurb
    });
  }
  return out;
}

/* ------------------------------------------------------- weekly contract */

export interface StandingContract {
  id: string;
  buyer: OrderBuyerDef;
  itemId: string;
  itemName: string;
  qty: number;
  coins: number;
  xp: number;
  daysLeft: number;
  done: boolean;
}

/** The week's standing contract: one big order with a deadline attached. */
export function standingContract(save: SaveData): StandingContract | null {
  const week = weekNumber(save.season, save.year, save.day);
  let buyer: OrderBuyerDef | null = null;
  let pool: string[] = [];
  const startIndex = hash(`${week}:contract-buyer`) % ORDER_BUYERS.length;
  for (let step = 0; step < ORDER_BUYERS.length; step++) {
    const candidate = ORDER_BUYERS[(startIndex + step) % ORDER_BUYERS.length];
    const goods = reachableItems(candidate, save);
    if (goods.length > 0) {
      buyer = candidate;
      pool = goods;
      break;
    }
  }
  if (!buyer || pool.length === 0) return null;
  const itemId = pool[hash(`${week}:contract-item`) % pool.length];
  const item = ITEMS[itemId];
  if (!item) return null;
  const qty = ORDER_DEFAULTS.contractQty;
  return {
    id: `c${week}:${buyer.id}:${itemId}`,
    buyer,
    itemId,
    itemName: item.name,
    qty,
    coins: Math.round(item.sell * qty * buyer.premium) + ORDER_DEFAULTS.contractBonusCoins,
    xp: ORDER_DEFAULTS.contractXp,
    daysLeft: weekDaysLeft(save.season, save.year, save.day),
    done: (save.orders?.done ?? []).includes(`c${week}:${buyer.id}:${itemId}`)
  };
}

/* -------------------------------------------------------------- save state */

export function defaultOrders(save: SaveData): OrdersSave {
  return {
    dayKey: dayKey(save),
    week: weekNumber(save.season, save.year, save.day),
    done: [],
    delivered: 0,
    earned: 0
  };
}

/** The order record, rolled forward each morning and each new week. */
export function ordersFor(save: SaveData): OrdersSave {
  if (!save.orders || typeof save.orders !== 'object') {
    save.orders = defaultOrders(save);
  }
  const record = save.orders;
  if (!Array.isArray(record.done)) record.done = [];
  // One list holds both the daily orders and the weekly contract. Each morning
  // and each week the old ids stop matching the fresh board, so they are pruned
  // here instead of being compared by string shape.
  const week = weekNumber(save.season, save.year, save.day);
  const key = dayKey(save);
  const valid = new Set(dailyOrders(save).map((line) => line.id));
  const contract = standingContract(save);
  if (contract) valid.add(contract.id);
  if (record.week !== week || record.dayKey !== key) {
    record.done = record.done.filter((id) => valid.has(id) || (contract !== null && id === contract.id));
  }
  record.week = week;
  record.dayKey = key;
  if (typeof record.delivered !== 'number') record.delivered = 0;
  if (typeof record.earned !== 'number') record.earned = 0;
  return record;
}

/** The board as the screens see it: orders, what is done, and the contract. */
export interface OrdersState {
  orders: Array<OrderLine & { done: boolean; have: number }>;
  contract: StandingContract | null;
  ready: number;
  delivered: number;
  earned: number;
}

export function ordersState(save: SaveData, countItem: (itemId: string) => number): OrdersState {
  const record = ordersFor(save);
  const orders = dailyOrders(save).map((line) => ({
    ...line,
    done: record.done.includes(line.id),
    have: countItem(line.itemId)
  }));
  const contract = standingContract(save);
  const ready =
    orders.filter((line) => !line.done && line.have >= line.qty).length +
    (contract && !contract.done && countItem(contract.itemId) >= contract.qty ? 1 : 0);
  return {
    orders,
    contract,
    ready,
    delivered: record.delivered,
    earned: record.earned
  };
}

/**
 * Marks an order as fulfilled and reports the purse. The caller pays the coins,
 * because only the game state touches coins, experience and the backpack.
 */
export function completeOrder(
  save: SaveData,
  id: string,
  coins: number,
  qty: number
): { ok: boolean; message?: string } {
  const record = ordersFor(save);
  if (record.done.includes(id)) {
    return { ok: false, message: 'That order is already filled.' };
  }
  record.done.push(id);
  record.delivered += Math.max(0, qty);
  record.earned += Math.max(0, coins);
  return { ok: true };
}

/** Orders waiting to be filled, used by the reminder dot on the More button. */
export function ordersReadyCount(save: SaveData, countItem: (itemId: string) => number): number {
  return ordersState(save, countItem).ready;
}

/** Item types the town is crying out for this season, for the market panel. */
export function seasonalDemandTypes(season: SaveData['season']): ItemType[] {
  const table: Record<SaveData['season'], ItemType[]> = {
    spring: ['crop', 'seed'],
    summer: ['product', 'fish'],
    fall: ['crafted', 'crop'],
    winter: ['ore', 'material']
  };
  return table[season];
}
