import { Message } from '../../common/http/response-envelope';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { bestSellersQuery, reportRangeQuery } from '@tablesync/contracts';
import { Scoped, Staff } from '../../common/auth/auth.decorators';
import { MANAGEMENT } from '../../common/auth/roles';
import { createDto } from '../../common/http/create-dto';
import { RestaurantParams } from '../../common/http/params.dto';
import { ReportingRepository } from './reporting.repository';

class RangeDto extends createDto(reportRangeQuery) {}
class BestSellersDto extends createDto(bestSellersQuery) {}

const toIsoDay = (d: Date): string => d.toISOString().slice(0, 10);

/** Three management reports. Money is returned as integer minor units; days are the branch's local calendar days. */
@Controller('restaurants/:restaurantId/reports')
@Staff(...MANAGEMENT)
export class ReportingController {
  constructor(private readonly repo: ReportingRepository) {}

  @Get('sales')
  @Message('Sales report loaded')
  @Scoped('restaurant', 'restaurantId')
  async sales(@Param() p: RestaurantParams, @Query() q: RangeDto) {
    const rows = await this.repo.sales(p.restaurantId, q.from, q.to);
    return rows.map((r) => ({ day: toIsoDay(r.day), branchId: r.branch_id, branchName: r.branch_name, orders: r.orders, itemsSold: r.items_sold, grossMinor: Number(r.gross_minor) }));
  }

  @Get('best-sellers')
  @Message('Best sellers loaded')
  @Scoped('restaurant', 'restaurantId')
  async bestSellers(@Param() p: RestaurantParams, @Query() q: BestSellersDto) {
    const rows = await this.repo.bestSellers(p.restaurantId, q.from, q.to, q.limit);
    return rows.map((r) => ({ dishId: r.dish_id, dishName: r.dish_name, quantity: r.quantity, revenueMinor: Number(r.revenue_minor) }));
  }

  @Get('prep-times')
  @Message('Preparation times loaded')
  @Scoped('restaurant', 'restaurantId')
  async prepTimes(@Param() p: RestaurantParams, @Query() q: RangeDto) {
    const rows = await this.repo.prepTimes(p.restaurantId, q.from, q.to);
    return rows.map((r) => ({ dishId: r.dish_id, dishName: r.dish_name, station: r.station, cooked: r.cooked, averageSeconds: r.avg_seconds, targetSeconds: r.target_seconds }));
  }
}
