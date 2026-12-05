import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { FarmerPlanPaymentsModule } from '../farmer-plan-payments/farmer-plan-payments.module';
import { OrdersModule } from '../orders/orders.module';
import { NurseryModule } from '../nursery/nursery.module';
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
    forwardRef(() => NurseryModule),
  ],
  controllers: [CashfreeController],
  providers: [CashfreeService],
  exports: [CashfreeService],
})
export class CashfreeModule {}
