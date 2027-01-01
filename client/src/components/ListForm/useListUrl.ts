import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';

import { FACTION_XWS, LIST_PARAM } from '@/constants';
import { useAppDispatch, useAppSelector } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { usePointsVersion } from '@/hooks/usePointsVersion';
import { useTypedParams } from '@/hooks/useTypedParams';
import { useUpgrades } from '@/hooks/useUpgrades';
import { selectList } from '@/state/selectors/list';
import { loadList } from '@/state/slices/listSlice';

import { getRemovedOnLoad } from './getRemovedOnLoad';
import { listStateToUrlParam, urlParamToListShips } from './listUrl';

import type { Faction } from '@/types/faction';

const NO_NAMES: string[] = [];

/**
 * What opening the URL's list left out: XWS IDs that could not be added, names of upgrades removed
 * for failing their restrictions, or the whole list.
 */
export interface ListUrlProblems {
  droppedXws: string[];
  readable: boolean;
  removedUpgrades: string[];
}

const NO_PROBLEMS: ListUrlProblems = {
  droppedXws: NO_NAMES,
  readable: true,
  removedUpgrades: NO_NAMES,
};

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
 * Keeps the list in the URL (docs/architecture.md, D7). On first load and after any navigation
 * this hook did not make itself (a faction link, Back, New list), the list is rebuilt from the URL
 * once the faction's cards arrive; every change to the list then replaces the URL's list parameter.
 * `startNewList` navigates to the page without a list, so Back returns to the previous one.
 */
export function useListUrl(): { problems: ListUrlProblems; startNewList: () => void } {
  const dispatch = useAppDispatch();
  const { faction, format } = useTypedParams();
  const { key } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const ships = useFactionShips();
  const upgrades = useUpgrades();
  const pointsVersion = usePointsVersion();
  const list = useAppSelector(selectList);
  const loadedFaction = useRef<Faction | undefined>(undefined);
  const handledKey = useRef<string | undefined>(undefined);
  const ownWrites = useRef(new Set<string>());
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
    if (key !== handledKey.current && ownWrites.current.delete(urlParam)) {
      handledKey.current = key;
    }
    if (loadedFaction.current !== faction || key !== handledKey.current) {
      if (cardsReady) {
        loadedFaction.current = faction;
        handledKey.current = key;
        const decoded = urlParamToListShips(
          urlParam,
          ships.ships,
          upgrades.upgradesByXws,
          pointsVersion.points
        );
        const removedUpgrades = getRemovedOnLoad(
          decoded.ships,
          ships.ships,
          upgrades.upgradesByXws,
          pointsVersion.points,
          FACTION_XWS[faction],
          format
        );
        setProblems(
          decoded.droppedXws.length > 0 || !decoded.readable || removedUpgrades.length > 0
            ? { droppedXws: decoded.droppedXws, readable: decoded.readable, removedUpgrades }
            : NO_PROBLEMS
        );
        dispatch(loadList(decoded.ships));
      }
      return;
    }
    const encoded = listStateToUrlParam(list);
    if (encoded !== urlParam) {
      ownWrites.current.add(encoded);
      setSearchParams((current) => withListParam(current, encoded), { replace: true });
    }
  }, [
    cardsReady,
    dispatch,
    faction,
    format,
    key,
    list,
    pointsVersion.points,
    setSearchParams,
    ships.ships,
    upgrades.upgradesByXws,
    urlParam,
  ]);

  const startNewList = useCallback(() => {
    setSearchParams((current) => withListParam(current, ''));
  }, [setSearchParams]);

  return { problems, startNewList };
}
