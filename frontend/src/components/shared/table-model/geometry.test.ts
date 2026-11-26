import { TABLE_SHAPES } from '@tablesync/contracts';
import { describe, expect, it } from 'vitest';
import { layoutTable } from './geometry';

describe('table layout', () => {
  it('draws one numbered chair per seat, starting at the top', () => {
    const { chairs, width } = layoutTable(5, 'ROUND');
    expect(chairs.map((c) => c.seat)).toEqual([1, 2, 3, 4, 5]);
    expect(chairs[0]).toMatchObject({ x: width / 2, rotation: 0 });
  });

  it.each(TABLE_SHAPES)('keeps every chair inside the picture, outside the tabletop and apart from its neighbours (%s)', (shape) => {
    for (let seats = 1; seats <= 50; seats++) {
      const { width, height, chairs, chairSize, topHalfWidth, topHalfHeight } = layoutTable(seats, shape);
      for (const [i, chair] of chairs.entries()) {
        expect(chair.x - chairSize).toBeGreaterThanOrEqual(0);
        expect(chair.x + chairSize).toBeLessThanOrEqual(width);
        expect(chair.y - chairSize).toBeGreaterThanOrEqual(0);
        expect(chair.y + chairSize).toBeLessThanOrEqual(height);
        // The chair's centre is never on the tabletop.
        const onTop = Math.abs(chair.x - width / 2) < topHalfWidth && Math.abs(chair.y - height / 2) < topHalfHeight;
        expect(onTop).toBe(false);
        const next = chairs[(i + 1) % chairs.length];
        if (seats > 1) expect(Math.hypot(chair.x - next.x, chair.y - next.y)).toBeGreaterThan(chairSize * 1.7);
      }
    }
  });
});
