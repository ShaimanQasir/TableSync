import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class ReferenceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadAll() {
    const db = this.prisma.db;
    const [allergens, diets, units, locales, currencies] = await Promise.all([
      db.allergen.findMany({ orderBy: { sortOrder: 'asc' }, select: { code: true } }),
      db.diet.findMany({ orderBy: { sortOrder: 'asc' }, select: { code: true } }),
      db.unit.findMany({ orderBy: { code: 'asc' }, select: { code: true, kind: true } }),
      db.locale.findMany({ orderBy: { code: 'asc' }, select: { code: true, nativeName: true, isRtl: true } }),
      db.currency.findMany({ orderBy: { code: 'asc' }, select: { code: true, minorUnit: true, symbol: true } }),
    ]);
    return { allergens, diets, units, locales, currencies };
  }
}
