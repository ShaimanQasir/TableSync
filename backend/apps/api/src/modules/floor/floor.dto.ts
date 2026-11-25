import { createAreaBody, createTableBody, updateAreaBody, updateTableBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class CreateAreaDto extends createDto(createAreaBody) {}
export class UpdateAreaDto extends createDto(updateAreaBody) {}
export class CreateTableDto extends createDto(createTableBody) {}
export class UpdateTableDto extends createDto(updateTableBody) {}
