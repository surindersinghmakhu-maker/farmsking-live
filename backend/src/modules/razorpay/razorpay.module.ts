import { Module, forwardRef } from '@nestjs/common';
import { ReferralsModule } from '../referrals/referrals.module';
import { RazorpayService } from './razorpay.service';
import { RazorpayController } from './razorpay.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { FarmerPlanPaymentsModule } from '../farmer-plan-payments/farmer-plan-payments.module';
import { OrdersModule } from '../orders/orders.module';
import { NurseryModule } from '../nursery/nursery.module';

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => AppSettingsModule),
    forwardRef(() => FarmerPlanPaymentsModule),
    forwardRef(() => OrdersModule),
    forwardRef(() => NurseryModule),
    ReferralsModule,
  ],
  controllers: [RazorpayController],
  providers: [RazorpayService],
  exports: [RazorpayService],
})
export class RazorpayModule {}

