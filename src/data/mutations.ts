/**
 * Crop mutations: the rare layer on top of an ordinary harvest. A mutation
 * changes what a crop is worth; a legendary strain is the rarest of all and
 * pays a one-off prize instead of a normal stack of goods.
 */

export type MutationId = 'plain' | 'frost' | 'sun' | 'rainbow' | 'giant';

export interface MutationDef {
  id: MutationId;
  name: string;
  desc: string;
  /** Extra sell value on top of quality (1 = the normal price). */
  value: number;
  /** Label shown on the harvest popup. */
  tone: string;
}

export const MUTATIONS: Record<MutationId, MutationDef> = {
  plain: { id: 'plain', name: 'Plain', desc: 'An ordinary crop.', value: 1, tone: '' },
  frost: {
    id: 'frost',
    name: 'Frost-kissed',
    desc: 'Grown slowly in cold air. Worth half again as much.',
    value: 1.5,
    tone: 'good'
  },
  sun: {
    id: 'sun',
    name: 'Sun-soaked',
    desc: 'Ripened under a long bright day. Worth half again as much.',
    value: 1.5,
    tone: 'good'
  },
  rainbow: {
    id: 'rainbow',
    name: 'Rainbow',
    desc: 'A streak of colour in the whole row. Worth more than double.',
    value: 2.2,
    tone: 'rare'
  },
  giant: {
    id: 'giant',
    name: 'Giant',
    desc: 'An oversized crop that trebles its usual price.',
    value: 3,
    tone: 'rare'
  }
};

/** Mutation chance for one harvested tile, from its soil quality. */
export function mutationChanceFor(soil: number, fertilized: boolean): number {
  const soilLift = Math.min(0.06, Math.max(0, soil) * 0.01);
  return 0.03 + (fertilized ? 0.02 : 0) + soilLift;
}

/**
 * One roll for a harvested tile. Most crops stay plain; a lucky roll gives a
 * mutation that matches the weather and the season, and a very lucky roll
 * gives a giant.
 */
export function rollMutation(
  soil: number,
  fertilized: boolean,
  weather: string,
  season: string,
  rng: () => number
): MutationId {
  if (rng() >= mutationChanceFor(soil, fertilized)) return 'plain';
  const cold = season === 'winter' || weather === 'snow';
  const hot = season === 'summer' || weather === 'sunny';
  const wet = weather === 'rain' || weather === 'storm';
  const spots: MutationId[] = ['rainbow', 'giant'];
  if (cold) spots.push('frost', 'frost');
  if (hot) spots.push('sun', 'sun');
  if (wet) spots.push('rainbow');
  // A giant is the rare one.
  if (rng() < 0.08) return 'giant';
  return spots[Math.floor(rng() * spots.length)] ?? 'rainbow';
}

export function mutationDef(id: string | undefined | null): MutationDef {
  if (!id) return MUTATIONS.plain;
  return MUTATIONS[id as MutationId] ?? MUTATIONS.plain;
}

export function mutationValue(id: string | undefined | null): number {
  return mutationDef(id).value;
}

export function mutationLabel(id: string | undefined | null): string {
  const def = mutationDef(id);
  return def.id === 'plain' ? '' : def.name;
}

/**
 * Legendary strains: one harvest in many hundred turns out to be the legendary
 * version of its crop. It pays a large one-off prize and stamps the almanac.
 */
export const LEGENDARY_CHANCE = 0.0012;

export function isLegendary(rng: () => number): boolean {
  return rng() < LEGENDARY_CHANCE;
}

/** The one-off prize for a legendary harvest, scaled by the crop's own price. */
export function legendaryPrize(basePrice: number): number {
  return Math.max(400, Math.round(basePrice * 22));
}

// ------------------------------------------------------------------- soil

/** Soil quality runs 0 to 4. Higher soil finds better harvests more often. */
export const SOIL_NAMES = ['Worn', 'Thin', 'Worked', 'Rich', 'Living'];

export function soilName(quality: number): string {
  return SOIL_NAMES[Math.max(0, Math.min(4, Math.round(quality)))] ?? SOIL_NAMES[0];
}

/** Extra quality chance from soil, added to the harvest roll. */
export function soilLift(quality: number): number {
  return Math.max(0, Math.min(4, Math.round(quality))) * 0.03;
}

/** A tile's soil improves by one step when it is worked all season. */
export function growSoil(quality: number, harvested: number): number {
  const current = Math.max(0, Math.min(4, Math.round(quality)));
  return harvested >= 3 ? Math.min(4, current + 1) : current;
}
