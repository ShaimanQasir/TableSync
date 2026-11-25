import { reviewBody } from '@tablesync/contracts';
import { createDto } from '../../common/http/create-dto';

export class ReviewDto extends createDto(reviewBody) {}
