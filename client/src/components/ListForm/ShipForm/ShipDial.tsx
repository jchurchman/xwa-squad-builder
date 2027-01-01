import classNames from 'classnames';

import type { DialGrid } from '@/rules/dialRules';

import classes from './ShipDial.module.scss';

const DIFFICULTY_CLASS = {
  blue: 'Blue',
  purple: 'Purple',
  red: 'Red',
  white: 'White',
} as const;

type ShipDialProps = {
  grid: DialGrid;
};

export function ShipDial({ grid }: ShipDialProps) {
  return (
    <table className={classes.shipDial}>
      <tbody>
        {grid.rows.map((row, rowIndex) => (
          <tr key={grid.speeds[rowIndex]}>
            <th className={classes.shipDialSpeed} scope="row">
              {grid.speeds[rowIndex]}
            </th>
            {row.map((maneuver, columnIndex) => (
              <td className={classes.shipDialCell} key={grid.bearings[columnIndex]}>
                {maneuver && (
                  <i
                    aria-label={`${maneuver.difficulty} ${maneuver.icon} ${maneuver.speed}${maneuver.isChanged ? ' changed' : ''}`}
                    className={classNames(
                      'xwing-miniatures-font',
                      `xwing-miniatures-font-${maneuver.icon}`,
                      classes[`shipDialManeuver${DIFFICULTY_CLASS[maneuver.difficulty]}`],
                      maneuver.isChanged && classes.shipDialManeuverChanged
                    )}
                    role="img"
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
