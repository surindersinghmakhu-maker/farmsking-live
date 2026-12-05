import { Module, forwardRef } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { FarmerPlanPaymentsModule } from '../farmer-plan-payments/farmer-plan-payments.module';
import { OrdersModule } from '../orders/orders.module';
import { ReferralsModule } from '../referrals/referrals.module';
import { PhonePeService } from './phonepe.service';
import { PhonePeWebhookController } from './phonepe-webhook.controller';

@Module({
  imports: [
    NotificationsModule,
    ReferralsModule,
    forwardRef(() => AppSettingsModule),
    forwardRef(() => FarmerPlanPaymentsModule),
    forwardRef(() => OrdersModule),
  ],
  controllers: [PhonePeWebhookController],
  providers: [PhonePeService],
  exports: [PhonePeService],
})
export class PhonePeModule {}
