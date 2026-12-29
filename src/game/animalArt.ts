import type { AnimalDef } from '../types';

type Ctx = CanvasRenderingContext2D;

/** Sprite canvas: taller than wide, so animals stand up like the farmer does. */
export const ANIMAL_SPRITE_W = 20;
export const ANIMAL_SPRITE_H = 24;

export type AnimalForm = 'quad' | 'bird' | 'critter' | 'water' | 'bug';

export interface AnimalTraits {
  form: AnimalForm;
  body: 'slim' | 'normal' | 'plump' | 'huge';
  legs: 'short' | 'normal' | 'long';
  ears?: 'pointy' | 'floppy' | 'long' | 'round';
  horns?: 'curved' | 'antler' | 'ram' | 'small';
  tail?: 'short' | 'tuft' | 'bushy' | 'plume' | 'curly' | 'long';
  marking?: 'spots' | 'patch' | 'stripes' | 'mask' | 'saddle';
  wool?: boolean;
  longNeck?: boolean;
  hump?: boolean;
  beak?: 'short' | 'long' | 'flat' | 'hooked';
  comb?: boolean;
  fan?: boolean;
  quills?: boolean;
  shell?: boolean;
  claws?: boolean;
  tentacles?: boolean;
  upright?: boolean;
  mane?: boolean;
  waddle?: boolean;
  /** A flat disc nose, for pigs and tapirs. */
  snout?: boolean;
  /** A true fish: side fins and a forked tail. */
  fish?: boolean;
}

const DEFAULT_QUAD: AnimalTraits = { form: 'quad', body: 'normal', legs: 'normal' };
const DEFAULT_BIRD: AnimalTraits = { form: 'bird', body: 'plump', legs: 'short', beak: 'short' };
const DEFAULT_CRITTER: AnimalTraits = { form: 'critter', body: 'plump', legs: 'short' };
const DEFAULT_WATER: AnimalTraits = { form: 'water', body: 'plump', legs: 'short' };
const DEFAULT_BUG: AnimalTraits = { form: 'bug', body: 'plump', legs: 'short' };

/**
 * Hand-tuned looks for individual species. Everything missing here falls back
 * to a sensible body for its housing, so new animals always draw something real.
 */
const SPECIES_TRAITS: Record<string, AnimalTraits> = {
  // ---------------------------------------------------------------- classic five
  cow: { ...DEFAULT_QUAD, body: 'huge', marking: 'patch', ears: 'round', horns: 'small', tail: 'tuft' },
  sheep: { ...DEFAULT_QUAD, body: 'plump', wool: true, ears: 'floppy', tail: 'short' },
  pig: { ...DEFAULT_QUAD, body: 'plump', legs: 'short', ears: 'floppy', tail: 'curly', snout: true },
  chicken: { ...DEFAULT_BIRD, comb: true, tail: 'plume' },
  duck: { ...DEFAULT_BIRD, beak: 'flat', waddle: true },

  // ----------------------------------------------------------------------- birds
  goose: { ...DEFAULT_BIRD, body: 'plump', longNeck: true, beak: 'flat' },
  swan: { ...DEFAULT_BIRD, longNeck: true, beak: 'flat', body: 'plump' },
  turkey: { ...DEFAULT_BIRD, fan: true, comb: true, body: 'plump' },
  turkey_royal: { ...DEFAULT_BIRD, fan: true, comb: true, body: 'plump' },
  quail: { ...DEFAULT_BIRD, comb: true, marking: 'spots' },
  partridge: { ...DEFAULT_BIRD, marking: 'spots' },
  grouse: { ...DEFAULT_BIRD, marking: 'spots', body: 'plump' },
  pheasant: { ...DEFAULT_BIRD, tail: 'plume', marking: 'spots' },
  pheasant_gold: { ...DEFAULT_BIRD, tail: 'plume', marking: 'spots' },
  peacock: { ...DEFAULT_BIRD, fan: true, longNeck: true, tail: 'plume' },
  ostrich: { ...DEFAULT_BIRD, longNeck: true, legs: 'long', body: 'plump', beak: 'long' },
  emu: { ...DEFAULT_BIRD, longNeck: true, legs: 'long', body: 'plump', beak: 'long' },
  emu_chick: { ...DEFAULT_BIRD, marking: 'stripes', body: 'plump' },
  dove: DEFAULT_BIRD,
  pigeon: DEFAULT_BIRD,
  canary: { ...DEFAULT_BIRD, tail: 'plume' },
  parrot: { ...DEFAULT_BIRD, beak: 'hooked', tail: 'plume' },
  owl: { ...DEFAULT_BIRD, beak: 'hooked', body: 'plump' },
  kiwi_bird: { ...DEFAULT_BIRD, beak: 'long', body: 'plump', legs: 'normal' },

  // ------------------------------------------------------------------- big grazers
  horse: { ...DEFAULT_QUAD, body: 'slim', legs: 'long', ears: 'pointy', tail: 'plume', mane: true },
  pony: { ...DEFAULT_QUAD, body: 'normal', ears: 'pointy', tail: 'plume', mane: true },
  mule: { ...DEFAULT_QUAD, body: 'normal', legs: 'long', ears: 'long', tail: 'tuft' },
  donkey: { ...DEFAULT_QUAD, body: 'normal', ears: 'long', tail: 'tuft' },
  bull: { ...DEFAULT_QUAD, body: 'huge', horns: 'curved', ears: 'round', tail: 'tuft' },
  yak_ox: { ...DEFAULT_QUAD, body: 'huge', horns: 'curved', tail: 'tuft' },
  wildebeest: { ...DEFAULT_QUAD, body: 'huge', horns: 'curved', tail: 'tuft' },
  buffalo: { ...DEFAULT_QUAD, body: 'huge', horns: 'curved', tail: 'tuft' },
  bison: { ...DEFAULT_QUAD, body: 'huge', horns: 'curved', wool: true, tail: 'tuft' },
  yak: { ...DEFAULT_QUAD, body: 'huge', wool: true, horns: 'curved', tail: 'bushy' },
  yak_calf: { ...DEFAULT_QUAD, body: 'plump', wool: true, horns: 'small' },
  boar: { ...DEFAULT_QUAD, body: 'plump', ears: 'pointy', tail: 'short' },
  goat: { ...DEFAULT_QUAD, body: 'normal', horns: 'curved', ears: 'floppy', tail: 'short' },
  buffle_goat: { ...DEFAULT_QUAD, body: 'plump', wool: true, horns: 'curved' },
  ram: { ...DEFAULT_QUAD, body: 'plump', wool: true, horns: 'ram' },
  bighorn_sheep: { ...DEFAULT_QUAD, body: 'normal', wool: true, horns: 'ram' },
  cow_highland: { ...DEFAULT_QUAD, body: 'huge', wool: true, horns: 'curved' },
  calf_orphan: { ...DEFAULT_QUAD, body: 'plump', marking: 'patch' },
  alpine_cow: { ...DEFAULT_QUAD, body: 'huge', marking: 'patch', horns: 'small' },
  deer: { ...DEFAULT_QUAD, body: 'slim', horns: 'antler', ears: 'pointy', tail: 'short' },
  reindeer: { ...DEFAULT_QUAD, body: 'normal', horns: 'antler', tail: 'short' },
  moose: { ...DEFAULT_QUAD, body: 'huge', horns: 'antler', legs: 'long', tail: 'short' },
  gazelle: { ...DEFAULT_QUAD, body: 'slim', horns: 'antler', legs: 'long', ears: 'pointy' },
  antelope: { ...DEFAULT_QUAD, body: 'slim', horns: 'antler', legs: 'long', ears: 'pointy' },
  zebra: { ...DEFAULT_QUAD, body: 'normal', marking: 'stripes', mane: true, tail: 'tuft', ears: 'pointy' },
  camel: { ...DEFAULT_QUAD, body: 'normal', legs: 'long', hump: true, longNeck: true, tail: 'tuft' },
  llama: { ...DEFAULT_QUAD, body: 'normal', wool: true, longNeck: true, ears: 'long' },
  alpaca: { ...DEFAULT_QUAD, body: 'plump', wool: true, longNeck: true, ears: 'long' },

  // --------------------------------------------------------------- small mammals
  rabbit: { ...DEFAULT_CRITTER, ears: 'long', tail: 'short', body: 'plump' },
  guinea_pig: { ...DEFAULT_CRITTER, ears: 'round', tail: 'short' },
  hamster: { ...DEFAULT_CRITTER, ears: 'round', tail: 'short' },
  chinchilla: { ...DEFAULT_CRITTER, ears: 'round', tail: 'bushy' },
  hedgehog: { ...DEFAULT_CRITTER, quills: true, ears: 'round', tail: 'short' },
  porcupine: { ...DEFAULT_CRITTER, quills: true, ears: 'round', tail: 'bushy' },
  skunk: { ...DEFAULT_CRITTER, marking: 'stripes', tail: 'bushy' },
  raccoon: { ...DEFAULT_CRITTER, marking: 'mask', ears: 'pointy', tail: 'bushy' },
  opossum: { ...DEFAULT_CRITTER, ears: 'round', tail: 'long', body: 'normal' },
  armadillo: { ...DEFAULT_CRITTER, shell: true, ears: 'pointy', tail: 'long' },
  wombat: { ...DEFAULT_CRITTER, body: 'plump', ears: 'round', tail: 'short' },
  ferret: { ...DEFAULT_CRITTER, body: 'slim', ears: 'round', tail: 'long' },
  mink: { ...DEFAULT_CRITTER, body: 'slim', ears: 'round', tail: 'long' },
  weasel: { ...DEFAULT_CRITTER, body: 'slim', ears: 'round', tail: 'long' },
  fox: { ...DEFAULT_CRITTER, ears: 'pointy', tail: 'bushy', body: 'normal' },
  dog: { ...DEFAULT_CRITTER, ears: 'floppy', tail: 'tuft', body: 'normal' },
  woof_hound: { ...DEFAULT_CRITTER, ears: 'floppy', tail: 'tuft', body: 'normal' },
  sheepdog_pup: { ...DEFAULT_CRITTER, ears: 'floppy', tail: 'tuft' },
  greyhound: { ...DEFAULT_CRITTER, body: 'slim', legs: 'long', ears: 'pointy', tail: 'long' },
  corgi: { ...DEFAULT_CRITTER, body: 'plump', legs: 'short', ears: 'pointy', tail: 'tuft' },

  // ------------------------------------------------------------------ pond crew
  eel: { ...DEFAULT_WATER, fish: true, body: 'slim' },
  whitefish: { ...DEFAULT_WATER, fish: true },
  tadpole: { ...DEFAULT_WATER, fish: true, body: 'slim' },
  frog: { ...DEFAULT_WATER, shell: false, upright: false },
  turtle: { ...DEFAULT_WATER, shell: true },
  crab: { ...DEFAULT_WATER, claws: true },
  octopus: { ...DEFAULT_WATER, tentacles: true },
  seahorse: { ...DEFAULT_WATER, upright: true },
  otter: { ...DEFAULT_WATER, body: 'slim' },
  beaver: { ...DEFAULT_WATER, tail: 'bushy', body: 'plump' },
  capybara: { ...DEFAULT_WATER, body: 'huge', ears: 'round' },
  platypus: { ...DEFAULT_WATER, beak: 'flat' },

  // ----------------------------------------------------------------------- bugs
  bee: { ...DEFAULT_BUG, marking: 'stripes' },
  honeybee: { ...DEFAULT_BUG, marking: 'stripes' },
  silkworm: { ...DEFAULT_BUG, body: 'slim', legs: 'short' },
  moth: { ...DEFAULT_BUG, marking: 'spots' }
};

/** Look up the drawing recipe for an animal, defaulting by its housing. */
export function traitsFor(def: AnimalDef): AnimalTraits {
  const known = SPECIES_TRAITS[def.id];
  if (known) return known;

  switch (def.housing) {
    case 'coop':
    case 'aviary':
      return DEFAULT_BIRD;
    case 'pond':
      return DEFAULT_WATER;
    case 'hutch':
    case 'kennel':
      return DEFAULT_CRITTER;
    default:
      return DEFAULT_QUAD;
  }
}

/** Screen scale for an animal, so a hamster is not the size of a cow. */
export function animalScale(def: AnimalDef, mature: boolean): number {
  const traits = traitsFor(def);
  const base =
    traits.form === 'bug'
      ? 0.85
      : traits.form === 'water'
        ? 1.45
        : traits.body === 'huge'
          ? 1.95
          : traits.body === 'slim'
            ? 1.6
            : traits.body === 'plump'
              ? 1.55
              : 1.7;

  return mature ? base : base * 0.72;
}

// --------------------------------------------------------------------- helpers

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function shift(color: number, amount: number): string {
  const r = Math.max(0, Math.min(255, ((color >> 16) & 0xff) + amount));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (color & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

type Paint = string | number;

function makePainters(ctx: Ctx) {
  const resolve = (c: Paint): string => (typeof c === 'number' ? hex(c) : c);

  const px = (x: number, y: number, w: number, h: number, c: Paint): void => {
    if (w <= 0 || h <= 0) return;
    ctx.fillStyle = resolve(c);
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  const disc = (cx: number, cy: number, r: number, c: Paint): void => {
    const paint = resolve(c);
    px(cx - r + 1, cy - r, r * 2 - 2, r * 2, paint);
    px(cx - r, cy - r + 1, r * 2, r * 2 - 2, paint);
  };

  /** A soft darker rim under the body, so the animal sits on the grass. */
  const contact = (cx: number, cy: number, w: number, c: Paint): void => {
    px(cx - Math.floor(w / 2), cy, w, 1, c);
  };

  return { px, disc, contact };
}

interface Palette {
  body: string;
  bodyDark: string;
  bodyLight: string;
  accent: string;
  accentDark: string;
  line: string;
  eye: string;
  dark: string;
}

function paletteFor(def: AnimalDef): Palette {
  const [body, second, accent] = def.colors;
  return {
    body: hex(body),
    bodyDark: shift(body, -34),
    bodyLight: shift(body, 26),
    accent: hex(accent),
    accentDark: shift(accent, -38),
    line: shift(body, -62),
    eye: '#2a1f16',
    dark: '#241a12'
  };
}

// ------------------------------------------------------------------ body forms

function legPairs(
  px: (x: number, y: number, w: number, h: number, c: Paint) => void,
  traits: AnimalTraits,
  pal: Palette,
  frame: number,
  groundY: number,
  topY: number
): void {
  const length = Math.max(1, groundY - topY);
  const lift = frame === 0 ? 0 : 1;
  const width = traits.body === 'huge' ? 2 : 1;

  px(5, topY, width, Math.max(1, length - lift), pal.bodyDark);
  px(7, topY, width, 1, pal.bodyDark);
  px(12, topY + lift, width, Math.max(1, length - lift), pal.bodyDark);
}

function quadBody(
  ctx: Ctx,
  def: AnimalDef,
  traits: AnimalTraits,
  frame: number
): void {
  const { px, disc, contact } = makePainters(ctx);
  const pal = paletteFor(def);
  const groundY = 23;

  const big = traits.body === 'huge';
  const plump = traits.body === 'plump';
  const slim = traits.body === 'slim';

  const bodyTop = big ? 8 : slim ? 10 : plump ? 11 : 10;
  const bodyBottom = big ? 17 : plump ? (traits.legs === 'short' ? 19 : 18) : 17;
  const bodyLeft = slim ? 4 : 3;
  const bodyRight = big ? 17 : 16;

  const legTop = bodyBottom - 1;

  // Legs first so the body overlaps their tops.
  legPairs(px, traits, pal, frame, groundY, legTop);

  // Body.
  px(bodyLeft, bodyTop + 1, bodyRight - bodyLeft, bodyBottom - bodyTop - 2, pal.body);
  px(bodyLeft + 1, bodyTop, bodyRight - bodyLeft - 2, bodyBottom - bodyTop, pal.body);
  px(bodyLeft, bodyTop + 2, bodyRight - bodyLeft, bodyBottom - bodyTop - 4, pal.body);

  // Back highlight and belly shade, so it reads round instead of flat.
  px(bodyLeft + 1, bodyTop + 1, bodyRight - bodyLeft - 3, 1, pal.bodyLight);
  px(bodyLeft + 1, bodyBottom - 2, bodyRight - bodyLeft - 2, 1, pal.bodyDark);

  // Wool coat.
  if (traits.wool) {
    for (let x = bodyLeft; x <= bodyRight - 2; x += 3) {
      disc(x + 1, bodyTop + 1, 2, pal.bodyLight);
    }
    px(bodyLeft, bodyTop + 2, bodyRight - bodyLeft, bodyBottom - bodyTop - 4, pal.body);
    for (let x = bodyLeft + 1; x <= bodyRight - 3; x += 3) {
      px(x, bodyBottom - 2, 2, 1, pal.bodyDark);
    }
  }

  // Markings.
  if (traits.marking === 'patch') {
    disc(bodyLeft + 4, bodyTop + 4, 2, pal.bodyDark);
    disc(bodyRight - 4, bodyBottom - 4, 2, pal.bodyDark);
    px(bodyRight - 3, bodyTop + 2, 3, 3, pal.bodyDark);
  } else if (traits.marking === 'spots') {
    for (let x = bodyLeft + 2; x < bodyRight - 2; x += 4) {
      px(x, bodyTop + 3, 2, 2, pal.bodyDark);
      px(x + 2, bodyBottom - 5, 2, 2, pal.bodyDark);
    }
  } else if (traits.marking === 'stripes') {
    for (let x = bodyLeft; x < bodyRight - 1; x += 3) {
      px(x, bodyTop + 1, 1, bodyBottom - bodyTop - 2, pal.dark);
    }
  } else if (traits.marking === 'saddle') {
    px(bodyLeft + 3, bodyTop, bodyRight - bodyLeft - 6, 3, pal.bodyDark);
  }

  // Hump for camels.
  if (traits.hump) {
    disc(bodyLeft + 5, bodyTop, 3, pal.body);
    disc(bodyLeft + 5, bodyTop, 2, pal.bodyLight);
  }

  // Tail.
  const tail = traits.tail ?? 'short';
  if (tail === 'tuft') {
    px(bodyLeft - 1, bodyTop - 1, 1, 5, pal.bodyDark);
    disc(bodyLeft - 1, bodyTop - 2, 1, pal.bodyDark);
  } else if (tail === 'bushy') {
    disc(bodyLeft - 1, bodyTop + 2, 2, pal.bodyDark);
    disc(bodyLeft - 2, bodyTop + 3, 2, pal.bodyDark);
    disc(bodyLeft - 2, bodyTop + 2, 1, pal.accent);
  } else if (tail === 'plume') {
    px(bodyLeft - 2, bodyTop, 2, 6, pal.bodyDark);
    px(bodyLeft - 3, bodyTop + 3, 2, 5, pal.bodyDark);
  } else if (tail === 'curly') {
    px(bodyLeft - 1, bodyTop + 1, 2, 1, pal.bodyDark);
    px(bodyLeft - 1, bodyTop + 2, 1, 2, pal.bodyDark);
    px(bodyLeft, bodyTop + 3, 1, 1, pal.bodyDark);
  } else if (tail === 'long') {
    px(bodyLeft - 1, bodyTop + 2, 4, 1, pal.bodyDark);
    px(bodyLeft + 2, bodyTop + 3, 3, 1, pal.bodyDark);
  } else {
    px(bodyLeft - 1, bodyTop + 1, 1, 3, pal.bodyDark);
  }

  // Neck and head.
  const neckX = bodyRight - 3;
  const headX = Math.min(17, bodyRight + 1);
  const headY = big ? 7 : 8;

  if (traits.longNeck) {
    px(neckX + 1, headY + 2, 3, bodyTop - headY + 1, pal.body);
    px(neckX + 1, headY + 2, 1, bodyTop - headY + 1, pal.bodyLight);
  } else {
    px(neckX + 1, headY + 3, 3, 4, pal.body);
  }

  disc(headX, headY, big ? 4 : 3, pal.body);
  px(headX + 1, headY + (big ? 1 : 0), big ? 3 : 2, 3, pal.body);
  if (big) px(headX + 2, headY + 3, 3, 2, pal.body);

  // Snout and nostrils.
  const snoutY = headY + (big ? 3 : 2);
  px(headX + 1, snoutY, big ? 3 : 2, 2, pal.bodyDark);
  px(headX + (big ? 3 : 2), snoutY, 1, 1, pal.line);

  // Pigs get a wide flat nose disc instead of a pointed muzzle.
  if (traits.snout) {
    const noseX = Math.min(headX + 2, 17);
    disc(noseX, snoutY + 1, 2, pal.accent);
    px(noseX, snoutY, 1, 1, pal.accentDark);
    px(noseX + 1, snoutY + 1, 1, 1, pal.accentDark);
    px(headX, headY - 2, 1, 1, pal.bodyDark);
  }

  // Ear.
  const ear = traits.ears ?? (big ? 'round' : 'pointy');
  if (ear === 'pointy') {
    px(headX - 1, headY - 4, 1, 2, pal.bodyDark);
    px(headX, headY - 5, 1, 1, pal.bodyDark);
  } else if (ear === 'floppy') {
    px(headX - 2, headY - 2, 2, 3, pal.bodyDark);
  } else if (ear === 'long') {
    px(headX - 1, headY - 5, 1, 3, pal.bodyDark);
    px(headX + 1, headY - 5, 1, 3, pal.bodyDark);
  } else if (ear === 'round') {
    disc(headX - 1, headY - 2, 2, pal.bodyDark);
  }

  // Horns and antlers.
  if (traits.horns === 'curved') {
    px(headX - 2, headY - 3, 1, 2, '#e8e0c8');
    px(headX - 3, headY - 4, 2, 1, '#f2ecd8');
    px(headX + 2, headY - 3, 1, 2, '#e8e0c8');
    px(headX + 2, headY - 4, 2, 1, '#f2ecd8');
  } else if (traits.horns === 'ram') {
    px(headX - 3, headY - 1, 2, 1, '#d8c8a8');
    px(headX - 3, headY, 1, 2, '#d8c8a8');
    px(headX + 2, headY - 1, 2, 1, '#d8c8a8');
    px(headX + 3, headY, 1, 2, '#d8c8a8');
  } else if (traits.horns === 'antler') {
    px(headX - 1, headY - 4, 1, 4, '#a88a5a');
    px(headX - 2, headY - 5, 2, 1, '#a88a5a');
    px(headX + 1, headY - 4, 1, 4, '#a88a5a');
    px(headX + 1, headY - 5, 2, 1, '#a88a5a');
  } else if (traits.horns === 'small') {
    px(headX - 1, headY - 3, 1, 1, '#efe6d0');
    px(headX + 1, headY - 3, 1, 1, '#efe6d0');
  }

  // Mane for horses and zebras.
  if (traits.mane) {
    px(neckX + 2, headY - 1, 1, 6, pal.line);
    px(neckX + 3, headY, 1, 5, pal.bodyDark);
  }

  // Eye, always on the viewer's side of the head.
  px(headX + (big ? 1 : 0), headY - 1, 1, 1, pal.eye);

  contact(9, groundY + 1, big ? 12 : 10, 'rgba(0,0,0,0.12)');
}

function birdBody(
  ctx: Ctx,
  def: AnimalDef,
  traits: AnimalTraits,
  frame: number
): void {
  const { px, disc, contact } = makePainters(ctx);
  const pal = paletteFor(def);
  const groundY = 23;
  const longLegs = traits.legs === 'long';
  const legTop = longLegs ? 14 : 18;
  const lift = frame === 0 ? 0 : 1;

  // Tail first, behind the body.
  if (traits.fan) {
    for (let i = 0; i < 5; i++) {
      const y = 8 + i * 2;
      px(1 - (i === 0 ? 0 : 0), y, 4, 1, pal.bodyDark);
      px(0, y, 2, 1, pal.accent);
    }
    px(2, 9, 3, 7, pal.bodyDark);
  } else if (traits.tail === 'plume') {
    px(2, 12, 4, 1, pal.bodyDark);
    px(0, 10, 3, 1, pal.bodyDark);
    px(1, 11, 3, 1, pal.accentDark);
  } else {
    px(2, 14, 3, 2, pal.bodyDark);
    px(3, 13, 2, 1, pal.bodyDark);
  }

  // Legs.
  if (longLegs) {
    px(8, legTop, 1, groundY - legTop - lift, pal.accent);
    px(12, legTop + lift, 1, groundY - legTop - lift, pal.accent);
    px(7, groundY - 1, 3, 1, pal.accentDark);
    px(11, groundY - 1, 3, 1, pal.accentDark);
  } else {
    px(8, legTop, 1, groundY - legTop - lift, pal.accent);
    px(11, legTop + lift, 1, groundY - legTop - lift, pal.accent);
    px(7, groundY, 3, 1, pal.accentDark);
    px(10, groundY, 3, 1, pal.accentDark);
  }

  // Body.
  disc(10, 16, 5, pal.body);
  disc(9, 16, 4, pal.body);
  px(6, 15, 9, 4, pal.body);
  px(6, 13, 8, 1, pal.bodyLight);

  // Markings on the body.
  if (traits.marking === 'spots') {
    disc(8, 15, 1, pal.bodyDark);
    disc(11, 17, 1, pal.bodyDark);
    disc(13, 14, 1, pal.bodyDark);
  } else if (traits.marking === 'stripes') {
    px(7, 13, 1, 6, pal.dark);
    px(10, 13, 1, 6, pal.dark);
    px(13, 14, 1, 5, pal.dark);
  }

  // Wing.
  px(9, 14, 5, 4, pal.bodyLight);
  px(9, 17, 5, 1, pal.bodyDark);
  px(13, 15, 1, 2, pal.bodyDark);

  // Neck and head.
  const neckX = 12;
  const headY = longLegs ? 5 : 8;

  if (traits.longNeck) {
    px(neckX, headY + 3, 3, 16 - headY - 2, pal.body);
    px(neckX, headY + 3, 1, 16 - headY - 2, pal.bodyLight);
  } else {
    px(neckX, headY + 3, 3, 4, pal.body);
  }

  disc(14, headY, 3, pal.body);
  px(13, headY - 1, 3, 1, pal.bodyLight);

  // Beak.
  const beak = traits.beak ?? 'short';
  if (beak === 'flat') {
    px(16, headY + 1, 3, 1, pal.accent);
    px(16, headY, 2, 1, pal.accentDark);
  } else if (beak === 'long') {
    px(16, headY + 1, 3, 1, pal.accent);
    px(17, headY + 2, 2, 1, pal.accentDark);
  } else if (beak === 'hooked') {
    px(16, headY, 2, 2, pal.accent);
    px(16, headY + 2, 1, 1, pal.accentDark);
  } else {
    px(16, headY + 1, 2, 1, pal.accent);
  }

  // Comb or crest.
  if (traits.comb) {
    px(13, headY - 4, 1, 1, pal.accentDark);
    px(14, headY - 4, 1, 2, pal.accent);
    px(15, headY - 3, 1, 1, pal.accentDark);
  }

  // Eye.
  px(14, headY - 1, 1, 1, pal.eye);

  contact(10, groundY + 1, 9, 'rgba(0,0,0,0.12)');
}

function critterBody(
  ctx: Ctx,
  def: AnimalDef,
  traits: AnimalTraits,
  frame: number
): void {
  const { px, disc, contact } = makePainters(ctx);
  const pal = paletteFor(def);
  const groundY = 23;
  const slim = traits.body === 'slim';

  const bodyTop = slim ? 14 : 12;
  const bodyBottom = slim ? 20 : 20;
  const legTop = bodyBottom - 1;
  const lift = frame === 0 ? 0 : 1;

  // Tail behind.
  const tail = traits.tail ?? 'short';
  if (tail === 'bushy') {
    disc(3, bodyTop + 1, 2, pal.bodyDark);
    disc(2, bodyTop + 2, 2, pal.body);
    px(1, bodyTop + 1, 1, 2, pal.bodyLight);
  } else if (tail === 'long') {
    px(4, bodyTop + 3, 3, 1, pal.bodyDark);
    px(2, bodyTop + 4, 3, 1, pal.bodyDark);
  } else if (tail === 'tuft') {
    px(4, bodyTop, 1, 3, pal.bodyDark);
    px(3, bodyTop - 1, 2, 1, pal.bodyDark);
  } else if (tail !== 'short') {
    px(4, bodyTop + 2, 1, 2, pal.bodyDark);
  }

  // Feet.
  px(7, legTop, 1, groundY - legTop - lift, pal.bodyDark);
  px(12, legTop + lift, 1, groundY - legTop - lift, pal.bodyDark);

  // Body.
  disc(9, (bodyTop + bodyBottom) / 2, slim ? 4 : 5, pal.body);
  px(5, bodyTop + 3, 9, bodyBottom - bodyTop - 4, pal.body);
  px(6, bodyTop + 2, 8, 1, pal.bodyLight);

  // Quills over the back.
  if (traits.quills) {
    for (let x = 6; x <= 13; x += 2) {
      px(x, bodyTop - 1, 1, 2, pal.accent);
      px(x, bodyTop - 2, 1, 1, pal.bodyDark);
    }
  }

  // Armadillo shell.
  if (traits.shell) {
    disc(9, bodyTop + 4, 4, pal.bodyDark);
    px(6, bodyTop + 2, 7, 4, pal.bodyDark);
    px(7, bodyTop + 2, 5, 1, pal.accent);
    px(7, bodyTop + 4, 5, 1, pal.accent);
  }

  // Markings.
  if (traits.marking === 'stripes') {
    px(8, bodyTop + 1, 1, bodyBottom - bodyTop - 1, pal.bodyLight);
    px(12, bodyTop + 1, 1, bodyBottom - bodyTop - 1, pal.bodyLight);
  }

  // Head.
  const headY = slim ? 11 : 12;
  disc(15, headY, 3, pal.body);
  px(14, headY - 1, 2, 1, pal.bodyLight);

  // Mask marking for raccoons.
  if (traits.marking === 'mask') {
    px(12, headY, 5, 1, pal.dark);
  }

  // Ears.
  const ear = traits.ears ?? 'round';
  if (ear === 'pointy') {
    px(13, headY - 4, 1, 2, pal.bodyDark);
    px(16, headY - 4, 1, 2, pal.bodyDark);
  } else if (ear === 'round') {
    disc(13, headY - 2, 2, pal.bodyDark);
    disc(16, headY - 2, 1, pal.bodyDark);
  } else if (ear === 'floppy') {
    px(12, headY - 1, 2, 3, pal.bodyDark);
  } else if (ear === 'long') {
    px(13, headY - 6, 1, 4, pal.bodyDark);
    px(15, headY - 6, 1, 4, pal.bodyDark);
    px(13, headY - 6, 1, 1, pal.accent);
    px(15, headY - 6, 1, 1, pal.accent);
  }

  // Snout, nose and whiskers.
  px(17, headY + 1, 2, 1, pal.bodyDark);
  px(18, headY + 1, 1, 1, pal.line);
  px(17, headY + 2, 1, 1, pal.line);

  // Eye.
  px(15, headY - 1, 1, 1, pal.eye);

  contact(9, groundY + 1, 9, 'rgba(0,0,0,0.12)');
}

function waterBody(
  ctx: Ctx,
  def: AnimalDef,
  traits: AnimalTraits,
  frame: number
): void {
  const { px, disc, contact } = makePainters(ctx);
  const pal = paletteFor(def);
  const groundY = 23;
  const bob = frame === 0 ? 0 : 1;

  // Octopus: a round mantle above a skirt of trailing arms.
  if (traits.tentacles) {
    const top = 9 + bob;
    disc(10, top + 1, 5, pal.body);
    disc(9, top - 1, 3, pal.bodyLight);
    px(6, top + 4, 9, 2, pal.bodyDark);
    for (const x of [5, 8, 11, 14]) {
      const len = 5 + ((x + bob) % 2);
      px(x, top + 5, 2, len, pal.body);
      px(x, top + 5 + len, 1, 2, pal.accent);
    }
    px(8, top, 1, 1, pal.eye);
    px(12, top, 1, 1, pal.eye);
    contact(10, groundY + 1, 11, 'rgba(0,0,0,0.14)');
    return;
  }

  // Seahorse: upright, curling tail.
  if (traits.upright) {
    px(9, 6 + bob, 3, 8, pal.body);
    disc(10, 6 + bob, 2, pal.body);
    px(12, 5 + bob, 2, 1, pal.accent);
    px(9, 14 + bob, 2, 3, pal.bodyDark);
    px(8, 17 + bob, 1, 3, pal.bodyDark);
    px(9, 20 + bob, 2, 1, pal.accent);
    px(11, 3 + bob, 1, 2, pal.accentDark);
    px(11, 8 + bob, 1, 1, pal.eye);
    contact(10, groundY + 1, 6, 'rgba(0,0,0,0.14)');
    return;
  }

  // Crab: wide shell and two claws.
  if (traits.claws) {
    disc(10, 16 + bob, 5, pal.body);
    px(5, 13 + bob, 10, 5, pal.body);
    px(6, 13 + bob, 8, 1, pal.bodyLight);
    px(2, 13 + bob, 2, 2, pal.accent);
    px(1, 12 + bob, 2, 1, pal.accentDark);
    px(16, 13 + bob, 2, 2, pal.accent);
    px(17, 12 + bob, 2, 1, pal.accentDark);
    for (let i = 0; i < 3; i++) {
      px(6 + i * 3, 19 + bob, 1, 3, pal.bodyDark);
    }
    px(7, 9 + bob, 1, 1, pal.eye);
    px(12, 9 + bob, 1, 1, pal.eye);
    contact(10, groundY + 1, 11, 'rgba(0,0,0,0.14)');
    return;
  }

  // Fish: a slim body, a dorsal fin and a forked tail.
  if (traits.fish) {
    const midY = 15 + bob;
    px(4, midY - 2, 12, 4, pal.body);
    disc(14, midY, 3, pal.body);
    px(5, midY - 3, 10, 1, pal.bodyLight);
    px(5, midY + 2, 10, 1, pal.bodyDark);
    px(8, midY - 5, 4, 2, pal.bodyDark);
    px(9, midY - 6, 2, 1, pal.accentDark);
    px(2, midY - 3, 2, 6, pal.bodyDark);
    px(0, midY - 4, 2, 3, pal.accentDark);
    px(0, midY + 2, 2, 3, pal.accentDark);
    px(9, midY + 1, 3, 2, pal.accent);
    px(15, midY - 1, 1, 1, pal.eye);
    contact(10, groundY + 1, 10, 'rgba(0,0,0,0.10)');
    return;
  }

  // Turtle: domed shell with head and legs.
  if (traits.shell) {
    disc(10, 16 + bob, 6, pal.bodyDark);
    px(5, 13 + bob, 10, 6, pal.bodyDark);
    px(6, 12 + bob, 8, 4, pal.accent);
    px(7, 13 + bob, 2, 2, pal.accentDark);
    px(11, 13 + bob, 2, 2, pal.accentDark);
    px(9, 11 + bob, 2, 1, pal.accentDark);
    px(15, 16 + bob, 3, 2, pal.body);
    px(16, 16 + bob, 1, 1, pal.eye);
    px(6, 19 + bob, 2, 2, pal.body);
    px(13, 19 + bob, 2, 2, pal.body);
    contact(10, groundY + 1, 11, 'rgba(0,0,0,0.14)');
    return;
  }

  // Frogs: squat body, folded legs, wide eyes.
  if (def.id === 'frog') {
    disc(9, 17 + bob, 5, pal.body);
    px(5, 15 + bob, 9, 5, pal.body);
    px(6, 15 + bob, 7, 1, pal.bodyLight);
    px(13, 15 + bob, 3, 3, pal.body);
    disc(8, 14 + bob, 1, pal.bodyLight);
    disc(12, 14 + bob, 1, pal.bodyLight);
    px(8, 13 + bob, 1, 1, pal.eye);
    px(12, 13 + bob, 1, 1, pal.eye);
    px(4, 19 + bob, 3, 2, pal.bodyDark);
    px(11, 19 + bob, 3, 2, pal.bodyDark);
    px(15, 17 + bob, 1, 1, pal.line);
    contact(10, groundY + 1, 10, 'rgba(0,0,0,0.14)');
    return;
  }

  // Everything else in the pond: a low, swimming body.
  disc(9, 18 + bob, 4, pal.body);
  px(5, 16 + bob, 9, 4, pal.body);
  px(6, 16 + bob, 7, 1, pal.bodyLight);
  px(13, 16 + bob, 3, 3, pal.body);
  px(15, 17 + bob, 2, 1, pal.bodyDark);
  px(15, 17 + bob, 1, 1, pal.eye);
  px(2, 17 + bob, 3, 2, pal.bodyDark);
  px(1, 16 + bob, 2, 1, pal.accent);
  if (traits.beak === 'flat') {
    px(15, 18 + bob, 3, 1, pal.accent);
  }
  contact(10, groundY + 1, 10, 'rgba(0,0,0,0.14)');
}

function bugBody(
  ctx: Ctx,
  def: AnimalDef,
  traits: AnimalTraits,
  frame: number
): void {
  const { px, disc, contact } = makePainters(ctx);
  const pal = paletteFor(def);
  const bob = frame === 0 ? 0 : 1;
  const groundY = 23;

  disc(10, 15 + bob, 4, pal.body);
  px(7, 12 + bob, 7, 6, pal.body);
  px(8, 12 + bob, 5, 1, pal.bodyLight);

  if (traits.marking === 'stripes') {
    px(8, 12 + bob, 1, 6, pal.dark);
    px(11, 12 + bob, 1, 6, pal.dark);
  } else if (traits.marking === 'spots') {
    disc(9, 15 + bob, 1, pal.bodyDark);
    disc(12, 15 + bob, 1, pal.bodyDark);
  }

  // Wings.
  if (traits.marking === 'spots') {
    px(4, 11 + bob, 5, 4, pal.accent);
    px(12, 11 + bob, 5, 4, pal.accent);
  } else {
    px(9, 10 + bob, 3, 3, pal.bodyLight);
    px(9, 10 + bob, 3, 1, pal.accent);
  }

  // Head, antennae and legs.
  disc(10, 10 + bob, 2, pal.bodyDark);
  px(12, 10 + bob, 1, 1, pal.eye);
  px(9, 7 + bob, 1, 3, pal.accent);
  px(12, 7 + bob, 1, 3, pal.accent);

  for (let i = 0; i < 3; i++) {
    px(7 + i * 3, 17 + bob, 1, groundY - 17 - bob, pal.dark);
  }

  contact(10, groundY + 1, 7, 'rgba(0,0,0,0.12)');
}

/** Draw one animal into a sprite canvas, facing right, feet on the bottom edge. */
export function drawAnimalSprite(ctx: Ctx, def: AnimalDef, frame: number): void {
  ctx.clearRect(0, 0, ANIMAL_SPRITE_W, ANIMAL_SPRITE_H);
  const traits = traitsFor(def);

  switch (traits.form) {
    case 'bird':
      birdBody(ctx, def, traits, frame);
      break;
    case 'critter':
      critterBody(ctx, def, traits, frame);
      break;
    case 'water':
      waterBody(ctx, def, traits, frame);
      break;
    case 'bug':
      bugBody(ctx, def, traits, frame);
      break;
    default:
      quadBody(ctx, def, traits, frame);
      break;
  }
}
