import { z } from 'zod';
import { atLeastOneField, shortText, sortOrder, uuid } from './common';
import { TABLE_SHAPES } from './enums';

export const createAreaBody = z.strictObject({ name: shortText, sortOrder: sortOrder.default(0) });
export const updateAreaBody = z
  .strictObject({ name: shortText, sortOrder })
  .partial()
  .refine(atLeastOneField, { message: 'at least one field is required' });

/** How many chairs a new table gets unless the manager says otherwise. */
export const DEFAULT_TABLE_SEATS = 5;

const tableShape = {
  label: z.string().trim().min(1).max(20),
  seats: z.int().min(1).max(50),
  posX: z.int().min(0).max(5000),
  posY: z.int().min(0).max(5000),
  width: z.int().min(1).max(1000),
  height: z.int().min(1).max(1000),
  shape: z.enum(TABLE_SHAPES),
};

export const createTableBody = z.strictObject({
  label: tableShape.label,
  seats: tableShape.seats.default(DEFAULT_TABLE_SEATS),
  posX: tableShape.posX.default(0),
  posY: tableShape.posY.default(0),
  width: tableShape.width.default(60),
  height: tableShape.height.default(60),
  shape: tableShape.shape.default('SQUARE'),
});

export const updateTableBody = z
  .strictObject({ ...tableShape, floorAreaId: uuid })
  .partial()
  .refine(atLeastOneField, { message: 'at least one field is required' });
