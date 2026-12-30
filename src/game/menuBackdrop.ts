import Phaser from 'phaser';
import { mulberry32 } from '../systems/util';

/**
 * The title screen scenery, painted once into a small canvas and then scaled up
 * with nearest-neighbour filtering. Painting at 480x270 keeps every edge on the
 * same art-pixel grid, which is what makes the scene read as hand-made pixel art
 * instead of a blurred vector drawing.
 */

const GW = 480;
const GH = 270;
const HORIZON = 128;

type Ctx = CanvasRenderingContext2D;

const SKY_TOP = '#6fb7dd';
const SKY_MID = '#a8d8e6';
const SKY_LOW = '#dcecd6';
const SKY_HAZE = '#f3eccd';

const SUN_X = 372;
const SUN_Y = 54;

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function pixel(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Blend two #rrggbb colours. */
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number): number => {
    const av = (pa >> shift) & 0xff;
    const bv = (pb >> shift) & 0xff;
    return Math.round(av + (bv - av) * t);
  };
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

/** Crisp filled circle drawn span by span, so the rim stays on the pixel grid. */
function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const span = Math.floor(Math.sqrt(r * r - y * y));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

/** Crisp filled ellipse: same idea as disc, with independent radii. */
function ellipseFill(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -ry; y <= ry; y++) {
    const t = 1 - (y * y) / (ry * ry);
    if (t <= 0) continue;
    const span = Math.floor(rx * Math.sqrt(t));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

/** Soft ground shadow: a squashed dark ellipse pinned under a subject. */
function groundShadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, alpha = 0.22): void {
  ctx.fillStyle = `rgba(38, 62, 32, ${alpha})`;
  for (let y = -ry; y <= ry; y++) {
    const t = 1 - (y * y) / (ry * ry);
    if (t <= 0) continue;
    const span = Math.floor(rx * Math.sqrt(t));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

// ---------------------------------------------------------------- sky ------

function paintSky(ctx: Ctx): void {
  for (let y = 0; y < HORIZON; y++) {
    const t = y / (HORIZON - 1);
    let color: string;
    if (t < 0.55) {
      color = mixHex(SKY_TOP, SKY_MID, t / 0.55);
    } else if (t < 0.85) {
      color = mixHex(SKY_MID, SKY_LOW, (t - 0.55) / 0.3);
    } else {
      color = mixHex(SKY_LOW, SKY_HAZE, (t - 0.85) / 0.15);
    }
    rect(ctx, 0, y, GW, 1, color);
  }
}

function paintSun(ctx: Ctx): void {
  // Clean concentric steps, no dithering. A dithered rim read as a dotted
  // circle rather than light; four flat warm rings sit quietly in pixel art.
  disc(ctx, SUN_X, SUN_Y, 40, 'rgba(255, 243, 199, 0.28)');
  disc(ctx, SUN_X, SUN_Y, 31, '#fdf0c4');
  disc(ctx, SUN_X, SUN_Y, 23, '#fff6d8');
  disc(ctx, SUN_X, SUN_Y, 15, '#fffbeb');
  disc(ctx, SUN_X, SUN_Y, 8, '#ffffff');
}

function paintSkyCloud(ctx: Ctx, x: number, y: number, scale: number, alpha: number): void {
  ctx.globalAlpha = alpha;
  const lobes: Array<[number, number, number]> = [
    [0, 0, 9],
    [11, -4, 12],
    [24, 0, 9],
    [33, 3, 6],
    [-10, 4, 6]
  ];
  for (const [lx, ly, r] of lobes) disc(ctx, x + lx * scale, y + ly * scale, r * scale, '#ffffff');
  // Soft underside so clouds do not look pasted on.
  for (const [lx, ly, r] of lobes) {
    ctx.fillStyle = 'rgba(196, 222, 236, 0.55)';
    const rr = Math.round(r * scale);
    const by = Math.round(y + (ly + r * 0.45) * scale);
    ctx.fillRect(Math.round(x + (lx - r * 0.7) * scale), by, Math.round(rr * 1.4), Math.max(1, Math.round(scale)));
  }
  ctx.globalAlpha = 1;
}

function paintSkyDetail(ctx: Ctx, rng: () => number): void {
  // Wisps of cirrus high up: thin horizontal smears, not blobs.
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rng() * GW);
    const y = 8 + Math.floor(rng() * 46);
    const w = 8 + Math.floor(rng() * 26);
    rect(ctx, x, y, w, 1, 'rgba(255, 255, 255, 0.35)');
  }
  paintSkyCloud(ctx, 46, 34, 1.2, 0.85);
  paintSkyCloud(ctx, 176, 20, 0.9, 0.7);
  paintSkyCloud(ctx, 300, 116, 0.8, 0.55);
  paintSkyCloud(ctx, 108, 92, 0.75, 0.5);
}

// -------------------------------------------------------------- hills ------

function paintMountains(ctx: Ctx, rng: () => number): void {
  // Far ridge: hazy blue-green that recedes behind the hills. The fill runs to
  // the bottom of the frame because the nearer hills do not always cover it —
  // a gap there showed a pale strip of sky across the whole horizon.
  const base = HORIZON - 4;
  const phase = rng() * 6.28;
  for (let x = 0; x < GW; x += 2) {
    const crest = base - 26 - Math.sin(x / 46 + phase) * 13 - Math.sin(x / 19 + phase * 2) * 4;
    const top = Math.round(crest);
    rect(ctx, x, top, 2, GH - top, '#9fbfc4');
    rect(ctx, x, top, 2, 1, '#b7d3d2');
    // A darker lower flank gives the ridge some body instead of a flat wash.
    rect(ctx, x, base - 8, 2, 10, 'rgba(120, 156, 154, 0.5)');
  }
}

function paintHills(ctx: Ctx, rng: () => number): void {
  const layers: Array<{ base: number; amp: number; fill: string; light: string; mid: string; step: number }> = [
    { base: HORIZON - 6, amp: 15, fill: '#8bb98c', light: '#a6cfa1', mid: '#7fae81', step: 52 },
    { base: HORIZON + 5, amp: 12, fill: '#6ea86a', light: '#8cc47d', mid: '#639c60', step: 38 },
    { base: HORIZON + 15, amp: 9, fill: '#5e9b52', light: '#7fbb62', mid: '#538c49', step: 29 }
  ];

  for (const [index, layer] of layers.entries()) {
    const phase = rng() * Math.PI * 2;
    const crests: number[] = [];
    for (let x = 0; x < GW; x += 2) {
      const crest =
        layer.base -
        Math.sin(x / layer.step + phase) * layer.amp -
        Math.sin(x / (layer.step * 2.7) + phase) * 4;
      const top = Math.round(crest);
      crests.push(top);
      rect(ctx, x, top, 2, GH - top, layer.fill);
      rect(ctx, x, top, 2, 1, layer.light);
    }

    // Field patches on the two nearest layers: they give the hills scale.
    if (index >= 1) {
      for (let i = 0; i < 26; i++) {
        const px = Math.floor(rng() * GW);
        const py = layer.base + 2 + Math.floor(rng() * 10);
        const pw = 6 + Math.floor(rng() * 16);
        rect(ctx, px, py, pw, 2, rng() > 0.5 ? layer.mid : layer.light);
      }
    }

    // A dark tree line along the second ridge: little sawtooth conifers.
    if (index === 1) {
      for (let x = 4; x < GW; x += 5) {
        const top = crests[Math.min(crests.length - 1, Math.floor(x / 2))] ?? layer.base;
        if (rng() > 0.45) {
          const h = 3 + Math.floor(rng() * 3);
          rect(ctx, x, top - h, 2, h + 1, '#4d7f4d');
        }
      }
    }
  }

  // A tiny distant village on the far ridge: a few rooftops and a spire.
  for (const [vx, vw] of [
    [92, 6],
    [102, 5],
    [112, 7],
    [123, 5]
  ] as Array<[number, number]>) {
    const top = HORIZON - 18;
    rect(ctx, vx, top, vw, 5, '#d8c8a8');
    rect(ctx, vx - 1, top - 3, vw + 2, 3, '#9a6b52');
  }
  rect(ctx, 136, HORIZON - 28, 3, 12, '#e0d2b4');
  rect(ctx, 135, HORIZON - 31, 5, 3, '#8c5f4a');
}

// ------------------------------------------------------------- ground ------

function pastureTop(x: number): number {
  // A gently rolling top edge. A flat line at the horizon made the field look
  // like a painted wall in front of the hills.
  return Math.round(HORIZON - 2 + Math.sin(x / 61 + 1.2) * 4 + Math.sin(x / 23) * 1.6);
}

function paintPasture(ctx: Ctx, rng: () => number): void {
  for (let x = 0; x < GW; x++) {
    const top = pastureTop(x);
    rect(ctx, x, top, 1, GH - top, '#74b64c');
  }

  // Broad mown bands, very low contrast: gives the field a sense of slope.
  for (let y = HORIZON; y < GH; y += 18) {
    for (let x = 0; x < GW; x++) {
      if (y < pastureTop(x) + 3) continue;
      rect(ctx, x, y, 1, 9, 'rgba(148, 208, 112, 0.10)');
    }
  }

  // Dappled light, drawn as soft clusters instead of scattered single pixels:
  // the old even scatter read as noise rather than sun on grass.
  for (let i = 0; i < 90; i++) {
    const cx = Math.floor(rng() * GW);
    const cy = HORIZON + 8 + Math.floor(rng() * (GH - HORIZON - 8));
    const depth = (cy - HORIZON) / (GH - HORIZON);
    const rw = 8 + Math.floor(rng() * 22) + depth * 14;
    const rh = 2 + Math.floor(rng() * 3) + (depth > 0.6 ? 2 : 0);
    const color = rng() > 0.45 ? 'rgba(146, 208, 108, 0.34)' : 'rgba(96, 160, 66, 0.26)';
    ellipseFill(ctx, cx, cy, rw, rh, color);
  }

  // Grass blades, longer and darker toward the camera.
  for (let i = 0; i < 260; i++) {
    const y = HORIZON + 8 + Math.floor(rng() * (GH - HORIZON - 8));
    const x = Math.floor(rng() * GW);
    if (y < pastureTop(x)) continue;
    const depth = (y - HORIZON) / (GH - HORIZON);
    const h = 1 + Math.round(depth * 3);
    rect(ctx, x, y - h, 1, h, depth > 0.5 ? '#5b9a3c' : '#7fbe55');
  }
}

function paintPath(ctx: Ctx): void {
  // Sweeps from the lower-left up to the barn door, staying well clear of the
  // pond. A squared curve reads better than a sine wave for a worn track.
  const top = 192;
  for (let y = top; y < GH; y++) {
    const u = (y - top) / (GH - top);
    const cx = 289 - 99 * Math.pow(u, 1.25);
    const halfWidth = 4 + u * 24;
    const left = Math.round(cx - halfWidth);
    const width = Math.round(halfWidth * 2);

    rect(ctx, left, y, width, 1, '#d9b57c');
    // A lit rim on the sunlit side and a dark worn edge on the other.
    rect(ctx, left + width - 3, y, 3, 1, '#e8cb96');
    rect(ctx, left, y, 2, 1, '#bb9560');

    // Wheel ruts and grit.
    if ((y * 7919) % 11 < 3) {
      rect(ctx, left + 3 + ((y * 31) % Math.max(1, width - 6)), y, 2, 1, '#c49f68');
    }
  }
}

// --------------------------------------------------------------- pond ------

function paintPond(ctx: Ctx, rng: () => number): void {
  const cx = 372;
  const cy = 228;
  const rx = 66;
  const ry = 25;

  // Damp mud bank, then a grass fringe over it.
  ellipseFill(ctx, cx, cy + 1, rx + 6, ry + 5, '#8a6a42');
  ellipseFill(ctx, cx, cy, rx + 4, ry + 3, '#9ec773');

  // Water body: deep at the bottom, sky-lit at the top.
  ellipseFill(ctx, cx, cy, rx, ry, '#3f86ad');
  for (let y = -ry; y <= ry; y++) {
    const t = 1 - (y * y) / (ry * ry);
    if (t <= 0) continue;
    const span = Math.floor(rx * Math.sqrt(t));
    const depth = (y + ry) / (ry * 2);
    let color: string;
    if (depth < 0.28) color = '#7cc4dd';
    else if (depth < 0.5) color = '#5aa8c9';
    else if (depth < 0.75) color = '#4a95b9';
    else color = '#3c7fa6';
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }

  // Sky reflection band across the upper water.
  ellipseFill(ctx, cx - 6, cy - ry * 0.44, rx * 0.62, ry * 0.22, 'rgba(196, 234, 244, 0.42)');

  // Ripple rows: long thin dashes that break up the flat blue.
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    const y = cy - ry + 4 + Math.round(t * (ry * 2 - 8));
    const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2))) - 6;
    if (span <= 4) continue;
    const w = 6 + Math.floor(rng() * Math.min(30, span * 1.4));
    const x = cx - span + Math.floor(rng() * Math.max(1, span * 2 - w));
    rect(ctx, x, y, w, 1, rng() > 0.4 ? 'rgba(196, 234, 244, 0.5)' : 'rgba(44, 96, 126, 0.35)');
  }

  // Sun glint column: stacked pale dashes on the side facing the sun.
  for (let i = 0; i < 9; i++) {
    const y = cy - ry + 6 + i * 4;
    const w = Math.max(3, 14 - i);
    rect(ctx, cx + 16 - w / 2, y, w, 1, 'rgba(255, 250, 224, 0.75)');
  }

  // A soft reflection of the barn on the water, as a vertical smear.
  for (let i = 0; i < 7; i++) {
    rect(ctx, cx - 34 + i, cy - ry * 0.3 + i * 2, 11 - i, 1, 'rgba(200, 96, 78, 0.18)');
  }

  // Lily pads, each with a notch and a highlight.
  for (const [lx, ly, lw] of [
    [-42, 2, 9],
    [-30, -8, 7],
    [22, 7, 8],
    [40, -3, 6],
    [-8, 12, 7],
    [8, -12, 6]
  ] as Array<[number, number, number]>) {
    ellipseFill(ctx, cx + lx, cy + ly, lw, Math.max(2, Math.round(lw * 0.5)), '#3f8a3c');
    ellipseFill(ctx, cx + lx, cy + ly - 1, lw - 2, Math.max(1, Math.round(lw * 0.3)), '#5cae4b');
    pixel(ctx, cx + lx, cy + ly, '#74b64c');
  }
  // Two pale blooms.
  for (const [bx, by] of [
    [cx + 24, cy + 5],
    [cx - 34, cy - 1]
  ] as Array<[number, number]>) {
    disc(ctx, bx, by, 2, '#f7e6ee');
    pixel(ctx, bx, by, '#ffe9a8');
  }

  // Reeds and cattails along the near bank.
  for (let i = 0; i < 16; i++) {
    const x = cx - rx + 6 + i * 9 + Math.floor(rng() * 3);
    const tall = 6 + Math.floor(rng() * 8);
    const baseY = cy + ry - 2 + Math.floor(rng() * 3);
    rect(ctx, x, baseY - tall, 1, tall, '#3f7a34');
    if (i % 3 === 0) {
      rect(ctx, x, baseY - tall - 3, 2, 3, '#a5763f');
    }
  }

  // Rim light on the near bank so the water sits in the ground.
  ctx.fillStyle = 'rgba(188, 226, 148, 0.5)';
  for (let x = -rx; x <= rx; x++) {
    const t = 1 - (x * x) / (rx * rx);
    if (t <= 0) continue;
    const y = cy + Math.floor(ry * Math.sqrt(t)) + 2;
    ctx.fillRect(Math.round(cx + x), Math.round(y), 1, 1);
  }
}

// ----------------------------------------------------------- buildings -----

function paintFarmhouse(ctx: Ctx, x: number, y: number): void {
  const W = 46;
  const H = 26;
  groundShadow(ctx, x + W / 2, y + 16 + H, W * 0.62, 5, 0.20);

  // Walls.
  rect(ctx, x, y + 16, W, H, '#f2e5c4');
  rect(ctx, x, y + 16, W, 2, '#dccba4');
  rect(ctx, x + W - 5, y + 16, 5, H, '#ddcba3');
  // Plank seams.
  for (let i = 1; i < 6; i++) {
    rect(ctx, x + 4 + i * 7, y + 18, 1, H - 2, 'rgba(196, 176, 138, 0.5)');
  }

  // Roof: stepped shingle rows.
  for (let i = 0; i < 12; i++) {
    const rowW = W + 6 - i * 2;
    const rowX = x - 3 + i;
    rect(ctx, rowX, y + 15 - i, rowW, 1, i < 2 ? '#6d3524' : i % 3 === 0 ? '#96543c' : '#8f4a32');
    if (i % 3 === 1) {
      for (let sx = rowX + 2; sx < rowX + rowW - 2; sx += 5) {
        pixel(ctx, sx, y + 15 - i, '#7d3d29');
      }
    }
  }
  // Chimney with a smoke cap.
  rect(ctx, x + 34, y + 1, 7, 11, '#8d6a4e');
  rect(ctx, x + 34, y + 1, 7, 2, '#a88465');
  rect(ctx, x + 33, y + 1, 9, 2, '#6d5138');

  // Lit windows with mullions and a warm spill.
  const window = (wx: number, wy: number, ww: number, wh: number): void => {
    rect(ctx, wx - 1, wy - 1, ww + 2, wh + 2, '#c9a56c');
    rect(ctx, wx, wy, ww, wh, '#ffd873');
    rect(ctx, wx, wy, ww, 1, '#fff0b4');
    rect(ctx, wx + Math.floor(ww / 2), wy, 1, wh, '#c99a3e');
    rect(ctx, wx, wy + Math.floor(wh / 2), ww, 1, '#c99a3e');
    rect(ctx, wx - 2, wy + wh + 1, ww + 4, 1, 'rgba(255, 216, 115, 0.25)');
  };
  window(x + 6, y + 22, 9, 9);
  window(x + 29, y + 22, 8, 9);

  // Door with a step.
  rect(ctx, x + 18, y + 28, 8, 14, '#7a4724');
  rect(ctx, x + 19, y + 29, 6, 13, '#9a6134');
  rect(ctx, x + 21, y + 32, 2, 1, '#f0d79a');
  rect(ctx, x + 17, y + 41, 10, 2, '#c9b48c');

  // Flower box under the left window.
  rect(ctx, x + 5, y + 32, 11, 3, '#8d5a33');
  for (let i = 0; i < 4; i++) {
    pixel(ctx, x + 6 + i * 3, y + 31, i % 2 === 0 ? '#e58ba8' : '#f2e05a');
  }
}

function paintBarn(ctx: Ctx, x: number, y: number): void {
  const W = 54;
  const H = 30;
  groundShadow(ctx, x + W / 2, y + 16 + H, W * 0.6, 5, 0.22);

  rect(ctx, x, y + 16, W, H, '#c05240');
  rect(ctx, x, y + 16, W, 2, '#d9694f');
  rect(ctx, x + W - 6, y + 16, 6, H, '#96382b');
  // Vertical board seams.
  for (let i = 1; i < 8; i++) {
    rect(ctx, x + i * 6, y + 18, 1, H - 2, 'rgba(150, 56, 43, 0.6)');
  }

  for (let i = 0; i < 13; i++) {
    const rowW = W + 6 - i * 2;
    rect(ctx, x - 3 + i, y + 15 - i, rowW, 1, i < 2 ? '#7d2d22' : i % 3 === 0 ? '#a8483a' : '#8d3b2d');
  }

  // White cross doors.
  rect(ctx, x + 17, y + 23, 21, 23, '#f4ead2');
  rect(ctx, x + 18, y + 24, 19, 22, '#8f3628');
  rect(ctx, x + 25, y + 24, 4, 22, '#f4ead2');
  rect(ctx, x + 18, y + 32, 19, 4, '#f4ead2');
  // Loft window.
  rect(ctx, x + 24, y + 6, 7, 6, '#f4ead2');
  rect(ctx, x + 25, y + 7, 5, 4, '#5e2a1f');

  // Hay bale leaning on the corner.
  rect(ctx, x + W - 3, y + 34, 8, 6, '#d9b25e');
  rect(ctx, x + W - 3, y + 34, 8, 1, '#e8c97f');
  rect(ctx, x + W - 1, y + 35, 1, 4, '#b8913d');
}

function paintFence(ctx: Ctx, x0: number, y: number, posts: number, gap: number): void {
  groundShadow(ctx, x0 + (posts * gap) / 2, y + 13, (posts * gap) / 2, 2.4, 0.16);
  rect(ctx, x0, y + 4, posts * gap, 2, '#c08a52');
  rect(ctx, x0, y + 4, posts * gap, 1, '#d9a467');
  rect(ctx, x0, y + 9, posts * gap, 2, '#8f5c32');
  for (let i = 0; i <= posts; i++) {
    const x = x0 + i * gap;
    rect(ctx, x, y, 2, 13, '#b57a45');
    rect(ctx, x, y, 1, 13, '#8f5c32');
    rect(ctx, x, y, 1, 1, '#d9a467');
  }
}

// --------------------------------------------------------------- flora -----

function paintTree(ctx: Ctx, x: number, y: number, size: number, seed: number): void {
  const rng = mulberry32(seed);
  const trunkW = Math.max(2, Math.round(3 * size));
  const trunkH = Math.round(14 * size);

  groundShadow(ctx, x + 1, y + trunkH + 2, 11 * size, 3 * size, 0.20);

  // Trunk with a lit left edge.
  rect(ctx, x, y, trunkW, trunkH, '#7a4724');
  rect(ctx, x, y, 1, trunkH, '#96603a');
  rect(ctx, x, y + trunkH - 1, trunkW + 1, 1, '#5e3519');

  const lobes: Array<[number, number, number]> = [
    [0, -6, 12],
    [-11, 0, 9],
    [11, -1, 9],
    [4, -15, 8],
    [-6, -13, 7]
  ].map(([lx, ly, r]) => [lx * size, ly * size, r * size] as [number, number, number]);

  const cx = x + trunkW / 2;
  const cy = y - 2;
  // Three passes: outline, body, sunlit cap on the upper-left.
  for (const [lx, ly, r] of lobes) disc(ctx, cx + lx, cy + ly, r + 1, '#2b5c28');
  for (const [lx, ly, r] of lobes) disc(ctx, cx + lx, cy + ly, r, '#3f8a3c');
  for (const [lx, ly, r] of lobes) disc(ctx, cx + lx - r * 0.22, cy + ly - r * 0.3, r * 0.62, '#58a848');
  disc(ctx, cx - 3 * size, cy - 14 * size, 4 * size, '#74bd58');

  // Apples.
  for (let i = 0; i < 6; i++) {
    const ax = cx + (rng() - 0.5) * 26 * size;
    const ay = cy + (rng() - 0.7) * 22 * size;
    rect(ctx, ax, ay, 2, 2, '#d9523f');
    pixel(ctx, ax, ay, '#ef7a5e');
  }
}

function paintSheep(ctx: Ctx, x: number, y: number, s = 1): void {
  groundShadow(ctx, x + 5 * s, y + 11 * s, 6 * s, 2 * s, 0.18);
  const r = (px: number, py: number, w: number, h: number, c: string): void =>
    rect(ctx, x + px * s, y + py * s, w * s, h * s, c);
  r(1, 3, 8, 5, '#f7f4ea');
  r(2, 2, 6, 1, '#ffffff');
  r(1, 7, 8, 1, '#d9d4c6');
  r(0, 4, 1, 3, '#eae5d6');
  r(8, 2, 3, 3, '#4a4038');
  r(9, 2, 2, 1, '#f7f4ea');
  r(2, 8, 1, 3, '#4a4038');
  r(7, 8, 1, 3, '#4a4038');
  r(9, 3, 1, 1, '#2f2721');
}

function paintChicken(ctx: Ctx, x: number, y: number, s = 1): void {
  groundShadow(ctx, x + 4 * s, y + 9 * s, 4 * s, 1.6 * s, 0.18);
  const r = (px: number, py: number, w: number, h: number, c: string): void =>
    rect(ctx, x + px * s, y + py * s, w * s, h * s, c);
  r(1, 2, 5, 4, '#fbf6e6');
  r(5, 1, 2, 2, '#fbf6e6');
  r(7, 2, 1, 1, '#e8a33c');
  r(5, 1, 1, 1, '#d9523f');
  r(1, 2, 4, 2, '#efe8d2');
  r(2, 6, 1, 2, '#e8a33c');
  r(4, 6, 1, 2, '#e8a33c');
}

function paintFlora(ctx: Ctx, rng: () => number): void {
  // Flower clusters rather than single pixels: a stem, two leaves, a bloom.
  const blooms = ['#f2e05a', '#f7f7f2', '#e58ba8', '#c9a3e8', '#f2e05a'];
  for (let i = 0; i < 64; i++) {
    const x = Math.floor(rng() * GW);
    const y = HORIZON + 12 + Math.floor(rng() * (GH - HORIZON - 20));
    if (y < pastureTop(x) + 4) continue;
    const depth = (y - HORIZON) / (GH - HORIZON);
    const s = depth > 0.55 ? 2 : 1;
    const color = blooms[i % blooms.length];

    rect(ctx, x, y - s - 1, 1, s + 1, '#4f8f38');
    rect(ctx, x - 1, y - 1, 1, 1, '#4f8f38');
    rect(ctx, x + 1, y - 2, 1, 1, '#4f8f38');
    rect(ctx, x - s, y - s - 2, s * 2 + 1, s, color);
    pixel(ctx, x, y - s - 2, '#fff3b0');
  }

  // A hedgerow along the far edge of the pasture, following the rolling crest
  // so the horizon does not read as a straight painted line.
  for (let x = 0; x < GW; x += 2) {
    const top = pastureTop(x);
    const h = 3 + ((x * 7) % 4);
    rect(ctx, x, top - h + 1, 2, h, '#4a8340');
    rect(ctx, x, top - h + 1, 2, 1, '#5f9c4c');
  }

  // Foreground grass band: taller blades framing the bottom of the picture.
  for (let i = 0; i < 190; i++) {
    const x = Math.floor(rng() * GW);
    const y = GH - 1 - Math.floor(rng() * 14);
    const h = 3 + Math.floor(rng() * 6);
    rect(ctx, x, y - h, 1, h, rng() > 0.5 ? '#4f8f38' : '#63a844');
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rng() * GW);
    const y = GH - 2 - Math.floor(rng() * 8);
    rect(ctx, x, y - 7, 1, 7, '#3f7a34');
    pixel(ctx, x, y - 8, rng() > 0.5 ? '#f2e05a' : '#f7f7f2');
  }
}

// --------------------------------------------------------------- scene -----

function paintScene(ctx: Ctx): void {
  paintSky(ctx);
  paintSun(ctx);
  paintSkyDetail(ctx, mulberry32(313));
  paintMountains(ctx, mulberry32(88));
  paintHills(ctx, mulberry32(4242));
  paintPasture(ctx, mulberry32(99));
  paintPath(ctx);

  // Everything that stands on the ground, back to front.
  paintFence(ctx, 24, HORIZON + 26, 8, 12);
  paintTree(ctx, 10, HORIZON + 18, 1.15, 7);
  paintTree(ctx, 64, HORIZON + 8, 0.95, 11);
  paintTree(ctx, 430, HORIZON + 10, 1.05, 13);
  paintTree(ctx, 462, HORIZON + 26, 1.3, 17);
  paintTree(ctx, 404, HORIZON + 46, 0.85, 19);

  paintPond(ctx, mulberry32(23));

  paintFarmhouse(ctx, 200, 138);
  paintBarn(ctx, 266, 146);

  paintFence(ctx, 128, HORIZON + 68, 6, 13);
  paintFence(ctx, 396, HORIZON + 74, 6, 13);

  paintSheep(ctx, 246, HORIZON + 72, 1.5);
  paintSheep(ctx, 268, HORIZON + 84, 1.2);
  paintChicken(ctx, 318, HORIZON + 94, 1.4);
  paintChicken(ctx, 336, HORIZON + 102, 1.1);
  paintChicken(ctx, 224, HORIZON + 98, 1.2);

  paintFlora(ctx, mulberry32(555));
}

function buildCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = GW;
  canvas.height = GH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  paintScene(ctx);
  return canvas;
}

function buildCloud(width: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 22;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    const lobes: Array<[number, number, number]> = [
      [0, 6, 7],
      [9, 2, 10],
      [21, 5, 8],
      [31, 8, 5]
    ];
    for (const [lx, ly, r] of lobes) disc(ctx, lx + 6, ly + 6, r, '#ffffff');
    for (const [lx, ly, r] of lobes) {
      ctx.fillStyle = 'rgba(196, 222, 236, 0.6)';
      ctx.fillRect(lx + 4, ly + 6 + Math.round(r * 0.6), Math.round(r * 1.5), 2);
    }
  }
  return canvas;
}

function buildBird(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 7;
  canvas.height = 5;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    rect(ctx, 0, 1, 2, 1, '#4b5f52');
    rect(ctx, 5, 1, 2, 1, '#4b5f52');
    rect(ctx, 2, 2, 3, 1, '#4b5f52');
    rect(ctx, 1, 3, 1, 1, '#4b5f52');
    rect(ctx, 5, 3, 1, 1, '#4b5f52');
  }
  return canvas;
}

export interface TitleBackdrop {
  destroy(): void;
}

let textureCounter = 0;

export function paintTitleBackdrop(scene: Phaser.Scene, width: number, height: number): TitleBackdrop {
  const objects: Phaser.GameObjects.GameObject[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  const keys: string[] = [];

  const addCanvasTexture = (canvas: HTMLCanvasElement): string => {
    const key = `title_art_${++textureCounter}`;
    keys.push(key);
    scene.textures.addCanvas(key, canvas);
    if (scene.textures.exists(key)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    return key;
  };

  const artKey = addCanvasTexture(buildCanvas());
  const scale = Math.max(width / GW, height / GH);
  const drawW = GW * scale;
  const drawH = GH * scale;
  // Bias the crop toward the farmstead, which sits right of centre.
  const drawX = (width - drawW) * 0.66;
  const drawY = height - drawH;

  const art = scene.add.image(drawX, drawY, artKey).setOrigin(0, 0).setDepth(-100);
  art.setDisplaySize(drawW, drawH);
  objects.push(art);

  const cloudSpecs = [
    { x: 0.1, y: 0.1, w: 52, speed: 30000, drift: 0.05 },
    { x: 0.44, y: 0.22, w: 34, speed: 38000, drift: 0.07 },
    { x: 0.72, y: 0.06, w: 40, speed: 33000, drift: 0.04 },
    { x: 0.28, y: 0.02, w: 26, speed: 42000, drift: 0.05 }
  ];

  for (const [index, spec] of cloudSpecs.entries()) {
    const key = addCanvasTexture(buildCloud(spec.w));
    const cloud = scene.add
      .image(drawX + drawW * spec.x, drawY + drawH * spec.y, key)
      .setOrigin(0, 0)
      .setScale(scale)
      .setAlpha(0.92)
      .setDepth(-95);
    cloud.setDisplaySize(spec.w * scale, 22 * scale);
    objects.push(cloud);
    const travel = drawW * spec.drift;
    tweens.push(
      scene.tweens.add({
        targets: cloud,
        x: cloud.x + travel,
        duration: spec.speed + index * 3000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      })
    );
  }

  // Pond glitter: three thin highlight strips that breathe on the water.
  for (let i = 0; i < 3; i++) {
    const glint = scene.add
      .rectangle(
        drawX + drawW * (0.63 + i * 0.022),
        drawY + drawH * (0.8 + i * 0.028),
        drawW * 0.05,
        Math.max(2, scale * 1.5),
        0xffffff,
        0.5
      )
      .setOrigin(0.5, 0.5)
      .setDepth(-90);
    objects.push(glint);
    tweens.push(
      scene.tweens.add({
        targets: glint,
        alpha: { from: 0.12, to: 0.55 },
        scaleX: { from: 0.65, to: 1.2 },
        duration: 2200 + i * 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      })
    );
  }

  // A small flock of birds crossing the sky.
  const birdKey = addCanvasTexture(buildBird());
  for (let i = 0; i < 3; i++) {
    const bird = scene.add
      .image(drawX + drawW * (0.2 + i * 0.06), drawY + drawH * (0.14 + i * 0.035), birdKey)
      .setOrigin(0.5, 0.5)
      .setScale(Math.max(1, scale * 0.8))
      .setAlpha(0.75)
      .setDepth(-94);
    objects.push(bird);
    tweens.push(
      scene.tweens.add({
        targets: bird,
        x: bird.x + drawW * 0.12,
        y: bird.y - drawH * 0.02,
        duration: 16000 + i * 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      })
    );
  }

  return {
    destroy(): void {
      for (const tween of tweens) tween.remove();
      for (const obj of objects) obj.destroy();
      for (const key of keys) {
        if (scene.textures.exists(key)) scene.textures.remove(key);
      }
    }
  };
}
