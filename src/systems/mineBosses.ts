import type { Season } from '../types';

/*
 * Mine guardians.
 *
 * Every ten floors a big monster holds the floor. Beating it pays coins, a
 * chunk of mining xp and a trophy that no other floor gives. The guardians are
 * the reason to keep digging after the elevator stops being exciting.
 */

export interface MineBossDef {
  /** Floor the guardian holds. */
  floor: number;
  name: string;
  /** How much tougher it is than the normal monsters of that floor. */
  hpMultiplier: number;
  damageMultiplier: number;
  coins: number;
  xp: number;
  /** The trophy it leaves behind. */
  trophy: string;
  /** One line shown under the name. */
  line: string;
}

export const MINE_BOSSES: MineBossDef[] = [
  {
    floor: 10,
    name: 'The Mud King',
    hpMultiplier: 4,
    damageMultiplier: 1.4,
    coins: 400,
    xp: 60,
    trophy: 'artifact_coin',
    line: 'A fat, crowned slime that has eaten a lot of miners\u2019 lunches.'
  },
  {
    floor: 20,
    name: 'Mother Bat',
    hpMultiplier: 4.5,
    damageMultiplier: 1.5,
    coins: 550,
    xp: 70,
    trophy: 'artifact_bone',
    line: 'Her wings blot out the lantern light for a heartbeat.'
  },
  {
    floor: 30,
    name: 'The Shell Warden',
    hpMultiplier: 4.5,
    damageMultiplier: 1.5,
    coins: 700,
    xp: 80,
    trophy: 'gem',
    line: 'A crab grown huge on the salt of the deep seams.'
  },
  {
    floor: 40,
    name: 'The Quiet Shadow',
    hpMultiplier: 5,
    damageMultiplier: 1.6,
    coins: 900,
    xp: 95,
    trophy: 'artifact_scroll',
    line: 'It makes no sound at all, and that is what makes it frightening.'
  },
  {
    floor: 50,
    name: 'The Iron Colossus',
    hpMultiplier: 5,
    damageMultiplier: 1.7,
    coins: 1100,
    xp: 110,
    trophy: 'artifact_pottery',
    line: 'Rivets show through its hide. Somebody built it, once.'
  },
  {
    floor: 60,
    name: 'The Gold-Eyed Wanderer',
    hpMultiplier: 5.5,
    damageMultiplier: 1.7,
    coins: 1350,
    xp: 125,
    trophy: 'gold_ore',
    line: 'Its eyes reflect gold you have not found yet.'
  },
  {
    floor: 70,
    name: 'The Old Foreman',
    hpMultiplier: 5.5,
    damageMultiplier: 1.8,
    coins: 1600,
    xp: 140,
    trophy: 'artifact_doll',
    line: 'He still carries the miner\u2019s lantern he was buried with.'
  },
  {
    floor: 80,
    name: 'The Crystal Golem',
    hpMultiplier: 6,
    damageMultiplier: 1.9,
    coins: 1900,
    xp: 155,
    trophy: 'gem',
    line: 'Light bends wrong inside its chest.'
  },
  {
    floor: 90,
    name: 'The Deep Choir',
    hpMultiplier: 6,
    damageMultiplier: 2,
    coins: 2200,
    xp: 175,
    trophy: 'artifact_scroll',
    line: 'A knot of shadows that hums in the dark.'
  },
  {
    floor: 100,
    name: 'The Keeper of the Mine',
    hpMultiplier: 6.5,
    damageMultiplier: 2.1,
    coins: 2600,
    xp: 200,
    trophy: 'artifact_coin',
    line: 'It has been waiting at the hundredth step for a very long time.'
  },
  {
    floor: 110,
    name: 'The Last Guardian',
    hpMultiplier: 6.5,
    damageMultiplier: 2.2,
    coins: 3000,
    xp: 230,
    trophy: 'artifact_doll',
    line: 'Older than the mine itself, if the stories are true.'
  },
  {
    floor: 120,
    name: 'The Bottom Dweller',
    hpMultiplier: 7,
    damageMultiplier: 2.4,
    coins: 4000,
    xp: 300,
    trophy: 'gem',
    line: 'Whatever it is, it has seen the treasure room and did not care.'
  }
];

/** The guardian that waits on this floor, if this is a boss floor. */
export function bossForFloor(floor: number): MineBossDef | undefined {
  return MINE_BOSSES.find((boss) => boss.floor === floor);
}

/** Trophies are recorded so the mine panel can show which ones you carry. */
export function bossTrophyList(): string[] {
  return MINE_BOSSES.map((boss) => boss.trophy);
}

/** A short label for the season, used in the boss line on the mine header. */
export function bossSeasonLabel(season: Season): string {
  const names: Record<Season, string> = {
    spring: 'spring',
    summer: 'summer',
    fall: 'autumn',
    winter: 'winter'
  };
  return names[season];
}
