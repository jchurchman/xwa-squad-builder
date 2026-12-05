import { Alert, Button } from 'antd';
import { useSelector } from 'react-redux';

import { useAppDispatch } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { usePointsVersion } from '@/hooks/usePointsVersion';
import { useUpgrades } from '@/hooks/useUpgrades';
import { selectShipOrderIds } from '@/state/selectors/list';
import { addShip, newList } from '@/state/slices/listSlice';
import { droppedCardsLabel, UNREADABLE_LIST_LABEL } from '@/strings/listUrl';
import { listPointsLabel } from '@/strings/points';

import { FormatSelect } from './FormatSelect';
import { ShipForm } from './ShipForm/ShipForm';
import { useListPoints } from './useListPoints';
import { useListUrl } from './useListUrl';
import { useRemoveDisallowedUpgrades } from './useRemoveDisallowedUpgrades';

import classes from './ListForm.module.scss';

export function ListForm() {
  const ships = useFactionShips();
  const upgrades = useUpgrades();
  const pointsVersion = usePointsVersion();
  const listPoints = useListPoints();
  const shipIds = useSelector(selectShipOrderIds);
  const dispatch = useAppDispatch();
  const urlProblems = useListUrl();
  useRemoveDisallowedUpgrades();

  return (
    <>
      {(ships.isError || upgrades.isError || pointsVersion.isError) && (
        <Alert
          message="Could not load cards or points. Check that the backend is running."
          type="error"
        />
      )}
      {!urlProblems.readable && <Alert message={UNREADABLE_LIST_LABEL} type="warning" />}
      {urlProblems.droppedXws.length > 0 && (
        <Alert message={droppedCardsLabel(urlProblems.droppedXws)} type="warning" />
      )}
      <Button
        onClick={() => {
          dispatch(newList());
        }}
      >
        New List
      </Button>
      <FormatSelect />
      {listPoints.max > 0 && <div>{listPointsLabel(listPoints.total, listPoints.max)}</div>}

      <div className={classes.shipContainer}>
        {shipIds.map((id, index) => (
          <div className={classes.shipRow} key={`${id}.${index}`}>
            <ShipForm shipId={id} />
          </div>
        ))}
      </div>
      <Button
        onClick={() => {
          dispatch(addShip());
        }}
      >
        Add Ship
      </Button>
    </>
  );
}
