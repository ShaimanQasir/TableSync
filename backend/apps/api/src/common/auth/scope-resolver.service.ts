import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { ScopeKind } from './auth.decorators';

const BRANCH_OF_TABLE = 'JOIN floor_areas fa ON fa.id = t.floor_area_id JOIN branches b ON b.id = fa.branch_id';
const TABLE_OF_SESSION = `JOIN dining_tables t ON t.id = s.dining_table_id ${BRANCH_OF_TABLE}`;
const SESSION_OF_GUEST = `JOIN table_sessions s ON s.id = g.session_id ${TABLE_OF_SESSION}`;
const SELECT = 'SELECT b.restaurant_id, b.id AS branch_id';
const ROOT = (table: string) => `SELECT restaurant_id, NULL::uuid AS branch_id FROM ${table} WHERE id = $1::uuid`;

/** One SQL statement per resource kind: a single round trip from any id to its restaurant and branch. */
const SQL: Record<ScopeKind, string> = {
  restaurant: 'SELECT id AS restaurant_id, NULL::uuid AS branch_id FROM restaurants WHERE id = $1::uuid',
  branch: 'SELECT restaurant_id, id AS branch_id FROM branches WHERE id = $1::uuid',
  area: `${SELECT} FROM floor_areas fa JOIN branches b ON b.id = fa.branch_id WHERE fa.id = $1::uuid AND fa.archived_at IS NULL`,
  table: `${SELECT} FROM dining_tables t ${BRANCH_OF_TABLE} WHERE t.id = $1::uuid`,
  session: `${SELECT} FROM table_sessions s ${TABLE_OF_SESSION} WHERE s.id = $1::uuid`,
  guest: `${SELECT} FROM guests g ${SESSION_OF_GUEST} WHERE g.id = $1::uuid`,
  order: `${SELECT} FROM orders o JOIN guests g ON g.id = o.guest_id ${SESSION_OF_GUEST} WHERE o.id = $1::uuid`,
  orderItem: `${SELECT} FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN guests g ON g.id = o.guest_id ${SESSION_OF_GUEST} WHERE oi.id = $1::uuid`,
  call: `${SELECT} FROM staff_calls c JOIN guests g ON g.id = c.guest_id ${SESSION_OF_GUEST} WHERE c.id = $1::uuid`,
  bill: `${SELECT} FROM bills bl JOIN table_sessions s ON s.id = bl.session_id ${TABLE_OF_SESSION} WHERE bl.id = $1::uuid`,
  payment: `${SELECT} FROM payments p JOIN bills bl ON bl.id = p.bill_id JOIN table_sessions s ON s.id = bl.session_id ${TABLE_OF_SESSION} WHERE p.id = $1::uuid`,
  dish: 'SELECT c.restaurant_id, NULL::uuid AS branch_id FROM dishes d JOIN menu_categories c ON c.id = d.category_id WHERE d.id = $1::uuid',
  category: ROOT('menu_categories'),
  station: ROOT('stations'),
  ingredient: ROOT('ingredients'),
};

@Injectable()
export class ScopeResolver {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(kind: ScopeKind, id: string): Promise<{ restaurantId: string; branchId: string | null } | null> {
    const rows = await this.prisma.db.$queryRawUnsafe<{ restaurant_id: string; branch_id: string | null }[]>(SQL[kind], id);
    const row = rows[0];
    return row ? { restaurantId: row.restaurant_id, branchId: row.branch_id } : null;
  }
}
