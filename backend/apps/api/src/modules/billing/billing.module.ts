import { Module } from '@nestjs/common';
import { FloorModule } from '../floor/floor.module';
import { BillingController } from './billing.controller';
import { BillingRepository } from './billing.repository';
import { BillingService } from './billing.service';
import { PaymentProviders } from './payment-providers';
import { ReceiptsService } from './receipts.service';

@Module({
  imports: [FloorModule],
  controllers: [BillingController],
  providers: [BillingRepository, BillingService, PaymentProviders, ReceiptsService],
})
export class BillingModule {}
