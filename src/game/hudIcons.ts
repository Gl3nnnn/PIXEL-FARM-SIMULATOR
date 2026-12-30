/**
 * Pixel-art HUD icons.
 *
 * Why this file exists: the top bar and the nav buttons had no artwork of
 * their own. Weather chips leaned on emoji, and the nav was plain text, so
 * the interface read as a web page laid over a game. Every icon here is
 * drawn on a 16x16 grid with the same palette as the farm sprites, then
 * scaled up with smoothing off so it stays crisp and pixelated.
 *
 * Each icon is a small pure-drawing function, so one lookup table names
 * them all and the texture builder just loops.
 */

export type Ctx = CanvasRenderingContext2D;

const INK = '#4a3319';
const CREAM = '#fff8e6';
const GOLD = '#f3c93f';
const GOLD_DARK = '#c8912a';
const GOLD_LIGHT = '#ffe89a';
const GREEN = '#5aa443';
const GREEN_DARK = '#2f6b2a';
const GREEN_LIGHT = '#8fd063';
const BROWN = '#8a5a2b';
const BROWN_LIGHT = '#b98449';
const BLUE = '#4a9ed6';
const BLUE_DARK = '#2c6d9e';
const BLUE_LIGHT = '#8fd0f0';
const WHITE = '#ffffff';
const GREY = '#9aa3ad';
const GREY_DARK = '#5f6873';
const RED = '#d9534f';
const RED_DARK = '#9c2f2c';

/** Filled rectangle in icon pixels. */
function p(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** One icon pixel. */
function d(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

/** A rounded-ish block: corners cut by one pixel, the cheap pixel-art look. */
function block(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  p(ctx, x + 1, y, w - 2, h, color);
  p(ctx, x, y + 1, w, h - 2, color);
}

// ------------------------------------------------------------------ money

function coin(ctx: Ctx): void {
  block(ctx, 2, 2, 12, 12, GOLD_DARK);
  block(ctx, 3, 3, 10, 10, GOLD);
  block(ctx, 4, 4, 8, 8, GOLD_LIGHT);
  // the stamped centre keeps it reading as a coin, not a yellow dot
  p(ctx, 7, 5, 2, 6, GOLD_DARK);
  d(ctx, 5, 5, WHITE);
}

function star(ctx: Ctx): void {
  // five-point star, painted as horizontal spans: top point, wide arms,
  // then the two legs. Rows keep the edges stair-stepped like a sprite.
  p(ctx, 7, 1, 2, 3, GOLD); // top point
  p(ctx, 6, 4, 4, 2, GOLD); // shoulders
  p(ctx, 1, 6, 14, 2, GOLD); // arms
  p(ctx, 3, 8, 10, 2, GOLD); // body
  p(ctx, 4, 10, 3, 3, GOLD); // left leg
  p(ctx, 9, 10, 3, 3, GOLD); // right leg
  p(ctx, 4, 12, 2, 2, GOLD);
  p(ctx, 10, 12, 2, 2, GOLD);
  // shading: darker centre-right, one white glint top-left
  p(ctx, 8, 5, 3, 3, GOLD_DARK);
  p(ctx, 7, 7, 3, 3, GOLD_DARK);
  d(ctx, 3, 6, GOLD_LIGHT);
  d(ctx, 6, 4, GOLD_LIGHT);
}

// ---------------------------------------------------------------- weather

function sun(ctx: Ctx): void {
  block(ctx, 5, 5, 6, 6, GOLD);
  p(ctx, 6, 6, 4, 4, GOLD_LIGHT);
  // rays
  p(ctx, 7, 1, 2, 2, GOLD);
  p(ctx, 7, 13, 2, 2, GOLD);
  p(ctx, 1, 7, 2, 2, GOLD);
  p(ctx, 13, 7, 2, 2, GOLD);
  p(ctx, 2, 2, 2, 2, GOLD);
  p(ctx, 12, 2, 2, 2, GOLD);
  p(ctx, 2, 12, 2, 2, GOLD);
  p(ctx, 12, 12, 2, 2, GOLD);
}

function cloud(ctx: Ctx): void {
  block(ctx, 4, 6, 8, 7, GREY);
  block(ctx, 5, 5, 6, 2, GREY);
  p(ctx, 6, 4, 4, 4, GREY);
  p(ctx, 5, 7, 7, 5, WHITE);
  p(ctx, 6, 5, 4, 3, WHITE);
  p(ctx, 4, 9, 9, 2, GREY_DARK);
  p(ctx, 4, 11, 9, 1, GREY_DARK);
}

function rain(ctx: Ctx): void {
  cloud(ctx);
  // three slanted drops under the cloud
  for (const x of [4, 8, 12]) {
    p(ctx, x, 12, 1, 2, BLUE);
    p(ctx, x - 1, 13, 1, 2, BLUE_LIGHT);
  }
}

function storm(ctx: Ctx): void {
  cloud(ctx);
  // lightning bolt between the rain streaks
  p(ctx, 8, 11, 3, 1, GOLD);
  p(ctx, 6, 12, 3, 1, GOLD);
  p(ctx, 7, 13, 2, 1, GOLD);
  p(ctx, 6, 14, 2, 2, GOLD);
  p(ctx, 3, 12, 1, 2, BLUE);
  p(ctx, 12, 13, 1, 2, BLUE);
}

function snow(ctx: Ctx): void {
  cloud(ctx);
  for (const [x, y] of [
    [4, 12],
    [8, 13],
    [12, 12]
  ] as const) {
    p(ctx, x, y, 3, 1, WHITE);
    p(ctx, x + 1, y - 1, 1, 3, WHITE);
  }
}

function wind(ctx: Ctx): void {
  // three stacked gusts, each curled at the end
  p(ctx, 2, 4, 9, 2, CREAM);
  d(ctx, 11, 4, CREAM);
  d(ctx, 12, 5, CREAM);
  p(ctx, 2, 8, 6, 2, CREAM);
  d(ctx, 8, 8, CREAM);
  d(ctx, 9, 9, CREAM);
  p(ctx, 4, 12, 8, 2, CREAM);
}

function fog(ctx: Ctx): void {
  p(ctx, 2, 4, 11, 2, CREAM);
  p(ctx, 4, 8, 11, 2, CREAM);
  p(ctx, 2, 12, 11, 2, CREAM);
}

// ------------------------------------------------------------------ tools

function hoeIcon(ctx: Ctx): void {
  p(ctx, 11, 2, 2, 8, BROWN_LIGHT);
  p(ctx, 11, 9, 2, 6, BROWN);
  block(ctx, 3, 2, 9, 3, GREY);
  p(ctx, 3, 5, 9, 1, GREY_DARK);
  p(ctx, 4, 2, 7, 1, WHITE);
}

function canIcon(ctx: Ctx): void {
  block(ctx, 3, 6, 8, 8, BLUE);
  p(ctx, 4, 7, 6, 5, BLUE_LIGHT);
  // spout
  p(ctx, 11, 5, 3, 2, BLUE_DARK);
  p(ctx, 13, 3, 2, 3, BLUE_DARK);
  // handle
  p(ctx, 4, 4, 4, 1, GREY);
  p(ctx, 4, 5, 1, 1, GREY);
  d(ctx, 8, 4, BLUE_DARK);
}

function bagIcon(ctx: Ctx): void {
  block(ctx, 3, 5, 10, 9, BROWN);
  p(ctx, 4, 6, 8, 6, BROWN_LIGHT);
  p(ctx, 5, 3, 6, 2, BROWN_LIGHT);
  // buckle
  p(ctx, 7, 5, 2, 3, GOLD);
  d(ctx, 7, 6, GOLD_DARK);
}

function storeIcon(ctx: Ctx): void {
  // striped awning over a little shopfront
  for (let i = 0; i < 4; i++) {
    p(ctx, 1 + i * 4, 3, 2, 3, i % 2 === 0 ? RED : CREAM);
  }
  p(ctx, 1, 6, 14, 1, RED_DARK);
  p(ctx, 3, 7, 10, 7, CREAM);
  p(ctx, 4, 8, 3, 3, BLUE_LIGHT);
  p(ctx, 9, 8, 3, 6, BROWN);
  d(ctx, 11, 11, GOLD);
}

function marketIcon(ctx: Ctx): void {
  // market stall: counter, goods, roof pole
  p(ctx, 2, 9, 12, 5, BROWN);
  p(ctx, 3, 10, 10, 3, BROWN_LIGHT);
  p(ctx, 2, 8, 12, 1, BROWN_LIGHT);
  p(ctx, 7, 4, 2, 4, BROWN_LIGHT);
  p(ctx, 1, 2, 14, 2, RED);
  p(ctx, 2, 4, 12, 1, CREAM);
  p(ctx, 4, 6, 2, 2, GREEN_LIGHT);
  p(ctx, 10, 6, 2, 2, GOLD);
}

function buildIcon(ctx: Ctx): void {
  p(ctx, 2, 8, 12, 6, CREAM);
  p(ctx, 3, 9, 10, 4, '#e6d3a8');
  // roof
  for (let i = 0; i < 6; i++) p(ctx, 2 + i, 2 + i, 12 - i * 2, 1, RED);
  p(ctx, 7, 10, 3, 4, BROWN);
  // hammer over the corner: the "build" cue
  p(ctx, 11, 2, 4, 2, GREY);
  p(ctx, 12, 4, 2, 4, BROWN_LIGHT);
}

function questIcon(ctx: Ctx): void {
  block(ctx, 3, 2, 10, 12, CREAM);
  p(ctx, 4, 3, 8, 10, '#fdf1d0');
  p(ctx, 3, 2, 2, 12, BROWN_LIGHT);
  // tick marks stand in for text lines
  p(ctx, 6, 5, 5, 1, GREY_DARK);
  p(ctx, 6, 8, 5, 1, GREY_DARK);
  p(ctx, 6, 11, 3, 1, GREY_DARK);
  p(ctx, 5, 5, 1, 1, GREEN);
  p(ctx, 5, 8, 1, 1, GREEN);
}

function helpIcon(ctx: Ctx): void {
  block(ctx, 2, 2, 12, 12, CREAM);
  p(ctx, 3, 3, 10, 10, BLUE_LIGHT);
  // pixel question mark
  p(ctx, 6, 4, 4, 2, WHITE);
  p(ctx, 9, 5, 2, 2, WHITE);
  p(ctx, 8, 7, 2, 2, WHITE);
  p(ctx, 8, 9, 2, 1, WHITE);
  p(ctx, 8, 11, 2, 2, WHITE);
  p(ctx, 6, 6, 2, 1, WHITE);
}

function sleepIcon(ctx: Ctx): void {
  // crescent moon plus a "z" — unmistakably "end the day"
  block(ctx, 3, 2, 8, 12, GOLD);
  p(ctx, 4, 3, 6, 10, GOLD_LIGHT);
  // bite a crescent out of it
  block(ctx, 6, 1, 7, 10, CREAM);
  p(ctx, 12, 9, 3, 1, GOLD);
  p(ctx, 13, 10, 2, 1, GOLD);
  p(ctx, 12, 11, 3, 1, GOLD);
  p(ctx, 12, 12, 3, 1, GOLD);
}

function moreIcon(ctx: Ctx): void {
  block(ctx, 2, 2, 12, 12, CREAM);
  p(ctx, 3, 3, 10, 10, '#e6d3a8');
  for (const x of [4, 7, 10]) {
    p(ctx, x, 6, 2, 2, INK);
    p(ctx, x, 9, 2, 2, INK);
  }
}

function heartIcon(ctx: Ctx): void {
  p(ctx, 3, 4, 4, 3, RED);
  p(ctx, 9, 4, 4, 3, RED);
  p(ctx, 2, 5, 12, 4, RED);
  p(ctx, 3, 9, 10, 2, RED);
  p(ctx, 5, 11, 6, 2, RED_DARK);
  p(ctx, 7, 13, 2, 1, RED_DARK);
  p(ctx, 4, 5, 2, 2, '#f08a86');
}

function leafIcon(ctx: Ctx): void {
  p(ctx, 4, 3, 8, 8, GREEN);
  p(ctx, 3, 5, 10, 5, GREEN);
  p(ctx, 5, 4, 5, 4, GREEN_LIGHT);
  p(ctx, 7, 10, 2, 4, GREEN_DARK);
  p(ctx, 5, 11, 5, 2, GREEN_DARK);
}

/**
 * Every HUD icon, keyed by the texture name the UI asks for.
 * The keys stay short: they end up in the DOM as data URLs.
 */
const DRAWERS: Record<string, (ctx: Ctx) => void> = {
  hud_coin: coin,
  hud_star: star,
  hud_sun: sun,
  hud_cloud: cloud,
  hud_rain: rain,
  hud_storm: storm,
  hud_snow: snow,
  hud_wind: wind,
  hud_fog: fog,
  hud_hoe: hoeIcon,
  hud_can: canIcon,
  hud_bag: bagIcon,
  hud_store: storeIcon,
  hud_market: marketIcon,
  hud_build: buildIcon,
  hud_quest: questIcon,
  hud_help: helpIcon,
  hud_sleep: sleepIcon,
  hud_more: moreIcon,
  hud_heart: heartIcon,
  hud_leaf: leafIcon
};

export const HUD_ICON_KEYS = Object.keys(DRAWERS);

/** Draws one HUD icon at its native 16x16 size. */
export function drawHudIcon(ctx: Ctx, key: string): void {
  const draw = DRAWERS[key];
  if (draw) draw(ctx);
}

/** Weather name to the icon that matches it. */
export function weatherIconKey(weather: string): string {
  switch (weather) {
    case 'rain':
      return 'hud_rain';
    case 'storm':
      return 'hud_storm';
    case 'snow':
      return 'hud_snow';
    case 'cloudy':
      return 'hud_cloud';
    case 'wind':
      return 'hud_wind';
    case 'fog':
      return 'hud_fog';
    default:
      return 'hud_sun';
  }
}

/** Nav panel id to its icon, so every button carries artwork. */
export function navIconKey(panel: string): string {
  switch (panel) {
    case 'shop':
      return 'hud_store';
    case 'market':
      return 'hud_market';
    case 'inventory':
      return 'hud_bag';
    case 'build':
      return 'hud_build';
    case 'quests':
      return 'hud_quest';
    case 'help':
      return 'hud_help';
    case 'more':
      return 'hud_more';
    case 'sleep':
      return 'hud_sleep';
    default:
      return 'hud_more';
  }
}
