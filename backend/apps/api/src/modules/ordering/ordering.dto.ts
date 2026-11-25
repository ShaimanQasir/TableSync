import { branchOrdersQuery, guestOrdersQuery, rejectOrderBody, submitOrderBody, voidItemBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class SubmitOrderDto extends createDto(submitOrderBody) {}
export class RejectOrderDto extends createDto(rejectOrderBody) {}
export class VoidItemDto extends createDto(voidItemBody) {}
export class GuestOrdersQueryDto extends createDto(guestOrdersQuery) {}
export class BranchOrdersQueryDto extends createDto(branchOrdersQuery) {}
