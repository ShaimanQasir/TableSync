import { Message } from '../../common/http/response-envelope';
import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { CurrentScope, CurrentUser, Scoped, Staff } from '../../common/auth/auth.decorators';
import type { Scope, StaffPrincipal } from '../../common/auth/principal';
import { ALL_STAFF, MANAGEMENT, OWNER_ONLY } from '../../common/auth/roles';
import { BranchParams, MemberParams, RestaurantParams } from '../../common/http/params.dto';
import { AddMemberDto, CreateBranchDto, SetLocalesDto, UpdateBranchDto, UpdateMemberDto, UpdateRestaurantDto } from './tenancy.dto';
import { TenancyService } from './tenancy.service';

@Controller()
export class TenancyController {
  constructor(private readonly tenancy: TenancyService) {}

  @Get('restaurants/:restaurantId')
  @Message('Restaurant loaded')
  @Staff(...ALL_STAFF)
  @Scoped('restaurant', 'restaurantId')
  getRestaurant(@Param() p: RestaurantParams) {
    return this.tenancy.getRestaurant(p.restaurantId);
  }

  @Patch('restaurants/:restaurantId')
  @Message('Restaurant renamed')
  @Staff(...OWNER_ONLY)
  @Scoped('restaurant', 'restaurantId')
  rename(@Param() p: RestaurantParams, @Body() body: UpdateRestaurantDto, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.rename(p.restaurantId, body.name, user.userId);
  }

  @Put('restaurants/:restaurantId/locales')
  @Message('Languages updated')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  setLocales(@Param() p: RestaurantParams, @Body() body: SetLocalesDto, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.setLocales(p.restaurantId, body, user.userId);
  }

  @Get('restaurants/:restaurantId/branches')
  @Message('Branches loaded')
  @Staff(...ALL_STAFF)
  @Scoped('restaurant', 'restaurantId')
  listBranches(@Param() p: RestaurantParams) {
    return this.tenancy.listBranches(p.restaurantId);
  }

  @Post('restaurants/:restaurantId/branches')
  @Message('Branch created')
  @Staff(...OWNER_ONLY)
  @Scoped('restaurant', 'restaurantId')
  createBranch(@Param() p: RestaurantParams, @Body() body: CreateBranchDto, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.createBranch(p.restaurantId, body, user.userId);
  }

  @Get('branches/:branchId')
  @Message('Branch loaded')
  @Staff(...ALL_STAFF)
  @Scoped('branch', 'branchId')
  getBranch(@Param() p: BranchParams) {
    return this.tenancy.getBranch(p.branchId);
  }

  @Patch('branches/:branchId')
  @Message('Branch updated')
  @Staff(...MANAGEMENT)
  @Scoped('branch', 'branchId')
  updateBranch(@Param() p: BranchParams, @Body() body: UpdateBranchDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.updateBranch(p.branchId, scope.restaurantId, body, user.userId);
  }

  @Get('restaurants/:restaurantId/members')
  @Message('Staff loaded')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  listMembers(@Param() p: RestaurantParams) {
    return this.tenancy.listMembers(p.restaurantId);
  }

  @Post('restaurants/:restaurantId/members')
  @Message('Staff member added')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  addMember(@Param() p: RestaurantParams, @Body() body: AddMemberDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.addMember(p.restaurantId, body, { userId: user.userId, role: scope.role });
  }

  @Patch('restaurants/:restaurantId/members/:userId')
  @Message('Staff role updated')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  changeRole(@Param() p: MemberParams, @Body() body: UpdateMemberDto, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.changeRole(p.restaurantId, p.userId, body.role, { userId: user.userId, role: scope.role });
  }

  @Delete('restaurants/:restaurantId/members/:userId')
  @Message('Staff member removed')
  @Staff(...MANAGEMENT)
  @Scoped('restaurant', 'restaurantId')
  removeMember(@Param() p: MemberParams, @CurrentScope() scope: Scope, @CurrentUser() user: StaffPrincipal) {
    return this.tenancy.removeMember(p.restaurantId, p.userId, { userId: user.userId, role: scope.role });
  }
}
