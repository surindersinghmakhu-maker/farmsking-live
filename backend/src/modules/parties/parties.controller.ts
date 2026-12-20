import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PartyRole, Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { PartiesService } from './parties.service';
import { CreatePartyDto } from './dto/create-party.dto';
import { RecordSaleLedgerDto } from './dto/record-sale-ledger.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { CreateUnifiedPartyDto } from './dto/create-unified-party.dto';
import { RecordArhtiyaAdvanceDto } from './dto/record-arhtiya-advance.dto';
import { RecordArhtiyaCropSaleDto } from './dto/record-arhtiya-crop-sale.dto';

@ApiTags('Parties & Khata')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.FARMER, Role.ADMIN, Role.SUPER_ADMIN, Role.TRADER, Role.SUPERVISOR)
@Controller('parties')
export class PartiesController {
  constructor(private readonly partiesService: PartiesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePartyDto) {
    return this.partiesService.create(
      user,
      dto.name,
      dto.address,
      dto.mobile,
      dto.openingBalance,
      dto.openingBalanceType,
    );
  }

  @Delete('entries/clear-all')
  clearAllEntries(@CurrentUser() user: AuthUser) {
    return this.partiesService.clearAllEntries(user);
  }

  @Delete(':id/entries')
  clearPartyEntries(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.partiesService.clearPartyEntries(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: { name?: string; address?: string; mobile?: string }) {
    return this.partiesService.update(user, id, dto);
  }

  @Get()
  listMine(@CurrentUser() user: AuthUser) {
    return this.partiesService.listMine(user);
  }

  @Get('linked-accounts')
  @Roles(
    Role.FARMER,
    Role.TRADER,
    Role.GARDENER,
    Role.CUSTOMER,
    Role.SELLER,
    Role.ADVISOR,
    Role.AGENT,
    Role.SUPERVISOR,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  getLinkedOppositeAccounts(@CurrentUser() user: AuthUser) {
    return this.partiesService.getLinkedOppositeAccounts(user);
  }

  @Get('linked-accounts/:sourceType/:id/statement')
  @Roles(
    Role.FARMER,
    Role.TRADER,
    Role.GARDENER,
    Role.CUSTOMER,
    Role.SELLER,
    Role.ADVISOR,
    Role.AGENT,
    Role.SUPERVISOR,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  getLinkedOppositeStatement(
    @CurrentUser() user: AuthUser,
    @Param('sourceType') sourceType: string,
    @Param('id') id: string,
  ) {
    return this.partiesService.getLinkedOppositeStatement(user, sourceType, id);
  }

  @Get(':id/statement')
  getStatement(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.partiesService.getStatement(user, id);
  }

  @Post(':id/ledger/sale')
  recordSaleLedger(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RecordSaleLedgerDto) {
    return this.partiesService.recordSaleLedger(user, id, dto);
  }

  @Post(':id/ledger/payment-received')
  recordPaymentReceived(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RecordPaymentDto) {
    return this.partiesService.recordPaymentReceived(user, id, dto);
  }

  @Post(':id/ledger/payment-made')
  recordPaymentMade(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RecordPaymentDto) {
    return this.partiesService.recordPaymentMade(user, id, dto);
  }

  @Patch(':id/ledger/:entryId')
  updateLedgerEntry(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body() dto: { amount?: number; reason?: string; date?: string },
  ) {
    return this.partiesService.updateLedgerEntry(user, id, entryId, dto);
  }

  // ─── Unified Party System & King ID Endpoints ──────────────────────────────

  @Post('unified')
  createUnifiedParty(@CurrentUser() user: AuthUser, @Body() dto: CreateUnifiedPartyDto) {
    return this.partiesService.createUnifiedParty(user, dto);
  }

  @Get('unified')
  listUnifiedParties(@CurrentUser() user: AuthUser, @Query('role') role?: PartyRole) {
    return this.partiesService.listUnifiedParties(user, role);
  }

  // ─── Arhtiya Management Module Endpoints ─────────────────────────────────

  @Post('arhtiya/advance')
  recordArhtiyaAdvance(@CurrentUser() user: AuthUser, @Body() dto: RecordArhtiyaAdvanceDto) {
    return this.partiesService.recordArhtiyaAdvance(user, dto);
  }

  @Post('arhtiya/crop-sale')
  recordArhtiyaCropSale(@CurrentUser() user: AuthUser, @Body() dto: RecordArhtiyaCropSaleDto) {
    return this.partiesService.recordArhtiyaCropSale(user, dto);
  }

  @Get('arhtiya/:id/hisab')
  getArhtiyaLedgerHisab(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.partiesService.getArhtiyaLedgerHisab(user, id);
  }

  // ─── Trader Multi-Farmer Master Dashboard Endpoint ───────────────────────

  /**
   * Multi-Farmer Master Ledger for Authenticated Traders & Shopkeepers.
   * Aggregates billing records, purchases, and outstanding credit balances across
   * all farmers who have billed this trader's mobile number.
   *
   * @param user - Current authenticated user (must possess TRADER, ADMIN, or SUPER_ADMIN role)
   * @returns Portfolio breakdown of all linked farmers, procurement volumes, payments, and balances
   */
  @ApiOperation({
    summary: 'Get multi-farmer master ledger for authenticated trader',
    description:
      'Aggregates crop purchases, payments, and credit balances across all farmers where this trader mobile number has transactions.',
  })
  @ApiResponse({
    status: 200,
    description: 'Multi-farmer procurement portfolio retrieved successfully.',
  })
  @Get('trader/master-ledger')
  @Roles(Role.TRADER, Role.ADMIN, Role.SUPER_ADMIN)
  getTraderMasterLedger(@CurrentUser() user: AuthUser) {
    return this.partiesService.getTraderMasterLedger(user);
  }
}


