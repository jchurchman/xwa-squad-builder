/** Joins a ship's pilot and upgrades on one line of a plain-text list. */
export const LIST_TEXT_SEPARATOR = ' + ';

/** The first line of a plain-text list, e.g. "Rebel Alliance (Standard)". */
export function listTextHeading(factionName: string, formatName: string): string {
  return `${factionName} (${formatName})`;
}

/** The last line of a plain-text list, e.g. "Total: 49/50". */
export function listTextTotal(total: number, max: number): string {
  return `Total: ${total}/${max}`;
}

export const COPY_LIST_TEXT = 'Copy as Text';
export const LIST_TEXT_COPIED = 'List copied';
export const LIST_TEXT_COPY_FAILED = 'Could not copy the list';

export const COPY_XWS = 'Copy XWS';
export const DOWNLOAD_XWS = 'Download XWS';
export const XWS_COPIED = 'XWS copied';
export const XWS_COPY_FAILED = 'Could not copy the XWS';
export const XWS_FILE_NAME = 'squad.xws.json';
