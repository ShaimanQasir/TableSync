import { claimSharesBody, createPaymentBody, failPaymentBody, idempotencyHeaders, receiptBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class ClaimSharesDto extends createDto(claimSharesBody) {}
export class CreatePaymentDto extends createDto(createPaymentBody) {}
export class IdempotencyHeadersDto extends createDto(idempotencyHeaders) {}
export class FailPaymentDto extends createDto(failPaymentBody) {}
export class ReceiptDto extends createDto(receiptBody) {}
