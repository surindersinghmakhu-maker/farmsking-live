import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { SatelliteService } from './satellite.service';

@UseGuards(JwtAuthGuard)
@Controller('satellite')
export class SatelliteController {
  constructor(private readonly satelliteService: SatelliteService) {}

  @Get('plot/:plotId/health')
  getPlotSatelliteHealth(@CurrentUser() user: AuthUser, @Param('plotId') plotId: string) {
    return this.satelliteService.getPlotSatelliteHealth(user, plotId);
  }
}
