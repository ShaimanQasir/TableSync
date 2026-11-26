import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CurrentScope, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { Scope } from '../../common/auth/principal';
import { ALL_STAFF, FLOOR, MANAGEMENT } from '../../common/auth/roles';
import { AreaParams, BranchParams, TableParams } from '../../common/http/params.dto';
import { CreateAreaDto, CreateTableDto, UpdateAreaDto, UpdateTableDto } from './floor.dto';
import { FloorService } from './floor.service';

@Controller()
export class FloorController {
  constructor(private readonly floor: FloorService) {}

  @Get('branches/:branchId/floor')
  @Message('Floor map loaded')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  getFloor(@Param() p: BranchParams) {
    return this.floor.getFloor(p.branchId);
  }

  @Get('branches/:branchId/qr-cards')
  @Message('QR cards loaded')
  @Staff(...MANAGEMENT)
  @Scoped('branch', 'branchId')
  qrCards(@Param() p: BranchParams) {
    return this.floor.qrCards(p.branchId);
  }

  @Post('branches/:branchId/areas')
  @Message('Area created')
  @Staff(...MANAGEMENT)
  @Scoped('branch', 'branchId')
  createArea(@Param() p: BranchParams, @Body() body: CreateAreaDto) {
    return this.floor.createArea(p.branchId, body);
  }

  @Patch('areas/:areaId')
  @Message('Area updated')
  @Staff(...MANAGEMENT)
  @Scoped('area', 'areaId')
  updateArea(@Param() p: AreaParams, @Body() body: UpdateAreaDto) {
    return this.floor.updateArea(p.areaId, body);
  }

  @Delete('areas/:areaId')
  @Message('Area deleted')
  @Staff(...MANAGEMENT)
  @Scoped('area', 'areaId')
  deleteArea(@Param() p: AreaParams) {
    return this.floor.deleteArea(p.areaId);
  }

  @Post('areas/:areaId/tables')
  @Message('Table created')
  @Staff(...MANAGEMENT)
  @Scoped('area', 'areaId')
  createTable(@Param() p: AreaParams, @Body() body: CreateTableDto) {
    return this.floor.createTable(p.areaId, body);
  }

  @Patch('tables/:tableId')
  @Message('Table updated')
  @Staff(...MANAGEMENT)
  @Scoped('table', 'tableId')
  updateTable(@Param() p: TableParams, @Body() body: UpdateTableDto, @CurrentScope() scope: Scope) {
    return this.floor.updateTable(p.tableId, scope.branchId as string, body);
  }

  @Delete('tables/:tableId')
  @Message('Table removed')
  @Staff(...MANAGEMENT)
  @Scoped('table', 'tableId')
  archiveTable(@Param() p: TableParams, @CurrentScope() scope: Scope) {
    return this.floor.archiveTable(p.tableId, scope.branchId as string);
  }

  @Get('tables/:tableId/qr')
  @Message('QR code loaded')
  @Staff(...FLOOR)
  @Scoped('table', 'tableId')
  getQr(@Param() p: TableParams) {
    return this.floor.getQr(p.tableId);
  }

  @Post('tables/:tableId/qr/rotate')
  @Message('QR code replaced')
  @Staff(...MANAGEMENT)
  @Scoped('table', 'tableId')
  rotateQr(@Param() p: TableParams) {
    return this.floor.rotateQr(p.tableId);
  }
}
