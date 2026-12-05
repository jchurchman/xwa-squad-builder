/** Shown when a shared list names cards that no longer exist. */
export function droppedCardsLabel(droppedXws: string[]): string {
  return `This link names cards that no longer exist, so they were left out: ${droppedXws.join(', ')}`;
}
