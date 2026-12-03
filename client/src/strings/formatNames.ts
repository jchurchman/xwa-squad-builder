import { FORMAT } from '@/constants';

import type { Format } from '@/types/format';

export const FORMAT_NAMES: Record<Format, string> = {
  [FORMAT.EPIC]: 'Epic',
  [FORMAT.EXTENDED]: 'Extended',
  [FORMAT.STANDARD]: 'Standard',
};
