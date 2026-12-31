import { CloseOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import { useAppDispatch } from '@/hooks/state';
import { deleteShip } from '@/state/slices/listSlice';
import { loadoutLabel } from '@/strings/points';

import { CardText } from './CardText';
import { SearchableSelect } from './SearchableSelect';
import { ShipDial } from './ShipDial';
import { ShipUpgradesForm } from './ShipUpgradesForm';
import { useShipForm } from './useShipForm';

import classes from './ShipForm.module.scss';

type ShipFormProps = {
  shipId: string;
};

export function ShipForm({ shipId }: ShipFormProps) {
  const { dial, loadout, pilot, platform } = useShipForm({ shipId });

  const dispatch = useAppDispatch();

  const onDeleteShip = () => {
    dispatch(deleteShip(shipId));
  };

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <SearchableSelect
          allowClear
          className={classes.platformSelect}
          loading={platform.isLoading}
          onChange={platform.onSelect}
          onClear={platform.onClear}
          options={platform.options}
          placeholder="Select a ship"
          value={platform.selected}
        />
        {platform.selected && (
          <SearchableSelect
            allowClear
            className={classes.pilotSelect}
            onChange={pilot.onSelect}
            onClear={pilot.onClear}
            options={pilot.options}
            placeholder="Select a pilot"
            value={pilot.selected}
          />
        )}
        {dial && <ShipDial grid={dial} />}
        <CardText paragraphs={pilot.text} />
      </div>
      {loadout && <div>{loadoutLabel(loadout.used, loadout.max)}</div>}
      <ShipUpgradesForm shipId={shipId} />
      <Button
        danger
        icon={<CloseOutlined />}
        onClick={onDeleteShip}
        shape="circle"
        type="primary"
      />
    </>
  );
}
