import { joinSessionBody, moveSessionBody, preferencesBody, qrParams, walkInGuestBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class JoinSessionDto extends createDto(joinSessionBody) {}
export class PreferencesDto extends createDto(preferencesBody) {}
export class MoveSessionDto extends createDto(moveSessionBody) {}
export class WalkInGuestDto extends createDto(walkInGuestBody) {}
export class QrParams extends createDto(qrParams) {}
