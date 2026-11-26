/**
 * Wallpapers and flooring for the farmhouse.
 *
 * Every style is a pair of colours plus a pattern name. The panel turns the
 * pattern into a plain CSS background, so a new style costs a few numbers and
 * never needs a sprite sheet.
 */

import type { HouseSave } from '../types';

export type RoomPattern =
  | 'plain'
  | 'stripes'
  | 'checker'
  | 'plaid'
  | 'stars'
  | 'panels'
  | 'tiles'
  | 'brick'
  | 'carpet'
  | 'plank';

export interface RoomStyleDef {
  id: string;
  name: string;
  cost: number;
  colors: [string, string];
  pattern: RoomPattern;
  desc: string;
}

/** The walls a farmer can paper the house with. The first one is free. */
export const WALLPAPERS: RoomStyleDef[] = [
  {
    id: 'wall_cream',
    name: 'Warm Cream',
    cost: 0,
    colors: ['#f6ecd8', '#efe0c4'],
    pattern: 'plain',
    desc: 'The original paper, soft and sun-faded.'
  },
  {
    id: 'wall_sage',
    name: 'Sage Stripes',
    cost: 240,
    colors: ['#dfe8d5', '#b7cba4'],
    pattern: 'stripes',
    desc: 'Quiet green stripes, like a kitchen garden.'
  },
  {
    id: 'wall_blossom',
    name: 'Blossom Sprig',
    cost: 320,
    colors: ['#fbe4ea', '#f3c2ce'],
    pattern: 'stars',
    desc: 'Tiny flowers scattered over a pink wash.'
  },
  {
    id: 'wall_dusk',
    name: 'Dusk Plaid',
    cost: 420,
    colors: ['#c9d2e8', '#8f9fc4'],
    pattern: 'plaid',
    desc: 'A calm evening blue, woven like a blanket.'
  },
  {
    id: 'wall_oak',
    name: 'Oak Panelling',
    cost: 560,
    colors: ['#e3c79a', '#a97c4e'],
    pattern: 'panels',
    desc: 'Warm timber boards, the carpenter’s favourite.'
  },
  {
    id: 'wall_checker',
    name: 'Country Checker',
    cost: 700,
    colors: ['#fdf6e6', '#d9c8a6'],
    pattern: 'checker',
    desc: 'A cheerful two-tone checkerboard.'
  },
  {
    id: 'wall_firelight',
    name: 'Firelight Brick',
    cost: 980,
    colors: ['#e8c9b4', '#b5836a'],
    pattern: 'brick',
    desc: 'Soft red brick that makes the stove feel warm.'
  }
];

/** The floors a farmer can lay down. The first one is free. */
export const FLOORING: RoomStyleDef[] = [
  {
    id: 'floor_oak',
    name: 'Oak Boards',
    cost: 0,
    colors: ['#d8b184', '#b3895c'],
    pattern: 'plank',
    desc: 'Honest wide floorboards.'
  },
  {
    id: 'floor_pine',
    name: 'Pale Pine',
    cost: 220,
    colors: ['#efe0bf', '#d7c39a'],
    pattern: 'plank',
    desc: 'Lighter boards that make a room feel bigger.'
  },
  {
    id: 'floor_stone',
    name: 'Cool Flagstone',
    cost: 340,
    colors: ['#cfd2cc', '#a8ada6'],
    pattern: 'tiles',
    desc: 'Grey stone slabs, cool under bare feet.'
  },
  {
    id: 'floor_tile',
    name: 'Chequer Tile',
    cost: 460,
    colors: ['#f6f1e6', '#8f7a5e'],
    pattern: 'checker',
    desc: 'Black and cream squares for the kitchen.'
  },
  {
    id: 'floor_brick',
    name: 'Kiln Brick',
    cost: 600,
    colors: ['#c98d70', '#a8694f'],
    pattern: 'brick',
    desc: 'Fired clay tiles, warm and long lasting.'
  },
  {
    id: 'floor_carpet',
    name: 'Woven Carpet',
    cost: 820,
    colors: ['#c4b6d8', '#9b89b6'],
    pattern: 'carpet',
    desc: 'A soft lavender weave for the sitting room.'
  },
  {
    id: 'floor_parquet',
    name: 'Parquet Oak',
    cost: 1050,
    colors: ['#dcc39a', '#a67a4c'],
    pattern: 'panels',
    desc: 'Herringbone oak, laid by a patient hand.'
  }
];

export const DEFAULT_WALLPAPER = WALLPAPERS[0].id;
export const DEFAULT_FLOORING = FLOORING[0].id;

const ALL_STYLES = [...WALLPAPERS, ...FLOORING];

export const WALLPAPER_IDS = new Set(WALLPAPERS.map((entry) => entry.id));
export const FLOORING_IDS = new Set(FLOORING.map((entry) => entry.id));

export function roomStyleById(id: string): RoomStyleDef | undefined {
  return ALL_STYLES.find((entry) => entry.id === id);
}

/** The styles every farmhouse starts with: both of the free ones. */
export const STARTING_ROOM_STYLES: string[] = [DEFAULT_WALLPAPER, DEFAULT_FLOORING];

/** A brand-new, empty farmhouse: no furniture, the free wallpaper and floor. */
export function emptyHouse(): HouseSave {
  return { furniture: [], wallpaper: DEFAULT_WALLPAPER, flooring: DEFAULT_FLOORING, styles: [...STARTING_ROOM_STYLES] };
}

/**
 * Turns a style into a plain CSS background.
 *
 * One function for both walls and floors keeps the two lists honest: a style
 * only needs its colours and pattern name to draw itself.
 */
export function roomStyleBackground(def: RoomStyleDef): string {
  const [light, dark] = def.colors;
  switch (def.pattern) {
    case 'stripes':
      return `repeating-linear-gradient(90deg, ${light} 0 14px, ${dark} 14px 22px)`;
    case 'checker':
      return `repeating-conic-gradient(${light} 0% 25%, ${dark} 0% 50%) 0 0 / 28px 28px`;
    case 'plaid':
      return [
        `repeating-linear-gradient(90deg, ${dark}55 0 10px, ${light}00 10px 26px)`,
        `repeating-linear-gradient(0deg, ${dark}55 0 10px, ${light}00 10px 26px)`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'stars':
      return [
        `radial-gradient(circle at 20% 30%, ${dark} 2px, ${light}00 2.5px)`,
        `radial-gradient(circle at 70% 65%, ${dark} 2px, ${light}00 2.5px)`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'panels':
      return [
        `repeating-linear-gradient(45deg, ${dark}66 0 6px, ${light}00 6px 14px)`,
        `repeating-linear-gradient(-45deg, ${dark}44 0 6px, ${light}00 6px 14px)`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'tiles':
      return [
        `linear-gradient(${dark}44 1px, ${light}00 1px) 0 0 / 100% 22px`,
        `linear-gradient(90deg, ${dark}44 1px, ${light}00 1px) 0 0 / 22px 100%`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'brick':
      return [
        `linear-gradient(${dark}55 1px, ${light}00 1px) 0 0 / 100% 16px`,
        `linear-gradient(90deg, ${dark}55 1px, ${light}00 1px) 8px 0 / 24px 100%`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'carpet':
      return [
        `repeating-linear-gradient(45deg, ${dark}33 0 3px, ${light}00 3px 8px)`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'plank':
      return [
        `linear-gradient(${dark}66 1px, ${light}00 1px) 0 0 / 100% 14px`,
        `linear-gradient(${light}, ${light})`
      ].join(', ');
    case 'plain':
    default:
      return `linear-gradient(${light}, ${dark})`;
  }
}
