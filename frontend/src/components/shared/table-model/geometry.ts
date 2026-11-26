import type { TableShape } from '@tablesync/contracts';

export interface Chair {
  seat: number;
  x: number;
  y: number;
  /** Degrees to turn the chair so its back faces away from the table. */
  rotation: number;
}

export interface TableLayout {
  width: number;
  height: number;
  /** Half the tabletop's width and height, measured from the centre. */
  topHalfWidth: number;
  topHalfHeight: number;
  cornerRadius: number;
  /** Half the side of a chair; chairs shrink when there are many so they never overlap. */
  chairSize: number;
  chairs: Chair[];
}

const MAX_CHAIR = 15;
const GAP = 3;

/** Places `seats` chairs evenly around a table, starting at the top and going clockwise. Works for any seat count. */
export function layoutTable(seats: number, shape: TableShape): TableLayout {
  const wide = shape === 'RECT';
  const width = wide ? 260 : 200;
  const height = 200;
  const radiusX = wide ? 108 : 78;
  const radiusY = 78;
  // Room per chair along the ring (the shorter radius is the tight case).
  const spacing = (2 * Math.PI * Math.min(radiusX, radiusY)) / Math.max(seats, 1);
  const chairSize = Math.min(MAX_CHAIR, Math.max(4, (spacing - GAP) / 2));

  const chairs = Array.from({ length: seats }, (_, i) => {
    const angle = (2 * Math.PI * i) / seats - Math.PI / 2;
    const x = width / 2 + radiusX * Math.cos(angle);
    const y = height / 2 + radiusY * Math.sin(angle);
    return { seat: i + 1, x: round(x), y: round(y), rotation: round((angle * 180) / Math.PI + 90) };
  });

  const topHalfWidth = shape === 'ROUND' ? 52 : wide ? 74 : 44;
  const topHalfHeight = shape === 'ROUND' ? 52 : 44;
  return { width, height, topHalfWidth, topHalfHeight, cornerRadius: shape === 'ROUND' ? 52 : 18, chairSize: round(chairSize), chairs };
}

const round = (value: number): number => Math.round(value * 100) / 100;
