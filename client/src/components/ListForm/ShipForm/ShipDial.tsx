import classNames from 'classnames';

import type { DialGrid } from '@/rules/dialRules';

import classes from './ShipDial.module.scss';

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
                    aria-label={`${maneuver.difficulty} ${maneuver.icon} ${maneuver.speed}`}
                    className={classNames(
                      'xwing-miniatures-font',
                      `xwing-miniatures-font-${maneuver.icon}`,
                      classes[maneuver.difficulty]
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
