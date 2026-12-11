import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { KingConnectModule } from '../king-connect/king-connect.module';
import { MediaStoreModule } from '../media-store/media-store.module';
import { WalletModule } from '../wallet/wallet.module';
import { WeatherModule } from '../weather/weather.module';
import { AutomationCronService } from './automation-cron.service';

@Module({
  imports: [NotificationsModule, KingConnectModule, MediaStoreModule, WalletModule, WeatherModule],
  providers: [AutomationCronService],
  exports: [AutomationCronService],
})
export class AutomationCronModule {}
