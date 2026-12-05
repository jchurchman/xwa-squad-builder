import { Alert, Button } from 'antd';
import { useSelector } from 'react-redux';

import { useAppDispatch } from '@/hooks/state';
import { useFactionShips } from '@/hooks/useFactionShips';
import { usePointsVersion } from '@/hooks/usePointsVersion';
import { useUpgrades } from '@/hooks/useUpgrades';
import { selectShipOrderIds } from '@/state/selectors/list';
import { addShip } from '@/state/slices/listSlice';
import { COPY_LIST_TEXT } from '@/strings/listText';
import { droppedCardsLabel, UNREADABLE_LIST_LABEL } from '@/strings/listUrl';
import { listPointsLabel } from '@/strings/points';

import { FormatSelect } from './FormatSelect';
import { ShipForm } from './ShipForm/ShipForm';
import { useCopyListText } from './useCopyListText';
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
  const { problems: urlProblems, startNewList } = useListUrl();
  useRemoveDisallowedUpgrades();
  const { canCopy, contextHolder, copyListText } = useCopyListText();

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
      <Button onClick={startNewList}>New List</Button>
      {contextHolder}
      <Button disabled={!canCopy} onClick={() => void copyListText()}>
        {COPY_LIST_TEXT}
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
