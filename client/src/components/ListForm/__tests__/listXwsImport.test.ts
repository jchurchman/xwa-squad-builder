import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { urlParamToListShips } from '@/components/ListForm/listUrl';
import { listToXws } from '@/components/ListForm/listXws';
import { XWS_IMPORT_ERROR, xwsToListUrl } from '@/components/ListForm/listXwsImport';
import { FACTION } from '@/constants';
import { PilotSchema, ShipSchema, UpgradeSchema } from '@/gen/xwa/cards/v1/cards_pb';
import { PilotCostSchema, PointsVersionSchema } from '@/gen/xwa/points/v1/points_pb';
import { indexPointsVersion } from '@/rules/pointsRules';

import type { SquadShip } from '@/types/squad';

const luke = create(PilotSchema, { xws: 'lukeskywalker' });
const wedge = create(PilotSchema, { xws: 'wedgeantilles' });
const xwing = create(ShipSchema, { pilots: [luke, wedge], xws: 't65xwing' });
const r2d2 = create(UpgradeSchema, { slots: ['Astromech'], xws: 'r2d2' });
const torpedoes = create(UpgradeSchema, { slots: ['Torpedo'], xws: 'protontorpedoes' });
const upgradesByXws = new Map([r2d2, torpedoes].map((upgrade) => [upgrade.xws, upgrade]));
const points = indexPointsVersion(
  create(PointsVersionSchema, {
    pilotCosts: [
      create(PilotCostSchema, {
        cost: 6,
        pilotXws: 'lukeskywalker',
        slots: ['Astromech', 'Torpedo'],
      }),
      create(PilotCostSchema, { cost: 4, pilotXws: 'wedgeantilles', slots: ['Torpedo'] }),
    ],
  })
);

function load(text: string) {
  const result = xwsToListUrl(text);
  if (!result.ok) {
    throw new Error(`import failed: ${result.error}`);
  }
  return {
    faction: result.faction,
    ...urlParamToListShips(result.param, [xwing], upgradesByXws, points),
  };
}

describe('xwsToListUrl', () => {
  it('loads our own export back as the same list', () => {
    const squad: SquadShip[] = [
      {
        id: 'a',
        pilot: luke,
        ship: xwing,
        slots: ['Astromech', 'Torpedo'],
        upgrades: { 'astromech-0': r2d2, 'torpedo-0': torpedoes },
      },
      { id: 'b', pilot: wedge, ship: xwing, slots: ['Torpedo'], upgrades: {} },
    ];
    const text = JSON.stringify(listToXws({ faction: FACTION.REBELS, points, squad }));
    const loaded = load(text);
    expect(loaded.faction).toBe(FACTION.REBELS);
    expect(loaded.droppedXws).toEqual([]);
    expect(loaded.ships).toEqual([
      {
        pilotXws: 'lukeskywalker',
        platformXws: 't65xwing',
        upgrades: { 'astromech-0': 'r2d2', 'torpedo-0': 'protontorpedoes' },
      },
      { pilotXws: 'wedgeantilles', platformXws: 't65xwing', upgrades: {} },
    ]);
  });

  it('loads a list written by YASB', () => {
    const yasb = `{
      "description": "",
      "faction": "rebelalliance",
      "name": "Rebel Squad",
      "pilots": [
        { "id": "lukeskywalker", "name": "lukeskywalker", "points": 10, "ship": "t65xwing",
          "upgrades": { "astromech": ["r2d2"], "torpedo": ["protontorpedoes"] } }
      ],
      "points": 10,
      "vendor": { "yasb": { "builder": "Yet Another Squad Builder 2.0" } },
      "version": "2.0.0"
    }`;
    const loaded = load(yasb);
    expect(loaded.faction).toBe(FACTION.REBELS);
    expect(loaded.droppedXws).toEqual([]);
    expect(loaded.ships[0]?.upgrades).toEqual({
      'astromech-0': 'r2d2',
      'torpedo-0': 'protontorpedoes',
    });
  });

  it('reports unknown IDs and unplaceable upgrades, and loads the rest', () => {
    const text = JSON.stringify({
      faction: 'rebelalliance',
      pilots: [
        { id: 'nobody', ship: 't65xwing', upgrades: { astromech: ['r2d2'] } },
        {
          id: 'wedgeantilles',
          ship: 't65xwing',
          upgrades: { astromech: ['r2d2'], torpedo: ['nothing', 'protontorpedoes'] },
        },
      ],
    });
    const loaded = load(text);
    expect(loaded.droppedXws).toEqual(['nobody', 'nothing', 'r2d2']);
    expect(loaded.ships).toEqual([
      {
        pilotXws: 'wedgeantilles',
        platformXws: 't65xwing',
        upgrades: { 'torpedo-0': 'protontorpedoes' },
      },
    ]);
  });

  it('reports an ID holding a URL separator instead of splitting the list on it', () => {
    const text = JSON.stringify({
      faction: 'rebelalliance',
      pilots: [{ id: 'wedge_antilles', upgrades: { astromech: ['r2.d2'] } }],
    });
    expect(load(text).droppedXws).toEqual(['wedge-antilles']);
  });

  it.each([
    ['not json', XWS_IMPORT_ERROR.INVALID_JSON],
    ['[1]', XWS_IMPORT_ERROR.INVALID_JSON],
    ['{"faction":"wookiees","pilots":[{"id":"a"}]}', XWS_IMPORT_ERROR.UNKNOWN_FACTION],
    ['{"faction":"rebelalliance","pilots":[]}', XWS_IMPORT_ERROR.NO_PILOTS],
  ])('refuses %s', (text, error) => {
    expect(xwsToListUrl(text)).toEqual({ error, ok: false });
  });
});
