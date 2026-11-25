import { Message } from '../../common/http/response-envelope';
import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/auth/auth.decorators';
import { HttpCache } from '../../common/http/http-cache';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { ReferenceService } from './reference.service';

@Controller('reference')
export class ReferenceController {
  constructor(private readonly reference: ReferenceService) {}

  @Get()
  @Message('Reference data loaded')
  @Public()
  @RateLimit('publicRead')
  @HttpCache({ visibility: 'public', maxAgeSec: 3600 })
  getAll() {
    return this.reference.getAll();
  }
}
