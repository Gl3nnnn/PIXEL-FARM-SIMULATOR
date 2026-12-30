/**
 * Corner mini-map painter.
 *
 * Why this file exists: the full map (P) is a modal you have to stop and
 * open. A farming game needs a glance, always on screen, that answers
 * "where am I and what is around me". This draws that glance: one flat
 * colour per tile type, buildings in cream, and the fields told apart by
 * what the player can do with them right now.
 *
 * Colours deliberately mirror the world sprites: grass green, water blue,
 * path sand, fence timber and rock grey. It is a map, not a second game
 * render, so it uses flat blocks and no textures.
 */

import { BUILDINGS, PLOTS, WORLD_H, WORLD_W } from '../data/definitions';
import type { SaveData } from '../types';
import {
  isFenceTile,
  isMineNodeTile,
  isObstacleTile,
  isPathTile,
  isWaterTile,
  plotIndexAt
} from '../systems/world';

/** Land the player has no field on. Two greens so tree clumps read as shade. */
const GRASS = '#5c8a42';
const GRASS_DARK = '#3d6b32';
const WATER = '#4a8cb8';
const WATER_EDGE = '#63a6cf';
const PATH = '#c2ab7a';
const FENCE = '#966f3c';
const ROCK = '#7a7a84';
const BUILDING = '#d8c096';
const HOME = '#f0cc72';

/** Fields, in the three states the player actually cares about. */
const FIELD_MINE = '#8f6a3c';
const FIELD_READY = '#c89a52';
const FIELD_LOCKED = '#4a5c3a';

/** One pixel of every field outline, so a plot reads as a plot. */
const FIELD_EDGE = 'rgba(58, 38, 16, 0.45)';

export interface MiniMapState {
  data: SaveData;
}

/**
 * Paints the whole farm onto a canvas at `cell` pixels per tile.
 *
 * `plotReady` is filled by the caller with which plots hold a harvest the
 * player can take right now, so the map can show work waiting rather than
 * only land owned.
 */
export function drawWorldMiniMap(
  ctx: CanvasRenderingContext2D,
  cell: number,
  state: MiniMapState,
  plotReady: boolean[] = []
): void {
  const unlocked = state.data.unlockedPlots;

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      let color = GRASS;
      let plot = -1;

      if (isWaterTile(x, y)) {
        // a lighter rim on the top row of water reads as the far bank
        color = isWaterTile(x, y - 1) ? WATER : WATER_EDGE;
      } else if (isPathTile(x, y)) color = PATH;
      else if (isFenceTile(x, y)) color = FENCE;
      else if (isMineNodeTile(x, y)) color = ROCK;
      else if (isObstacleTile(x, y)) color = GRASS_DARK;
      else {
        plot = plotIndexAt(x, y);
        if (plot >= 0) {
          if (plot >= unlocked) color = FIELD_LOCKED;
          else color = plotReady[plot] ? FIELD_READY : FIELD_MINE;
        }
      }

      ctx.fillStyle = color;
      ctx.fillRect(x * cell, y * cell, cell, cell);

      // A plot outline: only on the field's own outer edge, so the grid does
      // not turn into noise.
      if (plot >= 0) {
        const def = PLOTS[plot];
        if (!def) continue;
        const atTop = y === def.y;
        const atBottom = y === def.y + def.h - 1;
        const atLeft = x === def.x;
        const atRight = x === def.x + def.w - 1;
        if (!atTop && !atBottom && !atLeft && !atRight) continue;
        ctx.fillStyle = FIELD_EDGE;
        if (atTop) ctx.fillRect(x * cell, y * cell, cell, 1);
        if (atBottom) ctx.fillRect(x * cell, (y + 1) * cell - 1, cell, 1);
        if (atLeft) ctx.fillRect(x * cell, y * cell, 1, cell);
        if (atRight) ctx.fillRect((x + 1) * cell - 1, y * cell, 1, cell);
      }
    }
  }

  for (const b of state.data.buildings) {
    const def = BUILDINGS[b.id];
    if (!def) continue;
    const isHome = b.id === 'farmhouse';
    ctx.fillStyle = isHome ? HOME : BUILDING;
    ctx.fillRect(b.x * cell, b.y * cell, def.w * cell, def.h * cell);
    // a shaded bottom edge gives the block a little height
    ctx.fillStyle = 'rgba(58, 38, 16, 0.28)';
    ctx.fillRect(b.x * cell, (b.y + def.h) * cell - 1, def.w * cell, 1);
  }

  const px = state.data.player.x;
  const py = state.data.player.y;
  if (px >= 0 && py >= 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(px * cell - cell * 2, py * cell - cell * 2, cell * 5, cell * 5);
  }
}

/** The four colours of the legend, so the HUD and the map cannot drift apart. */
export const MINI_LEGEND: ReadonlyArray<{ color: string; label: string }> = [
  { color: FIELD_MINE, label: 'Your field' },
  { color: FIELD_READY, label: 'Ready to harvest' },
  { color: FIELD_LOCKED, label: 'Not bought yet' }
];
