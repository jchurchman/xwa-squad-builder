import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

import { LIST_PARAM } from '@/constants';
import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { usePointsVersion } from '@/hooks/usePointsVersion';
import { useTypedParams } from '@/hooks/useTypedParams';
import { useUpgrades } from '@/hooks/useUpgrades';
import { selectList } from '@/state/selectors/list';
import { loadList } from '@/state/slices/listSlice';

import { listStateToUrlParam, urlParamToListShips } from './listUrl';

import type { Faction } from '@/types/faction';

const NO_DROPPED: string[] = [];

/** What opening the URL's list left out: XWS IDs that could not be added, or the whole list. */
export interface ListUrlProblems {
  droppedXws: string[];
  readable: boolean;
}

const NO_PROBLEMS: ListUrlProblems = { droppedXws: NO_DROPPED, readable: true };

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
 * every change to the list replaces the URL's list parameter.
 */
export function useListUrl(): ListUrlProblems {
  const dispatch = useAppDispatch();
  const { faction } = useTypedParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const ships = useFactionShips();
  const upgrades = useUpgrades();
  const pointsVersion = usePointsVersion();
  const list = useAppSelector(selectList);
  const loadedFaction = useRef<Faction | undefined>(undefined);
  const [problems, setProblems] = useState(NO_PROBLEMS);

  const urlParam = searchParams.get(LIST_PARAM) ?? '';
  const cardsReady =
    !ships.isFetching &&
    !ships.isError &&
    !upgrades.isLoading &&
    !upgrades.isError &&
    !pointsVersion.isLoading &&
    !pointsVersion.isError;

  useEffect(() => {
    if (loadedFaction.current !== faction) {
      if (cardsReady) {
        loadedFaction.current = faction;
        const decoded = urlParamToListShips(
          urlParam,
          ships.ships,
          upgrades.upgradesByXws,
          pointsVersion.points
        );
        setProblems(
          decoded.droppedXws.length > 0 || !decoded.readable
            ? { droppedXws: decoded.droppedXws, readable: decoded.readable }
            : NO_PROBLEMS
        );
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
    pointsVersion.points,
    setSearchParams,
    ships.ships,
    upgrades.upgradesByXws,
    urlParam,
  ]);

  return problems;
}
