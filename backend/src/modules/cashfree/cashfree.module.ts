import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { FarmerPlanPaymentsModule } from '../farmer-plan-payments/farmer-plan-payments.module';
import { OrdersModule } from '../orders/orders.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { CashfreeService } from './cashfree.service';
import { CashfreeController } from './cashfree.controller';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    ReferralsModule,
    forwardRef(() => AppSettingsModule),
    forwardRef(() => FarmerPlanPaymentsModule),
    forwardRef(() => OrdersModule),
  ],
  controllers: [CashfreeController],
  providers: [CashfreeService],
  exports: [CashfreeService],
})
export class CashfreeModule {}
