import { Injectable } from '@nestjs/common';
import type { PlayerResult } from '@tablesync/contracts';
import { PrismaService } from '../../database/prisma.service';
import type { Match } from './match';

@Injectable()
export class GamesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Where a table session sits, and whether that branch offers games. */
  async locate(sessionId: string) {
    const session = await this.prisma.db.tableSession.findUnique({
      where: { id: sessionId },
      select: { closedAt: true, diningTable: { select: { floorArea: { select: { branch: { select: { id: true, restaurantId: true, gamesEnabled: true } } } } } } },
    });
    if (!session) return null;
    const { id: branchId, restaurantId, gamesEnabled } = session.diningTable.floorArea.branch;
    return { open: session.closedAt === null, branchId, restaurantId, gamesEnabled };
  }

  player(guestId: string) {
    return this.prisma.db.guest.findUnique({ where: { id: guestId }, select: { id: true, displayName: true, seatNo: true } });
  }

  /** Written once when a match ends; writing it again changes nothing. */
  async saveResult(match: Match, results: PlayerResult[], endedAt: Date): Promise<void> {
    if (match.startedAt === null || match.reason === null) return;
    const startedAt = new Date(match.startedAt);
    const reason = match.reason;
    await this.prisma.transaction(async () => {
      await this.prisma.db.gameMatch.createMany({
        data: [{ id: match.id, sessionId: match.sessionId, gameKey: match.gameKey, startedAt, endedAt, endReason: reason }],
        skipDuplicates: true,
      });
      await this.prisma.db.gameMatchPlayer.createMany({
        data: results.map((r) => ({ matchId: match.id, guestId: r.playerId, score: r.score, placement: r.placement })),
        skipDuplicates: true,
      });
    });
  }
}
