import { Module } from '@nestjs/common';
import { PlotsModule } from '../plots/plots.module';
import { FarmerPlansModule } from '../farmer-plans/farmer-plans.module';
import { AdvisorAssignmentModule } from '../advisor-assignment/advisor-assignment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { WalletModule } from '../wallet/wallet.module';
import { CropsController } from './crops.controller';
import { CropsService } from './crops.service';

@Module({
  imports: [PlotsModule, FarmerPlansModule, AdvisorAssignmentModule, NotificationsModule, AppSettingsModule, WalletModule],
  controllers: [CropsController],
  providers: [CropsService],
  exports: [CropsService],
})
export class CropsModule {}
