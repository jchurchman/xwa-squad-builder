import { useParams, useSearchParams } from 'react-router';

import { FACTION, FORMAT, FORMAT_PARAM } from '@/constants';
import { isFaction } from '@/utils/isFaction';
import { isFormat } from '@/utils/isFormat';

import type { Faction } from '@/types/faction';
import type { Format } from '@/types/format';

const DEFAULT_LANG = 'en';
const DEFAULT_FACTION = FACTION.REBELS;
const DEFAULT_FORMAT = FORMAT.STANDARD;

interface RouteParams {
  faction: Faction;
  format: Format;
  lang: string;
}

export function useTypedParams(): RouteParams {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const format = searchParams.get(FORMAT_PARAM);

  return {
    faction: isFaction(params.faction) ? params.faction : DEFAULT_FACTION,
    format: isFormat(format) ? format : DEFAULT_FORMAT,
    lang: params.lang || DEFAULT_LANG,
  };
}
