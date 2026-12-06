import { CardText } from './CardText';
import { SearchableSelect } from './SearchableSelect';
import { useUpgradeSelect } from './useUpgradeSelect';

import classes from './ShipForm.module.scss';

import type { Slot } from '@/types/slot';

type UpgradeSelectProps = {
  shipId: string;
  slotId: string;
  slotType: Slot;
};

export function UpgradeSelect({ shipId, slotId, slotType }: UpgradeSelectProps) {
  const { isLoading, onClear, onSelect, options, selected, text } = useUpgradeSelect({
    shipId,
    slotId,
    slotType,
  });

  return (
    <div>
      <SearchableSelect
        allowClear
        className={classes.upgradeSelect}
        loading={isLoading}
        onChange={onSelect}
        onClear={onClear}
        options={options}
        placeholder={`Select a ${slotType}`}
        value={selected}
      />
      <CardText paragraphs={text} />
    </div>
  );
}
