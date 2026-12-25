import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { NurseryService } from './nursery.service';

@Controller('nursery')
@UseGuards(JwtAuthGuard, RolesGuard)
export class NurseryController {
  constructor(private readonly nurseryService: NurseryService) {}

  @Get('dashboard')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.nurseryService.getDashboard(user);
  }

  @Get('lookup-king-id')
  lookupKingId(@Query('q') q: string) {
    return this.nurseryService.lookupKingIdUser(q);
  }

  @Get('marketplace')
  getMarketplace(@Query('q') q?: string) {
    return this.nurseryService.getNurseryMarketplace(q);
  }

  @Post('plots')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createPlot(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createPlot(user, body);
  }

  @Post('beds')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createBed(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createBed(user, body);
  }

  @Post('batches')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  startBatch(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.startBatch(user, body);
  }

  @Patch('batches/:id/germination')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  updateGermination(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.updateBatchGermination(user, id, body);
  }

  @Patch('batches/:id/grafting')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  logGrafting(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.logBatchGrafting(user, id, body);
  }

  @Post('batches/:id/complete')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  completeBatch(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.completeBatch(user, id, body);
  }

  @Patch('batches/:id/estimated-qty')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  updateBatchEstimatedQty(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body('estimatedReadyQty') estimatedReadyQty: number) {
    return this.nurseryService.updateBatchEstimatedQty(user, id, estimatedReadyQty);
  }

  @Post('input-categories')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createInputCategory(@CurrentUser() user: AuthUser, @Body('name') name: string) {
    return this.nurseryService.createInputCategory(user, name);
  }

  @Post('purchases')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  recordPurchaseEntry(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.recordPurchaseEntry(user, body);
  }

  @Post('sales')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  recordMultiItemSale(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.recordMultiItemSale(user, body);
  }

  @Post('doses')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createDose(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createDoseSchedule(user, body);
  }

  @Patch('doses/:id/status')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  updateDoseStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body('status') status: string,
    @Body('cost') cost?: number,
  ) {
    return this.nurseryService.updateDoseStatus(user, id, status, cost);
  }

  @Post('labour-tasks')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createLabourTask(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createLabourTask(user, body);
  }

  @Post('labour-tasks/:id/complete')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  completeLabourTask(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.nurseryService.completeLabourTask(user, id);
  }

  @Post('stock/:id/loss')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  logStockLoss(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.logStockLoss(user, id, body);
  }

  @Patch('stock/:id/adjust')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  adjustReadyStockQty(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { newAvailableQty: number; reason?: string; notes?: string },
  ) {
    return this.nurseryService.adjustReadyStockQty(user, id, body);
  }

  @Post('seed-lots')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createSeedLot(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createSeedLot(user, body);
  }

  @Post('transactions')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  recordTransaction(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.recordTransaction(user, body);
  }

  @Post('bookings')
  createBooking(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.createBookingOrder(user, body);
  }

  @Post('bookings/:id/complete')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  completeBooking(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.completeBookingOrder(user, id, body);
  }

  @Patch('bookings/:id/extend')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  extendBookingValidDate(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body('orderValidDate') orderValidDate: string) {
    return this.nurseryService.extendBookingValidDate(user, id, orderValidDate);
  }

  @Post('bookings/:id/cancel')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  cancelBookingOrder(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: any) {
    return this.nurseryService.cancelBookingOrder(user, id, body);
  }

  @Get('my-commissions')
  getMyCommissions(@CurrentUser() user: AuthUser) {
    return this.nurseryService.getMyCommissions(user);
  }

  @Post('transfer-to-farm')
  @Roles(Role.NURSERY_OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  transferToOwnFarm(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.nurseryService.transferToOwnFarm(user, body);
  }
}
