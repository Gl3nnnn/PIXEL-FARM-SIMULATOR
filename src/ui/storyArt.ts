/**
 * The four prologue illustrations.
 *
 * Each scene paints once onto a 216x324 canvas and is then scaled up with
 * nearest-neighbour filtering, so every edge falls on the same art-pixel grid.
 * Scenes that carry a little life (a candle, fireflies, drifting mist) paint a
 * still base into an off-screen canvas and then redraw only the moving parts on
 * top of it - cheap enough to run every frame.
 */

const AW = 216;
const AH = 324;

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ primitives

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function px(ctx: Ctx, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Blend two #rrggbb colours; used for the stepped sky gradients. */
function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number): number => {
    const va = (pa >> shift) & 0xff;
    const vb = (pb >> shift) & 0xff;
    return Math.round(va + (vb - va) * t);
  };
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

/** A vertical band of flat colour steps: the pixel-art way to do a gradient. */
function skyBands(ctx: Ctx, y0: number, y1: number, stops: string[], rows: number): void {
  const bandH = (y1 - y0) / rows;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const seg = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1)));
    const localT = t * (stops.length - 1) - seg;
    rect(ctx, 0, y0 + i * bandH, AW, bandH + 1, mixHex(stops[seg], stops[seg + 1], localT));
  }
}

/** Ordered 2x2 dither, used for candle light and window glow. */
function ditherRect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  for (let py = 0; py < h; py++) {
    for (let pxx = 0; pxx < w; pxx++) {
      if ((pxx + py) % 2 === 0) ctx.fillRect(Math.round(x + pxx), Math.round(y + py), 1, 1);
    }
  }
}

function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const span = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    if (span <= 0) continue;
    ctx.fillRect(Math.round(cx - span), Math.round(cy + y), span * 2 + 1, 1);
  }
}

/** Flat pixel ellipse, drawn by scanlines so the edge stays on the grid. */
function ellipseFill(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let y = -ry; y <= ry; y++) {
    const q = 1 - (y * y) / (ry * ry);
    if (q <= 0) continue;
    const half = Math.round(rx * Math.sqrt(q));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2 + 1, 1);
  }
}

/** Wide halo built from a dithered disc, so it never shows as flat bands. */
function softGlow(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let ring = 0; ring < 4; ring++) {
    const rr = Math.round(r * (1 - ring * 0.22));
    const step = ring + 2;
    for (let y = -rr; y <= rr; y++) {
      const span = Math.floor(Math.sqrt(Math.max(0, rr * rr - y * y)));
      if (span <= 0) continue;
      for (let x = -span; x <= span; x++) {
        if (((x + y) & (step - 1)) === 0) ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
      }
    }
  }
}

/** Soft warm pool of light: solid core fading out through dither steps. */
function glow(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  const steps: Array<[number, number]> = [
    [1, 0.14],
    [0.74, 0.26],
    [0.48, 0.4],
    [0.26, 0.62]
  ];
  for (const [scale, alpha] of steps) {
    ctx.globalAlpha = alpha;
    disc(ctx, cx, cy, Math.max(1, Math.round(r * scale)), color);
  }
  ctx.globalAlpha = 1;
}

/** Wider, flatter light pool for lamps close to the ground. */
function lightPool(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  const steps: Array<[number, number]> = [
    [1, 0.1],
    [0.78, 0.16],
    [0.55, 0.22],
    [0.32, 0.3]
  ];
  for (const [scale, alpha] of steps) {
    ctx.globalAlpha = alpha;
    ellipseFill(ctx, cx, cy, Math.round(rx * scale), Math.round(ry * scale), color);
  }
  ctx.globalAlpha = 1;
}

/** Deterministic pseudo-random in [0,1) so a scene repaints identically. */
function rnd(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// --------------------------------------------------------------------- scenery

/** Wood-plank wall: vertical boards with a seam and a lighter top edge. */
function planks(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, dark: string, light: string): void {
  rect(ctx, x, y, w, h, base);
  for (let px0 = x; px0 < x + w; px0 += 13) {
    rect(ctx, px0, y, 1, h, dark);
    rect(ctx, px0 + 1, y, 1, h, light);
  }
  for (let py0 = y + 34; py0 < y + h; py0 += 34) {
    rect(ctx, x, py0, w, 1, dark);
  }
}

/** Grain lines and knots for a wooden surface. */
function woodGrain(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  for (let py0 = y + 6; py0 < y + h; py0 += 9) {
    const lead = Math.round(Math.sin(py0 * 0.7) * 6);
    rect(ctx, x + 8 + lead, py0, w - 16 - Math.abs(lead), 1, color);
  }
  for (let i = 0; i < 4; i++) {
    const kx = x + 22 + rnd(i + y) * (w - 44);
    const ky = y + 12 + rnd(i + x) * (h - 24);
    rect(ctx, kx, ky, 3, 1, color);
    rect(ctx, kx, ky + 1, 1, 1, color);
  }
}

/** A soft cloud: flat body, a rounded shoulder, and a lit underside. */
function cloud(ctx: Ctx, x: number, y: number, w: number, h: number, body: string, shade: string): void {
  rect(ctx, x, y, w, h, body);
  rect(ctx, x + Math.round(w * 0.16), y - h, Math.round(w * 0.46), h, body);
  rect(ctx, x + Math.round(w * 0.52), y - Math.round(h * 0.6), Math.round(w * 0.3), Math.round(h * 0.6), body);
  rect(ctx, x + Math.round(w * 0.16), y + h - 1, Math.round(w * 0.5), 1, shade);
  rect(ctx, x, y + h - 1, w, 1, shade);
}

/** One ridge line drawn column by column, so the silhouette is hand-cut. */
function ridge(ctx: Ctx, baseY: number, amp: number, seed: number, color: string, floorY: number): void {
  for (let x = 0; x < AW; x++) {
    const y =
      baseY -
      Math.round(Math.sin((x + seed) * 0.045) * amp + Math.sin((x + seed) * 0.12) * (amp * 0.32));
    rect(ctx, x, y, 1, floorY - y, color);
  }
}

/** Distant house: gabled roof, optional lit window. */
function houseRoof(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  wall: string,
  roof: string,
  lit: boolean
): void {
  rect(ctx, x, y, w, h, wall);
  const rows = Math.ceil(h * 0.7);
  for (let i = 0; i < rows; i++) {
    const inset = Math.round((i / rows) * (w * 0.42));
    rect(ctx, x + inset, y - i, w - inset * 2, 2, roof);
  }
  if (lit) rect(ctx, x + Math.round(w / 3), y + 4, 3, 4, '#ffce7e');
}

/** Pine silhouette, used for the night treeline. */
function pine(ctx: Ctx, x: number, baseY: number, h: number, color: string): void {
  rect(ctx, x, baseY - h * 0.22, 2, h * 0.22, color);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const halfW = Math.round((h * 0.2) * (1 - t * 0.55));
    const top = baseY - h + Math.round(t * h * 0.62);
    for (let row = 0; row < Math.round(h * 0.2); row++) {
      const w = Math.round(halfW * (row / (h * 0.2)) * 2);
      rect(ctx, x + 1 - w / 2, top + row, w, 1, color);
    }
  }
}

/** A short run of fence posts and rails following a gentle slope. */
function fence(ctx: Ctx, x0: number, x1: number, y: number, color: string, step = 14): void {
  for (let x = x0; x <= x1; x += step) {
    const dy = Math.round(Math.sin(x * 0.09) * 2);
    rect(ctx, x, y + dy, 2, 14, color);
  }
  for (let x = x0; x < x1; x++) {
    const dy = Math.round(Math.sin(x * 0.09) * 2);
    rect(ctx, x, y + dy + 4, 1, 2, color);
    rect(ctx, x, y + dy + 10, 1, 2, color);
  }
}

/** Three-blade grass tuft. */
function tuft(ctx: Ctx, x: number, y: number, color: string, light: string): void {
  rect(ctx, x, y - 5, 1, 5, color);
  rect(ctx, x + 2, y - 4, 1, 4, color);
  rect(ctx, x + 4, y - 6, 1, 6, light);
  rect(ctx, x + 1, y - 1, 3, 1, color);
}

// ------------------------------------------------------------- 1. The Letter

function paintLetter(ctx: Ctx): void {
  // Evening room: plank wall, ceiling beam, a darker floor line.
  planks(ctx, 0, 0, AW, 200, '#3d2c20', '#221610', '#4c3524');
  rect(ctx, 0, 0, AW, 11, '#2a1b12');
  rect(ctx, 0, 11, AW, 2, '#5a4029');
  rect(ctx, 0, 182, AW, 18, '#2b1d14');
  ditherRect(ctx, 0, 174, AW, 10, '#241811');

  // Small framed picture on the left wall.
  rect(ctx, 18, 34, 34, 28, '#2b1c12');
  rect(ctx, 20, 36, 30, 24, '#6b4f38');
  rect(ctx, 22, 38, 26, 20, '#2f3f38');
  rect(ctx, 22, 52, 26, 6, '#3d5145');
  rect(ctx, 30, 44, 6, 8, '#8a6a47');
  rect(ctx, 37, 46, 5, 6, '#8a6a47');

  // Night window with a split frame, a moon and a scatter of stars.
  rect(ctx, 136, 26, 70, 96, '#120c09');
  skyBandsRect(ctx, 140, 30, 62, 88, ['#1d2f4a', '#2d4463', '#485f7a', '#71849a'], 12);
  disc(ctx, 178, 52, 8, '#f4e9c8');
  disc(ctx, 181, 50, 7, '#2d4463');
  pixelStars(ctx, [
    [148, 42, 1],
    [156, 56, 2],
    [146, 74, 1],
    [166, 38, 1],
    [188, 92, 2],
    [196, 66, 1],
    [172, 104, 1],
    [146, 100, 2]
  ]);
  rect(ctx, 170, 26, 3, 96, '#120c09');
  rect(ctx, 136, 70, 70, 3, '#120c09');
  rect(ctx, 136, 26, 4, 96, '#120c09');
  rect(ctx, 199, 26, 4, 96, '#120c09');
  rect(ctx, 132, 120, 78, 5, '#6b4a30');
  rect(ctx, 132, 120, 78, 1, '#8f6742');

  // Curtain gathered to the left of the window.
  rect(ctx, 118, 24, 18, 100, '#5f2622');
  rect(ctx, 120, 24, 7, 100, '#7c352d');
  rect(ctx, 126, 24, 3, 100, '#4a1d19');
  rect(ctx, 116, 20, 22, 4, '#3b2a1e');
  rect(ctx, 116, 122, 22, 4, '#4a1d19');

  // Hanging lamp: chain, shade, bulb, and the glow it throws.
  rect(ctx, 63, 0, 2, 28, '#241811');
  rect(ctx, 60, 26, 8, 3, '#3b2a1c');
  rect(ctx, 52, 29, 24, 7, '#3f2c1d');
  rect(ctx, 54, 29, 20, 2, '#5c4229');
  rect(ctx, 56, 36, 16, 4, '#d6a65c');
  rect(ctx, 58, 40, 12, 2, '#8a6a2f');
  glow(ctx, 64, 46, 44, '#ffcf85');
  rect(ctx, 61, 38, 6, 7, '#fff2c4');
  rect(ctx, 62, 45, 4, 3, '#ffe1a0');

  // Timber table: lit far edge, then a deep grain surface.
  rect(ctx, 0, 196, AW, 4, '#8a6141');
  rect(ctx, 0, 200, AW, 124, '#6a4630');
  woodGrain(ctx, 0, 200, AW, 124, '#54351f');
  rect(ctx, 0, 200, AW, 2, '#a2764d');
  lightPool(ctx, 96, 236, 104, 46, '#ffbe72');
  ditherRect(ctx, 0, 200, AW, 6, '#a2764d');

  // The letter, slightly askew, with ruled lines and a wax seal.
  ctx.save();
  ctx.translate(30, 214);
  ctx.rotate(-0.06);
  rect(ctx, 3, 3, 92, 58, '#4a2f1d');
  rect(ctx, 0, 0, 92, 58, '#f3e7cb');
  rect(ctx, 0, 52, 92, 6, '#ddc9a1');
  rect(ctx, 0, 0, 92, 2, '#fffaf0');
  rect(ctx, 46, 0, 1, 58, '#d5c19a');
  for (let i = 0; i < 5; i++) {
    const wide = i === 4 ? 44 : 74;
    rect(ctx, 8, 9 + i * 9, wide, 2, '#b09a78');
  }
  rect(ctx, 62, 6, 4, 26, '#d5c19a');
  disc(ctx, 76, 46, 7, '#8d3529');
  disc(ctx, 75, 45, 5, '#a8433a');
  disc(ctx, 75, 45, 3, '#c25b4c');
  rect(ctx, 74, 43, 1, 5, '#7c2b21');
  rect(ctx, 72, 45, 5, 1, '#7c2b21');
  ctx.restore();

  // Brass key lying beside the letter, bow ring and teeth.
  ctx.save();
  ctx.translate(136, 268);
  ctx.rotate(0.24);
  rect(ctx, 0, 6, 44, 4, '#c99a45');
  rect(ctx, 0, 6, 44, 1, '#f0cb7d');
  rect(ctx, 0, 9, 44, 1, '#8a6a2f');
  rect(ctx, 2, 0, 12, 16, '#d9a94f');
  rect(ctx, 3, 1, 10, 2, '#f5d391');
  disc(ctx, 8, 8, 5, '#8a6a2f');
  disc(ctx, 8, 8, 3, '#6a4630');
  rect(ctx, 34, 10, 3, 7, '#d9a94f');
  rect(ctx, 41, 10, 3, 5, '#d9a94f');
  px(ctx, 44, 6, '#fff0c0');
  ctx.restore();

  // Candle in a little dish; the flame itself is animated on top.
  ellipseFill(ctx, 181, 224, 13, 4, '#3f2a1c');
  ellipseFill(ctx, 181, 223, 12, 3, '#6b4a30');
  rect(ctx, 176, 196, 10, 26, '#e8d6ac');
  rect(ctx, 176, 196, 3, 26, '#f7ecd2');
  rect(ctx, 184, 196, 2, 26, '#c9b489');
  rect(ctx, 180, 192, 2, 5, '#4a3320');
  glow(ctx, 181, 190, 22, '#ffd06a');

  // Teacup on a saucer, with steam added by the overlay.
  ellipseFill(ctx, 26, 262, 15, 5, '#3f2a1c');
  ellipseFill(ctx, 26, 261, 13, 4, '#d8c9ac');
  rect(ctx, 16, 248, 20, 13, '#efe4cb');
  rect(ctx, 16, 248, 20, 2, '#fffaf0');
  rect(ctx, 35, 251, 3, 6, '#efe4cb');
  ellipseFill(ctx, 26, 248, 9, 2, '#6b4a30');

  // Inkwell and a leaning quill.
  rect(ctx, 96, 296, 14, 16, '#2f2a35');
  rect(ctx, 96, 296, 14, 3, '#4a4658');
  rect(ctx, 98, 300, 10, 8, '#12101a');
  rect(ctx, 100, 299, 8, 1, '#6f7fa0');
  ctx.save();
  ctx.translate(104, 296);
  ctx.rotate(-0.42);
  rect(ctx, 0, -30, 1, 30, '#c9b489');
  rect(ctx, -2, -38, 5, 9, '#f3ead2');
  rect(ctx, -1, -36, 3, 5, '#d8c9ac');
  ctx.restore();

  // Dust motes floating in the lamp light.
  ctx.globalAlpha = 0.7;
  for (const [x, y] of [
    [98, 104],
    [118, 84],
    [84, 132],
    [130, 116],
    [90, 66],
    [110, 148]
  ] as Array<[number, number]>) {
    px(ctx, x, y, '#ffe2a0');
  }
  ctx.globalAlpha = 1;
}

/** Sky bands inside a rectangle, for windows. */
function skyBandsRect(ctx: Ctx, x: number, y: number, w: number, h: number, stops: string[], rows: number): void {
  const bandH = h / rows;
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const seg = Math.min(stops.length - 2, Math.floor(t * (stops.length - 1)));
    const localT = t * (stops.length - 1) - seg;
    rect(ctx, x, y + i * bandH, w, bandH + 1, mixHex(stops[seg], stops[seg + 1], localT));
  }
}

function pixelStars(ctx: Ctx, list: Array<[number, number, number]>): void {
  for (const [x, y, size] of list) {
    ctx.globalAlpha = 0.55 + (size / 2) * 0.45;
    rect(ctx, x, y, size, size, '#f1e8cd');
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------- 2. The Road Back

function paintRoad(ctx: Ctx): void {
  // Golden hour: cool overhead, warm at the horizon.
  skyBands(ctx, 0, 182, ['#3d5570', '#6b7184', '#9a8290', '#cfa284', '#f0c58e'], 26);

  // Low sun with a layered halo.
  ctx.globalAlpha = 0.32;
  softGlow(ctx, 150, 142, 46, '#ffdca8');
  ctx.globalAlpha = 1;
  glow(ctx, 150, 142, 30, '#ffeecc');
  disc(ctx, 150, 142, 16, '#ffeec2');
  disc(ctx, 150, 142, 12, '#fff8e2');

  // Long clouds catching the last light.
  cloud(ctx, 8, 52, 64, 5, '#c8b6b8', '#a8929c');
  cloud(ctx, 26, 44, 34, 5, '#d6c2c0', '#b09aa0');
  cloud(ctx, 112, 74, 76, 4, '#e3c3ba', '#c19f9c');
  cloud(ctx, 146, 66, 40, 4, '#ebcdc0', '#c9a8a0');
  cloud(ctx, 2, 104, 52, 3, '#d3b3a8', '#b69890');
  cloud(ctx, 170, 108, 44, 3, '#e0bdae', '#bf9d94');

  // Four ridges, each hazier than the one in front.
  ridge(ctx, 168, 10, 4, '#87969a', AH);
  rect(ctx, 0, 168, AW, 2, '#9aa6a6');
  ridge(ctx, 184, 11, 46, '#63796f', AH);
  ridge(ctx, 198, 10, 96, '#4b6455', AH);
  ridge(ctx, 212, 8, 140, '#3a5245', AH);

  // The mine arch cut into the far ridge, timbered and dark.
  rect(ctx, 168, 150, 34, 26, '#455650');
  rect(ctx, 172, 156, 26, 20, '#16201c');
  rect(ctx, 168, 148, 4, 28, '#5d6f60');
  rect(ctx, 198, 148, 4, 28, '#5d6f60');
  rect(ctx, 168, 146, 34, 4, '#6e8170');
  rect(ctx, 170, 148, 30, 2, '#82957f');
  rect(ctx, 176, 176, 2, 8, '#2a3630');
  rect(ctx, 192, 176, 2, 8, '#2a3630');
  rect(ctx, 176, 180, 18, 1, '#3f4f44');

  // Village rooftops on the mid ridge, two windows still awake.
  houseRoof(ctx, 96, 176, 30, 18, '#4a382a', '#6f4436', true);
  houseRoof(ctx, 126, 180, 22, 14, '#433224', '#5f3a2e', false);
  houseRoof(ctx, 60, 182, 26, 14, '#473528', '#66402f', false);
  houseRoof(ctx, 148, 184, 18, 12, '#3f2f22', '#59372c', false);
  // Church tower with a spire.
  rect(ctx, 116, 166, 12, 16, '#4a382a');
  rect(ctx, 118, 158, 8, 10, '#3d2d21');
  rect(ctx, 120, 148, 4, 11, '#59403a');
  rect(ctx, 121, 144, 2, 5, '#6b4d34');
  rect(ctx, 119, 168, 3, 4, '#ffce7e');
  // Chimney with a thin thread of smoke.
  rect(ctx, 100, 166, 3, 10, '#3a2a1f');
  ctx.globalAlpha = 0.45;
  rect(ctx, 101, 160, 2, 6, '#b6a89c');
  rect(ctx, 100, 154, 3, 5, '#c4b6a8');
  ctx.globalAlpha = 1;

  // Meadow floor and the road running home.
  rect(ctx, 0, 206, AW, AH - 206, '#415c46');
  ditherRect(ctx, 0, 200, AW, 10, '#4d6852');
  for (let i = 0; i < 60; i++) {
    const gx = Math.round(rnd(i) * AW);
    const gy = 214 + Math.round(rnd(i + 40) * 104);
    px(ctx, gx, gy, rnd(i + 9) > 0.5 ? '#4f6b49' : '#37503c');
  }

  for (let y = 204; y < AH; y++) {
    const t = (y - 204) / (AH - 204);
    const cx = 116 + Math.sin(t * 3.2) * 22 - t * 10;
    const half = 3 + t * 30;
    rect(ctx, cx - half, y, half * 2, 1, '#b08a5e');
    rect(ctx, cx - half, y, Math.max(1, half * 0.5), 1, '#c9a476');
    rect(ctx, cx + half - 2, y, 2, 1, '#96714a');
  }

  // Fence following the far side of the road.
  fence(ctx, 0, 92, 218, '#4a3626', 16);
  fence(ctx, 150, 214, 226, '#43301f', 18);

  // Weathered signpost leaning into the weeds.
  ctx.save();
  ctx.translate(34, 232);
  ctx.rotate(-0.07);
  rect(ctx, 14, 8, 4, 54, '#54402c');
  rect(ctx, 14, 8, 1, 54, '#6b5335');
  rect(ctx, 0, 0, 40, 14, '#5e4429');
  rect(ctx, 2, 2, 36, 10, '#7d5c3f');
  rect(ctx, 2, 2, 36, 1, '#9a7550');
  rect(ctx, 0, 0, 40, 2, '#8a6a47');
  rect(ctx, 6, 5, 20, 2, '#c2a175');
  rect(ctx, 6, 9, 13, 1, '#b08a5e');
  rect(ctx, 30, 4, 2, 6, '#5e4429');
  ctx.restore();

  // The traveller walking away: pack, coat, boots, staff.
  const traveller = (x: number, y: number): void => {
    rect(ctx, x + 3, y + 16, 3, 13, '#2a2b33');
    rect(ctx, x + 10, y + 16, 3, 13, '#2a2b33');
    rect(ctx, x + 2, y + 27, 5, 3, '#1b1c22');
    rect(ctx, x + 9, y + 27, 5, 3, '#1b1c22');
    rect(ctx, x + 2, y + 2, 12, 15, '#3f5c6b');
    rect(ctx, x + 2, y + 2, 4, 15, '#4f7284');
    rect(ctx, x + 3, y + 12, 10, 1, '#32495a');
    rect(ctx, x + 1, y - 1, 14, 5, '#5b4230');
    rect(ctx, x, y - 3, 16, 3, '#6b4d34');
    rect(ctx, x - 3, y + 3, 5, 12, '#7b563a');
    rect(ctx, x - 3, y + 3, 5, 2, '#8f6a47');
    disc(ctx, x + 8, y - 7, 4, '#e0b58c');
    rect(ctx, x + 4, y - 11, 9, 3, '#3b2a1e');
    rect(ctx, x + 3, y - 12, 11, 1, '#4a3626');
    rect(ctx, x + 12, y + 12, 4, 3, '#e0b58c');
    rect(ctx, x + 16, y - 8, 2, 26, '#8a6a47');
  };
  traveller(100, 250);

  // Verges: tufts, seed heads and a few flowers.
  for (const [x, y] of [
    [12, 250],
    [24, 268],
    [64, 258],
    [78, 276],
    [140, 262],
    [152, 286],
    [186, 254],
    [198, 274],
    [40, 300],
    [120, 306],
    [170, 308],
    [8, 288]
  ] as Array<[number, number]>) {
    tuft(ctx, x, y, '#476b45', '#6a9159');
  }
  for (const [x, y, c] of [
    [20, 246, '#e8dc9a'],
    [68, 272, '#e8b4c0'],
    [146, 280, '#e8dc9a'],
    [190, 268, '#e8b4c0']
  ] as Array<[number, number, string]>) {
    rect(ctx, x, y, 2, 2, c);
    px(ctx, x + 1, y + 2, '#6a9159');
  }
}

// ------------------------------------------------------- 3. The Lamp Still Lit

function paintLamp(ctx: Ctx): void {
  // Deep night sky with a hint of green at the treeline.
  skyBands(ctx, 0, 214, ['#080f1e', '#101d33', '#1b2c47', '#273a56'], 22);

  // Milky way: a diagonal drift of faint stars.
  ctx.globalAlpha = 0.14;
  for (let i = 0; i < 260; i++) {
    const t = rnd(i * 3.1);
    const x = t * AW;
    const y = 118 - t * 92 + rnd(i * 7.7) * 30;
    px(ctx, x, y, '#a8c0e4');
  }
  ctx.globalAlpha = 1;

  // Moon, high and cold, ringed by a pale halo.
  glow(ctx, 44, 46, 40, '#bcd4f0');
  disc(ctx, 44, 46, 13, '#e8f0fa');
  disc(ctx, 44, 46, 11, '#f6fbff');
  disc(ctx, 40, 42, 3, '#d6e4f4');
  disc(ctx, 48, 51, 2, '#d6e4f4');
  disc(ctx, 46, 40, 1, '#d6e4f4');

  // Scattered stars of three sizes.
  pixelStars(ctx, [
    [92, 26, 1],
    [110, 44, 2],
    [134, 22, 1],
    [158, 38, 1],
    [180, 20, 2],
    [200, 52, 1],
    [72, 62, 1],
    [122, 68, 1],
    [146, 58, 1],
    [192, 76, 1],
    [66, 96, 1],
    [102, 90, 1],
    [166, 96, 1],
    [208, 100, 1],
    [24, 78, 1],
    [86, 110, 1]
  ]);

  // Treeline silhouette behind the house.
  for (let i = 0; i < 9; i++) {
    pine(ctx, 4 + i * 24, 200, 34 + Math.round(rnd(i) * 26), '#0b1a20');
  }
  rect(ctx, 0, 196, AW, 18, '#0b1a20');

  // Distant hills catching a little moonlight.
  ridge(ctx, 206, 7, 30, '#16292c', AH);
  rect(ctx, 0, 214, AW, AH - 214, '#20362f');
  ditherRect(ctx, 0, 210, AW, 6, '#2a433a');

  // ---- the farmhouse ----
  const hx = 52;
  const hy = 130;

  // Roof: steep, with a chimney and a weathercock.
  for (let i = 0; i < 26; i++) {
    const inset = Math.round((i / 26) * 44);
    rect(ctx, hx + inset, hy + i, 116 - inset * 2, 2, '#2b2a35');
  }
  rect(ctx, hx + 10, hy + 22, 96, 2, '#3a3846');
  rect(ctx, hx + 16, hy + 34, 84, 2, '#33313f');
  rect(ctx, 138, 96, 9, 28, '#2a2933');
  rect(ctx, 137, 94, 11, 3, '#3d3b48');
  rect(ctx, 141, 86, 1, 8, '#3d3b48');
  rect(ctx, 139, 86, 5, 1, '#3d3b48');
  ctx.globalAlpha = 0.28;
  rect(ctx, 140, 78, 3, 8, '#9aa8c0');
  rect(ctx, 142, 70, 4, 8, '#8b9ab4');
  ctx.globalAlpha = 1;

  // Gable end wall in warm plaster, with beams.
  rect(ctx, hx + 6, hy + 24, 104, 66, '#3b3630');
  rect(ctx, hx + 8, hy + 26, 100, 62, '#4a4238');
  rect(ctx, hx + 8, hy + 26, 100, 2, '#5c5245');
  for (let i = 0; i < 4; i++) rect(ctx, hx + 8 + i * 26, hy + 26, 1, 62, '#332c26');
  rect(ctx, hx + 8, hy + 56, 100, 1, '#332c26');
  ditherRect(ctx, hx + 8, hy + 60, 100, 28, '#3d372e');

  // The one lit window, and two dark ones.
  rect(ctx, 62, 156, 30, 26, '#1d1a16');
  rect(ctx, 64, 158, 26, 22, '#3a2a18');
  glow(ctx, 77, 169, 20, '#ffce7e');
  rect(ctx, 65, 159, 24, 20, '#e6b86a');
  rect(ctx, 66, 160, 22, 18, '#ffd489');
  rect(ctx, 76, 159, 2, 20, '#8a6830');
  rect(ctx, 65, 168, 24, 2, '#8a6830');
  // A silhouette sitting in the window.
  rect(ctx, 70, 172, 8, 6, '#5c4620');
  disc(ctx, 74, 171, 2, '#5c4620');
  rect(ctx, 62, 154, 30, 2, '#2a2520');

  rect(ctx, 108, 158, 18, 16, '#1d1a16');
  rect(ctx, 109, 159, 16, 14, '#2a2a35');
  rect(ctx, 117, 159, 1, 14, '#1d1a16');
  rect(ctx, 80, 120, 0, 0, '#000000');

  // Door with a porch, and a lamp beside it spilling amber across the steps.
  rect(ctx, 92, 168, 22, 40, '#2a2119');
  rect(ctx, 94, 170, 18, 38, '#5a4130');
  rect(ctx, 96, 172, 14, 34, '#4a3527');
  rect(ctx, 100, 174, 6, 10, '#3a2a1e');
  rect(ctx, 100, 188, 6, 14, '#3a2a1e');
  px(ctx, 108, 188, '#d9a94f');
  rect(ctx, 88, 166, 30, 3, '#6b4a30');
  rect(ctx, 88, 166, 30, 1, '#8a6141');

  // Porch lantern hanging from the eave.
  rect(ctx, 112, 150, 1, 8, '#2a2520');
  rect(ctx, 109, 158, 9, 3, '#3d3b48');
  rect(ctx, 110, 161, 7, 9, '#5c5245');
  rect(ctx, 111, 162, 5, 7, '#ffe6a8');
  glow(ctx, 113, 166, 18, '#ffce7e');
  lightPool(ctx, 113, 214, 34, 12, '#ffbe72');
  rect(ctx, 109, 170, 9, 2, '#3d3b48');

  // Steps down to the path, lit amber.
  rect(ctx, 86, 206, 34, 5, '#3f3229');
  rect(ctx, 86, 206, 34, 1, '#5e4c3c');
  rect(ctx, 82, 211, 42, 5, '#372c24');
  rect(ctx, 82, 211, 42, 1, '#544334');
  lightPool(ctx, 103, 217, 22, 6, '#ffbe72');

  // Farming tools leaning by the door: hoe, watering can, seed pouch.
  ctx.save();
  ctx.translate(70, 190);
  ctx.rotate(0.14);
  rect(ctx, 0, 0, 2, 34, '#7b563a');
  rect(ctx, -3, -2, 8, 3, '#8d9aa2');
  rect(ctx, -3, -2, 8, 1, '#b6c2c8');
  ctx.restore();

  rect(ctx, 124, 196, 12, 12, '#4a6b74');
  rect(ctx, 124, 196, 12, 2, '#5f8590');
  rect(ctx, 122, 202, 3, 2, '#4a6b74');
  rect(ctx, 135, 192, 4, 5, '#3f5c64');
  rect(ctx, 137, 189, 2, 5, '#4a6b74');
  rect(ctx, 126, 199, 8, 6, '#3a555c');

  rect(ctx, 60, 206, 11, 10, '#8a6a47');
  rect(ctx, 60, 204, 11, 3, '#a08054');
  rect(ctx, 62, 202, 7, 2, '#c2a175');
  for (let i = 0; i < 3; i++) px(ctx, 63 + i * 3, 200, '#6a9159');

  // Overgrown brambles along the fence line.
  fence(ctx, 0, 48, 226, '#3a2c22', 15);
  fence(ctx, 150, 214, 232, '#332620', 16);
  for (let i = 0; i < 26; i++) {
    const bx = Math.round(rnd(i * 2.3) * AW);
    const by = 220 + Math.round(rnd(i * 5.1) * 30);
    const c = rnd(i * 9.4) > 0.5 ? '#20402f' : '#2a5039';
    rect(ctx, bx, by, 4, 1, c);
    rect(ctx, bx + 1, by - 1, 2, 1, c);
    rect(ctx, bx + 2, by - 2, 1, 1, c);
  }

  // Worn dirt path curving out of frame.
  for (let y = 216; y < AH; y++) {
    const t = (y - 216) / (AH - 216);
    const cx = 100 + Math.sin(t * 2.6) * 30;
    const half = 8 + t * 26;
    rect(ctx, cx - half, y, half * 2, 1, '#3d332a');
    rect(ctx, cx - half, y, Math.max(1, half * 0.4), 1, '#4a3f33');
  }

  // Grass tufts and clover across the yard.
  for (let i = 0; i < 34; i++) {
    const gx = Math.round(rnd(i * 4.7) * AW);
    const gy = 218 + Math.round(rnd(i * 8.2) * 100);
    tuft(ctx, gx, gy, '#1b3527', '#2a4a33');
  }
  for (const [x, y] of [
    [186, 250],
    [34, 268],
    [158, 292],
    [196, 300],
    [24, 240]
  ] as Array<[number, number]>) {
    rect(ctx, x, y, 2, 2, '#8a9ac0');
    px(ctx, x + 1, y + 2, '#2a4a33');
  }

  // A bare tree on the right, silver in the moonlight.
  rect(ctx, 190, 196, 5, 46, '#1a2a26');
  rect(ctx, 190, 196, 1, 46, '#243a32');
  rect(ctx, 184, 186, 18, 3, '#1a2a26');
  rect(ctx, 182, 176, 12, 3, '#1a2a26');
  rect(ctx, 196, 180, 14, 3, '#1a2a26');
  rect(ctx, 188, 168, 3, 20, '#1a2a26');
  rect(ctx, 200, 172, 2, 12, '#1a2a26');
  rect(ctx, 178, 162, 2, 8, '#1a2a26');
}

// -------------------------------------------------------- 4. The First Morning

function paintMorning(ctx: Ctx): void {
  // Sunrise: cool blue high up, deep gold at the ridge.
  skyBands(ctx, 0, 190, ['#7ba8cc', '#9dc0d6', '#d8cdb6', '#f6cd9a', '#ffdcaa'], 28);

  // Sun low on the ridge with layered halos.
  ctx.globalAlpha = 0.34;
  softGlow(ctx, 148, 168, 62, '#ffdca0');
  softGlow(ctx, 148, 168, 40, '#ffeec0');
  ctx.globalAlpha = 1;
  disc(ctx, 148, 168, 18, '#fff2c4');
  disc(ctx, 148, 168, 14, '#fffce8');

  // Clouds lit from below.
  cloud(ctx, 4, 56, 70, 5, '#f4dcc2', '#d8b494');
  cloud(ctx, 26, 46, 38, 5, '#fae4c8', '#dcb99a');
  cloud(ctx, 108, 82, 74, 4, '#f7d8b8', '#dcb08e');
  cloud(ctx, 148, 74, 38, 4, '#fce0be', '#e0b694');
  cloud(ctx, 0, 112, 48, 4, '#efcaa8', '#d0a684');
  cloud(ctx, 168, 118, 48, 3, '#f2ceaa', '#d4aa88');

  // Distant ridges, hazing forward.
  ridge(ctx, 182, 8, 10, '#8fa8a4', AH);
  ridge(ctx, 194, 9, 70, '#6f8f7c', AH);
  ridge(ctx, 206, 8, 120, '#557a5e', AH);

  // Waking village on the far ridge.
  houseRoof(ctx, 16, 190, 26, 16, '#5c4c3c', '#8a5040', true);
  houseRoof(ctx, 48, 196, 20, 12, '#57483a', '#7a4638', false);
  houseRoof(ctx, 78, 192, 22, 14, '#584636', '#7e4a3c', false);
  houseRoof(ctx, 172, 188, 28, 18, '#5a4a3a', '#8a5040', true);
  houseRoof(ctx, 204, 194, 16, 12, '#55453a', '#744238', false);
  rect(ctx, 104, 186, 10, 12, '#54453a');
  rect(ctx, 106, 180, 6, 8, '#4a3c32');
  rect(ctx, 108, 172, 2, 9, '#63483c');
  rect(ctx, 105, 192, 3, 4, '#ffd490');
  ctx.globalAlpha = 0.4;
  rect(ctx, 24, 182, 2, 8, '#c8bcae');
  rect(ctx, 25, 176, 3, 6, '#d6cabc');
  rect(ctx, 178, 180, 2, 8, '#c8bcae');
  ctx.globalAlpha = 1;

  // Barn and silo to the right, catching first light.
  rect(ctx, 182, 202, 34, 26, '#8f3a30');
  rect(ctx, 182, 202, 34, 2, '#a8483c');
  for (let i = 0; i < 9; i++) rect(ctx, 182, 202 + i * 3, 34, 2, '#7c3229');
  for (let i = 0; i < 9; i++) {
    const inset = Math.round((i / 9) * 10);
    rect(ctx, 178 + inset, 196 + i, 42 - inset * 2, 2, '#5c2a22');
  }
  rect(ctx, 178, 196, 42, 2, '#74392c');
  rect(ctx, 195, 212, 8, 16, '#4a241d');
  rect(ctx, 197, 212, 4, 16, '#5e3026');
  rect(ctx, 182, 202, 2, 26, '#a8483c');

  // Foreground field, then tilled furrows receding.
  rect(ctx, 0, 214, AW, AH - 214, '#4f8c48');
  ditherRect(ctx, 0, 208, AW, 10, '#5ea054');
  for (let i = 0; i < 70; i++) {
    px(ctx, Math.round(rnd(i * 1.7) * AW), 220 + Math.round(rnd(i * 2.9) * 100), '#3f7539');
  }

  for (let y = 224; y < AH; y++) {
    const t = (y - 224) / (AH - 224);
    const left = Math.round(4 - t * 8);
    const right = Math.round(AW - 4 + t * 8);
    const h = 2 + Math.round(t * 5);
    rect(ctx, left, y, right - left, h, '#6b4a2e');
    rect(ctx, left, y, right - left, 1, '#8a6240');
    rect(ctx, left, y + h - 1, right - left, 1, '#523620');
    y += h;
  }

  // Dew-kissed sprouts along the furrows.
  const sprout = (x: number, y: number, tall: number): void => {
    rect(ctx, x, y - tall, 1, tall, '#3f8a3c');
    rect(ctx, x - 2, y - tall + 1, 2, 1, '#5cae4b');
    rect(ctx, x + 1, y - tall, 2, 1, '#5cae4b');
    px(ctx, x, y - tall - 1, '#d8f0d0');
    px(ctx, x + 2, y - tall, '#c2e8b8');
  };
  for (let i = 0; i < 12; i++) sprout(14 + i * 18, 246 + (i % 3) * 5, 5 + (i % 2));
  for (let i = 0; i < 10; i++) sprout(26 + i * 20, 282 + (i % 4) * 5, 7 + (i % 3));
  for (let i = 0; i < 8; i++) sprout(10 + i * 28, 312, 9 + (i % 2));

  // Fence running along the left edge of the field.
  fence(ctx, 0, 24, 232, '#54382a', 12);

  // The farmer facing the new day, hoe in hand.
  const farmer = (x: number, y: number): void => {
    rect(ctx, x + 3, y + 13, 3, 14, '#3a3a4a');
    rect(ctx, x + 10, y + 13, 3, 14, '#3a3a4a');
    rect(ctx, x + 2, y + 26, 5, 3, '#2a2a35');
    rect(ctx, x + 9, y + 26, 5, 3, '#2a2a35');
    rect(ctx, x + 2, y + 1, 12, 14, '#4d7a5a');
    rect(ctx, x + 2, y + 1, 4, 14, '#5f8f6a');
    rect(ctx, x + 2, y + 12, 12, 3, '#3f5c6b');
    rect(ctx, x + 2, y, 12, 2, '#6b4d34');
    rect(ctx, x + 6, y - 1, 6, 1, '#7b563a');
    disc(ctx, x + 8, y - 8, 4, '#e8bb90');
    rect(ctx, x + 4, y - 13, 9, 4, '#9a6a3a');
    rect(ctx, x + 3, y - 15, 11, 3, '#c08a4a');
    rect(ctx, x + 12, y + 3, 3, 10, '#e8bb90');
    rect(ctx, x + 17, y - 12, 2, 32, '#8a6a47');
    rect(ctx, x + 15, y - 14, 8, 3, '#9aa2a8');
    rect(ctx, x + 15, y - 14, 8, 1, '#c2cbd0');
  };
  farmer(66, 236);

  // Two birds wheeling over the ridge.
  const bird = (x: number, y: number, s: number): void => {
    rect(ctx, x, y, s * 2, 1, '#4a4038');
    rect(ctx, x + s * 3, y, s * 2, 1, '#4a4038');
    px(ctx, x + s * 2, y - 1, '#4a4038');
  };
  bird(118, 96, 1);
  bird(132, 104, 1);
  bird(108, 110, 1);
}

// ---------------------------------------------------------------- the movement

type Overlay = (ctx: Ctx, t: number) => void;

/** Candle flame, rising steam and drifting dust. */
const letterMotion: Overlay = (ctx, t) => {
  const flicker = Math.sin(t * 9.3) * 0.6 + Math.sin(t * 17.1) * 0.35;

  // Flame: three stepped colours, swaying at the tip.
  const fx = 181;
  const fy = 190;
  const sway = Math.round(flicker * 1.2);
  ctx.globalAlpha = 0.9;
  ellipseFill(ctx, fx + sway, fy, 3, 5, '#ffb45e');
  ellipseFill(ctx, fx + sway, fy + 1, 2, 4, '#ffe08a');
  ellipseFill(ctx, fx + sway, fy + 3, 1, 2, '#fff6d8');
  px(ctx, fx + sway, fy - 5, '#ffd88a');
  ctx.globalAlpha = 1;

  // A breath of light that rises and falls with the flame.
  ctx.globalAlpha = 0.1 + Math.abs(flicker) * 0.05;
  disc(ctx, fx, fy - 2, 26, '#ffce7e');
  ctx.globalAlpha = 1;

  // Steam off the teacup: two wisps using a stepped sine.
  for (let i = 0; i < 2; i++) {
    const phase = t * 0.9 + i * 1.7;
    for (let s = 0; s < 9; s++) {
      const w = Math.round(Math.sin(phase + s * 0.6) * 2);
      const alpha = 0.16 * (1 - s / 9);
      ctx.globalAlpha = alpha;
      px(ctx, 25 + i * 3 + w, 244 - s, '#f4e8cc');
    }
  }
  ctx.globalAlpha = 1;

  // Dust motes floating through the lamplight.
  for (let i = 0; i < 7; i++) {
    const bx = 78 + rnd(i * 3.7) * 62;
    const by = 66 + rnd(i * 6.1) * 92;
    const dx = Math.sin(t * 0.5 + i) * 4;
    const dy = Math.cos(t * 0.36 + i * 2) * 3;
    ctx.globalAlpha = 0.28 + Math.abs(Math.sin(t * 0.8 + i)) * 0.4;
    px(ctx, bx + dx, by + dy, '#ffe2a0');
  }
  ctx.globalAlpha = 1;
};

/** Chimney smoke and a pair of birds crossing the sky. */
const roadMotion: Overlay = (ctx, t) => {
  for (let i = 0; i < 6; i++) {
    const life = (t * 0.16 + i / 6) % 1;
    const y = 164 - life * 34;
    const x = 101 + Math.round(Math.sin(life * 5 + i) * 3) + life * 5;
    ctx.globalAlpha = 0.3 * (1 - life);
    rect(ctx, x, y, 2 + Math.round(life * 2), 1, '#cfc2b4');
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 2; i++) {
    const cycle = (t * 0.055 + i * 0.42) % 1;
    const bx = -8 + cycle * (AW + 16);
    const by = 46 + i * 12 + Math.round(Math.sin(t * 1.6 + i) * 2);
    const flap = Math.sin(t * 7 + i * 2) > 0 ? 0 : 1;
    rect(ctx, bx, by + flap, 2, 1, '#3f3a3a');
    rect(ctx, bx + 4, by + flap, 2, 1, '#3f3a3a');
    px(ctx, bx + 3, by - 1, '#3f3a3a');
  }
};

/** Fireflies over the yard and a slow pulse in the window. */
const lampMotion: Overlay = (ctx, t) => {
  // Window light breathing, as if someone moved inside.
  ctx.globalAlpha = 0.04 + (Math.sin(t * 0.7) + 1) * 0.018;
  disc(ctx, 77, 169, 22, '#ffce7e');
  ctx.globalAlpha = 1;

  const fireflies: Array<[number, number, number]> = [
    [36, 232, 0.4],
    [74, 252, 0.7],
    [118, 238, 0.1],
    [152, 268, 0.55],
    [196, 246, 0.85],
    [58, 292, 0.25],
    [134, 300, 0.65],
    [172, 214, 0.45],
    [22, 210, 0.95],
    [102, 282, 0.35]
  ];

  for (let i = 0; i < fireflies.length; i++) {
    const [bx, by, phase] = fireflies[i];
    const x = bx + Math.sin(t * 0.6 + phase * 7) * 6;
    const y = by + Math.cos(t * 0.44 + phase * 5) * 4;
    const blink = 0.28 + Math.abs(Math.sin(t * 1.1 + phase * 9)) * 0.72;
    ctx.globalAlpha = blink * 0.2;
    disc(ctx, x, y, 5, '#ffe07a');
    ctx.globalAlpha = blink;
    rect(ctx, x, y, 1, 1, '#fff6c4');
  }
  ctx.globalAlpha = 1;

  // Twinkling over a handful of the stars.
  const twinklers: Array<[number, number, number]> = [
    [110, 44, 0],
    [180, 20, 1.3],
    [158, 38, 2.6],
    [92, 26, 3.4],
    [200, 52, 4.2],
    [146, 58, 5.1],
    [66, 96, 0.8],
    [172, 176, 2.2]
  ];
  for (const [x, y, phase] of twinklers) {
    ctx.globalAlpha = 0.25 + Math.abs(Math.sin(t * 1.4 + phase)) * 0.75;
    rect(ctx, x, y, 2, 2, '#f4f8ff');
  }
  ctx.globalAlpha = 1;
};

/** Birds across the sunrise and low mist lifting off the furrows. */
const morningMotion: Overlay = (ctx, t) => {
  for (let i = 0; i < 3; i++) {
    const cycle = (t * 0.05 + i * 0.33) % 1;
    const bx = -10 + cycle * (AW + 20);
    const by = 92 + i * 8 + Math.round(Math.sin(t * 1.4 + i * 1.9) * 3);
    const flap = Math.sin(t * 6.5 + i * 2.4) > 0 ? 1 : 0;
    rect(ctx, bx, by + flap, 2, 1, '#4a4038');
    rect(ctx, bx + 4, by + flap, 2, 1, '#4a4038');
    px(ctx, bx + 3, by - 1, '#4a4038');
  }

  // Mist drifting low over the field, thin and warm.
  for (let i = 0; i < 5; i++) {
    const mx = ((t * 6 + i * 46) % (AW + 70)) - 35;
    const my = 232 + i * 12;
    ctx.globalAlpha = 0.1;
    ellipseFill(ctx, mx, my, 30, 3, '#fff4dc');
    ctx.globalAlpha = 0.07;
    ellipseFill(ctx, mx + 12, my + 2, 22, 2, '#fff4dc');
  }
  ctx.globalAlpha = 1;

  // A glint on the dew, brightest right after sunrise.
  for (let i = 0; i < 5; i++) {
    const gx = 20 + rnd(i * 2.1) * 176;
    const gy = 250 + rnd(i * 5.3) * 58;
    ctx.globalAlpha = 0.35 + Math.abs(Math.sin(t * 1.1 + i * 1.7)) * 0.55;
    px(ctx, gx, gy, '#ffffff');
  }
  ctx.globalAlpha = 1;
};

// ------------------------------------------------------------------- assembly

const PAINTERS: Record<string, (ctx: Ctx) => void> = {
  letter: paintLetter,
  road: paintRoad,
  lamp: paintLamp,
  morning: paintMorning
};

const MOTIONS: Record<string, Overlay> = {
  letter: letterMotion,
  road: roadMotion,
  lamp: lampMotion,
  morning: morningMotion
};

const ART_LABELS: Record<string, string> = {
  letter:
    'A candlelit farmhouse room at dusk: a letter with a wax seal and a brass key on the table, a lamp burning above them',
  road:
    'A winding dirt road at golden hour leading back to a quiet valley town, with the old mine arch cut into the far ridge',
  lamp:
    'A moonlit farmhouse with one warm lamp burning in the window, a porch lantern lighting the steps, and fireflies over the grass',
  morning:
    'Sunrise over freshly tilled furrows with new sprouts, the waking village on the ridge, and the farmer facing the day'
};

/** Motion is a courtesy: respect a reader who asked for less of it. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

let activeFrame: number | undefined;

/** Stops the running illustration, if any. Safe to call at any time. */
export function stopStoryArt(): void {
  if (activeFrame !== undefined) {
    window.cancelAnimationFrame(activeFrame);
    activeFrame = undefined;
  }
}

/**
 * Paints one illustration into `host`. The scene is drawn once into an
 * off-screen canvas and copied to the visible one each frame, so only the few
 * moving details are redrawn - the whole picture is never repainted.
 */
export function mountStoryArt(host: HTMLElement, name: string): void {
  stopStoryArt();
  host.replaceChildren();

  const canvas = document.createElement('canvas');
  canvas.width = AW;
  canvas.height = AH;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', ART_LABELS[name] ?? 'A scene from the valley');

  const ctx = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = AW;
  base.height = AH;
  const baseCtx = base.getContext('2d');

  if (baseCtx) {
    baseCtx.imageSmoothingEnabled = false;
    (PAINTERS[name] ?? paintLetter)(baseCtx);
  }

  if (ctx && baseCtx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base, 0, 0);

    const motion = MOTIONS[name];
    if (motion && !prefersReducedMotion()) {
      const start = performance.now();
      const tick = (now: number): void => {
        const t = (now - start) / 1000;
        ctx.drawImage(base, 0, 0);
        motion(ctx, t);
        activeFrame = window.requestAnimationFrame(tick);
      };
      activeFrame = window.requestAnimationFrame(tick);
    } else if (motion) {
      motion(ctx, 0.6);
    }
  }

  host.appendChild(canvas);
}
