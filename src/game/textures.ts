import Phaser from 'phaser';
import {
  ANIMALS,
  ACCESSORIES,
  APPEARANCE_DEFAULT,
  BOOT_COLORS,
  BUILDINGS,
  BUILDS,
  CROPS,
  EYE_COLORS,
  EYE_STYLES,
  FACE_DETAILS,
  FACIAL_HAIR,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_COLORS,
  HAT_STYLES,
  ITEMS,
  NPCS,
  OUTFIT_STYLES,
  PANTS_COLORS,
  SEASONS,
  SEASON_INFO,
  SHIRT_COLORS,
  SHIRT_PATTERNS,
  SKIN_TONES
} from '../data/definitions';
import type { AnimalDef, AppearanceSave, BuildingDef, CropDef, NpcDef, Season } from '../types';
import { mulberry32 } from '../systems/util';
import { ANIMAL_SPRITE_H, ANIMAL_SPRITE_W, drawAnimalSprite } from './animalArt';
import { HUD_ICON_KEYS, drawHudIcon } from './hudIcons';

type Ctx = CanvasRenderingContext2D;

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function shade(color: number, amount: number): string {
  const r = Math.max(0, Math.min(255, ((color >> 16) & 0xff) + amount));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (color & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** Lighten (positive) or darken (negative) a '#rrggbb' colour. */
function shadeHex(hexColor: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hexColor);
  if (!m) return hexColor;
  return shade(parseInt(m[1], 16), amount);
}

function makeTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: Ctx, w: number, h: number) => void
): void {
  if (scene.textures.exists(key)) return;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, w, h);
  scene.textures.addCanvas(key, canvas);
}

function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string | number): void {
  ctx.fillStyle = typeof color === 'number' ? hex(color) : color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string | number): void {
  const c = typeof color === 'number' ? hex(color) : color;
  px(ctx, cx - r + 1, cy - r, r * 2 - 2, r * 2, c);
  px(ctx, cx - r, cy - r + 1, r * 2, r * 2 - 2, c);
}

function grassTile(ctx: Ctx, w: number, h: number, base: number, rng: () => number): void {
  // Modern wash: gentle top-light gradient so the field feels sunlit, not flat.
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, shade(base, 14));
  grad.addColorStop(0.55, hex(base));
  grad.addColorStop(1, shade(base, -10));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Two broad sun pools: light that melts across the tile instead of
  // confetti. Grass reads as a lit meadow, not static noise.
  for (let i = 0; i < 2; i++) {
    const x = 2 + Math.floor(rng() * (w - 4));
    const y = 2 + Math.floor(rng() * (h - 4));
    ctx.fillStyle = shade(base, i === 1 ? -14 : 22);
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + rng() * 3, 3 + rng() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Short blade groups: three blades that share a root, so the eye reads
  // tufts of grass rather than a field of loose vertical dashes.
  for (let i = 0; i < 4; i++) {
    const x = 1 + Math.floor(rng() * (w - 4));
    const y = 2 + Math.floor(rng() * (h - 4));
    px(ctx, x, y, 1, 2, shade(base, -18));
    px(ctx, x + 1, y - 1, 1, 3, shade(base, 16));
    px(ctx, x + 2, y, 1, 2, shade(base, -12));
    if (rng() > 0.5) px(ctx, x + 1, y - 1, 1, 1, shade(base, 34));
  }
  // A single clover or daisy on some tiles: hand-placed, never a grid.
  if (rng() > 0.76) {
    const fx = 2 + Math.floor(rng() * (w - 4));
    const fy = 2 + Math.floor(rng() * (h - 3));
    px(ctx, fx, fy, 2, 2, rng() > 0.5 ? '#fff8cd' : '#e8f4b0');
    px(ctx, fx, fy, 1, 1, '#f6b93a');
  }
}

function drawTree(ctx: Ctx, season: Season): void {
  const info = SEASON_INFO[season];
  const dark = info.tree;
  const light = info.tree2;
  px(ctx, 0, 0, 24, 32, 'rgba(0,0,0,0)');
  // shadow: a firm contact shadow so trees sit on the ground
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath();
  ctx.ellipse(12, 29, 10, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // trunk with a sun side and a shaded side
  px(ctx, 10, 19, 4, 10, '#6b4a2a');
  px(ctx, 10, 19, 1, 10, '#8a6338');
  px(ctx, 13, 19, 1, 10, '#54381e');
  px(ctx, 11, 23, 2, 1, '#54381e');
  // Puffy cloud canopy (cartoon-casual style): a dark under-puff gives
  // the thick outline, the main puffs sit on top, then sunlit puffs
  // toward the top-left and a glossy highlight spot.
  const puff = (x: number, y: number, r: number, c: string): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const darkC = shade(dark, -34);
  puff(12, 12, 8, darkC);
  puff(6, 14, 5, darkC);
  puff(18, 14, 5, darkC);
  puff(12, 11, 7.5, hex(dark));
  puff(6, 13, 4.5, hex(dark));
  puff(18, 13, 4.5, hex(dark));
  puff(10, 8, 4.5, hex(light));
  puff(15, 9, 3.5, hex(light));
  puff(8, 12, 3, shade(light, 14));
  // Glossy shine spot, like a polished cartoon leaf dome.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(9, 6.5, 3, 1.8, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Juicy fruit / blossom dots per season.
  if (season === 'summer') {
    puff(9, 13, 1.3, '#e8452e');
    puff(15, 15, 1.3, '#e8452e');
    puff(13, 10, 1.1, '#ff6a4a');
  }
  if (season === 'fall') {
    puff(9, 12, 1.4, '#f28c28');
    puff(15, 14, 1.4, '#e8751e');
    puff(12, 16, 1.2, '#ffb03a');
  }
  if (season === 'spring') {
    puff(9, 12, 1.3, '#f7a8c4');
    puff(15, 14, 1.3, '#f7a8c4');
    puff(13, 9, 1.1, '#ffd3e2');
  }
  if (season === 'winter') {
    puff(10, 7, 3.2, '#ffffff');
    puff(15, 8, 2.4, '#eef7f2');
    px(ctx, 8, 16, 3, 1, '#e8f2ec');
  }
}

function drawFlower(ctx: Ctx, variant: number): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  const colors = ['#ffd83a', '#ff7eb0', '#b78cff', '#ffffff'];
  const petal = colors[variant % colors.length];
  // Chunky stem with two fat leaves.
  px(ctx, 7, 9, 2, 6, '#3f9e44');
  px(ctx, 4, 11, 3, 2, '#57b44e');
  px(ctx, 9, 12, 3, 2, '#57b44e');
  // Five round petals around a glossy golden centre.
  const petalAt = (x: number, y: number): void => {
    ctx.fillStyle = petal;
    ctx.beginPath();
    ctx.arc(x, y, 2.1, 0, Math.PI * 2);
    ctx.fill();
  };
  petalAt(8, 4);
  petalAt(5.5, 6.5);
  petalAt(10.5, 6.5);
  petalAt(6.5, 9.5);
  petalAt(9.5, 9.5);
  ctx.fillStyle = '#ffb83a';
  ctx.beginPath();
  ctx.arc(8, 7, 2.2, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, 7, 6, 1, 1, '#ffe9a8');
}

function drawRock(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  px(ctx, 3, 8, 10, 6, '#8b9096');
  px(ctx, 4, 6, 8, 3, '#a3a9ae');
  px(ctx, 5, 5, 4, 2, '#b8bec2');
  px(ctx, 11, 9, 2, 3, '#727880');
  px(ctx, 3, 13, 10, 1, '#5f646b');
}

function drawMineRock(ctx: Ctx, kind: 'stone' | 'copper' | 'iron' | 'gold' | 'gem' | 'broken'): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  if (kind === 'broken') {
    px(ctx, 4, 11, 8, 4, '#6f747a');
    px(ctx, 5, 10, 3, 2, '#8b9096');
    px(ctx, 10, 9, 2, 2, '#8b9096');
    px(ctx, 7, 8, 2, 2, '#5f646b');
    return;
  }
  px(ctx, 2, 7, 12, 8, '#7d838a');
  px(ctx, 3, 5, 10, 4, '#959ba1');
  px(ctx, 5, 4, 6, 2, '#adb3b8');
  px(ctx, 11, 9, 2, 4, '#666c73');
  px(ctx, 2, 14, 12, 1, '#555a61');
  const ore: Record<string, [string, string]> = {
    stone: ['#a8adb2', '#c4c9cc'],
    copper: ['#c87a3a', '#e0a060'],
    iron: ['#b8c0c8', '#d8e0e8'],
    gold: ['#e0b840', '#f8dc70'],
    gem: ['#8a6ad8', '#c0a8f8']
  };
  const [dark, light] = ore[kind];
  px(ctx, 5, 8, 2, 2, dark);
  px(ctx, 5, 8, 1, 1, light);
  px(ctx, 9, 6, 2, 2, dark);
  px(ctx, 10, 6, 1, 1, light);
  px(ctx, 8, 11, 2, 2, dark);
  px(ctx, 9, 11, 1, 1, light);
  if (kind === 'gem') {
    px(ctx, 11, 11, 1, 2, '#f0e8ff');
  }
}

function drawWater(ctx: Ctx, frame: number): void {
  // Flat pond colour, no vertical gradient. Every tile repeats its own
  // gradient, so a shaded tile stacked beside another showed a hard seam
  // and the pond read as a grid of blue blocks. One colour keeps the
  // surface continuous; the wavelets carry all the movement.
  px(ctx, 0, 0, 16, 16, '#4fb2e8');
  px(ctx, 0, 12, 16, 4, 'rgba(30, 120, 180, 0.10)');
  // Broken wavelets: short, thin, translucent dashes that travel with
  // the frame and fade quickly, like light moving on real water.
  const bands: Array<[number, number, number]> = [
    [4, 4, 4],
    [3, 8, 3],
    [5, 12, 5]
  ];
  bands.forEach(([len, y, speed], i) => {
    const baseX = (i * 6 + frame * speed) % 16;
    ctx.globalAlpha = frame === 1 ? 0.3 : 0.45;
    px(ctx, baseX, y, len, 1, '#e8f8ff');
    ctx.globalAlpha = 0.2;
    px(ctx, (baseX + 9) % 16, y + 2 > 15 ? y - 3 : y + 2, Math.max(2, len - 2), 1, '#cdefff');
    ctx.globalAlpha = 1;
  });
  // A single tiny glint on two frames out of three, never a plus-sign
  // sparkle (those repeat in a visible grid across a lake).
  if (frame !== 1) {
    const gx = (frame * 5 + 3) % 16;
    px(ctx, gx, 6, 2, 1, 'rgba(255,255,255,0.75)');
  }
  if (frame === 2) {
    px(ctx, 10, 2, 1, 1, 'rgba(255,255,255,0.6)');
  }
}

function drawSoil(ctx: Ctx, state: 'dry' | 'wet' | 'fert'): void {
  const base = state === 'wet' ? 0x7d522c : 0xa06a38;
  const grad = ctx.createLinearGradient(0, 0, 0, 16);
  grad.addColorStop(0, shade(base, state === 'wet' ? -4 : 14));
  grad.addColorStop(1, shade(base, -12));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 16);
  // Chunky rounded ridges: a fat sunlit band with a soft shadow under it,
  // like tilled rows in a cartoon farm poster.
  for (let y = 2; y < 16; y += 4) {
    px(ctx, 0, y, 16, 2, shade(base, 22));
    px(ctx, 0, y + 2, 16, 1, shade(base, -24));
  }
  const rng = mulberry32(state === 'wet' ? 77 : 33);
  for (let i = 0; i < 8; i++) {
    px(ctx, Math.floor(rng() * 15), Math.floor(rng() * 15), 2, 1, shade(base, -26));
  }
  if (state === 'fert') {
    for (let i = 0; i < 10; i++) {
      px(ctx, 1 + Math.floor(rng() * 14), 1 + Math.floor(rng() * 14), 2, 2, i % 2 ? '#a8d86a' : '#78b343');
    }
  }
  if (state === 'wet') {
    px(ctx, 3, 4, 2, 1, '#8fb0c8');
    px(ctx, 10, 9, 2, 1, '#8fb0c8');
  }
}

function drawPath(ctx: Ctx): void {
  // Packed earth: a warm mid-brown with a lighter worn centre where feet
  // actually travel, so paths read as trodden dirt rather than sand.
  const grad = ctx.createLinearGradient(0, 0, 0, 16);
  grad.addColorStop(0, '#d9b884');
  grad.addColorStop(0.5, '#cba471');
  grad.addColorStop(1, '#bb9163');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 16);
  // faint warm wear band through the middle of the tile
  ctx.globalAlpha = 0.35;
  px(ctx, 0, 6, 16, 4, '#e8caa0');
  ctx.globalAlpha = 1;
  const rng = mulberry32(9);
  // small grit, not confetti: 1px specks in both directions
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(rng() * 15);
    const y = Math.floor(rng() * 15);
    px(ctx, x, y, 1, 1, i % 3 === 0 ? '#e5c9a2' : '#a8865c');
  }
  // a few buried pebbles with a lit top and a shadow under
  const pebble = (x: number, y: number): void => {
    px(ctx, x, y + 1, 3, 1, '#8f7050');
    px(ctx, x, y, 3, 1, '#c8b294');
    px(ctx, x + 1, y, 1, 1, '#ded0b8');
  };
  pebble(3, 4);
  pebble(10, 11);
  // Moss creeping in from one corner so the path meets the grass.
  px(ctx, 0, 0, 2, 1, 'rgba(126,164,74,0.55)');
  px(ctx, 0, 1, 1, 2, 'rgba(126,164,74,0.4)');
}

function drawPlayer(
  ctx: Ctx,
  dir: 'down' | 'up' | 'left' | 'right',
  frame: number,
  look: AppearanceSave = APPEARANCE_DEFAULT
): void {
  px(ctx, 0, 0, 16, 24, 'rgba(0,0,0,0)');
  const skin = SKIN_TONES[look.skin] ?? SKIN_TONES[0];
  const skinDark = shadeHex(skin, -24);
  const hairStyle = HAIR_STYLES[look.hairStyle ?? 0] ? (look.hairStyle ?? 0) : 0;
  const hair = HAIR_COLORS[look.hair] ?? HAIR_COLORS[0];
  const hairLight = shadeHex(hair, 20);
  const hairDark = shadeHex(hair, -26);
  const eye = EYE_COLORS[look.eye ?? 0] ?? EYE_COLORS[0];
  const eyeLight = shadeHex(eye, 45);
  const eyeStyle = EYE_STYLES[look.eyeStyle ?? 0] ? (look.eyeStyle ?? 0) : 0;
  const face = FACE_DETAILS[look.face ?? 0] ? (look.face ?? 0) : 0;
  const facialHair = FACIAL_HAIR[look.facialHair ?? 0] ? (look.facialHair ?? 0) : 0;
  const build = BUILDS[look.build ?? 1] ? (look.build ?? 1) : 1;
  const freckle = shadeHex(skin, -32);
  const blush = shadeHex(skin, 20);
  const vitiligo = shadeHex(skin, 28);
  const scar = shadeHex(skin, 14);
  const shirt = SHIRT_COLORS[look.shirt] ?? SHIRT_COLORS[0];
  const shirtDark = shadeHex(shirt, -30);
  const pattern = SHIRT_PATTERNS[look.pattern ?? 0] ? (look.pattern ?? 0) : 0;
  const patternColor = shadeHex(shirt, -34);
  const patternLight = shadeHex(shirt, 24);
  const outfit = OUTFIT_STYLES[look.outfit ?? 0] ? (look.outfit ?? 0) : 0;
  const pants = PANTS_COLORS[look.pants ?? 0] ?? PANTS_COLORS[0];
  const pantsDark = shadeHex(pants, -28);
  const apron = '#d9cdb0';
  const apronDark = shadeHex(apron, -18);
  const boot = BOOT_COLORS[look.boots ?? 0] ?? BOOT_COLORS[0];
  const bootDark = shadeHex(boot, -22);
  const accessory = ACCESSORIES[look.accessory ?? 0] ? (look.accessory ?? 0) : 0;
  const legacyHatStyle = look.hat >= 0 ? 1 : 0;
  const hatStyle = HAT_STYLES[look.hatStyle ?? legacyHatStyle]
    ? (look.hatStyle ?? legacyHatStyle)
    : 0;
  const hatOn = hatStyle > 0 && look.hat >= 0 && look.hat < HAT_COLORS.length;
  const hat = hatOn ? HAT_COLORS[look.hat] : '';
  const hatDark = hatOn ? shadeHex(hat, -28) : '';
  const hatLight = hatOn ? shadeHex(hat, 20) : '';
  const scarf = '#c25a44';
  const scarfLight = shadeHex(scarf, 20);
  const bandana = '#b84a3a';
  const bandanaLight = shadeHex(bandana, 20);
  const band = '#c85a4a';
  const bandLight = shadeHex(band, 20);
  const gold = '#e0b34a';
  const goldDark = '#a8742a';
  const glass = '#2a1a0a';
  const stride = frame === 0 ? 0 : frame === 1 ? 1 : -1;

  const drawEye = (x: number, y: number, wink: boolean, side = false): void => {
    if (eyeStyle === 1) {
      px(ctx, x, y, 1, 2, eye);
      px(ctx, x, y, 1, 1, eyeLight);
    } else if (eyeStyle === 2) {
      px(ctx, x, y, side ? 1 : 2, 1, eye);
    } else if (eyeStyle === 3 && wink) {
      px(ctx, x, y, side ? 1 : 2, 1, eye);
    } else if (eyeStyle === 4) {
      // sparkle: a dark eye with a bright corner glint
      px(ctx, x, y, side ? 1 : 2, 2, eye);
      px(ctx, x, y, 1, 1, '#ffffff');
    } else if (eyeStyle === 5) {
      // calm: a soft half-lidded line above a slim iris
      px(ctx, x, y, side ? 1 : 2, 1, eyeLight);
      px(ctx, x, y + 1, 1, 1, eye);
    } else {
      px(ctx, x, y, 1, 1, eye);
    }
  };

  const drawPattern = (side: boolean): void => {
    if (pattern === 0) return;
    if (pattern === 1) {
      px(ctx, 5, 13, 6, 1, patternColor);
      px(ctx, 5, 16, 6, 1, patternColor);
    } else if (pattern === 2) {
      px(ctx, 5, 12, 1, 1, patternColor);
      px(ctx, 7, 12, 1, 1, patternColor);
      px(ctx, 9, 12, 1, 1, patternColor);
      px(ctx, 6, 13, 1, 1, patternColor);
      px(ctx, 8, 13, 1, 1, patternColor);
      px(ctx, 10, 13, 1, 1, patternColor);
    } else if (pattern === 3) {
      const pocketX = side ? 6 : 8;
      px(ctx, pocketX, 13, 2, 2, patternLight);
      px(ctx, pocketX, 13, 2, 1, patternColor);
    } else {
      px(ctx, 7, 12, 1, 1, patternLight);
      px(ctx, 6, 13, 1, 1, patternLight);
      px(ctx, 7, 13, 2, 1, patternLight);
      px(ctx, 8, 13, 1, 1, patternLight);
      px(ctx, 7, 14, 1, 1, patternLight);
    }
  };

  const drawOutfit = (side: boolean): void => {
    if (outfit === 1) {
      if (side) {
        px(ctx, 7, 14, 3, 4, apron);
        px(ctx, 7, 14, 3, 1, apronDark);
      } else {
        px(ctx, 6, 12, 4, 6, apron);
        px(ctx, 6, 12, 4, 1, apronDark);
        px(ctx, 6, 12, 1, 2, apronDark);
        px(ctx, 9, 12, 1, 2, apronDark);
      }
    } else if (outfit === 2) {
      if (side) {
        px(ctx, 8, 12, 3, 6, pants);
        px(ctx, 10, 12, 1, 6, pantsDark);
      } else {
        px(ctx, 5, 12, 2, 6, pants);
        px(ctx, 9, 12, 2, 6, pants);
        px(ctx, 5, 12, 1, 6, pantsDark);
        px(ctx, 10, 12, 1, 6, pantsDark);
        px(ctx, 7, 12, 2, 1, shirt);
      }
    } else if (outfit === 3) {
      if (side) {
        px(ctx, 5, 15, 6, 4, shirt);
        px(ctx, 5, 15, 1, 4, shirtDark);
        px(ctx, 5, 17, 6, 1, pantsDark);
      } else {
        px(ctx, 5, 15, 6, 4, shirt);
        px(ctx, 7, 15, 2, 4, shirtDark);
        px(ctx, 5, 17, 6, 1, pantsDark);
      }
    } else if (outfit === 4) {
      px(ctx, 5, 17, 6, 2, pants);
      px(ctx, 5, 17, 6, 1, pantsDark);
    } else if (side) {
      px(ctx, 6, 12, 1, 3, pants);
    } else {
      px(ctx, 6, 12, 1, 3, pants);
      px(ctx, 9, 12, 1, 3, pants);
      px(ctx, 6, 12, 1, 1, pantsDark);
      px(ctx, 9, 12, 1, 1, pantsDark);
    }
  };

  if (dir === 'left' || dir === 'right') {
    const flip = dir === 'left' ? -1 : 1;
    const eyeX = 9 + Math.max(0, flip);
    // legs
    px(ctx, 6 + (frame === 1 ? 1 : 0), 19, 2, 4, boot);
    px(ctx, 9 - (frame === 2 ? 1 : 0), 19, 2, 4, boot);
    // body
    px(ctx, 5, 12, 6, 8, shirt);
    px(ctx, 5, 15, 6, 4, pants);
    px(ctx, 5, 15, 6, 1, pantsDark);
    px(ctx, 5, 12, 1, 8, shirtDark);
    drawPattern(true);
    drawOutfit(true);
    if (build === 0) {
      ctx.clearRect(5, 12, 1, 8);
      ctx.clearRect(10, 12, 1, 8);
    } else if (build === 2) {
      px(ctx, 4, 12, 1, 3, shirt);
      px(ctx, 4, 15, 1, 5, pants);
      px(ctx, 11, 12, 1, 3, shirt);
      px(ctx, 11, 15, 1, 5, pants);
      px(ctx, 5, 19, 1, 4, boot);
      px(ctx, 11, 19, 1, 4, boot);
    }
    // arm
    px(ctx, 8 + flip, 13, 2, 4, skin);
    px(ctx, 8 + flip, 13, 1, 4, skinDark);
    // head
    px(ctx, 5, 6, 6, 6, skin);
    px(ctx, 5, 6, 1, 6, skinDark);
    drawEye(eyeX, 8, true, true);
    // hair
    if (hairStyle === 0) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 11, 6, 1, 3, hair);
    } else if (hairStyle === 1) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 9, 2, 2, 2, hair);
      px(ctx, 4, 4, 2, 1, hairDark);
      px(ctx, 11, 6, 1, 3, hair);
    } else if (hairStyle === 2) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 11, 6, 2, 8, hair);
      px(ctx, 12, 9, 1, 4, hairDark);
    } else if (hairStyle === 3) {
      px(ctx, 5, 4, 6, 1, hair);
      px(ctx, 7, 2, 3, 3, hair);
      px(ctx, 8, 2, 1, 1, hairLight);
      px(ctx, 11, 6, 1, 3, hair);
    } else if (hairStyle === 4) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 11, 6, 1, 8, hair);
      px(ctx, 11, 9, 1, 1, hairDark);
      px(ctx, 11, 12, 1, 1, hairDark);
      px(ctx, 11, 14, 1, 1, '#d9a94f');
    } else if (hairStyle === 6) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 11, 6, 2, 6, hair);
      px(ctx, 12, 9, 1, 4, hairDark);
      px(ctx, 12, 6, 1, 1, hairLight);
      px(ctx, 11, 7, 1, 1, gold);
    } else if (hairStyle === 7) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 3, 5, 1, 3, hair);
      px(ctx, 12, 5, 1, 3, hair);
      px(ctx, 4, 3, 2, 2, hair);
      px(ctx, 10, 3, 2, 2, hair);
      px(ctx, 4, 2, 1, 1, hairLight);
      px(ctx, 11, 2, 1, 1, hairLight);
    } else if (hairStyle === 8) {
      px(ctx, 7, 1, 2, 5, hair);
      px(ctx, 7, 1, 2, 1, hairLight);
      px(ctx, 6, 4, 4, 1, hairDark);
      px(ctx, 7, 0, 1, 1, hair);
      px(ctx, 9, 0, 1, 1, hair);
    } else if (hairStyle === 9) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 4, 6, 1, 5, hair);
      px(ctx, 11, 6, 1, 5, hair);
      px(ctx, 4, 3, 2, 1, hair);
      px(ctx, 10, 3, 2, 1, hair);
      px(ctx, 5, 5, 6, 1, hairDark);
    } else if (hairStyle === 10) {
      px(ctx, 3, 3, 10, 3, hair);
      px(ctx, 2, 5, 1, 3, hair);
      px(ctx, 13, 5, 1, 3, hair);
      px(ctx, 4, 2, 3, 1, hairLight);
      px(ctx, 10, 2, 2, 1, hair);
      px(ctx, 3, 6, 1, 1, hairDark);
      px(ctx, 12, 6, 1, 1, hairDark);
    } else if (hairStyle === 11) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 4, 6, 1, 4, hair);
      px(ctx, 11, 6, 1, 4, hair);
      px(ctx, 5, 3, 2, 1, hair);
      px(ctx, 9, 3, 2, 1, hair);
      px(ctx, 3, 5, 1, 1, hairDark);
      px(ctx, 12, 5, 1, 1, hairDark);
    } else if (hairStyle === 12) {
      px(ctx, 5, 4, 6, 1, hair);
      px(ctx, 4, 4, 2, 2, hair);
      px(ctx, 9, 3, 3, 1, hair);
      px(ctx, 11, 6, 1, 2, hair);
      px(ctx, 5, 2, 2, 1, hairLight);
    } else if (hairStyle === 13) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 4, 6, 1, 8, hair);
      px(ctx, 6, 6, 1, 7, hair);
      px(ctx, 9, 6, 1, 8, hair);
      px(ctx, 11, 6, 1, 7, hair);
      px(ctx, 4, 9, 1, 1, gold);
      px(ctx, 6, 12, 1, 1, gold);
      px(ctx, 9, 9, 1, 1, gold);
      px(ctx, 11, 11, 1, 1, gold);
      px(ctx, 4, 8, 1, 1, hairDark);
      px(ctx, 6, 9, 1, 1, hairDark);
    } else if (hairStyle === 14) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 7, 1, 3, 2, hair);
      px(ctx, 6, 2, 4, 2, hair);
      px(ctx, 8, 1, 1, 1, hairLight);
      px(ctx, 11, 6, 1, 2, hair);
    } else if (hairStyle === 15) {
      px(ctx, 5, 3, 6, 2, hair);
      px(ctx, 9, 2, 3, 1, hair);
      px(ctx, 11, 4, 1, 1, hairDark);
    }
    // face details
    if (face === 1) {
      px(ctx, eyeX - 1, 9, 1, 1, freckle);
      px(ctx, eyeX, 9, 1, 1, freckle);
      px(ctx, eyeX + 1, 10, 1, 1, freckle);
    } else if (face === 2) {
      px(ctx, eyeX - 1, 9, 1, 1, blush);
      px(ctx, eyeX, 9, 1, 1, blush);
    } else if (face === 3) {
      px(ctx, 9, 7, 1, 1, scar);
      px(ctx, 8, 8, 1, 1, scar);
      px(ctx, 9, 9, 1, 1, hairDark);
    } else if (face === 4) {
      px(ctx, eyeX - 2, 7, 1, 2, vitiligo);
      px(ctx, 6, 10, 1, 1, vitiligo);
      px(ctx, 9, 8, 1, 1, vitiligo);
    } else if (face === 5) {
      // a single beauty mark above one cheek
      px(ctx, 8, 9, 1, 1, freckle);
    } else if (face === 6) {
      // dimples: a darker pinch at the corners of the smile
      px(ctx, 5, 9, 1, 1, freckle);
      px(ctx, 9, 9, 1, 1, freckle);
    }
    // facial hair
    if (facialHair === 1) {
      px(ctx, 6, 9, 4, 1, freckle);
      px(ctx, 7, 10, 3, 1, hairDark);
    } else if (facialHair === 2) {
      px(ctx, 6, 9, 4, 1, hair);
      px(ctx, 7, 9, 2, 1, hairDark);
    } else if (facialHair === 3) {
      px(ctx, 6, 9, 4, 1, hair);
      px(ctx, 7, 9, 2, 1, hairDark);
      px(ctx, 8, 10, 2, 1, hair);
    } else if (facialHair === 4) {
      px(ctx, 5, 9, 6, 2, hair);
      px(ctx, 6, 11, 4, 1, hairDark);
      px(ctx, 5, 8, 1, 2, hair);
    } else if (facialHair === 5) {
      px(ctx, 4, 6, 1, 4, hair);
      px(ctx, 11, 6, 1, 4, hair);
      px(ctx, 4, 6, 1, 1, hairDark);
    }
    // accessories
    if (accessory === 1) {
      px(ctx, eyeX - 1, 8, 1, 1, glass);
      px(ctx, eyeX + 1, 8, 1, 1, glass);
      px(ctx, eyeX, 7, 1, 1, glass);
    } else if (accessory === 2) {
      px(ctx, 5, 11, 6, 1, scarf);
      px(ctx, 11, 12, 1, 4, scarf);
      px(ctx, 11, 12, 1, 1, scarfLight);
    } else if (accessory === 3) {
      px(ctx, 4, 4, 8, 2, bandana);
      px(ctx, 5, 4, 6, 1, bandanaLight);
      px(ctx, 11, 5, 2, 2, bandana);
    } else if (accessory === 4) {
      const fx = dir === 'left' ? 4 : 11;
      px(ctx, fx, 6, 1, 1, '#f2c86a');
      px(ctx, fx - 1, 7, 1, 1, '#f2c86a');
      px(ctx, fx + 1, 7, 1, 1, '#f2c86a');
      px(ctx, fx, 8, 1, 1, '#c85a6a');
    } else if (accessory === 5) {
      const ex = dir === 'left' ? 11 : 4;
      px(ctx, ex, 9, 1, 1, gold);
      px(ctx, ex, 10, 1, 1, goldDark);
    } else if (accessory === 6) {
      px(ctx, 5, 5, 6, 1, band);
      px(ctx, 5, 5, 2, 1, bandLight);
    } else if (accessory === 7) {
      px(ctx, 6, 11, 3, 1, gold);
      px(ctx, 7, 12, 1, 1, goldDark);
    } else if (accessory === 8) {
      const beltX = build === 0 ? 6 : build === 2 ? 4 : 5;
      const beltW = build === 0 ? 4 : build === 2 ? 8 : 6;
      px(ctx, beltX, 15, beltW, 1, '#4a3020');
      px(ctx, 7, 15, 1, 1, gold);
    } else if (accessory === 9) {
      px(ctx, eyeX, 7, 1, 1, glass);
      px(ctx, eyeX - 1, 8, 1, 1, glass);
      px(ctx, eyeX + 1, 8, 1, 1, glass);
      px(ctx, eyeX, 9, 1, 1, glass);
    } else if (accessory === 10) {
      px(ctx, eyeX - 1, 7, 3, 1, glass);
      px(ctx, eyeX - 1, 9, 3, 1, glass);
      px(ctx, eyeX - 1, 8, 1, 1, glass);
      px(ctx, eyeX + 1, 8, 1, 1, glass);
    } else if (accessory === 11) {
      px(ctx, eyeX - 1, 8, 3, 1, glass);
      px(ctx, eyeX, 8, 1, 1, '#6a7a8a');
    } else if (accessory === 12) {
      const ear = dir === 'left' ? 11 : 4;
      px(ctx, ear, 9, 1, 1, '#d8b388');
      px(ctx, ear, 10, 1, 1, '#b88a5a');
      px(ctx, ear + (dir === 'left' ? -1 : 1), 10, 1, 1, '#d8b388');
    } else if (accessory === 13) {
      px(ctx, eyeX, 8, 2, 2, '#2a2a2a');
      px(ctx, 5, 7, 6, 1, '#2a2a2a');
      px(ctx, eyeX, 8, 1, 1, '#4a4a4a');
    }
    // hat
    if (hatOn) {
      if (hatStyle === 2) {
        px(ctx, 4, 4, 8, 2, hatDark);
        px(ctx, 5, 2, 6, 2, hat);
        px(ctx, 7, 2, 2, 1, hatLight);
        px(ctx, 11, 4, 2, 1, hatDark);
      } else if (hatStyle === 3) {
        px(ctx, 4, 4, 8, 2, hatDark);
        px(ctx, 5, 2, 6, 2, hat);
        px(ctx, 5, 3, 6, 1, hatLight);
        px(ctx, 7, 0, 2, 2, hatDark);
      } else if (hatStyle === 4) {
        px(ctx, 2, 4, 12, 2, hatDark);
        px(ctx, 5, 1, 6, 3, hat);
        px(ctx, 5, 1, 6, 1, hatLight);
        px(ctx, 2, 4, 12, 1, hatLight);
        px(ctx, 5, 3, 6, 1, hatDark);
        px(ctx, 12, 5, 2, 1, hatDark);
      } else if (hatStyle === 5) {
        px(ctx, 4, 3, 8, 2, hat);
        px(ctx, 3, 4, 8, 1, hatDark);
        px(ctx, 5, 3, 6, 1, hatLight);
        px(ctx, 8, 1, 1, 1, hatDark);
      } else if (hatStyle === 6) {
        px(ctx, 4, 3, 8, 3, hat);
        px(ctx, 4, 3, 8, 1, hatLight);
        px(ctx, 3, 5, 2, 6, hatDark);
        px(ctx, 11, 5, 2, 7, hat);
        px(ctx, 11, 11, 2, 4, hatDark);
      } else if (hatStyle === 7) {
        px(ctx, 4, 2, 8, 4, hat);
        px(ctx, 5, 1, 6, 2, hatLight);
        px(ctx, 4, 4, 8, 1, hatDark);
        px(ctx, 9, 1, 2, 1, hat);
        px(ctx, 11, 5, 1, 2, hatDark);
      } else {
        px(ctx, 3, 4, 10, 2, hatDark);
        px(ctx, 5, 2, 6, 3, hat);
        px(ctx, 5, 2, 6, 1, hatLight);
        px(ctx, 3, 4, 10, 1, hatLight);
        px(ctx, 11, 5, 2, 1, hatDark);
      }
    }
  } else {
    // legs
    px(ctx, 6, 19, 2, 4, boot);
    px(ctx, 9, 19, 2, 4, boot);
    if (frame !== 0) {
      px(ctx, 6 + (stride > 0 ? 1 : 0), 19, 2, 1, bootDark);
      px(ctx, 9 + (stride < 0 ? -1 : 0), 21, 2, 2, boot);
    }
    // body
    px(ctx, 5, 12, 6, 8, shirt);
    px(ctx, 5, 15, 6, 4, pants);
    px(ctx, 5, 15, 6, 1, pantsDark);
    px(ctx, 7, 12, 2, 3, shirtDark);
    drawPattern(false);
    drawOutfit(false);
    if (build === 0) {
      ctx.clearRect(5, 12, 1, 8);
      ctx.clearRect(10, 12, 1, 8);
      ctx.clearRect(4, 13, 1, 4);
      ctx.clearRect(11, 13, 1, 4);
    } else if (build === 2) {
      px(ctx, 4, 12, 1, 3, shirt);
      px(ctx, 4, 15, 1, 5, pants);
      px(ctx, 11, 12, 1, 3, shirt);
      px(ctx, 11, 15, 1, 5, pants);
      px(ctx, 5, 19, 1, 4, boot);
      px(ctx, 11, 19, 1, 4, boot);
    }
    // arms
    if (build === 0) {
      px(ctx, 5, 13, 1, 4, skin);
      px(ctx, 10, 13, 1, 4, skin);
    } else if (build === 2) {
      px(ctx, 3, 13, 2, 4, skin);
      px(ctx, 11, 13, 2, 4, skin);
      px(ctx, 3, 13, 1, 4, skinDark);
    } else {
      px(ctx, 4, 13, 2, 4, skin);
      px(ctx, 11, 13, 2, 4, skin);
      px(ctx, 4, 13, 1, 4, skinDark);
    }
    // head
    px(ctx, 5, 6, 6, 6, skin);
    px(ctx, 5, 6, 1, 6, skinDark);
    if (dir === 'down') {
      if (face === 1) {
        px(ctx, 6, 9, 1, 1, freckle);
        px(ctx, 7, 9, 1, 1, freckle);
        px(ctx, 9, 9, 1, 1, freckle);
      } else if (face === 2) {
        px(ctx, 6, 9, 1, 1, blush);
        px(ctx, 9, 9, 1, 1, blush);
      } else if (face === 3) {
        px(ctx, 9, 7, 1, 1, scar);
        px(ctx, 8, 8, 1, 1, scar);
        px(ctx, 9, 9, 1, 1, hairDark);
      } else if (face === 4) {
        px(ctx, 10, 7, 2, 1, vitiligo);
        px(ctx, 10, 8, 1, 1, vitiligo);
        px(ctx, 6, 10, 1, 1, vitiligo);
        px(ctx, 9, 9, 1, 1, vitiligo);
      } else if (face === 5) {
        px(ctx, 8, 9, 1, 1, freckle);
      } else if (face === 6) {
        px(ctx, 6, 10, 1, 1, freckle);
        px(ctx, 9, 10, 1, 1, freckle);
      }
      if (facialHair === 4) {
        px(ctx, 5, 9, 1, 2, hair);
        px(ctx, 10, 9, 1, 2, hair);
        px(ctx, 6, 10, 4, 1, hair);
        px(ctx, 6, 11, 4, 1, hairDark);
      } else if (facialHair === 1) {
        px(ctx, 5, 9, 1, 1, hairDark);
        px(ctx, 10, 9, 1, 1, hairDark);
        px(ctx, 6, 10, 4, 1, hairDark);
      } else if (facialHair === 2) {
        px(ctx, 6, 9, 4, 1, hair);
        px(ctx, 7, 9, 2, 1, hairDark);
      } else if (facialHair === 3) {
        px(ctx, 6, 9, 4, 1, hair);
        px(ctx, 7, 9, 2, 1, hairDark);
        px(ctx, 7, 11, 2, 1, hair);
      } else if (facialHair === 5) {
        px(ctx, 5, 6, 1, 3, hair);
        px(ctx, 10, 6, 1, 3, hair);
        px(ctx, 5, 6, 1, 1, hairDark);
      }
      drawEye(6, 8, false);
      drawEye(9, 8, true);
      px(ctx, 7, 10, 2, 1, '#c88a72');
    }
    // hair
    if (hairStyle === 1) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 8, 2, 2, 2, hair);
      px(ctx, 4, 4, 2, 1, hairDark);
      if (dir === 'up') px(ctx, 6, 7, 4, 2, hair);
    } else if (hairStyle === 2) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 4, 6, 1, 7, hair);
      px(ctx, 11, 6, 1, 7, hair);
      if (dir === 'up') px(ctx, 5, 7, 6, 4, hair);
    } else if (hairStyle === 3) {
      px(ctx, 5, 4, 6, 1, hair);
      px(ctx, 7, 2, 3, 3, hair);
      px(ctx, 8, 2, 1, 1, hairLight);
      if (dir === 'up') px(ctx, 6, 7, 4, 1, hair);
    } else if (hairStyle === 4) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 4, 6, 1, 9, hair);
      px(ctx, 11, 6, 1, 9, hair);
      px(ctx, 4, 9, 1, 1, hairDark);
      px(ctx, 4, 12, 1, 1, hairDark);
      px(ctx, 11, 9, 1, 1, hairDark);
      px(ctx, 11, 12, 1, 1, hairDark);
      px(ctx, 4, 14, 1, 1, '#d9a94f');
      px(ctx, 11, 14, 1, 1, '#d9a94f');
      if (dir === 'up') px(ctx, 6, 7, 4, 2, hair);
    } else if (hairStyle === 6) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 4, 6, 1, 4, hair);
      px(ctx, 11, 6, 1, 4, hair);
      if (dir === 'up') {
        px(ctx, 7, 6, 2, 8, hair);
        px(ctx, 7, 12, 2, 2, hairDark);
        px(ctx, 7, 7, 2, 1, gold);
      } else {
        px(ctx, 12, 6, 1, 7, hair);
        px(ctx, 12, 9, 1, 4, hairDark);
        px(ctx, 12, 7, 1, 1, gold);
      }
    } else if (hairStyle === 7) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 3, 5, 1, 3, hair);
      px(ctx, 12, 5, 1, 3, hair);
      px(ctx, 4, 3, 2, 2, hair);
      px(ctx, 10, 3, 2, 2, hair);
      px(ctx, 4, 2, 1, 1, hairLight);
      px(ctx, 10, 2, 1, 1, hairLight);
      if (dir === 'up') px(ctx, 5, 6, 6, 3, hair);
    } else if (hairStyle === 8) {
      px(ctx, 7, 1, 2, 5, hair);
      px(ctx, 7, 1, 2, 1, hairLight);
      px(ctx, 6, 4, 4, 1, hairDark);
      px(ctx, 7, 0, 1, 1, hair);
      px(ctx, 9, 0, 1, 1, hair);
      if (dir === 'up') px(ctx, 7, 5, 2, 4, hair);
    } else if (hairStyle === 9) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 4, 6, 1, 5, hair);
      px(ctx, 11, 6, 1, 5, hair);
      px(ctx, 4, 3, 2, 1, hair);
      px(ctx, 10, 3, 2, 1, hair);
      px(ctx, 5, 5, 6, 1, hairDark);
      if (dir === 'up') px(ctx, 5, 6, 6, 4, hair);
    } else if (hairStyle === 10) {
      px(ctx, 3, 3, 10, 3, hair);
      px(ctx, 2, 5, 1, 3, hair);
      px(ctx, 13, 5, 1, 3, hair);
      px(ctx, 4, 2, 3, 1, hairLight);
      px(ctx, 10, 2, 2, 1, hair);
      px(ctx, 3, 6, 1, 1, hairDark);
      px(ctx, 12, 6, 1, 1, hairDark);
      if (dir === 'up') px(ctx, 4, 6, 8, 4, hair);
    } else if (hairStyle === 11) {
      px(ctx, 4, 4, 8, 2, hair);
      px(ctx, 4, 6, 1, 4, hair);
      px(ctx, 11, 6, 1, 4, hair);
      px(ctx, 5, 3, 2, 1, hair);
      px(ctx, 9, 3, 2, 1, hair);
      px(ctx, 3, 5, 1, 1, hairDark);
      px(ctx, 12, 5, 1, 1, hairDark);
      if (dir === 'up') px(ctx, 5, 6, 6, 3, hair);
    } else if (hairStyle === 12) {
      px(ctx, 5, 4, 6, 1, hair);
      px(ctx, 4, 4, 2, 2, hair);
      px(ctx, 9, 3, 3, 1, hair);
      px(ctx, 5, 5, 6, 1, hairDark);
      if (dir === 'up') px(ctx, 5, 5, 6, 2, hair);
    } else if (hairStyle === 13) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 4, 6, 1, 8, hair);
      px(ctx, 6, 6, 1, 7, hair);
      px(ctx, 9, 6, 1, 8, hair);
      px(ctx, 11, 6, 1, 7, hair);
      px(ctx, 4, 9, 1, 1, gold);
      px(ctx, 6, 12, 1, 1, gold);
      px(ctx, 9, 9, 1, 1, gold);
      px(ctx, 11, 11, 1, 1, gold);
      px(ctx, 4, 8, 1, 1, hairDark);
      px(ctx, 6, 9, 1, 1, hairDark);
      if (dir === 'up') px(ctx, 5, 6, 6, 4, hair);
    } else if (hairStyle === 14) {
      px(ctx, 5, 4, 6, 2, hair);
      px(ctx, 7, 1, 3, 2, hair);
      px(ctx, 6, 2, 4, 2, hair);
      px(ctx, 8, 1, 1, 1, hairLight);
      if (dir === 'up') px(ctx, 6, 6, 4, 2, hair);
    } else if (hairStyle === 15) {
      px(ctx, 5, 3, 6, 2, hair);
      px(ctx, 9, 2, 3, 1, hair);
      px(ctx, 11, 4, 1, 1, hairDark);
      if (dir === 'up') px(ctx, 6, 5, 4, 2, hair);
    } else if (hairStyle === 5) {
      if (dir === 'down') px(ctx, 7, 5, 2, 1, shadeHex(skin, 14));
    } else {
      px(ctx, 5, 4, 6, 2, hair);
      if (dir === 'up') px(ctx, 6, 7, 4, 2, hair);
    }
    // accessories
    if (accessory === 1 && dir === 'down') {
      px(ctx, 5, 8, 1, 1, glass);
      px(ctx, 7, 8, 1, 1, glass);
      px(ctx, 8, 8, 1, 1, glass);
      px(ctx, 10, 8, 1, 1, glass);
      px(ctx, 6, 7, 1, 1, glass);
      px(ctx, 9, 7, 1, 1, glass);
    } else if (accessory === 2) {
      px(ctx, 5, 11, 6, 1, scarf);
      px(ctx, 10, 12, 2, 3, scarf);
      px(ctx, 10, 12, 1, 3, scarfLight);
      px(ctx, 6, 11, 3, 1, scarfLight);
    } else if (accessory === 3) {
      px(ctx, 4, 4, 8, 2, bandana);
      px(ctx, 5, 4, 6, 1, bandanaLight);
      px(ctx, 11, 5, 2, 2, bandana);
    } else if (accessory === 4) {
      px(ctx, 4, 6, 1, 1, '#f2c86a');
      px(ctx, 3, 7, 1, 1, '#f2c86a');
      px(ctx, 5, 7, 1, 1, '#f2c86a');
      px(ctx, 4, 8, 1, 1, '#c85a6a');
    } else if (accessory === 5) {
      px(ctx, 4, 9, 1, 1, gold);
      px(ctx, 4, 10, 1, 1, goldDark);
      px(ctx, 11, 9, 1, 1, gold);
      px(ctx, 11, 10, 1, 1, goldDark);
    } else if (accessory === 6) {
      px(ctx, 5, 5, 6, 1, band);
      px(ctx, 5, 5, 2, 1, bandLight);
    } else if (accessory === 7) {
      px(ctx, 6, 11, 4, 1, gold);
      px(ctx, 7, 12, 1, 1, goldDark);
    } else if (accessory === 8) {
      const beltX = build === 0 ? 6 : build === 2 ? 4 : 5;
      const beltW = build === 0 ? 4 : build === 2 ? 8 : 6;
      px(ctx, beltX, 15, beltW, 1, '#4a3020');
      px(ctx, 7, 15, 1, 1, gold);
    } else if (accessory === 9) {
      if (dir === 'up') {
        px(ctx, 4, 8, 1, 2, glass);
        px(ctx, 11, 8, 1, 2, glass);
      } else {
        px(ctx, 6, 7, 1, 1, glass);
        px(ctx, 5, 8, 1, 1, glass);
        px(ctx, 7, 8, 1, 1, glass);
        px(ctx, 6, 9, 1, 1, glass);
        px(ctx, 9, 7, 1, 1, glass);
        px(ctx, 8, 8, 1, 1, glass);
        px(ctx, 10, 8, 1, 1, glass);
        px(ctx, 9, 9, 1, 1, glass);
      }
    } else if (accessory === 10) {
      if (dir === 'up') {
        px(ctx, 4, 7, 1, 3, glass);
        px(ctx, 11, 7, 1, 3, glass);
      } else {
        px(ctx, 5, 7, 3, 1, glass);
        px(ctx, 5, 9, 3, 1, glass);
        px(ctx, 5, 8, 1, 1, glass);
        px(ctx, 7, 8, 1, 1, glass);
        px(ctx, 8, 7, 3, 1, glass);
        px(ctx, 8, 9, 3, 1, glass);
        px(ctx, 8, 8, 1, 1, glass);
        px(ctx, 10, 8, 1, 1, glass);
      }
    } else if (accessory === 11) {
      if (dir === 'up') {
        px(ctx, 4, 8, 1, 1, glass);
        px(ctx, 11, 8, 1, 1, glass);
      } else {
        px(ctx, 5, 7, 3, 1, glass);
        px(ctx, 8, 7, 3, 1, glass);
        px(ctx, 5, 8, 3, 1, glass);
        px(ctx, 8, 8, 3, 1, glass);
        px(ctx, 6, 8, 1, 1, '#6a7a8a');
        px(ctx, 9, 8, 1, 1, '#6a7a8a');
      }
    } else if (accessory === 12) {
      px(ctx, 4, 9, 1, 1, '#d8b388');
      px(ctx, 4, 10, 1, 1, '#b88a5a');
      px(ctx, 5, 10, 1, 1, '#d8b388');
      px(ctx, 11, 9, 1, 1, '#d8b388');
      px(ctx, 11, 10, 1, 1, '#b88a5a');
      px(ctx, 10, 10, 1, 1, '#d8b388');
    } else if (accessory === 13) {
      px(ctx, 5, 7, 6, 1, '#2a2a2a');
      if (dir !== 'up') {
        px(ctx, 9, 8, 2, 2, '#2a2a2a');
        px(ctx, 9, 8, 1, 1, '#4a4a4a');
      }
    }
    // hat
    if (hatOn) {
      if (hatStyle === 2) {
        px(ctx, 4, 4, 8, 2, hatDark);
        px(ctx, 5, 2, 6, 2, hat);
        px(ctx, 7, 2, 2, 1, hatLight);
        if (dir === 'down') px(ctx, 5, 5, 6, 1, hatDark);
      } else if (hatStyle === 3) {
        px(ctx, 4, 4, 8, 2, hatDark);
        px(ctx, 5, 2, 6, 2, hat);
        px(ctx, 5, 3, 6, 1, hatLight);
        px(ctx, 7, 0, 2, 2, hatDark);
      } else if (hatStyle === 4) {
        px(ctx, 2, 4, 12, 2, hatDark);
        px(ctx, 4, 2, 8, 3, hat);
        px(ctx, 4, 2, 8, 1, hatLight);
        px(ctx, 2, 4, 12, 1, hatLight);
        if (dir === 'down') px(ctx, 4, 5, 8, 1, hatDark);
      } else if (hatStyle === 5) {
        px(ctx, 4, 3, 8, 2, hat);
        px(ctx, 3, 4, 8, 1, hatDark);
        px(ctx, 5, 3, 6, 1, hatLight);
        px(ctx, 8, 1, 1, 1, hatDark);
      } else if (hatStyle === 6) {
        px(ctx, 4, 3, 8, 3, hat);
        px(ctx, 4, 3, 8, 1, hatLight);
        px(ctx, 3, 5, 2, 7, hatDark);
        px(ctx, 11, 5, 2, 7, hat);
        if (dir === 'up') {
          px(ctx, 4, 6, 8, 6, hat);
          px(ctx, 4, 12, 2, 3, hatDark);
          px(ctx, 10, 12, 2, 3, hat);
        } else {
          px(ctx, 3, 11, 2, 4, hatDark);
          px(ctx, 11, 11, 2, 4, hat);
        }
      } else if (hatStyle === 7) {
        px(ctx, 4, 2, 8, 4, hat);
        px(ctx, 5, 1, 6, 2, hatLight);
        px(ctx, 4, 4, 8, 1, hatDark);
        px(ctx, 9, 1, 2, 1, hat);
        if (dir === 'up') px(ctx, 4, 5, 8, 2, hat);
      } else {
        px(ctx, 3, 4, 10, 2, hatDark);
        px(ctx, 5, 2, 6, 3, hat);
        px(ctx, 5, 2, 6, 1, hatLight);
        px(ctx, 3, 4, 10, 1, hatLight);
        if (dir === 'down') px(ctx, 5, 5, 6, 1, hatDark);
      }
    }
  }
}


function drawNpc(ctx: Ctx, def: NpcDef, frame: number): void {
  px(ctx, 0, 0, 16, 24, 'rgba(0,0,0,0)');
  const hair = hex(def.colors[0] ?? 0x6a5a4a);
  const shirt = hex(def.colors[1] ?? 0x6a9a5a);
  const accent = hex(def.colors[2] ?? 0x8a5a3a);
  const skin = '#f0c9a0';
  const skinDark = '#d8a878';
  const boot = '#4a3a2a';
  const bob = frame % 2;
  px(ctx, 6, 20 - bob, 2, 4, boot);
  px(ctx, 9, 20 + bob, 2, 4 - bob, boot);
  px(ctx, 5, 12, 6, 8, shirt);
  px(ctx, 5, 15, 6, 2, accent);
  px(ctx, 4, 13, 2, 4, skin);
  px(ctx, 11, 13, 2, 4, skin);
  px(ctx, 5, 6, 6, 6, skin);
  px(ctx, 5, 6, 1, 6, skinDark);
  px(ctx, 6, 8, 1, 1, '#2a1a0a');
  px(ctx, 9, 8, 1, 1, '#2a1a0a');
  px(ctx, 7, 10, 2, 1, '#c88a72');
  px(ctx, 4, 4, 8, 3, hair);
  px(ctx, 5, 3, 6, 2, shade(parseInt(hair.slice(1), 16), 18));
  px(ctx, 4, 6, 1, 4, hair);
  px(ctx, 11, 6, 1, 4, hair);
  if (def.id === 'mira') {
    px(ctx, 11, 3, 2, 2, '#f8d8e8');
    px(ctx, 12, 2, 1, 1, '#fff0f4');
  } else if (def.id === 'rowan') {
    px(ctx, 4, 2, 8, 2, accent);
    px(ctx, 11, 2, 3, 1, accent);
  } else if (def.id === 'tessa') {
    px(ctx, 3, 3, 10, 2, accent);
    px(ctx, 5, 2, 6, 1, shade(parseInt(accent.slice(1), 16), 20));
  } else if (def.id === 'orin') {
    px(ctx, 6, 8, 3, 1, '#3a4a5a');
    px(ctx, 9, 8, 3, 1, '#3a4a5a');
  } else if (def.id === 'june') {
    px(ctx, 5, 11, 6, 1, accent);
  }
}

function drawCrop(ctx: Ctx, def: CropDef, stage: number): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  if (!def.shape && def.art) {
    drawPlant(ctx, def, stage);
    return;
  }
  const leaf = hex(def.palette[0]);
  const leaf2 = hex(def.palette[1]);
  const fruit = hex(def.palette[2]);
  const fruitDark = hex(def.palette[3]);
  const stem = '#3f6f2f';
  const h = stage === 0 ? 3 : stage === 1 ? 5 : stage === 2 ? 9 : 12;

  const sprout = (topY: number) => {
    px(ctx, 7, topY, 2, 16 - topY, stem);
    px(ctx, 5, topY + 1, 2, 2, leaf);
    px(ctx, 9, topY + 1, 2, 2, leaf2);
    if (stage >= 1) {
      px(ctx, 4, topY + 3, 3, 2, leaf2);
      px(ctx, 9, topY + 4, 3, 2, leaf);
    }
  };

  switch (def.shape) {
    case 'wheat':
      for (const x of [5, 8, 11]) {
        px(ctx, x, 16 - h, 1, h, x === 8 ? '#c8b04a' : '#a8943a');
        if (stage >= 2) {
          px(ctx, x - 1, 16 - h, 3, 2, fruit);
          px(ctx, x - 1, 16 - h + 3, 2, 1, fruitDark);
        }
        if (stage === 3) {
          px(ctx, x - 1, 16 - h - 2, 3, 2, fruit);
          px(ctx, x, 16 - h - 3, 1, 1, fruitDark);
        }
      }
      px(ctx, 4, 14, 8, 2, leaf);
      break;
    case 'corn':
      px(ctx, 7, 16 - h, 2, h, stem);
      px(ctx, 4, 16 - h + 3, 3, 2, leaf);
      px(ctx, 9, 16 - h + 5, 3, 2, leaf2);
      if (stage >= 2) {
        px(ctx, 9, 16 - h + 2, 2, 5, leaf);
      }
      if (stage === 3) {
        px(ctx, 10, 5, 3, 6, fruit);
        px(ctx, 10, 6, 3, 1, '#f0dc70');
        px(ctx, 10, 8, 3, 1, '#f0dc70');
        px(ctx, 12, 5, 1, 6, fruitDark);
        px(ctx, 5, 3, 2, 5, leaf2);
      }
      break;
    case 'sunflower':
      px(ctx, 7, 16 - h, 2, h, stem);
      px(ctx, 5, 13, 4, 2, leaf);
      px(ctx, 8, 11, 4, 2, leaf2);
      if (stage >= 2) {
        disc(ctx, 8, 16 - h + 1, 3, leaf2);
      }
      if (stage === 3) {
        disc(ctx, 8, 5, 4, fruit);
        disc(ctx, 8, 5, 2, '#6a4a22');
        px(ctx, 7, 4, 1, 1, '#2f2214');
        px(ctx, 9, 6, 1, 1, '#2f2214');
        px(ctx, 4, 5, 1, 2, fruitDark);
        px(ctx, 12, 6, 1, 2, fruitDark);
      }
      break;
    case 'carrot':
      if (stage === 0) {
        sprout(11);
      } else {
        for (const x of [5, 8, 11]) {
          px(ctx, x, 16 - h, 1, h, x === 8 ? leaf : leaf2);
          px(ctx, x - 1, 16 - h + 1, 2, 2, leaf);
          px(ctx, x + 1, 16 - h + 3, 2, 2, leaf2);
        }
        if (stage === 3) {
          px(ctx, 6, 13, 4, 1, '#b86924');
          px(ctx, 7, 14, 2, 1, fruit);
          px(ctx, 7, 15, 1, 1, fruitDark);
        }
      }
      break;
    case 'potato':
      px(ctx, 7, 16 - h, 1, h, stem);
      px(ctx, 4, 16 - h, 4, 3, leaf);
      px(ctx, 9, 16 - h + 1, 4, 3, leaf2);
      if (stage >= 2) {
        px(ctx, 3, 16 - h + 4, 10, 3, leaf);
        px(ctx, 5, 16 - h + 3, 4, 2, leaf2);
      }
      if (stage === 3) {
        px(ctx, 4, 12, 3, 2, fruit);
        px(ctx, 9, 13, 3, 2, fruitDark);
        px(ctx, 5, 12, 1, 1, '#d8b878');
      }
      break;
    case 'tomato':
      px(ctx, 7, 16 - h, 2, h, stem);
      px(ctx, 4, 16 - h + 2, 4, 3, leaf);
      px(ctx, 9, 16 - h + 3, 4, 3, leaf2);
      if (stage >= 2) {
        px(ctx, 3, 16 - h + 5, 10, 3, leaf);
        px(ctx, 5, 16 - h + 4, 3, 2, leaf2);
      }
      if (stage === 3) {
        px(ctx, 4, 10, 3, 3, fruit);
        px(ctx, 9, 9, 3, 3, fruit);
        px(ctx, 10, 11, 2, 2, fruitDark);
        px(ctx, 5, 10, 1, 1, '#f08070');
      }
      break;
    case 'strawberry':
      px(ctx, 7, 16 - h, 1, h, stem);
      px(ctx, 4, 16 - h, 4, 2, leaf);
      px(ctx, 9, 16 - h + 1, 3, 2, leaf2);
      if (stage >= 2) {
        px(ctx, 3, 16 - h + 3, 10, 3, leaf);
        px(ctx, 5, 16 - h + 2, 4, 2, leaf2);
      }
      if (stage === 3) {
        px(ctx, 4, 12, 2, 3, fruit);
        px(ctx, 9, 11, 2, 3, fruit);
        px(ctx, 11, 13, 2, 2, fruitDark);
        px(ctx, 4, 11, 2, 1, '#f8f0e8');
        px(ctx, 5, 13, 1, 1, '#ffe0c0');
      }
      break;
    case 'pumpkin':
      px(ctx, 5, 14, 6, 2, leaf);
      px(ctx, 3, 12, 4, 2, leaf2);
      px(ctx, 9, 13, 4, 2, leaf2);
      if (stage >= 2) {
        px(ctx, 4, 11, 8, 1, leaf);
      }
      if (stage === 3) {
        disc(ctx, 8, 10, 4, fruit);
        px(ctx, 5, 7, 6, 1, fruitDark);
        px(ctx, 8, 6, 2, 2, stem);
        px(ctx, 6, 9, 1, 4, fruitDark);
        px(ctx, 9, 9, 1, 4, fruitDark);
        px(ctx, 4, 12, 8, 1, fruitDark);
        px(ctx, 6, 8, 1, 1, '#f0a860');
      }
      break;
    case 'cabbage':
      if (stage === 0) {
        sprout(11);
      } else {
        disc(ctx, 8, 12, stage === 1 ? 3 : stage === 2 ? 4 : 5, leaf2);
        if (stage >= 2) {
          px(ctx, 4, 10, 8, 2, leaf);
          px(ctx, 5, 13, 6, 2, leaf);
          px(ctx, 8, 8, 1, 4, leaf);
        }
        if (stage === 3) {
          px(ctx, 5, 7, 6, 2, '#c8e8a0');
          px(ctx, 6, 10, 4, 3, '#a8d878');
          px(ctx, 9, 9, 1, 3, '#78b343');
          px(ctx, 7, 12, 1, 1, '#78b343');
        }
      }
      break;
    case 'rice':
      for (const x of [5, 8, 11]) {
        px(ctx, x, 16 - h, 1, h, x === 8 ? '#d8d0a0' : '#c0b888');
        if (stage >= 2) {
          px(ctx, x - 1, 16 - h + 1, 2, 1, '#c0d878');
        }
        if (stage === 3) {
          px(ctx, x, 16 - h - 2, 1, 3, '#e8e3c0');
          px(ctx, x - 1, 16 - h, 2, 1, '#f0ecc8');
        }
      }
      px(ctx, 4, 15, 8, 1, '#9bb85a');
      break;
  }
  // Modern finish: a soft contact shadow under the plant and, when ripe,
  // one sun-kissed sparkle so ready crops pop at a glance.
  ctx.fillStyle = 'rgba(30, 20, 8, 0.22)';
  ctx.beginPath();
  ctx.ellipse(8, 15, 6, 1, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stage === 3) {
    px(ctx, 6, 4, 1, 1, 'rgba(255, 252, 210, 0.9)');
    px(ctx, 5, 5, 1, 1, 'rgba(255, 244, 170, 0.7)');
  }
}

function drawPlant(ctx: Ctx, def: CropDef, stage: number): void {
  const leaf = hex(def.palette[0]);
  const leaf2 = hex(def.palette[1]);
  const fruit = hex(def.palette[2]);
  const fruitDark = hex(def.palette[3]);
  const stem = '#3f6f2f';
  const h = stage === 0 ? 3 : stage === 1 ? 6 : stage === 2 ? 9 : 12;
  const ripe = stage === 3;
  const top = 16 - h;

  switch (def.art) {
    case 'grain':
      for (const x of [5, 8, 11]) {
        px(ctx, x, top, 1, h, x === 8 ? leaf2 : leaf);
        if (stage >= 2) {
          px(ctx, x - 1, top + 1, 2, 2, leaf2);
          px(ctx, x - 1, top + 5, 2, 1, leaf2);
        }
        if (ripe) {
          px(ctx, x - 1, top - 1, 3, 3, fruit);
          px(ctx, x, top - 2, 1, 1, fruitDark);
          px(ctx, x, top + 2, 1, 1, fruitDark);
        }
      }
      if (stage >= 1) px(ctx, 4, 14, 8, 1, leaf);
      break;
    case 'root':
      if (stage === 0) {
        px(ctx, 7, 11, 2, 4, stem);
        px(ctx, 5, 10, 2, 2, leaf);
        px(ctx, 9, 10, 2, 2, leaf2);
      } else {
        for (const x of [5, 8, 11]) {
          px(ctx, x, top, 1, h, x === 8 ? leaf2 : leaf);
          px(ctx, x - 1, top + 1, 2, 2, leaf);
          px(ctx, x + 1, top + 3, 2, 2, leaf2);
        }
        if (ripe) {
          px(ctx, 6, 13, 4, 2, fruit);
          px(ctx, 7, 15, 2, 1, fruitDark);
          px(ctx, 6, 13, 4, 1, shade(def.palette[2], 40));
        }
      }
      break;
    case 'bush':
      px(ctx, 7, top + 2, 2, h - 2, stem);
      disc(ctx, 8, 12, stage === 0 ? 2 : stage === 1 ? 3 : 4, leaf2);
      if (stage >= 1) {
        px(ctx, 3, 11, 4, 2, leaf);
        px(ctx, 10, 10, 4, 2, leaf);
      }
      if (ripe) {
        disc(ctx, 6, 10, 2, fruit);
        disc(ctx, 11, 11, 2, fruit);
        px(ctx, 5, 9, 1, 1, shade(def.palette[2], 50));
        px(ctx, 10, 10, 1, 1, fruitDark);
      }
      break;
    case 'vine':
      px(ctx, 2, 15, 13, 1, leaf);
      px(ctx, 4, 12, 9, 1, leaf2);
      px(ctx, 7, top, 2, 16 - top, stem);
      px(ctx, 2, 9, 5, 1, leaf);
      px(ctx, 10, 7, 5, 1, leaf2);
      if (stage >= 2) {
        disc(ctx, 5, 12, 2, leaf2);
        disc(ctx, 12, 11, 2, leaf);
      }
      if (ripe) {
        disc(ctx, 8, 10, 3, fruit);
        disc(ctx, 4, 12, 2, fruit);
        px(ctx, 7, 8, 1, 1, shade(def.palette[2], 50));
        px(ctx, 9, 12, 2, 1, fruitDark);
      }
      break;
    case 'tall':
      px(ctx, 7, top, 2, h, leaf2);
      px(ctx, 6, top + 1, 1, h - 2, leaf);
      if (stage >= 1) {
        px(ctx, 4, top + 2, 2, 3, leaf);
        px(ctx, 10, top + 4, 2, 3, leaf2);
        px(ctx, 5, top + 6, 2, 2, leaf2);
      }
      if (stage >= 2) {
        px(ctx, 9, top - 1, 3, 2, leaf);
        px(ctx, 4, top - 1, 3, 2, leaf2);
      }
      if (ripe) {
        px(ctx, 6, top - 3, 4, 3, fruit);
        px(ctx, 7, top - 4, 2, 1, fruitDark);
        px(ctx, 5, 15, 6, 1, stem);
      }
      break;
    case 'head':
      if (stage === 0) {
        px(ctx, 7, 11, 2, 4, stem);
        px(ctx, 5, 10, 4, 2, leaf);
      } else {
        px(ctx, 7, 12, 2, 4, stem);
        px(ctx, 4, 11, 8, 2, leaf);
        disc(ctx, 8, 10, stage === 1 ? 2 : stage === 2 ? 3 : 4, leaf2);
        if (ripe) {
          disc(ctx, 8, 9, 3, fruit);
          px(ctx, 6, 8, 4, 1, shade(def.palette[2], -25));
          px(ctx, 5, 12, 6, 1, leaf);
          px(ctx, 7, 7, 1, 1, fruitDark);
        }
      }
      break;
    case 'tree':
      px(ctx, 7, 9, 2, 7, stem);
      px(ctx, 5, 14, 6, 1, stem);
      disc(ctx, 8, 7, stage === 0 ? 3 : stage === 1 ? 4 : 5, leaf2);
      px(ctx, 4, 6, 4, 2, leaf);
      if (ripe) {
        disc(ctx, 6, 8, 2, fruit);
        disc(ctx, 11, 10, 2, fruit);
        px(ctx, 5, 7, 1, 1, fruitDark);
        px(ctx, 10, 9, 1, 1, fruitDark);
      }
      break;
    case 'flower':
      px(ctx, 7, top + 2, 2, h - 2, stem);
      px(ctx, 5, 13, 3, 2, leaf);
      px(ctx, 9, 11, 3, 2, leaf2);
      if (stage >= 2) {
        disc(ctx, 8, top + 1, 2, leaf2);
      }
      if (ripe) {
        for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2]] as const) {
          px(ctx, 8 + dx - 1, top + dy, 2, 2, fruit);
        }
        px(ctx, 7, top, 2, 2, fruitDark);
        px(ctx, 7, top, 1, 1, shade(def.palette[3], 60));
      }
      break;
  }
}

function drawStructure(ctx: Ctx, def: BuildingDef, w: number, h: number): void {
  const hexc = hex;
  const [wallColor, wallDarkColor, roofColor] = def.colors ?? [0xd8b98a, 0xb8996a, 0xb85a4a];
  const wall = hexc(wallColor);
  const wallDark = hexc(wallDarkColor);
  const roof = hexc(roofColor);
  const roofDark = shade(roofColor, -40);
  const wood = '#8a5a34';
  const woodDark = '#6b4426';
  const roofH = def.kind === 'decor' ? 0 : Math.max(7, Math.round(h * 0.34));
  const openLand = def.kind === 'housing' && (def.houses === 'pasture' || def.houses === 'pond');

  px(ctx, 2, h - 2, w - 4, 2, 'rgba(0,0,0,0.18)');

  if (!openLand && (def.kind === 'housing' || def.kind === 'storage' || def.kind === 'craft' || def.kind === 'greenhouse' || def.kind === 'automation')) {
    // Thick warm-brown cartoon outline behind everything, then the wall
    // inset inside it - the chunky poster look.
    px(ctx, 1, roofH - 4, w - 2, h - roofH - 1, '#6b4426');
    px(ctx, 3, roofH, w - 6, h - roofH - 3, wall);
    px(ctx, 3, roofH, w - 6, 2, shade(wallColor, 24));
    px(ctx, 3, roofH, 2, h - roofH - 3, wallDark);
    px(ctx, 0, roofH - 5, w, 6, roof);
    px(ctx, 0, roofH - 5, w, 2, shade(roofColor, 18));
    // Glossy roof shine band.
    px(ctx, 3, roofH - 5, Math.max(8, Math.round(w * 0.4)), 1, 'rgba(255,255,255,0.45)');
    px(ctx, 3, roofH - 8, w - 6, 4, roofDark);
    px(ctx, 0, roofH, w, 2, roofDark);
    for (let x = 6; x < w - 6; x += 9) px(ctx, x, roofH - 4, 2, 5, roofDark);
    const doorW = Math.min(12, Math.max(8, Math.round(w / 3)));
    px(ctx, Math.round(w / 2 - doorW / 2), h - 17, doorW, 15, woodDark);
    px(ctx, Math.round(w / 2 - doorW / 2) + 1, h - 16, doorW - 2, 13, wood);
    px(ctx, Math.round(w / 2) + 1, h - 10, 2, 2, '#e8c86a');
    // Windows with chunky white frames.
    px(ctx, 6, roofH + 5, 9, 7, '#fffdf6');
    px(ctx, 7, roofH + 6, 7, 5, '#8ec8d8');
    px(ctx, 8, roofH + 7, 5, 3, '#b8e8f0');
    if (w >= 56) {
      px(ctx, w - 16, roofH + 5, 9, 7, '#fffdf6');
      px(ctx, w - 15, roofH + 6, 7, 5, '#8ec8d8');
      px(ctx, w - 14, roofH + 7, 5, 3, '#b8e8f0');
    }
    if (def.kind === 'greenhouse') {
      px(ctx, 3, roofH, w - 6, h - roofH - 3, 'rgba(200,240,220,0.55)');
      for (let x = 8; x < w - 4; x += 10) px(ctx, x, roofH + 1, 1, h - roofH - 4, '#9ab8a8');
      px(ctx, 5, h - 8, 4, 4, '#6fae4f');
      px(ctx, w - 10, h - 9, 4, 5, '#5b9b3a');
    }
    if (def.kind === 'storage') {
      px(ctx, w - 11, h - 12, 7, 10, '#a8823a');
      px(ctx, w - 11, h - 12, 7, 2, '#d0a850');
    }
    if (def.kind === 'craft') {
      px(ctx, w - 10, roofH - 14, 4, 8, '#7a6a5a');
      px(ctx, w - 11, roofH - 6, 6, 2, '#5a4a3a');
    }
    if (def.kind === 'automation') {
      px(ctx, 4, roofH - 12, 5, 7, '#8a7a6a');
      px(ctx, 4, roofH - 12, 5, 2, '#a89a88');
    }
    return;
  }

  if (openLand) {
    // Open land: grass or water with a fence around it.
    const inner = hexc(def.houses === 'pond' ? 0x4a9ac8 : 0x6fae4f);
    px(ctx, 2, 4, w - 4, h - 8, inner);
    if (def.houses === 'pond') {
      px(ctx, 2, 4, w - 4, 2, '#7ac8e8');
      px(ctx, 6, h / 2, w - 12, 2, '#9ad8f0');
    } else {
      for (let x = 6; x < w - 4; x += 7) px(ctx, x, h - 8, 2, 2, '#5b9b3a');
    }
    px(ctx, 0, 2, w, 2, wood);
    px(ctx, 0, h - 4, w, 2, wood);
    px(ctx, 0, 2, 2, h - 4, wood);
    px(ctx, w - 2, 2, 2, h - 4, wood);
    return;
  }

  if (def.kind === 'well' || def.kind === 'sprinkler') {
    const stone = hexc(wallColor);
    px(ctx, w / 2 - 8, h / 2 - 4, 16, 10, stone);
    px(ctx, w / 2 - 8, h / 2 - 4, 16, 2, shade(wallColor, 25));
    px(ctx, w / 2 - 5, h / 2 - 1, 10, 5, '#3f6a8a');
    px(ctx, w / 2 - 5, h / 2 - 1, 10, 1, '#5a8aa8');
    px(ctx, w / 2 - 10, h / 2 - 10, 2, 8, woodDark);
    px(ctx, w / 2 + 8, h / 2 - 10, 2, 8, woodDark);
    px(ctx, w / 2 - 12, h / 2 - 14, 24, 4, roof);
    return;
  }

  // Decor.
  if (def.id === 'fence_stone') {
    px(ctx, 1, 8, 14, 4, hexc(wallColor));
    px(ctx, 1, 6, 14, 2, hexc(wallDarkColor));
    px(ctx, 1, 8, 14, 1, shade(wallColor, 30));
    return;
  }
  if (def.id === 'lamp_post') {
    px(ctx, 7, 6, 2, 9, '#3a3a3a');
    px(ctx, 5, 4, 6, 3, roof);
    px(ctx, 6, 3, 4, 1, '#4a4a4a');
    return;
  }
  if (def.id === 'scarecrow') {
    px(ctx, 7, 12, 2, 18, woodDark);
    px(ctx, 1, 16, 14, 2, woodDark);
    px(ctx, 4, 8, 8, 6, hexc(wallColor));
    px(ctx, 3, 4, 10, 4, hexc(roofColor));
    px(ctx, 5, 10, 1, 1, '#2a1a0a');
    px(ctx, 9, 10, 1, 1, '#2a1a0a');
    return;
  }
  if (def.id === 'fountain' || def.id === 'hot_spring') {
    const stone = hexc(wallColor);
    px(ctx, 4, 14, w - 8, 10, stone);
    px(ctx, 4, 14, w - 8, 2, shade(wallColor, 25));
    px(ctx, 8, 16, w - 16, 6, '#8ed8f0');
    px(ctx, w / 2 - 2, 6, 4, 10, stone);
    px(ctx, w / 2 - 4, 4, 8, 3, shade(wallColor, 20));
    return;
  }
  if (def.id === 'statue') {
    px(ctx, 4, 22, 8, 6, hexc(wallDarkColor));
    px(ctx, 6, 8, 4, 14, hexc(wallColor));
    disc(ctx, 8, 6, 3, hexc(wallColor));
    return;
  }
  if (def.id === 'watchtower') {
    px(ctx, 4, 10, w - 8, h - 14, hexc(wallColor));
    px(ctx, 0, 4, w, 6, hexc(roofColor));
    px(ctx, 2, 0, w - 4, 4, shade(roofColor, -40));
    px(ctx, 6, 14, 4, 4, '#8ec8d8');
    return;
  }
  // Generic pleasant decor: deck, bench, flower bed, gazebo, bridge, path.
  px(ctx, 2, h - 8, w - 4, 6, hexc(wallColor));
  px(ctx, 2, h - 8, w - 4, 1, hexc(wallDarkColor));
  for (let x = 5; x < w - 3; x += 6) {
    px(ctx, x, h - 11, 2, 3, '#6fae4f');
    px(ctx, x - 1, h - 12, 4, 1, hexc(roofColor));
  }
}

function drawToolIcon(ctx: Ctx, itemId: string): void {
  const item = ITEMS[itemId];
  const c1 = hex(item?.color ?? 0xc8a86a);
  const c2 = hex(item?.color2 ?? 0x8a6a44);
  if (/hoe|spade/.test(itemId)) {
    px(ctx, 3, 4, 2, 11, '#8a5a34');
    px(ctx, 4, 3, 9, 2, c1);
    px(ctx, 11, 4, 3, 4, c1);
    px(ctx, 12, 7, 1, 2, c2);
    px(ctx, 4, 3, 6, 1, shade((item?.color ?? 0xc8a86a), 40));
  } else if (/can|bucket|tank|canister/.test(itemId)) {
    px(ctx, 4, 6, 8, 7, c1);
    px(ctx, 5, 7, 6, 2, shade((item?.color ?? 0xc8a86a), 40));
    px(ctx, 11, 4, 3, 2, c2);
    px(ctx, 13, 3, 2, 2, c1);
    px(ctx, 3, 8, 2, 2, c2);
    px(ctx, 6, 4, 3, 2, c2);
    px(ctx, 5, 13, 7, 1, c2);
  } else if (/boots|wraps|coat|hat|gloves|apron|suit/.test(itemId)) {
    px(ctx, 3, 3, 4, 8, c1);
    px(ctx, 3, 3, 1, 8, shade((item?.color ?? 0xc8a86a), 35));
    px(ctx, 3, 10, 6, 2, c2);
    px(ctx, 2, 12, 8, 2, '#3a2a1a');
    px(ctx, 9, 3, 4, 8, c1);
    px(ctx, 9, 10, 6, 2, c2);
    px(ctx, 9, 12, 7, 2, '#3a2a1a');
  } else if (/bag|satchel|pack|tote|basket|pouch/.test(itemId)) {
    px(ctx, 2, 6, 12, 8, c1);
    px(ctx, 2, 6, 12, 2, c2);
    px(ctx, 4, 3, 2, 4, c2);
    px(ctx, 10, 3, 2, 4, c2);
    px(ctx, 6, 9, 4, 3, c2);
    px(ctx, 3, 13, 10, 1, shade((item?.color ?? 0xc8a86a), -30));
  } else if (/charm|coin|clover|rabbit/.test(itemId)) {
    disc(ctx, 8, 8, 5, c1);
    disc(ctx, 6, 6, 2, shade((item?.color ?? 0xc8a86a), 45));
    px(ctx, 7, 9, 2, 4, c2);
    px(ctx, 4, 12, 8, 2, c2);
    px(ctx, 6, 4, 1, 1, '#fff8d8');
  } else if (/rod|hook/.test(itemId)) {
    px(ctx, 3, 2, 2, 12, c2);
    px(ctx, 4, 2, 2, 10, c1);
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(11, 2);
    ctx.quadraticCurveTo(15, 7, 12, 14);
    ctx.stroke();
    px(ctx, 10, 11, 2, 2, '#c8d0d8');
    px(ctx, 11, 14, 2, 2, c1);
  } else if (/pick|hammer/.test(itemId)) {
    px(ctx, 7, 4, 2, 11, c2);
    px(ctx, 8, 4, 1, 11, c1);
    px(ctx, 2, 5, 12, 2, c1);
    px(ctx, 3, 3, 3, 2, c1);
    px(ctx, 10, 3, 3, 2, c1);
  } else if (/map/.test(itemId)) {
    px(ctx, 2, 3, 12, 10, c1);
    px(ctx, 2, 3, 12, 1, c2);
    px(ctx, 4, 6, 3, 1, c2);
    px(ctx, 8, 8, 4, 1, c2);
    px(ctx, 5, 10, 2, 1, c2);
    px(ctx, 2, 13, 12, 1, shade((item?.color ?? 0xc8a86a), -35));
  } else if (/stone/.test(itemId)) {
    px(ctx, 3, 6, 10, 7, c1);
    px(ctx, 4, 5, 8, 2, shade((item?.color ?? 0xc8a86a), 25));
    px(ctx, 3, 12, 10, 2, c2);
  } else {
    px(ctx, 3, 4, 10, 10, c1);
    px(ctx, 3, 4, 10, 2, c2);
    px(ctx, 6, 8, 4, 3, c2);
  }
}

function drawProductIcon(ctx: Ctx, c1: string, c2: string, itemId: string): void {
  if (/milk|butter|cheese|cream/.test(itemId)) {
    px(ctx, 5, 3, 6, 2, '#dfe8f0');
    px(ctx, 4, 5, 8, 9, c1);
    px(ctx, 4, 8, 8, 3, c2);
    px(ctx, 4, 12, 8, 2, c2);
    px(ctx, 6, 9, 4, 1, '#ffffff');
  } else if (/wool|fiber|down|fur|pelt|hair|silk|thread|feather/.test(itemId)) {
    disc(ctx, 8, 8, 4, c1);
    disc(ctx, 5, 7, 3, c1);
    disc(ctx, 11, 7, 3, c1);
    px(ctx, 5, 11, 6, 2, c2);
    px(ctx, 6, 6, 1, 1, '#ffffff');
    px(ctx, 9, 9, 1, 1, c2);
  } else if (/pearl|scale|shell|spine|horn|tusk|antler|tooth/.test(itemId)) {
    disc(ctx, 8, 9, 4, c1);
    disc(ctx, 6, 7, 2, '#ffffff');
    px(ctx, 5, 11, 6, 2, c2);
    px(ctx, 7, 5, 1, 1, '#ffffff');
  } else if (/honey/.test(itemId)) {
    px(ctx, 4, 5, 8, 9, c1);
    px(ctx, 5, 3, 6, 2, c2);
    px(ctx, 5, 7, 6, 4, c2);
    px(ctx, 7, 8, 2, 2, '#fff0b0');
  } else {
    disc(ctx, 8, 9, 4, c1);
    px(ctx, 6, 7, 4, 2, c2);
    px(ctx, 7, 12, 3, 1, c2);
  }
}

function drawBuilding(ctx: Ctx, id: string, w: number, h: number): void {
  px(ctx, 0, 0, w, h, 'rgba(0,0,0,0)');
  const shapeDef = BUILDINGS[id];
  if (shapeDef && !shapeDef.art && shapeDef.colors) {
    drawStructure(ctx, shapeDef, w, h);
    return;
  }
  const wall = '#d8b98a';
  const wallDark = '#b8996a';
  const roof = '#b85a4a';
  const roofDark = '#8f4034';
  const wood = '#8a5a34';
  const woodDark = '#6b4426';

  switch (id) {
    case 'farmhouse': {
      px(ctx, 4, 20, w - 8, h - 22, wall);
      px(ctx, 4, 20, w - 8, 2, '#efe0c0');
      px(ctx, 4, 20, 2, h - 22, wallDark);
      // roof
      px(ctx, 0, 12, w, 10, roof);
      px(ctx, 0, 12, w, 3, shade(0xb85a4a, 26));
      px(ctx, 3, 13, Math.round(w * 0.4), 2, 'rgba(255,255,255,0.4)');
      px(ctx, 3, 8, w - 6, 5, roofDark);
      px(ctx, 0, 21, w, 2, '#7a342a');
      for (let x = 4; x < w - 4; x += 8) px(ctx, x, 12, 4, 10, roofDark);
      // chimney
      px(ctx, w - 16, 3, 6, 10, '#9a8a7a');
      px(ctx, w - 16, 3, 6, 2, '#b8a898');
      // door
      px(ctx, w / 2 - 5, h - 16, 10, 14, woodDark);
      px(ctx, w / 2 - 4, h - 15, 8, 12, wood);
      px(ctx, w / 2 + 2, h - 10, 2, 2, '#e8c86a');
      // windows
      px(ctx, 10, 26, 9, 8, '#8ec8d8');
      px(ctx, 10, 26, 9, 2, '#b8e8f0');
      px(ctx, 14, 26, 1, 8, '#6a8a9a');
      px(ctx, 10, 30, 9, 1, '#6a8a9a');
      px(ctx, w - 20, 26, 9, 8, '#8ec8d8');
      px(ctx, w - 20, 26, 9, 2, '#b8e8f0');
      px(ctx, w - 16, 26, 1, 8, '#6a8a9a');
      px(ctx, w - 20, 30, 9, 1, '#6a8a9a');
      px(ctx, 2, h - 2, w - 4, 2, 'rgba(0,0,0,0.18)');
      break;
    }
    case 'barn': {
      px(ctx, 2, 18, w - 4, h - 20, '#b0483c');
      px(ctx, 2, 18, w - 4, 2, '#c85a4c');
      px(ctx, 2, 18, 2, h - 20, '#8a3428');
      px(ctx, 0, 10, w, 9, '#8a3428');
      px(ctx, 0, 10, w, 3, '#b0483c');
      px(ctx, 3, 11, Math.round(w * 0.35), 2, 'rgba(255,255,255,0.28)');
      px(ctx, 4, 6, w - 8, 5, '#a8402f');
      px(ctx, 0, 10, w, 2, '#6b241c');
      for (let x = 6; x < w - 6; x += 10) px(ctx, x, 12, 4, 7, '#6b241c');
      // doors
      px(ctx, w / 2 - 10, h - 18, 20, 16, '#f0e2c8');
      px(ctx, w / 2 - 9, h - 17, 18, 14, '#a8402f');
      px(ctx, w / 2 - 9, h - 17, 1, 14, '#f0e2c8');
      px(ctx, w / 2 + 8, h - 17, 1, 14, '#f0e2c8');
      ctx.save();
      ctx.strokeStyle = '#f0e2c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 9, h - 17);
      ctx.lineTo(w / 2 + 9, h - 3);
      ctx.moveTo(w / 2 + 9, h - 17);
      ctx.lineTo(w / 2 - 9, h - 3);
      ctx.stroke();
      ctx.restore();
      px(ctx, 8, 24, 7, 5, '#f0e2c8');
      px(ctx, 9, 25, 5, 3, '#6a8a9a');
      px(ctx, w - 15, 24, 7, 5, '#f0e2c8');
      px(ctx, w - 14, 25, 5, 3, '#6a8a9a');
      px(ctx, 2, h - 2, w - 4, 2, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'coop': {
      px(ctx, 3, 13, w - 6, h - 15, wall);
      px(ctx, 3, 13, w - 6, 2, '#efe0c0');
      px(ctx, 3, 13, 2, h - 15, wallDark);
      px(ctx, 0, 8, w, 7, roofDark);
      px(ctx, 3, 5, w - 6, 4, roof);
      for (let x = 4; x < w - 4; x += 7) px(ctx, x, 8, 3, 6, '#5a3a24');
      px(ctx, 7, h - 13, 10, 11, woodDark);
      px(ctx, 8, h - 12, 8, 9, wood);
      px(ctx, 18, 10, 6, 5, '#f0e2c8');
      px(ctx, 19, 11, 4, 3, '#6a8a9a');
      // ramp
      px(ctx, 7, h - 2, 12, 2, '#b8996a');
      px(ctx, 2, h - 1, w - 4, 1, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'shed': {
      px(ctx, 3, 12, w - 6, h - 14, '#b8996a');
      px(ctx, 3, 12, w - 6, 2, '#d0b184');
      px(ctx, 3, 12, 2, h - 14, '#8a6a44');
      px(ctx, 0, 7, w, 7, '#7a5a3a');
      px(ctx, 2, 4, w - 4, 4, '#9a7a52');
      px(ctx, 0, 13, w, 2, '#5a3f28');
      px(ctx, 6, h - 12, 12, 10, woodDark);
      px(ctx, 7, h - 11, 10, 8, wood);
      px(ctx, w - 14, h - 10, 8, 8, '#c89a5a');
      px(ctx, w - 14, h - 10, 8, 1, '#e0b878');
      px(ctx, w - 14, h - 6, 8, 1, '#a87a3a');
      px(ctx, 2, h - 1, w - 4, 1, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'workshop': {
      px(ctx, 3, 12, w - 6, h - 14, '#9aa4ac');
      px(ctx, 3, 12, w - 6, 2, '#b8c0c8');
      px(ctx, 3, 12, 2, h - 14, '#7a848c');
      px(ctx, 0, 7, w, 7, '#5a646c');
      px(ctx, 3, 4, w - 6, 4, '#6f7a84');
      px(ctx, 0, 13, w, 2, '#434a52');
      px(ctx, w - 12, 0, 5, 8, '#7a6a5a');
      px(ctx, w - 13, 8, 7, 2, '#5a4a3a');
      px(ctx, 6, h - 11, 12, 9, woodDark);
      px(ctx, 7, h - 10, 10, 7, wood);
      px(ctx, 16, 16, 6, 5, '#e8c86a');
      px(ctx, 17, 17, 4, 3, '#b8902a');
      px(ctx, 2, h - 1, w - 4, 1, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'helper_hut': {
      px(ctx, 3, 14, w - 6, h - 16, '#d8c09a');
      px(ctx, 3, 14, w - 6, 2, '#efe0c0');
      px(ctx, 3, 14, 2, h - 16, '#b89a72');
      px(ctx, 0, 8, w, 8, '#4f7a6a');
      px(ctx, 3, 4, w - 6, 5, '#5f8a7a');
      px(ctx, 0, 15, w, 2, '#365a4c');
      for (let x = 4; x < w - 4; x += 7) px(ctx, x, 8, 3, 7, '#3f6a5a');
      px(ctx, w / 2 - 5, h - 15, 10, 13, '#6b4426');
      px(ctx, w / 2 - 4, h - 14, 8, 11, '#8a5a34');
      px(ctx, w / 2 + 2, h - 9, 2, 2, '#e8c86a');
      px(ctx, 8, 20, 7, 6, '#8ec8d8');
      px(ctx, 9, 21, 5, 4, '#b8e8f0');
      px(ctx, w - 15, 20, 7, 6, '#8ec8d8');
      px(ctx, w - 14, 21, 5, 4, '#b8e8f0');
      px(ctx, w - 12, 2, 5, 8, '#8a7a6a');
      px(ctx, w - 12, 2, 5, 2, '#a89a88');
      px(ctx, 2, h - 2, w - 4, 2, 'rgba(0,0,0,0.18)');
      break;
    }
    case 'greenhouse': {
      px(ctx, 2, 10, w - 4, h - 12, '#cfe8d8');
      px(ctx, 2, 10, w - 4, 2, '#e8f8f0');
      px(ctx, 0, 4, w, 7, '#d8e8e0');
      px(ctx, 0, 9, w, 2, '#9ab8a8');
      for (let x = 6; x < w - 2; x += 8) px(ctx, x, 11, 1, h - 13, '#9ab8a8');
      px(ctx, 2, 16, w - 4, 1, '#9ab8a8');
      px(ctx, 2, h - 6, w - 4, 1, '#9ab8a8');
      // plants inside
      px(ctx, 6, h - 9, 3, 3, '#6fae4f');
      px(ctx, 14, h - 10, 3, 4, '#5b9b3a');
      px(ctx, 22, h - 9, 3, 3, '#6fae4f');
      px(ctx, 30, h - 10, 3, 4, '#5b9b3a');
      px(ctx, w / 2 - 4, h - 9, 8, 7, '#b8d8c8');
      px(ctx, 2, h - 2, w - 4, 1, 'rgba(0,0,0,0.15)');
      break;
    }
    case 'well': {
      px(ctx, 6, 16, 20, 12, '#8a9096');
      px(ctx, 6, 16, 20, 3, '#a8b0b6');
      px(ctx, 10, 19, 12, 7, '#3f6a8a');
      px(ctx, 10, 19, 12, 2, '#5a8aa8');
      px(ctx, 4, 10, 2, 12, woodDark);
      px(ctx, 26, 10, 2, 12, woodDark);
      px(ctx, 2, 6, 28, 5, roofDark);
      px(ctx, 5, 3, 22, 4, roof);
      px(ctx, 15, 11, 2, 6, wood);
      px(ctx, 13, 16, 6, 4, '#b8996a');
      px(ctx, 4, 27, 24, 2, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'sprinkler': {
      px(ctx, 6, 10, 4, 5, '#8a9096');
      px(ctx, 4, 14, 8, 2, '#6a727a');
      px(ctx, 7, 6, 2, 5, '#b0b8c0');
      px(ctx, 5, 5, 6, 2, '#9aa4ac');
      px(ctx, 2, 3, 2, 2, '#8ec8e8');
      px(ctx, 12, 4, 2, 2, '#8ec8e8');
      px(ctx, 8, 1, 2, 2, '#b8e0f0');
      break;
    }
    case 'fence': {
      px(ctx, 1, 6, 2, 9, woodDark);
      px(ctx, 13, 6, 2, 9, woodDark);
      px(ctx, 3, 8, 10, 2, wood);
      px(ctx, 3, 12, 10, 2, wood);
      px(ctx, 1, 5, 2, 1, '#a87a4a');
      px(ctx, 13, 5, 2, 1, '#a87a4a');
      break;
    }
    case 'fence_gate_post': {
      px(ctx, 1, 0, 2, 16, woodDark);
      px(ctx, 5, 0, 2, 16, woodDark);
      px(ctx, 0, 0, 8, 2, '#c98a4a');
      px(ctx, 0, 5, 8, 2, wood);
      px(ctx, 0, 10, 8, 2, wood);
      px(ctx, 0, 15, 8, 1, 'rgba(0,0,0,0.2)');
      break;
    }
    case 'hedge_strip': {
      px(ctx, 0, 1, 16, 6, '#3f7a38');
      px(ctx, 0, 1, 16, 2, '#5c9c48');
      px(ctx, 0, 6, 16, 1, '#2e5e2a');
      for (let i = 0; i < 16; i += 3) px(ctx, i, 0, 2, 1, '#6cb054');
      break;
    }
    case 'path': {
      drawPath(ctx);
      break;
    }
  }
  if (id !== 'path' && id !== 'fence') {
    px(ctx, Math.max(0, Math.round(w * 0.08)), h - 2, Math.round(w * 0.84), 2, 'rgba(0,0,0,0.16)');
  }
}

function drawItemIcon(ctx: Ctx, itemId: string): void {
  const item = ITEMS[itemId];
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  if (!item) {
    px(ctx, 4, 4, 8, 8, '#c0c0c0');
    return;
  }
  const c1 = hex(item.color ?? 0xc8a86a);
  const c2 = hex(item.color2 ?? 0x8a6a44);

  if (item.type === 'seed') {
    px(ctx, 2, 2, 12, 13, '#e8dcc0');
    px(ctx, 2, 2, 12, 2, '#c8b898');
    px(ctx, 3, 3, 10, 2, '#f5eeda');
    px(ctx, 4, 6, 8, 5, c1);
    px(ctx, 5, 12, 6, 1, c2);
    px(ctx, 6, 8, 2, 2, '#6f9b3a');
    px(ctx, 9, 9, 1, 1, '#6f9b3a');
  } else if (item.type === 'crop' && item.cropId) {
    const crop = CROPS[item.cropId];
    if (crop) {
      ctx.save();
      ctx.translate(0, 0);
      drawCrop(ctx, crop, 3);
      ctx.restore();
    }
  } else if (itemId === 'hoe') {
    px(ctx, 3, 4, 2, 11, '#8a5a34');
    px(ctx, 4, 4, 8, 2, '#b8c0c8');
    px(ctx, 10, 5, 3, 4, '#9aa4ac');
    px(ctx, 11, 8, 1, 2, '#7a848c');
  } else if (itemId === 'watering_can') {
    px(ctx, 4, 6, 8, 7, '#5a9ab8');
    px(ctx, 5, 7, 6, 2, '#7ab8d8');
    px(ctx, 11, 4, 3, 2, '#4a8aa8');
    px(ctx, 13, 3, 2, 2, '#6ab0c8');
    px(ctx, 3, 8, 2, 2, '#4a8aa8');
    px(ctx, 6, 4, 3, 2, '#4a8aa8');
    px(ctx, 5, 13, 7, 1, '#3a7a98');
  } else if (itemId === 'feed') {
    px(ctx, 2, 5, 12, 8, '#d9b35a');
    px(ctx, 2, 8, 12, 1, '#b8903a');
    px(ctx, 4, 3, 8, 3, '#e8c878');
    px(ctx, 3, 12, 10, 1, '#a07828');
    px(ctx, 5, 6, 1, 5, '#e8c878');
    px(ctx, 10, 6, 1, 5, '#e8c878');
  } else if (itemId === 'fertilizer') {
    px(ctx, 2, 4, 12, 10, '#9c8a6a');
    px(ctx, 3, 2, 10, 3, '#b8a888');
    px(ctx, 5, 6, 6, 5, '#a8d86a');
    px(ctx, 6, 7, 2, 2, '#5b9b3a');
    px(ctx, 9, 9, 1, 1, '#5b9b3a');
  } else if (itemId === 'fishing_rod') {
    // Tapered rod with a bending tip, line guides, a little reel and the
    // line running down to a red-and-white bobber.
    px(ctx, 4, 6, 2, 8, '#7a4a26');
    px(ctx, 5, 4, 1, 10, '#a87a4a');
    px(ctx, 6, 3, 1, 4, '#c09a62');
    px(ctx, 7, 2, 1, 2, '#8a5a34');
    px(ctx, 4, 12, 2, 2, '#5a3a1e');
    px(ctx, 5, 7, 1, 1, '#d8d8d8');
    px(ctx, 6, 5, 1, 1, '#d8d8d8');
    px(ctx, 4, 10, 3, 3, '#5a6a7a');
    px(ctx, 5, 11, 1, 1, '#c8d0d8');
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(7, 2);
    ctx.quadraticCurveTo(12, 5, 12, 11);
    ctx.stroke();
    px(ctx, 11, 10, 2, 2, '#d84a3a');
    px(ctx, 11, 11, 2, 1, '#f4f0e4');
    px(ctx, 12, 12, 1, 1, '#d84a3a');
  } else if (itemId === 'pickaxe') {
    px(ctx, 7, 4, 2, 11, '#8a5a34');
    px(ctx, 8, 4, 1, 11, '#a87a4a');
    ctx.fillStyle = '#a8b0b8';
    ctx.beginPath();
    ctx.moveTo(2, 5);
    ctx.lineTo(13, 2);
    ctx.lineTo(14, 5);
    ctx.lineTo(4, 8);
    ctx.closePath();
    ctx.fill();
    px(ctx, 3, 5, 7, 1, '#d8e0e8');
  } else if (itemId === 'bait') {
    px(ctx, 3, 5, 10, 9, '#8a6a44');
    px(ctx, 4, 4, 8, 2, '#b8996a');
    px(ctx, 5, 8, 2, 3, '#e88a8a');
    px(ctx, 9, 7, 2, 4, '#d87a7a');
    px(ctx, 4, 12, 8, 1, '#6a4a2a');
  } else if (item.type === 'fish') {
    // A proper little fish: forked tail, folded fin, gill line, belly
    // light and a scale glint, in the fish's own two colours.
    px(ctx, 1, 6, 3, 5, c2);
    px(ctx, 1, 6, 1, 2, shadeHex(c2, 18));
    px(ctx, 1, 9, 1, 2, shadeHex(c2, 18));
    px(ctx, 2, 8, 1, 1, c2);
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.ellipse(8, 8, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, 4, 10, 8, 1, shadeHex(c1, 26));
    px(ctx, 7, 5, 4, 1, shadeHex(c1, 20));
    px(ctx, 8, 6, 2, 1, c2);
    px(ctx, 5, 7, 1, 3, shadeHex(c1, -22));
    px(ctx, 10, 7, 2, 1, shadeHex(c2, 12));
    px(ctx, 11, 8, 1, 1, shadeHex(c2, 12));
    px(ctx, 5, 7, 1, 1, '#201408');
    px(ctx, 4, 6, 1, 1, 'rgba(255,255,255,0.85)');
  } else if (item.type === 'ore') {
    px(ctx, 2, 8, 12, 6, '#7d838a');
    px(ctx, 4, 5, 7, 4, '#959ba1');
    px(ctx, 3, 12, 10, 2, '#666c73');
    px(ctx, 5, 7, 3, 2, c1);
    px(ctx, 9, 9, 3, 2, c1);
    px(ctx, 6, 7, 1, 1, c2);
    px(ctx, 10, 9, 1, 1, c2);
    if (itemId === 'gem') px(ctx, 11, 10, 1, 1, '#f0e8ff');
  } else if (itemId === 'grilled_fish') {
    px(ctx, 3, 6, 10, 6, c1);
    px(ctx, 2, 7, 2, 4, c2);
    px(ctx, 11, 8, 3, 2, c2);
    for (let x = 5; x < 11; x += 2) px(ctx, x, 7, 1, 4, '#5a3a2a');
    px(ctx, 4, 11, 8, 1, '#c88a5a');
  } else if (itemId === 'fish_stew') {
    px(ctx, 3, 8, 10, 5, '#c8a878');
    px(ctx, 4, 6, 8, 3, c1);
    px(ctx, 3, 12, 10, 2, '#8a6a44');
    px(ctx, 6, 7, 2, 2, '#e8b85a');
    px(ctx, 9, 8, 1, 1, '#f0e0a0');
    px(ctx, 7, 4, 1, 2, '#e8e8e8');
  } else if (itemId === 'salmon_dinner') {
    px(ctx, 2, 9, 12, 4, '#e8e0c8');
    px(ctx, 3, 10, 10, 2, '#c8b898');
    px(ctx, 4, 5, 8, 4, c1);
    px(ctx, 5, 6, 3, 2, c2);
    px(ctx, 9, 6, 2, 2, '#f0b8a0');
    px(ctx, 4, 8, 2, 2, '#7aab4a');
    px(ctx, 10, 8, 2, 2, '#7aab4a');
  } else if (itemId === 'egg' || itemId === 'duck_egg') {
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.ellipse(8, 9, 4, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, 6, 6, 1, 1, '#ffffff');
    if (itemId === 'duck_egg') px(ctx, 6, 6, 4, 1, c2);
  } else if (itemId === 'milk') {
    px(ctx, 5, 3, 6, 2, '#dfe8f0');
    px(ctx, 4, 5, 8, 9, '#f5f3ea');
    px(ctx, 4, 8, 8, 4, '#d8e4f0');
    px(ctx, 4, 12, 8, 2, c2);
    px(ctx, 6, 9, 4, 2, '#ffffff');
  } else if (itemId === 'wool') {
    disc(ctx, 8, 9, 4, c1);
    disc(ctx, 5, 8, 3, c1);
    disc(ctx, 11, 8, 3, c1);
    px(ctx, 6, 12, 4, 2, c2);
    px(ctx, 5, 7, 1, 1, '#ffffff');
  } else if (itemId === 'truffle') {
    disc(ctx, 8, 9, 4, c1);
    px(ctx, 5, 7, 3, 2, c2);
    px(ctx, 9, 10, 2, 2, '#8a5a3a');
    px(ctx, 6, 6, 2, 1, '#9a7a5a');
  } else if (itemId === 'flour' || itemId === 'bread' || itemId === 'cheese') {
    if (itemId === 'flour') {
      px(ctx, 2, 5, 12, 9, c1);
      px(ctx, 4, 3, 8, 3, c2);
      px(ctx, 4, 7, 8, 1, c2);
      px(ctx, 5, 9, 6, 2, '#ffffff');
    } else if (itemId === 'bread') {
      px(ctx, 2, 7, 12, 6, c1);
      px(ctx, 3, 5, 10, 3, '#e0b878');
      for (const x of [4, 7, 10]) px(ctx, x, 6, 2, 1, c2);
    } else {
      px(ctx, 2, 6, 11, 7, c1);
      px(ctx, 2, 11, 11, 2, c2);
      px(ctx, 9, 7, 2, 1, '#f8e8a0');
      px(ctx, 5, 9, 1, 1, c2);
    }
  } else if (itemId === 'jam' || itemId === 'truffle_oil') {
    px(ctx, 4, 5, 8, 9, c1);
    px(ctx, 5, 3, 6, 2, c2);
    px(ctx, 5, 7, 6, 5, c2);
    px(ctx, 6, 8, 4, 2, '#f0e8d8');
    if (itemId === 'truffle_oil') px(ctx, 7, 2, 2, 2, '#7a5a2a');
  } else if (itemId === 'cloth') {
    px(ctx, 3, 6, 10, 7, c1);
    px(ctx, 4, 8, 8, 1, c2);
    px(ctx, 4, 10, 8, 1, c2);
    px(ctx, 3, 12, 10, 1, c2);
  } else if (itemId === 'pumpkin_pie') {
    disc(ctx, 8, 9, 5, '#d8a058');
    px(ctx, 4, 7, 8, 3, c1);
    px(ctx, 5, 11, 6, 1, c2);
    px(ctx, 7, 8, 1, 2, '#a86a2a');
    px(ctx, 10, 9, 1, 1, '#a86a2a');
  } else if (itemId === 'omelette') {
    disc(ctx, 8, 9, 5, c1);
    px(ctx, 5, 7, 3, 2, '#f0e090');
    px(ctx, 9, 10, 2, 2, c2);
    px(ctx, 6, 11, 3, 1, '#e0b840');
  } else if (item.type === 'tool') {
    drawToolIcon(ctx, itemId);
  } else if (item.type === 'product') {
    // Eggs are drawn as eggs, every other product as a shaped product.
    if (/egg/.test(itemId)) {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.ellipse(8, 9, 4, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      px(ctx, 6, 6, 1, 1, '#ffffff');
      px(ctx, 5, 10, 1, 2, c2);
    } else {
      drawProductIcon(ctx, c1, c2, itemId);
    }
  } else {
    disc(ctx, 8, 9, 4, c1);
    px(ctx, 6, 7, 4, 2, c2);
  }
}

function drawUpgradeIcon(ctx: Ctx, id: string): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  if (id === 'boots') {
    px(ctx, 2, 3, 4, 7, '#8a5a34');
    px(ctx, 2, 3, 1, 7, '#b07848');
    px(ctx, 2, 9, 6, 2, '#7a4e2e');
    px(ctx, 1, 11, 7, 2, '#4a2e18');
    px(ctx, 4, 4, 2, 1, '#e8d0a0');
    px(ctx, 4, 6, 2, 1, '#e8d0a0');
    px(ctx, 9, 3, 4, 7, '#8a5a34');
    px(ctx, 9, 3, 1, 7, '#b07848');
    px(ctx, 9, 9, 6, 2, '#7a4e2e');
    px(ctx, 8, 11, 7, 2, '#4a2e18');
    px(ctx, 11, 4, 2, 1, '#e8d0a0');
    px(ctx, 11, 6, 2, 1, '#e8d0a0');
  } else {
    px(ctx, 3, 4, 10, 10, '#8a5a34');
    px(ctx, 4, 2, 8, 3, '#6a4426');
    px(ctx, 4, 5, 8, 2, '#a87446');
    px(ctx, 6, 1, 2, 4, '#6a4426');
    px(ctx, 9, 1, 2, 4, '#6a4426');
    px(ctx, 5, 9, 6, 4, '#a87446');
    px(ctx, 7, 7, 2, 2, '#e8c84a');
    px(ctx, 5, 10, 4, 1, '#c09058');
    px(ctx, 3, 13, 10, 1, '#5a3a20');
  }
}

function drawFestivalStall(ctx: Ctx): void {
  px(ctx, 0, 0, 32, 32, 'rgba(0,0,0,0)');
  px(ctx, 3, 14, 26, 16, '#c8a06a');
  px(ctx, 3, 14, 26, 2, '#e0b87a');
  px(ctx, 3, 14, 2, 16, '#a07a4a');
  px(ctx, 0, 7, 32, 9, '#c85a4c');
  for (let x = 0; x < 32; x += 8) {
    px(ctx, x, 7, 4, 9, '#f0e2c8');
  }
  px(ctx, 0, 16, 32, 2, '#8f4034');
  for (let x = 4; x < 32; x += 8) px(ctx, x, 5, 2, 3, '#8f4034');
  px(ctx, 6, 19, 8, 8, '#8a5a34');
  px(ctx, 7, 20, 6, 6, '#b8996a');
  px(ctx, 18, 20, 8, 4, '#6a8a5a');
  px(ctx, 19, 19, 6, 2, '#8ab86a');
  px(ctx, 20, 18, 4, 1, '#f0d060');
  px(ctx, 2, 30, 28, 2, 'rgba(0,0,0,0.16)');
}

function drawFestivalBanner(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 24, 'rgba(0,0,0,0)');
  px(ctx, 7, 2, 2, 21, '#6b4426');
  px(ctx, 2, 3, 12, 8, '#c85a4c');
  px(ctx, 2, 10, 12, 2, '#f0e2c8');
  px(ctx, 5, 5, 6, 3, '#f8d878');
  px(ctx, 1, 22, 14, 2, '#8a6a44');
}

function drawBush(ctx: Ctx): void {
  px(ctx, 0, 0, 20, 14, 'rgba(0,0,0,0)');
  // Puffy cartoon bush: dark outline puffs, bright puffs on top, gloss
  // spot and juicy berry dots.
  const puff = (x: number, y: number, r: number, c: string): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  puff(6, 10, 4.5, '#2f6b2a');
  puff(12, 9, 5.5, '#2f6b2a');
  puff(16, 11, 3.5, '#2f6b2a');
  puff(6, 9, 4, '#4f9e3d');
  puff(12, 8, 5, '#5cab40');
  puff(16, 10, 3, '#5cab40');
  puff(10, 6, 3, '#71c250');
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(9, 5, 2.4, 1.2, -0.5, 0, Math.PI * 2);
  ctx.fill();
  puff(8, 10, 1.1, '#e8452e');
  puff(14, 11, 1.1, '#ff6a8a');
  puff(12, 7, 1, '#ffb83a');
}

function drawBird(ctx: Ctx, frame: number): void {
  px(ctx, 0, 0, 10, 6, 'rgba(0,0,0,0)');
  px(ctx, 4, 2, 3, 2, '#3a3340');
  px(ctx, 6, 1, 2, 2, '#3a3340');
  px(ctx, 8, 2, 1, 1, '#5a5262');
  if (frame === 0) {
    px(ctx, 1, 0, 4, 1, '#4a4250');
    px(ctx, 2, 1, 3, 1, '#4a4250');
    px(ctx, 7, 0, 2, 1, '#4a4250');
  } else {
    px(ctx, 1, 4, 4, 1, '#4a4250');
    px(ctx, 2, 3, 3, 1, '#4a4250');
    px(ctx, 7, 4, 2, 1, '#4a4250');
  }
}

function drawButterfly(ctx: Ctx, frame: number, variant: number): void {
  px(ctx, 0, 0, 8, 6, 'rgba(0,0,0,0)');
  const wing = variant === 0 ? '#f0a24a' : '#8ac8e8';
  const wingLight = variant === 0 ? '#f8d878' : '#d8f0ff';
  const spread = frame === 0 ? 1 : 0;
  px(ctx, 2 - spread, 1, 2, 2, wingLight);
  px(ctx, 4, 1, 2, 2, wing);
  px(ctx, 2 - spread, 3, 2, 2, wing);
  px(ctx, 4, 3, 2, 2, wingLight);
  px(ctx, 3, 2, 1, 3, '#3a2a1a');
  px(ctx, 2, 0, 1, 1, '#3a2a1a');
  px(ctx, 4, 0, 1, 1, '#3a2a1a');
}

/**
 * The locked-field price sign: a wooden board on a post. Drawn as art rather
 * than a text box so the price reads as a thing standing in the field. The
 * text sits on top of this, so the board carries the frame, shading and
 * nails while the label carries only words.
 */
function drawPlotSign(ctx: Ctx, w: number, h: number): void {
  px(ctx, 0, 0, w, h, 'rgba(0,0,0,0)');
  const postX = Math.round(w / 2) - 3;
  // Post first, so the board overlaps it and reads as mounted in front.
  px(ctx, postX, 18, 6, h - 18, '#7a5129');
  px(ctx, postX, 18, 2, h - 18, '#9c6a38');
  px(ctx, postX + 5, 18, 1, h - 18, '#5c3c1e');

  // Board, with a dark rim and a lit top edge.
  px(ctx, 0, 2, w, 22, '#5c3c1e');
  px(ctx, 1, 1, w - 2, 22, '#6b4423');
  px(ctx, 2, 0, w - 4, 22, '#7a5129');
  px(ctx, 2, 0, w - 4, 2, '#9c6a38');
  // Cream face the words sit on.
  px(ctx, 4, 3, w - 8, 16, '#f0e0bd');
  px(ctx, 4, 3, w - 8, 1, '#fff8e6');
  px(ctx, 4, 18, w - 8, 1, '#d6c39a');
  // Grain lines, kept faint so they never fight the text.
  px(ctx, 6, 8, w - 12, 1, 'rgba(122, 81, 41, 0.16)');
  px(ctx, 6, 14, w - 12, 1, 'rgba(122, 81, 41, 0.16)');
  // Corner nails.
  for (const nx of [5, w - 7]) {
    px(ctx, nx, 4, 2, 2, '#b98449');
    px(ctx, nx, 4, 1, 1, '#e0b573');
  }
  // Ground shadow so the post sits on the grass.
  px(ctx, postX - 3, h - 2, 12, 2, 'rgba(0,0,0,0.18)');
}

function drawFence(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 14, 'rgba(0,0,0,0)');
  // Warm timber rails with two posts. The old pickets were near-white, so a
  // field's ring of fence stacked into a bright lattice that read as a grid
  // error over the grass; brown rails sit down and read as a farm boundary.
  px(ctx, 0, 5, 16, 2, '#ab7742');
  px(ctx, 0, 5, 16, 1, '#c78e52');
  px(ctx, 0, 8, 16, 2, '#ab7742');
  px(ctx, 0, 8, 16, 1, '#c78e52');
  px(ctx, 0, 9, 16, 1, '#7a5129');
  for (const x of [2, 10]) {
    px(ctx, x, 3, 3, 10, '#8d5f36');
    px(ctx, x, 3, 1, 10, '#b9834d');
    px(ctx, x + 2, 3, 1, 10, '#6b4423');
    px(ctx, x, 2, 3, 1, '#c78e52');
  }
  px(ctx, 1, 13, 14, 1, 'rgba(0,0,0,0.16)');
}

/** An upright rail piece, used for the left and right edges of a field fence. */
function drawFenceVertical(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 16, 'rgba(0,0,0,0)');
  // A side-on run of fence: the rails travel down the tile and the only posts
  // are the narrow uprights. The old art put wide horizontal slabs here, so a
  // column of them read as a stack of front-facing fences instead of a side view.
  px(ctx, 4, 0, 2, 16, '#ab7742');
  px(ctx, 4, 0, 1, 16, '#c78e52');
  px(ctx, 5, 0, 1, 16, '#7a5129');
  px(ctx, 9, 0, 2, 16, '#ab7742');
  px(ctx, 9, 0, 1, 16, '#c78e52');
  px(ctx, 10, 0, 1, 16, '#7a5129');
  // Narrow upright posts at the tile joints tie the run together.
  for (const y of [0, 8]) {
    px(ctx, 3, y, 9, 2, '#8d5f36');
    px(ctx, 3, y, 9, 1, '#c78e52');
    px(ctx, 3, y + 1, 9, 1, '#6b4423');
  }
  px(ctx, 3, 2, 9, 1, 'rgba(0,0,0,0.14)');
  px(ctx, 3, 15, 9, 1, 'rgba(0,0,0,0.16)');
}

/**
 * A taller gate post with a small cap. Drawn so its resting rails sit level with
 * the top rail of the neighbouring fence, leaving a clean walk-through gap.
 */
function drawGatePost(ctx: Ctx): void {
  px(ctx, 0, 0, 12, 20, 'rgba(0,0,0,0)');
  px(ctx, 4, 4, 4, 15, '#8a5a34');
  px(ctx, 4, 4, 1, 15, '#bb8c58');
  // A modest cap the same width family as the post, with a ball knob,
  // instead of a wide orange slab floating above a thin post.
  px(ctx, 2, 2, 8, 2, '#8a5a34');
  px(ctx, 2, 2, 8, 1, '#c98d54');
  px(ctx, 5, 0, 2, 2, '#a8743f');
  px(ctx, 2, 4, 8, 1, '#5f3d20');
  px(ctx, 4, 19, 4, 1, 'rgba(0,0,0,0.22)');
}

/** A clipped hedge strip that runs along a field's outer edge. */
function drawHedgeStrip(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 8, 'rgba(0,0,0,0)');
  // Row of little puffs with dark outline and sunlit tops.
  const puff = (x: number, y: number, r: number, c: string): void => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  puff(3, 5, 3.2, '#2f6b2a');
  puff(8, 4, 3.4, '#2f6b2a');
  puff(13, 5, 3.2, '#2f6b2a');
  puff(3, 4, 2.7, '#4f9e3d');
  puff(8, 3, 2.9, '#5cab40');
  puff(13, 4, 2.7, '#5cab40');
  puff(6, 2, 1.6, '#71c250');
  puff(11, 2, 1.6, '#71c250');
}

function drawLilypad(ctx: Ctx): void {
  px(ctx, 0, 0, 12, 8, 'rgba(0,0,0,0)');
  // Soft shadow on the water under the pad, then a notched leaf with a
  // sunlit top edge and a pale flower bud.
  px(ctx, 1, 5, 10, 2, 'rgba(28, 78, 112, 0.45)');
  px(ctx, 1, 3, 9, 3, '#5b9b3a');
  px(ctx, 0, 4, 11, 2, '#4f8c38');
  px(ctx, 3, 2, 6, 1, '#79bd58');
  px(ctx, 2, 3, 2, 1, '#8ccc68');
  px(ctx, 4, 6, 3, 1, '#3f7d3a');
  px(ctx, 9, 2, 2, 2, '#f2e6f0');
  px(ctx, 10, 2, 1, 1, '#f8b8d0');
}

function drawReed(ctx: Ctx): void {
  px(ctx, 0, 0, 8, 16, 'rgba(0,0,0,0)');
  px(ctx, 3, 6, 2, 9, '#5b7a3a');
  px(ctx, 2, 9, 1, 6, '#4f6a32');
  px(ctx, 5, 10, 1, 5, '#6f8a3a');
  px(ctx, 3, 2, 2, 4, '#8a6a3a');
  px(ctx, 3, 2, 1, 4, '#a8844a');
}

function drawMoon(ctx: Ctx): void {
  px(ctx, 0, 0, 40, 40, 'rgba(0,0,0,0)');
  disc(ctx, 20, 20, 13, '#e8e8d8');
  disc(ctx, 18, 18, 11, '#f4f4e8');
  disc(ctx, 15, 16, 3, '#d8d8c8');
  disc(ctx, 24, 22, 4, '#d8d8c8');
  disc(ctx, 20, 26, 2, '#d8d8c8');
  px(ctx, 12, 13, 2, 1, '#ffffff');
}

function drawGrassField(ctx: Ctx, w: number, h: number, base: number, seed: number): void {
  const rng = mulberry32(seed);
  px(ctx, 0, 0, w, h, base);
  const blades = Math.round(420 * (w * h) / (96 * 96));
  for (let i = 0; i < blades; i++) {
    const x = Math.floor(rng() * w);
    const y = Math.floor(rng() * h);
    const tall = rng() > 0.7 ? 3 : 2;
    px(ctx, x, y, 1, tall, shade(base, rng() > 0.45 ? 20 : -18));
  }
  for (let i = 0; i < 30; i++) {
    const x = Math.floor(rng() * (w - 4));
    const y = Math.floor(rng() * (h - 4));
    px(ctx, x, y, 3, 1, shade(base, 28));
    px(ctx, x + 1, y + 1, 1, 2, shade(base, -10));
  }
  for (let i = 0; i < 9; i++) {
    const x = Math.floor(rng() * (w - 3));
    const y = Math.floor(rng() * (h - 3));
    px(ctx, x, y, 1, 2, shade(base, 38));
    px(ctx, x + 2, y + 1, 1, 1, '#e8dfa0');
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.floor(rng() * (w - 5));
    const y = Math.floor(rng() * (h - 4));
    px(ctx, x, y, 4, 2, shade(base, -30));
    px(ctx, x + 1, y, 2, 1, '#9a9580');
  }
}

function drawShadowSoft(ctx: Ctx, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  for (let i = 12; i > 0; i--) {
    ctx.fillStyle = `rgba(20, 16, 8, ${0.055 + (12 - i) * 0.004})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, (w * 0.46 * i) / 12, (h * 0.42 * i) / 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGlow(ctx: Ctx, w: number, h: number): void {
  const gradient = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
  gradient.addColorStop(0, 'rgba(255, 252, 230, 1)');
  gradient.addColorStop(0.18, 'rgba(255, 240, 180, 0.72)');
  gradient.addColorStop(0.45, 'rgba(255, 205, 110, 0.28)');
  gradient.addColorStop(0.75, 'rgba(255, 180, 80, 0.08)');
  gradient.addColorStop(1, 'rgba(255, 180, 80, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

function drawVignette(ctx: Ctx, w: number, h: number): void {
  const gradient = ctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, w * 0.68);
  gradient.addColorStop(0, 'rgba(8, 16, 20, 0)');
  gradient.addColorStop(0.7, 'rgba(8, 16, 20, 0.04)');
  gradient.addColorStop(1, 'rgba(5, 10, 16, 0.20)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

function drawPuddle(ctx: Ctx): void {
  px(ctx, 0, 0, 24, 10, 'rgba(0,0,0,0)');
  px(ctx, 4, 3, 16, 4, 'rgba(95, 150, 195, 0.40)');
  px(ctx, 2, 5, 20, 3, 'rgba(78, 130, 180, 0.36)');
  px(ctx, 7, 2, 9, 6, 'rgba(110, 170, 215, 0.28)');
  // Sky sheen sliding across the top, darker belly below.
  px(ctx, 5, 3, 14, 1, 'rgba(205, 240, 255, 0.45)');
  px(ctx, 8, 3, 3, 1, 'rgba(255,255,255,0.65)');
  px(ctx, 6, 7, 12, 2, 'rgba(45, 95, 135, 0.30)');
}

function drawSnowPatch(ctx: Ctx): void {
  px(ctx, 0, 0, 22, 9, 'rgba(0,0,0,0)');
  px(ctx, 3, 2, 16, 5, 'rgba(238, 247, 250, 0.72)');
  px(ctx, 5, 1, 10, 2, 'rgba(250, 253, 255, 0.8)');
  px(ctx, 1, 4, 20, 3, 'rgba(216, 235, 242, 0.5)');
  px(ctx, 6, 3, 5, 1, '#ffffff');
}

function drawRipple(ctx: Ctx): void {
  px(ctx, 0, 0, 16, 6, 'rgba(0,0,0,0)');
  // Two nested broken rings, pale where the light catches them.
  px(ctx, 4, 0, 8, 1, 'rgba(225, 250, 255, 0.9)');
  px(ctx, 7, 1, 2, 1, 'rgba(255,255,255,0.95)');
  px(ctx, 2, 2, 2, 1, 'rgba(190, 232, 250, 0.7)');
  px(ctx, 12, 2, 2, 1, 'rgba(190, 232, 250, 0.7)');
  px(ctx, 1, 3, 2, 1, 'rgba(170, 220, 245, 0.5)');
  px(ctx, 13, 3, 2, 1, 'rgba(170, 220, 245, 0.5)');
  px(ctx, 2, 4, 2, 1, 'rgba(160, 210, 235, 0.38)');
  px(ctx, 12, 4, 2, 1, 'rgba(160, 210, 235, 0.38)');
  px(ctx, 4, 5, 8, 1, 'rgba(150, 205, 235, 0.32)');
}

function drawRainSplash(ctx: Ctx): void {
  px(ctx, 0, 0, 12, 5, 'rgba(0,0,0,0)');
  px(ctx, 1, 1, 2, 1, 'rgba(190, 234, 255, 0.8)');
  px(ctx, 9, 1, 2, 1, 'rgba(190, 234, 255, 0.8)');
  px(ctx, 4, 2, 4, 1, 'rgba(220, 248, 255, 0.9)');
  px(ctx, 3, 3, 6, 1, 'rgba(135, 198, 230, 0.6)');
}

function drawPebble(ctx: Ctx, variant: number): void {
  px(ctx, 0, 0, 8, 6, 'rgba(0,0,0,0)');
  if (variant === 0) {
    px(ctx, 1, 2, 5, 3, '#8f8b78');
    px(ctx, 2, 1, 3, 1, '#b3ae98');
    px(ctx, 2, 4, 3, 1, '#706d5f');
  } else {
    px(ctx, 2, 1, 4, 4, '#9a907c');
    px(ctx, 3, 1, 2, 1, '#c0b59c');
    px(ctx, 2, 3, 2, 2, '#77705e');
  }
}

function drawDirtPatch(ctx: Ctx): void {
  px(ctx, 0, 0, 14, 8, 'rgba(0,0,0,0)');
  px(ctx, 2, 2, 10, 5, 'rgba(120, 94, 58, 0.32)');
  px(ctx, 4, 1, 6, 1, 'rgba(140, 110, 68, 0.26)');
  px(ctx, 5, 3, 2, 1, 'rgba(92, 70, 44, 0.34)');
  px(ctx, 9, 5, 1, 1, 'rgba(92, 70, 44, 0.3)');
}

function drawLeaf(ctx: Ctx): void {
  px(ctx, 0, 0, 6, 6, 'rgba(0,0,0,0)');
  px(ctx, 1, 2, 3, 2, '#c9823e');
  px(ctx, 2, 1, 2, 1, '#e0a04e');
  px(ctx, 3, 3, 2, 2, '#a8642e');
  px(ctx, 2, 4, 1, 1, '#8a4e24');
}

function drawSnowflake(ctx: Ctx): void {
  px(ctx, 0, 0, 5, 5, 'rgba(0,0,0,0)');
  px(ctx, 2, 0, 1, 5, '#eef8ff');
  px(ctx, 0, 2, 5, 1, '#eef8ff');
  px(ctx, 1, 1, 1, 1, '#c8e8f8');
  px(ctx, 3, 3, 1, 1, '#c8e8f8');
}

export function generateTextures(scene: Phaser.Scene): void {
  // ---- terrain per season
  for (const season of SEASONS) {
    for (let v = 0; v < 3; v++) {
      const base = v === 0 ? SEASON_INFO[season].grass : SEASON_INFO[season].grass2;
      makeTexture(scene, `grass_${season}_${v}`, 16, 16, (ctx, w, h) =>
        grassTile(ctx, w, h, base, mulberry32(100 + v + SEASONS.indexOf(season) * 7))
      );
    }
    makeTexture(scene, `tree_${season}`, 24, 32, (ctx) => drawTree(ctx, season));
    makeTexture(scene, `field_${season}`, 128, 128, (ctx, w, h) =>
      drawGrassField(ctx, w, h, SEASON_INFO[season].grass, 500 + SEASONS.indexOf(season) * 31)
    );
  }

  makeTexture(scene, 'path', 16, 16, drawPath);
  for (let f = 0; f < 3; f++) makeTexture(scene, `water${f}`, 16, 16, (ctx) => drawWater(ctx, f));
  makeTexture(scene, 'soil', 16, 16, (ctx) => drawSoil(ctx, 'dry'));
  makeTexture(scene, 'soil_wet', 16, 16, (ctx) => drawSoil(ctx, 'wet'));
  makeTexture(scene, 'soil_fert', 16, 16, (ctx) => drawSoil(ctx, 'fert'));
  for (let i = 0; i < 4; i++) makeTexture(scene, `flower_${i}`, 16, 16, (ctx) => drawFlower(ctx, i));
  makeTexture(scene, 'rock', 16, 16, drawRock);
  for (const kind of ['stone', 'copper', 'iron', 'gold', 'gem'] as const) {
    makeTexture(scene, `rock_${kind}`, 16, 16, (ctx) => drawMineRock(ctx, kind));
  }
  makeTexture(scene, 'rock_broken', 16, 16, (ctx) => drawMineRock(ctx, 'broken'));
  makeTexture(scene, 'festival_stall', 32, 32, drawFestivalStall);
  makeTexture(scene, 'festival_banner', 16, 24, drawFestivalBanner);

  // ---- HUD icons: coin, xp star, weather set and the eight nav buttons
  for (const key of HUD_ICON_KEYS) {
    makeTexture(scene, key, 16, 16, (ctx) => drawHudIcon(ctx, key));
  }

  // ---- player
  for (const dir of ['down', 'up', 'left', 'right'] as const) {
    for (let f = 0; f < 3; f++) {
      makeTexture(scene, `player_${dir}_${f}`, 16, 24, (ctx) => drawPlayer(ctx, dir, f));
    }
  }

  // ---- visitors
  for (const npc of Object.values(NPCS)) {
    for (let f = 0; f < 2; f++) {
      makeTexture(scene, `npc_${npc.id}`, 16, 24, (ctx) => drawNpc(ctx, npc, f));
    }
  }

  // ---- crops
  for (const crop of Object.values(CROPS)) {
    for (let stage = 0; stage < 4; stage++) {
      makeTexture(scene, `crop_${crop.id}_${stage}`, 16, 16, (ctx) => drawCrop(ctx, crop, stage));
    }
  }

  // ---- animals
  for (const animal of Object.values(ANIMALS)) {
    for (let f = 0; f < 2; f++) {
      makeTexture(scene, `animal_${animal.id}_${f}`, ANIMAL_SPRITE_W, ANIMAL_SPRITE_H, (ctx) =>
        drawAnimalSprite(ctx, animal, f)
      );
    }
  }

  // ---- buildings
  for (const def of Object.values(BUILDINGS)) {
    makeTexture(scene, `b_${def.id}`, def.w * 16, def.h * 16, (ctx, w, h) =>
      drawBuilding(ctx, def.id, w, h)
    );
  }
  // Fallback building art for unknown ids
  makeTexture(scene, 'b_unknown', 32, 32, (ctx) => {
    px(ctx, 2, 8, 28, 22, '#b8996a');
    px(ctx, 0, 4, 32, 8, '#8a5a34');
  });

  // ---- item icons
  for (const id of Object.keys(ITEMS)) {
    makeTexture(scene, `icon_${id}`, 16, 16, (ctx) => drawItemIcon(ctx, id));
  }
  for (const id of ['boots', 'backpack']) {
    makeTexture(scene, `icon_upgrade_${id}`, 16, 16, (ctx) => drawUpgradeIcon(ctx, id));
  }

  // ---- misc
  makeTexture(scene, 'rain', 4, 12, (ctx) => {
    px(ctx, 1, 0, 1, 9, '#d8f4ff');
    px(ctx, 0, 2, 1, 7, '#a8d8f0');
    px(ctx, 2, 4, 1, 6, '#8cc8e8');
    px(ctx, 3, 7, 1, 4, '#6aaed8');
  });
  makeTexture(scene, 'sparkle', 5, 5, (ctx) => {
    px(ctx, 2, 0, 1, 5, '#fff8d8');
    px(ctx, 0, 2, 5, 1, '#fff8d8');
    px(ctx, 1, 1, 1, 1, '#ffffff');
  });
  makeTexture(scene, 'water_drop', 4, 6, (ctx) => {
    px(ctx, 1, 0, 2, 2, '#b8e8ff');
    px(ctx, 0, 2, 4, 3, '#6ab0e0');
    px(ctx, 1, 2, 1, 2, '#d8f4ff');
  });
  makeTexture(scene, 'shadow', 24, 8, (ctx) => {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(12, 4, 11, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  makeTexture(scene, 'shadow_soft', 64, 24, drawShadowSoft);
  makeTexture(scene, 'glow', 96, 96, drawGlow);
  makeTexture(scene, 'vignette', 128, 128, drawVignette);
  makeTexture(scene, 'puddle', 24, 10, drawPuddle);
  makeTexture(scene, 'snow_patch', 22, 9, drawSnowPatch);
  makeTexture(scene, 'ripple', 16, 6, drawRipple);
  makeTexture(scene, 'rain_splash', 12, 5, drawRainSplash);
  makeTexture(scene, 'pebble_0', 8, 6, (ctx) => drawPebble(ctx, 0));
  makeTexture(scene, 'pebble_1', 8, 6, (ctx) => drawPebble(ctx, 1));
  makeTexture(scene, 'dirt_patch', 14, 8, drawDirtPatch);
  makeTexture(scene, 'leaf', 6, 6, drawLeaf);
  makeTexture(scene, 'pollen', 4, 4, (ctx) => {
    px(ctx, 1, 0, 2, 4, '#fff6c9');
    px(ctx, 0, 1, 4, 2, '#fff6c9');
    px(ctx, 0, 0, 1, 1, '#00000000');
    px(ctx, 3, 3, 1, 1, '#00000000');
  });
  makeTexture(scene, 'snowflake', 5, 5, drawSnowflake);
  makeTexture(scene, 'firefly', 5, 5, (ctx) => {
    px(ctx, 0, 0, 5, 5, 'rgba(0,0,0,0)');
    px(ctx, 2, 1, 1, 3, '#fff2a8');
    px(ctx, 1, 2, 3, 1, '#ffe066');
    px(ctx, 2, 2, 1, 1, '#ffffff');
  });
  makeTexture(scene, 'firefly_halo', 24, 24, (ctx) => {
    const gradient = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
    gradient.addColorStop(0, 'rgba(255, 248, 175, 0.85)');
    gradient.addColorStop(0.3, 'rgba(255, 232, 120, 0.38)');
    gradient.addColorStop(0.65, 'rgba(240, 215, 95, 0.11)');
    gradient.addColorStop(1, 'rgba(230, 205, 80, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 24, 24);
  });
  makeTexture(scene, 'moon_lamp', 256, 256, (ctx) => {
    // Soft cool moonlight pool that follows the farmer after dark. The stops
    // step down gently: a fast falloff from a bright centre drew a hard white
    // disc under the player's feet instead of a pool of light.
    const gradient = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(206, 230, 255, 0.16)');
    gradient.addColorStop(0.2, 'rgba(190, 218, 255, 0.12)');
    gradient.addColorStop(0.4, 'rgba(170, 202, 250, 0.08)');
    gradient.addColorStop(0.62, 'rgba(150, 184, 240, 0.04)');
    gradient.addColorStop(0.82, 'rgba(132, 166, 226, 0.015)');
    gradient.addColorStop(1, 'rgba(120, 156, 220, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  });
  makeTexture(scene, 'star', 3, 3, (ctx) => {
    px(ctx, 0, 0, 3, 3, 'rgba(0,0,0,0)');
    px(ctx, 1, 0, 1, 3, 'rgba(238, 244, 255, 0.9)');
    px(ctx, 0, 1, 3, 1, 'rgba(238, 244, 255, 0.9)');
    px(ctx, 1, 1, 1, 1, '#ffffff');
  });
  makeTexture(scene, 'cloud', 64, 24, (ctx) => {
    px(ctx, 0, 0, 64, 24, 'rgba(0,0,0,0)');
    disc(ctx, 20, 14, 8, '#ffffff');
    disc(ctx, 34, 10, 10, '#ffffff');
    disc(ctx, 48, 14, 7, '#ffffff');
    px(ctx, 12, 10, 42, 10, '#ffffff');
    px(ctx, 16, 18, 34, 4, '#dfe8f0');
  });
  makeTexture(scene, 'sun', 48, 48, (ctx) => {
    px(ctx, 0, 0, 48, 48, 'rgba(0,0,0,0)');
    disc(ctx, 24, 24, 14, '#ffe08a');
    disc(ctx, 24, 24, 10, '#fff4c0');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = 24 + Math.round(Math.cos(a) * 20);
      const y = 24 + Math.round(Math.sin(a) * 20);
      px(ctx, x - 2, y - 2, 4, 4, '#ffe08a');
    }
  });
  makeTexture(scene, 'moon', 40, 40, drawMoon);

  // grass tufts for decoration
  makeTexture(scene, 'tuft', 8, 8, (ctx) => {
    px(ctx, 0, 0, 8, 8, 'rgba(0,0,0,0)');
    px(ctx, 1, 4, 1, 4, '#5b9b3a');
    px(ctx, 3, 2, 1, 6, '#6fae4f');
    px(ctx, 5, 3, 1, 5, '#5b9b3a');
  });
  makeTexture(scene, 'bush', 20, 14, drawBush);
  makeTexture(scene, 'b_fence', 16, 16, drawFence);
  makeTexture(scene, 'b_fence_v', 16, 16, drawFenceVertical);
  makeTexture(scene, 'plot_sign', 48, 34, drawPlotSign);
  makeTexture(scene, 'fence', 16, 14, drawFence);
  makeTexture(scene, 'fence_gate_post', 12, 20, drawGatePost);
  makeTexture(scene, 'hedge_strip', 16, 8, drawHedgeStrip);
  makeTexture(scene, 'lilypad', 12, 8, drawLilypad);
  makeTexture(scene, 'reed', 8, 16, drawReed);
  for (let f = 0; f < 2; f++) {
    makeTexture(scene, `bird_${f}`, 10, 6, (ctx) => drawBird(ctx, f));
  }
  for (let v = 0; v < 2; v++) {
    for (let f = 0; f < 2; f++) {
      makeTexture(scene, `butterfly_${v}_${f}`, 8, 6, (ctx) => drawButterfly(ctx, f, v));
    }
  }
}

export function createPlayerAnimations(scene: Phaser.Scene): void {
  const dirs = ['down', 'up', 'left', 'right'] as const;
  for (const dir of dirs) {
    const key = `walk_${dir}`;
    if (scene.anims.exists(key)) continue;
    scene.anims.create({
      key,
      frames: [
        { key: `player_${dir}_1` },
        { key: `player_${dir}_0` },
        { key: `player_${dir}_2` },
        { key: `player_${dir}_0` }
      ],
      frameRate: 9,
      repeat: -1
    });
  }
}

export function iconKeyFor(itemId: string): string {
  return ITEMS[itemId] ? `icon_${itemId}` : 'icon_feed';
}

export function upgradeIconKeyFor(id: string): string {
  if (id === 'hoe') return 'icon_hoe';
  if (id === 'can') return 'icon_watering_can';
  if (id === 'boots' || id === 'backpack') return `icon_upgrade_${id}`;
  return 'icon_hoe';
}

export function animalTexture(species: string, frame: number): string {
  const def: AnimalDef | undefined = ANIMALS[species];
  return def ? `animal_${def.id}_${frame % 2}` : 'animal_chicken_0';
}

export function cropTexture(cropId: string, stage: number): string {
  return `crop_${cropId}_${Math.max(0, Math.min(3, stage))}`;
}

export function buildingTexture(id: string): string {
  return BUILDINGS[id] ? `b_${id}` : 'b_unknown';
}

/** Redraw the farmer's sprite frames in the chosen colours. */
export function applyAppearance(scene: Phaser.Scene, look: AppearanceSave): void {
  for (const dir of ['down', 'up', 'left', 'right'] as const) {
    for (let f = 0; f < 3; f++) {
      const key = `player_${dir}_${f}`;
      const texture = scene.textures.get(key);
      // Repaint the existing canvas in place. Removing a texture while the
      // player sprite and its animations still reference it would destroy the
      // frames and break both rendering and movement.
      if (texture instanceof Phaser.Textures.CanvasTexture && texture.key === key) {
        const ctx = texture.context;
        ctx.clearRect(0, 0, 16, 24);
        ctx.imageSmoothingEnabled = false;
        drawPlayer(ctx, dir, f, look);
        texture.refresh();
        continue;
      }
      makeTexture(scene, key, 16, 24, (ctx) => drawPlayer(ctx, dir, f, look));
    }
  }
}
