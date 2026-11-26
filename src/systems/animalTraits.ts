/**
 * Animal genetics: personality, coat pattern and breeding quality.
 *
 * Every animal carries three inherited traits. A bought animal rolls its
 * traits fresh, while a bred baby takes them from its two parents with a
 * small chance of a rare upgrade. The traits are saved with the animal, so
 * older saves simply get gentle defaults the first time they are loaded.
 */

export type PersonalityId = 'gentle' | 'curious' | 'playful' | 'calm' | 'grumpy';

export interface PersonalityDef {
  id: PersonalityId;
  name: string;
  desc: string;
  /** Extra happiness from a single pet (base is 8). */
  petHappiness: number;
  /** Extra coin value added to each collected product (0 to 1). */
  extraProductChance: number;
  /** Extra health gained each well-fed morning. */
  healthGain: number;
}

export const PERSONALITIES: PersonalityDef[] = [
  {
    id: 'gentle',
    name: 'Gentle',
    desc: 'Warms up quickly to a friendly hand.',
    petHappiness: 12,
    extraProductChance: 0,
    healthGain: 1
  },
  {
    id: 'curious',
    name: 'Curious',
    desc: 'Snoops around the farm and brings back ideas.',
    petHappiness: 8,
    extraProductChance: 0.1,
    healthGain: 2
  },
  {
    id: 'playful',
    name: 'Playful',
    desc: 'Boundless energy, and always double-checking the nest.',
    petHappiness: 10,
    extraProductChance: 0.18,
    healthGain: 0
  },
  {
    id: 'calm',
    name: 'Calm',
    desc: 'Steady and hardy, rarely troubled by a bad day.',
    petHappiness: 6,
    extraProductChance: 0.04,
    healthGain: 5
  },
  {
    id: 'grumpy',
    name: 'Grumpy',
    desc: 'Slow to please, but the finest quality when it comes around.',
    petHappiness: 4,
    extraProductChance: 0.24,
    healthGain: 1
  }
];

/** Check a saved value really is one of the known personalities. */
export function isPersonalityId(value: unknown): value is PersonalityId {
  return typeof value === 'string' && PERSONALITIES.some((entry) => entry.id === value);
}

/** Check a saved value really is one of the known coat patterns. */
export function isPatternId(value: unknown): value is PatternId {
  return typeof value === 'string' && PATTERNS.some((entry) => entry.id === value);
}

/**
 * A personality for an animal from an older save that has none. Picking by
 * the animal's uid keeps the same animal looking the same every load.
 */
export function personalityForUid(uidValue: string): PersonalityId {
  let sum = 0;
  for (let i = 0; i < uidValue.length; i++) sum += uidValue.charCodeAt(i);
  return PERSONALITIES[sum % PERSONALITIES.length].id;
}

export function personalityDef(id: string): PersonalityDef {
  return PERSONALITIES.find((entry) => entry.id === id) ?? PERSONALITIES[0];
}

export type PatternId = 'plain' | 'spotted' | 'striped' | 'cream' | 'golden';

export interface PatternDef {
  id: PatternId;
  name: string;
  desc: string;
  /** Multiplier added to what the animal's product sells for. */
  sellBonus: number;
  /** Patterns at or above this rarity are called out in the UI. */
  rare: boolean;
}

export const PATTERNS: PatternDef[] = [
  { id: 'plain', name: 'Plain coat', desc: 'The usual colours of the breed.', sellBonus: 0, rare: false },
  { id: 'cream', name: 'Cream coat', desc: 'A paler, softer shade of the breed.', sellBonus: 0.05, rare: false },
  { id: 'spotted', name: 'Spotted coat', desc: 'Dark freckles over a light body.', sellBonus: 0.08, rare: false },
  { id: 'striped', name: 'Striped coat', desc: 'Bands of colour along the back.', sellBonus: 0.12, rare: false },
  { id: 'golden', name: 'Golden coat', desc: 'A rare shimmer that fetches top coin.', sellBonus: 0.3, rare: true }
];

export function patternDef(id: string): PatternDef {
  return PATTERNS.find((entry) => entry.id === id) ?? PATTERNS[0];
}

/** Breeding quality runs 1 to 5; the label is what players read. */
export const QUALITY_LABELS = ['', 'Common', 'Fine', 'Prime', 'Prized', 'Champion'];

export function qualityLabel(quality: number): string {
  const q = Math.round(quality);
  return QUALITY_LABELS[Math.max(1, Math.min(5, q))] ?? 'Common';
}

/** Extra product value multiplier from breeding quality (1.0 to 1.5). */
export function qualitySellBonus(quality: number): number {
  return (Math.max(1, Math.min(5, Math.round(quality)) - 1) * 0.125);
}

/** Chance of an extra item in the nest, doubled for quality five. */
export function qualityExtraChance(quality: number): number {
  return (Math.max(1, Math.min(5, Math.round(quality)) - 1) * 0.05);
}

/** Quality's share of the coin bonus on a collected product (0 to 0.5). */
export function qualityCoinBonus(quality: number): number {
  return qualityExtraChance(quality) * 2;
}

const PATTERN_ROLL: Array<{ id: PatternId; weight: number }> = [
  { id: 'plain', weight: 46 },
  { id: 'cream', weight: 24 },
  { id: 'spotted', weight: 16 },
  { id: 'striped', weight: 11 },
  { id: 'golden', weight: 3 }
];

function weightedPattern(rng: () => number, biasRare: number): PatternId {
  const total = PATTERN_ROLL.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng() * total;
  for (const entry of PATTERN_ROLL) {
    const weight = entry.id === 'golden' ? entry.weight * biasRare : entry.weight;
    roll -= weight;
    if (roll <= 0) return entry.id;
  }
  return 'plain';
}

export interface AnimalTraits {
  personality: PersonalityId;
  pattern: PatternId;
  quality: number;
}

/** Traits for a freshly bought animal: usually plain and ordinary. */
export function rollTraits(rng: () => number): AnimalTraits {
  const personality = PERSONALITIES[Math.floor(rng() * PERSONALITIES.length)].id;
  return {
    personality,
    pattern: weightedPattern(rng, 1),
    quality: 1 + Math.floor(rng() * 2)
  };
}

/**
 * Traits for a bred baby. Quality averages the parents and can climb by
 * one step of luck; the coat comes from either parent, with a small chance
 * of a rare golden shimmer appearing from two good coats.
 */
export function inheritTraits(
  mother: { pattern?: string; personality?: string; quality?: number },
  father: { pattern?: string; personality?: string; quality?: number },
  rng: () => number
): AnimalTraits {
  const mumQ = Math.max(1, Math.min(5, Math.round(mother.quality ?? 1)));
  const dadQ = Math.max(1, Math.min(5, Math.round(father.quality ?? 1)));
  const base = Math.floor((mumQ + dadQ) / 2);
  let quality = base + (rng() < 0.35 ? 1 : 0);
  quality = Math.max(1, Math.min(5, quality));

  const fromParent = rng() < 0.5 ? mother.pattern : father.pattern;
  let pattern: PatternId = patternDef(fromParent ?? 'plain').id;
  // Two strong coats can spark the rare golden shimmer.
  if (pattern !== 'golden' && quality >= 3 && rng() < 0.18) {
    pattern = weightedPattern(rng, 6);
  }

  const personality = (rng() < 0.5 ? mother.personality : father.personality) as
    | PersonalityId
    | undefined;
  const resolved = personality && PERSONALITIES.some((entry) => entry.id === personality)
    ? personality
    : PERSONALITIES[Math.floor(rng() * PERSONALITIES.length)].id;

  return { personality: resolved, pattern, quality };
}

/** Total bonus added to the animal's normal product value (0 to 0.8). */
export function traitSellBonus(animal: { pattern?: string; quality?: number }): number {
  return patternDef(animal.pattern ?? 'plain').sellBonus + qualityCoinBonus(animal.quality ?? 1);
}

/** Growth stage from days alive and the species' maturity time. */
export function growthStage(ageDays: number, maturityDays: number): 'Baby' | 'Young' | 'Adult' {
  if (ageDays >= maturityDays) return 'Adult';
  if (ageDays >= Math.max(1, Math.floor(maturityDays / 2))) return 'Young';
  return 'Baby';
}
