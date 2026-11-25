import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

/** Shared join: an order line with its table, branch and restaurant; only approved, not cancelled, not voided lines. */
const LINES = `
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  JOIN guests g ON g.id = o.guest_id
  JOIN table_sessions s ON s.id = g.session_id
  JOIN dining_tables t ON t.id = s.dining_table_id
  JOIN floor_areas fa ON fa.id = t.floor_area_id
  JOIN branches b ON b.id = fa.branch_id
  JOIN restaurants r ON r.id = b.restaurant_id
  JOIN dishes d ON d.id = oi.dish_id
  JOIN dish_translations dt ON dt.dish_id = d.id AND dt.locale_code = r.default_locale_code`;
const LIVE = `o.decision = 'APPROVED' AND o.cancelled_at IS NULL AND oi.voided_at IS NULL`;
/** A report day is the branch's local calendar day, so a late-night order lands on the right date. */
const LOCAL_DAY = `(o.submitted_at AT TIME ZONE b.timezone)::date`;

@Injectable()
export class ReportingRepository {
  constructor(private readonly prisma: PrismaService) {}

  sales(restaurantId: string, from: string, to: string) {
    return this.prisma.db.$queryRawUnsafe<{ day: Date; branch_id: string; branch_name: string; orders: number; items_sold: number; gross_minor: bigint }[]>(
      `SELECT ${LOCAL_DAY} AS day, b.id AS branch_id, b.name AS branch_name,
              COUNT(DISTINCT o.id)::int AS orders, SUM(oi.quantity)::int AS items_sold, SUM(oi.quantity * oi.unit_price_minor)::bigint AS gross_minor
       ${LINES}
       WHERE b.restaurant_id = $1::uuid AND ${LIVE} AND ${LOCAL_DAY} BETWEEN $2::date AND $3::date
       GROUP BY 1, 2, 3 ORDER BY 1, 3`,
      restaurantId, from, to,
    );
  }

  bestSellers(restaurantId: string, from: string, to: string, limit: number) {
    return this.prisma.db.$queryRawUnsafe<{ dish_id: string; dish_name: string; quantity: number; revenue_minor: bigint }[]>(
      `SELECT d.id AS dish_id, dt.name AS dish_name, SUM(oi.quantity)::int AS quantity, SUM(oi.quantity * oi.unit_price_minor)::bigint AS revenue_minor
       ${LINES}
       WHERE b.restaurant_id = $1::uuid AND ${LIVE} AND ${LOCAL_DAY} BETWEEN $2::date AND $3::date
       GROUP BY d.id, dt.name ORDER BY quantity DESC, revenue_minor DESC, dt.name LIMIT $4::int`,
      restaurantId, from, to, limit,
    );
  }

  /** Average time from "start cooking" to "ready" per dish, next to its target, for finished items only. */
  prepTimes(restaurantId: string, from: string, to: string) {
    return this.prisma.db.$queryRawUnsafe<{ dish_id: string; dish_name: string; station: string; cooked: number; avg_seconds: number; target_seconds: number }[]>(
      `SELECT d.id AS dish_id, dt.name AS dish_name, st.name AS station, COUNT(*)::int AS cooked,
              ROUND(AVG(EXTRACT(EPOCH FROM (oi.ready_at - oi.started_at))))::int AS avg_seconds, (d.prep_minutes * 60)::int AS target_seconds
       ${LINES}
       JOIN stations st ON st.id = d.station_id
       WHERE b.restaurant_id = $1::uuid AND ${LIVE} AND oi.started_at IS NOT NULL AND oi.ready_at IS NOT NULL
         AND ${LOCAL_DAY} BETWEEN $2::date AND $3::date
       GROUP BY d.id, dt.name, st.name, d.prep_minutes ORDER BY avg_seconds DESC`,
      restaurantId, from, to,
    );
  }
}
