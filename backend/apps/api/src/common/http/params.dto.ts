import { idParams } from '@tablesync/contracts';
import { createDto } from './create-dto';

/** Strict UUID route-parameter DTOs shared by every module. Use whole-object @Param() so ids are always validated. */
export class RestaurantParams extends createDto(idParams('restaurantId')) {}
export class BranchParams extends createDto(idParams('branchId')) {}
export class AreaParams extends createDto(idParams('areaId')) {}
export class TableParams extends createDto(idParams('tableId')) {}
export class SessionParams extends createDto(idParams('sessionId')) {}
export class GuestParams extends createDto(idParams('guestId')) {}
export class OrderParams extends createDto(idParams('orderId')) {}
export class OrderItemParams extends createDto(idParams('itemId')) {}
export class CallParams extends createDto(idParams('callId')) {}
export class BillParams extends createDto(idParams('billId')) {}
export class PaymentParams extends createDto(idParams('paymentId')) {}
export class DishParams extends createDto(idParams('dishId')) {}
export class PhotoParams extends createDto(idParams('photoId')) {}
export class CategoryParams extends createDto(idParams('categoryId')) {}
export class StationParams extends createDto(idParams('stationId')) {}
export class IngredientParams extends createDto(idParams('ingredientId')) {}
export class BranchDishParams extends createDto(idParams('branchId', 'dishId')) {}
export class MemberParams extends createDto(idParams('restaurantId', 'userId')) {}
