import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { LabourController } from './labour.controller';
import { LabourService } from './labour.service';

@Module({
  imports: [NotificationsModule],
  controllers: [LabourController],
  providers: [LabourService],
  exports: [LabourService],
})
export class LabourModule {}
