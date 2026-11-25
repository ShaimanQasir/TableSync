import { addMemberBody, createBranchBody, setLocalesBody, updateBranchBody, updateMemberBody, updateRestaurantBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class UpdateRestaurantDto extends createDto(updateRestaurantBody) {}
export class SetLocalesDto extends createDto(setLocalesBody) {}
export class CreateBranchDto extends createDto(createBranchBody) {}
export class UpdateBranchDto extends createDto(updateBranchBody) {}
export class AddMemberDto extends createDto(addMemberBody) {}
export class UpdateMemberDto extends createDto(updateMemberBody) {}
