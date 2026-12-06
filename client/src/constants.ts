import type { Faction } from '@/types/faction';

/** Faction IDs. URL-safe, and also the faction's CSS class and icon name. */
export const FACTION = {
  EMPIRE: 'galactic-empire',
  FIRST_ORDER: 'first-order',
  REBELS: 'rebel-alliance',
  REPUBLIC: 'galactic-republic',
  RESISTANCE: 'resistance',
  SCUM: 'scum-and-villainy',
  SEPARATISTS: 'separatist-alliance',
} as const;

export const FACTION_XWS: Record<Faction, string> = Object.freeze({
  [FACTION.EMPIRE]: 'galacticempire',
  [FACTION.FIRST_ORDER]: 'firstorder',
  [FACTION.REBELS]: 'rebelalliance',
  [FACTION.REPUBLIC]: 'galacticrepublic',
  [FACTION.RESISTANCE]: 'resistance',
  [FACTION.SCUM]: 'scumandvillainy',
  [FACTION.SEPARATISTS]: 'separatistalliance',
});

/**
 * Upgrade slot names, spelled as the card data spells them. The import accepts no others
 * (docs/architecture.md, D8).
 */
export const SLOT = {
  ASTROMECH: 'Astromech',
  CANNON: 'Cannon',
  CARGO: 'Cargo',
  COMMAND: 'Command',
  CONFIGURATION: 'Configuration',
  CREW: 'Crew',
  DEVICE: 'Device',
  FORCE_POWER: 'Force Power',
  GUNNER: 'Gunner',
  HARDPOINT: 'Hardpoint',
  HYPERDRIVE: 'Hyperdrive',
  ILLICIT: 'Illicit',
  MISSILE: 'Missile',
  MODIFICATION: 'Modification',
  SENSOR: 'Sensor',
  TACTICAL_RELAY: 'Tactical Relay',
  TALENT: 'Talent',
  TEAM: 'Team',
  TECH: 'Tech',
  TITLE: 'Title',
  TORPEDO: 'Torpedo',
  TURRET: 'Turret',
  VERSATILE_FRAME: 'Versatile Frame',
  WEAPON_HARDPOINT: 'Weapon Hardpoint',
} as const;

/** List formats. URL-safe, and the format names points versions use (docs/architecture.md, D4). */
export const FORMAT = {
  EPIC: 'epic',
  EXTENDED: 'extended',
  STANDARD: 'standard',
} as const;

export const FORMAT_ORDER = Object.freeze([FORMAT.STANDARD, FORMAT.EPIC]);

export const FORMAT_PARAM = 'format';

/** The search parameter that holds the whole list, so a URL can be shared (docs/architecture.md, D7). */
export const LIST_PARAM = 'list';
