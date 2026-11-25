import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class RealtimeRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Active branches and kitchen stations of the given restaurants, in two queries. */
  async branchesAndStations(restaurantIds: string[]) {
    const db = this.prisma.db;
    const [branches, stations] = await Promise.all([
      db.branch.findMany({ where: { restaurantId: { in: restaurantIds }, archivedAt: null }, select: { id: true, restaurantId: true } }),
      db.station.findMany({ where: { restaurantId: { in: restaurantIds }, archivedAt: null }, select: { id: true, restaurantId: true } }),
    ]);
    return { branches, stations };
  }
}
