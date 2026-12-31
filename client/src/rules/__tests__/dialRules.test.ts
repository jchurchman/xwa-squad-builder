import { describe, expect, it } from 'vitest';

import { BEARING_ICON, DIFFICULTY, getDialGrid } from '@/rules/dialRules';

describe('getDialGrid', () => {
  it('lays out one row per speed, fastest first, and one column per bearing used', () => {
    const grid = getDialGrid(['1TW', '2BB', '2FW', '3FB', '1YR']);

    expect(grid.speeds).toEqual([3, 2, 1]);
    expect(grid.bearings).toEqual(['T', 'B', 'F', 'Y']);
    expect(grid.rows[1]).toEqual([
      null,
      { bearing: 'B', difficulty: DIFFICULTY.B, icon: BEARING_ICON.B, speed: 2 },
      { bearing: 'F', difficulty: DIFFICULTY.W, icon: BEARING_ICON.F, speed: 2 },
      null,
    ]);
    expect(grid.rows[2]?.[3]?.difficulty).toBe(DIFFICULTY.R);
  });

  it('keeps speed 0 and puts bearings in dial order, whatever order the data has', () => {
    const grid = getDialGrid(['0OR', '2FW', '2TW']);

    expect(grid.speeds).toEqual([2, 0]);
    expect(grid.bearings).toEqual(['T', 'F', 'O']);
    expect(grid.rows[1]?.[2]?.icon).toBe('stop');
  });

  it('has a glyph and a difficulty for every code in the data', () => {
    const bearings = 'TBFNYKOERLPSAD'.split('');
    const grid = getDialGrid(bearings.map((bearing) => `1${bearing}W`));

    expect(grid.bearings).toHaveLength(14);
    expect(grid.rows[0]?.every((cell) => cell?.icon)).toBe(true);
    for (const difficulty of 'WBRP') {
      expect(getDialGrid([`1F${difficulty}`]).rows[0]?.[0]?.difficulty).toBeDefined();
    }
  });

  it('is empty for a ship with no dial', () => {
    expect(getDialGrid([])).toEqual({ bearings: [], rows: [], speeds: [] });
  });

  it('rejects a code it does not know', () => {
    expect(() => getDialGrid(['1QW'])).toThrow('1QW');
    expect(() => getDialGrid(['1FX'])).toThrow('1FX');
    expect(() => getDialGrid(['F'])).toThrow('F');
  });
});
