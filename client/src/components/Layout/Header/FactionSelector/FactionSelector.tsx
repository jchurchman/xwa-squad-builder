import classNames from 'classnames';
import { NavLink, useLocation, useParams } from 'react-router';

import { FACTION, LIST_PARAM } from '@/constants';

import { FactionIcon } from './FactionIcon';

import classes from './FactionSelector.module.scss';

import type { Faction } from '@/types/faction';

const SELECTOR_ORDER: Faction[] = [
  FACTION.REBELS,
  FACTION.EMPIRE,
  FACTION.SCUM,
  FACTION.RESISTANCE,
  FACTION.FIRST_ORDER,
  FACTION.REPUBLIC,
  FACTION.SEPARATISTS,
];

/**
 * A list belongs to one faction (docs/architecture.md, D7), so the link drops the list and the
 * new faction's page starts an empty one.
 */
function withoutListParam(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(LIST_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

export function FactionSelector() {
  const { lang } = useParams();
  const { search } = useLocation();
  const searchWithoutList = withoutListParam(search);

  return (
    <div className={classes.selectorContainer}>
      {SELECTOR_ORDER.map((faction, idx) => (
        <NavLink
          className={({ isActive }) => classNames(classes.navLink, isActive && classes.active)}
          key={idx}
          to={{ pathname: `/${lang}/${faction}`, search: searchWithoutList }}
        >
          {({ isActive }) => (
            <FactionIcon active={isActive} className={classes.navLink} faction={faction} />
          )}
        </NavLink>
      ))}
    </div>
  );
}
