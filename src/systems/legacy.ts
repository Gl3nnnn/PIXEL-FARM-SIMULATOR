import { APPEARANCE_DEFAULT } from '../data/definitions';
import type { LegacyEntrySave, LegacySave, SaveData } from '../types';

/*
 * The legacy ledger.
 *
 * Finishing a farm seals it into a ledger, and the next farm starts a little
 * stronger: extra coins, more backpack room, cheaper work and better luck.
 * Think of it as handing down the family business: the land starts over, the
 * knowledge does not.
 */

/** The most a finished farm can add to the next one. */
export const LEGACY_STEP = {
  coins: 250,
  slots: 1,
  energyDiscount: 0.03,
  luckBonus: 0.01
};

/** Hard caps, so a long-lived family line never breaks the game. */
export const LEGACY_CAPS = {
  coins: 5000,
  slots: 8,
  energyDiscount: 0.2,
  luckBonus: 0.03
};

/** The backpack size a brand-new farm starts with. */
export const LEGACY_BASE_CAPACITY = 24;

/**
 * A legacy restart is only allowed once the farm has a real history behind it:
 * year two, or a farmhouse that has grown to level three.
 */
export function legacyUnlocked(save: SaveData, level: number): boolean {
  return save.year >= 2 || save.farmhouseLevel >= 3 || level >= 15;
}

export function defaultLegacy(): LegacySave {
  return {
    generations: 0,
    bonusCoins: 0,
    bonusSlots: 0,
    energyDiscount: 0,
    luckBonus: 0,
    ledger: []
  };
}

/** Fills in missing legacy fields on an older save. */
export function ensureLegacy(save: SaveData): LegacySave {
  if (!save.legacy) save.legacy = defaultLegacy();
  const legacy = save.legacy;
  legacy.generations = Math.max(0, Math.floor(legacy.generations ?? 0));
  legacy.bonusCoins = Math.max(0, Math.min(LEGACY_CAPS.coins, legacy.bonusCoins ?? 0));
  legacy.bonusSlots = Math.max(0, Math.min(LEGACY_CAPS.slots, legacy.bonusSlots ?? 0));
  legacy.energyDiscount = Math.max(
    0,
    Math.min(LEGACY_CAPS.energyDiscount, legacy.energyDiscount ?? 0)
  );
  legacy.luckBonus = Math.max(0, Math.min(LEGACY_CAPS.luckBonus, legacy.luckBonus ?? 0));
  if (!Array.isArray(legacy.ledger)) legacy.ledger = [];
  return legacy;
}

/** A one-line summary of the farm about to be sealed. */
export function legacyNoteFor(save: SaveData, level: number): string {
  const stats = save.stats;
  const lines: Array<[number, string]> = [
    [stats.artifactsFound, 'a keeper of old things'],
    [stats.monstersDefeated, 'a deep-delver'],
    [stats.fishCaught, 'a patient angler'],
    [stats.harvests, 'a tireless grower'],
    [stats.crafts, 'a careful maker']
  ];
  let best = lines[0];
  for (const line of lines) if (line[0] > best[0]) best = line;
  if (best[0] === 0) return `A farm that reached level ${level}.`;
  return `Known as ${best[1]}.`;
}

/** What this finished farm hands down to the next one. */
export function legacyUpgrade(legacy: LegacySave): LegacySave {
  return {
    generations: legacy.generations + 1,
    bonusCoins: Math.min(LEGACY_CAPS.coins, legacy.bonusCoins + LEGACY_STEP.coins),
    bonusSlots: Math.min(LEGACY_CAPS.slots, legacy.bonusSlots + LEGACY_STEP.slots),
    energyDiscount: Math.min(
      LEGACY_CAPS.energyDiscount,
      legacy.energyDiscount + LEGACY_STEP.energyDiscount
    ),
    luckBonus: Math.min(LEGACY_CAPS.luckBonus, legacy.luckBonus + LEGACY_STEP.luckBonus),
    ledger: legacy.ledger
  };
}

/**
 * Seals the current farm and returns the save for a brand-new one, carrying
 * the improved ledger and the farmer's look across.
 */
export function restartWithLegacy(
  save: SaveData,
  level: number,
  makeNew: () => SaveData
): SaveData {
  const old = ensureLegacy(save);
  const entry: LegacyEntrySave = {
    name: save.appearance?.name?.trim() || 'The old farmer',
    year: save.year,
    coins: save.coins,
    level,
    note: legacyNoteFor(save, level),
    at: Date.now()
  };
  const upgraded = legacyUpgrade(old);
  upgraded.ledger = [...old.ledger, entry].slice(-12);

  const fresh = makeNew();
  fresh.appearance = { ...(save.appearance ?? APPEARANCE_DEFAULT) };
  fresh.coins += upgraded.bonusCoins;
  fresh.legacy = upgraded;
  // Slots are handed out by the capacity check, so only remember the bonus.
  fresh.legacy.bonusSlots = upgraded.bonusSlots;
  fresh.minute = save.minute;
  return fresh;
}

/** Extra backpack slots from the legacy ledger, folded into the normal capacity. */
export function legacySlots(legacy: LegacySave | undefined): number {
  if (!legacy) return 0;
  return Math.max(0, Math.min(LEGACY_CAPS.slots, legacy.bonusSlots ?? 0));
}

/** The permanent work-energy discount the ledger pays out. */
export function legacyEnergyDiscount(legacy: LegacySave | undefined): number {
  if (!legacy) return 0;
  return Math.max(0, Math.min(LEGACY_CAPS.energyDiscount, legacy.energyDiscount ?? 0));
}

/** The permanent luck bonus the ledger pays out. */
export function legacyLuckBonus(legacy: LegacySave | undefined): number {
  if (!legacy) return 0;
  return Math.max(0, Math.min(LEGACY_CAPS.luckBonus, legacy.luckBonus ?? 0));
}

/** The base backpack size including the ledger bonus. */
export function baseCapacityWithLegacy(legacy: LegacySave | undefined): number {
  return LEGACY_BASE_CAPACITY + legacySlots(legacy);
}
