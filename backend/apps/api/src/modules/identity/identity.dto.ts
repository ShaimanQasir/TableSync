import { clientHeaders, loginBody, refreshBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class LoginDto extends createDto(loginBody) {}
export class RefreshDto extends createDto(refreshBody) {}
export class ClientHeadersDto extends createDto(clientHeaders) {}
