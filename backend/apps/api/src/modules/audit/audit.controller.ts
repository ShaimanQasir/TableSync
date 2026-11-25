import { Message } from '../../common/http/response-envelope';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { auditQuery } from '@tablesync/contracts';
import { Scoped, Staff } from '../../common/auth/auth.decorators';
import { MANAGEMENT } from '../../common/auth/roles';
import { createDto } from '../../common/http/create-dto';
import { RestaurantParams } from '../../common/http/params.dto';
import { AuditService } from './audit.service';

class AuditQueryDto extends createDto(auditQuery) {}

@Controller('restaurants/:restaurantId/audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Message('Audit log loaded')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  list(@Param() params: RestaurantParams, @Query() query: AuditQueryDto) {
    return this.audit.list(params.restaurantId, query);
  }
}
