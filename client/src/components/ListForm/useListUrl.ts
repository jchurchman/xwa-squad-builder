import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { LIST_PARAM } from '@/constants';
import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { useTypedParams } from '@/hooks/useTypedParams';
import { useUpgrades } from '@/hooks/useUpgrades';
import { selectList } from '@/state/selectors/list';
import { loadList } from '@/state/slices/listSlice';

import { listStateToUrlParam, urlParamToListShips } from './listUrl';

import type { Faction } from '@/types/faction';

const NO_DROPPED: string[] = [];

function withListParam(searchParams: URLSearchParams, encoded: string): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  if (encoded) {
    next.set(LIST_PARAM, encoded);
  } else {
    next.delete(LIST_PARAM);
  }
  return next;
}

/**
 * Keeps the list in the URL (docs/architecture.md, D7). When the faction in the URL changes, and
 * on first load, the list is rebuilt from the URL once the faction's cards arrive; after that,
 * every change to the list replaces the URL's list parameter. Returns the XWS IDs the URL named
 * that have no card.
 */
export function useListUrl(): string[] {
  const dispatch = useAppDispatch();
  const { faction } = useTypedParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const ships = useFactionShips();
  const upgrades = useUpgrades();
  const list = useAppSelector(selectList);
  const loadedFaction = useRef<Faction | undefined>(undefined);
  const [droppedXws, setDroppedXws] = useState(NO_DROPPED);

  const urlParam = searchParams.get(LIST_PARAM) ?? '';
  const cardsReady =
    !ships.isFetching && !ships.isError && !upgrades.isLoading && !upgrades.isError;

  useEffect(() => {
    if (loadedFaction.current !== faction) {
      if (cardsReady) {
        loadedFaction.current = faction;
        const decoded = urlParamToListShips(urlParam, ships.ships, upgrades.upgradesByXws);
        setDroppedXws(decoded.droppedXws.length > 0 ? decoded.droppedXws : NO_DROPPED);
        dispatch(loadList(decoded.ships));
      }
      return;
    }
    const encoded = listStateToUrlParam(list);
    if (encoded !== urlParam) {
      setSearchParams((current) => withListParam(current, encoded), { replace: true });
    }
  }, [
    cardsReady,
    dispatch,
    faction,
    list,
    setSearchParams,
    ships.ships,
    upgrades.upgradesByXws,
    urlParam,
  ]);

  return droppedXws;
}
