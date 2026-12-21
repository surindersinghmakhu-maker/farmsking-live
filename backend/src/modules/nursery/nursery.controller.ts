import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { NurseryService } from './nursery.service';

@Controller('nursery')
@UseGuards(JwtAuthGuard)
export class NurseryController {
  constructor(private readonly nurseryService: NurseryService) {}

  @Get('dashboard')
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.nurseryService.getDashboard(user);
  }

  @Get('lookup-king-id')
  lookupKingId(@Query('q') q: string) {
    return this.nurseryService.lookupKingIdUser(q);
  }

  @Post('plots')
  createPlot(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createPlot(user, body);
  }

  @Post('beds')
  createBed(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createBed(user, body);
  }

  @Post('batches')
  startBatch(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.startBatch(user, body);
  }

  @Patch('batches/:id/germination')
  updateGermination(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.updateBatchGermination(user, id, body);
  }

  @Patch('batches/:id/grafting')
  logGrafting(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.logBatchGrafting(user, id, body);
  }

  @Post('batches/:id/complete')
  completeBatch(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.completeBatch(user, id, body);
  }

  @Post('doses')
  createDose(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createDoseSchedule(user, body);
  }

  @Patch('doses/:id/status')
  updateDoseStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body('status') status: string) {
    return this.nurseryService.updateDoseStatus(user, id, status);
  }

  @Post('labour-tasks')
  createLabourTask(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createLabourTask(user, body);
  }

  @Post('labour-tasks/:id/complete')
  completeLabourTask(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.nurseryService.completeLabourTask(user, id);
  }

  @Post('stock/:id/loss')
  logStockLoss(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.logStockLoss(user, id, body);
  }

  @Post('seed-lots')
  createSeedLot(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createSeedLot(user, body);
  }

  @Post('transactions')
  recordTransaction(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.recordTransaction(user, body);
  }

  @Post('bookings')
  createBooking(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createBookingOrder(user, body);
  }

  @Post('bookings/:id/complete')
  completeBooking(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.completeBookingOrder(user, id, body);
  }
}
