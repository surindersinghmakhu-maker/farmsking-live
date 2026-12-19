import { Module, forwardRef } from '@nestjs/common';
import { ReferralsModule } from '../referrals/referrals.module';
import { RazorpayService } from './razorpay.service';
import { RazorpayController } from './razorpay.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { FarmerPlanPaymentsModule } from '../farmer-plan-payments/farmer-plan-payments.module';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => AppSettingsModule),
    forwardRef(() => FarmerPlanPaymentsModule),
    forwardRef(() => OrdersModule),
    ReferralsModule,
  ],
  controllers: [RazorpayController],
  providers: [RazorpayService],
  exports: [RazorpayService],
})
export class RazorpayModule {}

