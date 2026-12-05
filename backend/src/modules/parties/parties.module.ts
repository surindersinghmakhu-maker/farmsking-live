import { Module } from '@nestjs/common';
import { PartiesController } from './parties.controller';
import { PublicPartiesController } from './public-parties.controller';
import { PartiesService } from './parties.service';
import { ChatModule } from '../chat/chat.module';
import { MarketRatesModule } from '../market-rates/market-rates.module';

@Module({
  imports: [ChatModule, MarketRatesModule],
  controllers: [PartiesController, PublicPartiesController],
  providers: [PartiesService],
  exports: [PartiesService],
})
export class PartiesModule {}

