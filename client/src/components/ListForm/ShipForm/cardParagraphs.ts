import type { Pilot, Upgrade, UpgradeSide } from '@/gen/xwa/cards/v1/cards_pb';

function paragraphs(...parts: string[]): string[] {
  return [...new Set(parts.filter((part) => part !== ''))];
}

function named(name: string, text: string): string {
  return text === '' ? name : `${name}: ${text}`;
}

/** The pilot card's text, one paragraph per entry, with the ship ability last. */
export function pilotCardText(pilot: Pilot): string[] {
  const shipAbility = pilot.shipAbility && named(pilot.shipAbility, pilot.shipAbilityText);
  return paragraphs(pilot.ability, pilot.text, shipAbility);
}

function sideText(side: UpgradeSide, withTitle: boolean): string[] {
  const [first = '', ...rest] = paragraphs(side.ability, side.text);
  return withTitle ? [named(side.title, first), ...rest] : paragraphs(first, ...rest);
}

/** The upgrade card's text. Each side of a two-sided card starts with that side's title. */
export function upgradeCardText(upgrade: Upgrade): string[] {
  const withTitles = upgrade.sides.length > 1;
  return upgrade.sides.flatMap((side) => sideText(side, withTitles));
}
