/** Shown when a shared list names cards that could not be added. */
export function droppedCardsLabel(droppedXws: string[]): string {
  return `This link names cards that could not be added, so they were left out: ${droppedXws.join(', ')}`;
}

/** Shown when a shared list is in a format this version of the builder cannot read. */
export const UNREADABLE_LIST_LABEL = "This link's list is in a format this builder can't read.";

/** Shown when upgrades in a shared list were removed because they are not allowed in this list. */
export function removedUpgradesLabel(names: string[]): string {
  return `These upgrades are not allowed in this list, so they were removed: ${names.join(', ')}`;
}
