import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { FarmerSubscriptionPlan, OperatorPermission, Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { OperatorPermissionGuard } from '../../common/guards/operator-permission.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RequireOperatorPermission } from '../../common/decorators/operator-permission.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { FarmerPlansService } from './farmer-plans.service';
import { CreateFarmerPlanCouponDto } from './dto/create-farmer-plan-coupon.dto';
import { GenerateAdvisorCouponDto } from './dto/generate-advisor-coupon.dto';
import { RedeemFarmerPlanCouponDto } from './dto/redeem-farmer-plan-coupon.dto';
import { GrantFarmerPlanDaysDto } from './dto/grant-farmer-plan-days.dto';
import { UpdateFarmerPlanPricingDto } from './dto/update-farmer-plan-pricing.dto';
import { ChooseAdvisorDto } from './dto/choose-advisor.dto';
import { ApplyCouponToFarmerDto } from './dto/apply-coupon-to-farmer.dto';
import { CancelFarmerPlanDto } from './dto/cancel-farmer-plan.dto';
import { UpdateFarmerPlanConfigsDto } from './dto/update-farmer-plan-configs.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('farmer-plans')
export class FarmerPlansController {
  constructor(private readonly farmerPlansService: FarmerPlansService) {}

  /** Public: get live farmer plan configurations, feature checkboxes & special offers */
  @Public()
  @Get('configs')
  getPlanConfigs() {
    return this.farmerPlansService.getPlanConfigs();
  }

  /** Admin/Super Admin: update farmer plan configurations, feature checkboxes, offers and store COD toggle */
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Patch('configs')
  updatePlanConfigs(@CurrentUser() user: AuthUser, @Body() dto: UpdateFarmerPlanConfigsDto) {
    return this.farmerPlansService.updatePlanConfigs(user, dto);
  }

  /** Farmer: cancel accidental plan purchase within 24 hours of activation (100% refund credited as Wallet Points) */
  @Roles(Role.CUSTOMER, Role.FARMER, Role.GARDENER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('cancel-request')
  cancelPlanRequest(@CurrentUser() user: AuthUser, @Body() dto: CancelFarmerPlanDto) {
    return this.farmerPlansService.cancelPlanRequest(user, dto);
  }

  /** Farmer: view their current active plan details */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
  )
  @Get('my-plan')
  getMyPlan(@CurrentUser() user: AuthUser) {
    return this.farmerPlansService.getMyPlan(user);
  }

  /** Calculate real-time upgrade quote with prorated unused credit adjustment (Option 3) */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
  )
  @Get('upgrade-quote')
  getUpgradeQuote(
    @CurrentUser() user: AuthUser,
    @Query('targetPlan') targetPlan: FarmerSubscriptionPlan,
    @Query('billingPeriodDays') billingPeriodDays?: number,
  ) {
    return this.farmerPlansService.getUpgradeQuote(user, targetPlan, billingPeriodDays ? Number(billingPeriodDays) : undefined);
  }

  /** Farmer / Advisor / Admin: fetch membership and care plan history including active, sleep mode, and past plans */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
  )
  @Get('history')
  getPlanHistory(@CurrentUser() user: AuthUser, @Query('farmerId') farmerId?: string) {
    return this.farmerPlansService.getPlanHistory(user, farmerId);
  }

  /** Farmer, or an advisor/admin/agent previewing on behalf of a farmer (?farmerId=) — shows what a code would grant, without consuming it */
  @Roles(Role.FARMER, Role.CUSTOMER, Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN, Role.AGENT)
  @Get('coupon/:code/preview')
  previewCoupon(@CurrentUser() user: AuthUser, @Param('code') code: string, @Query('farmerId') farmerId?: string) {
    return this.farmerPlansService.previewCoupon(user, code, farmerId);
  }

  /** Farmer, or an advisor/admin/agent redeeming on behalf of a farmer — activates BASIC/STANDARD/PREMIUM (new plan, extend, or renew) */
  @Roles(Role.FARMER, Role.CUSTOMER, Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN, Role.AGENT)
  @Post('redeem')
  redeemCoupon(@CurrentUser() user: AuthUser, @Body() dto: RedeemFarmerPlanCouponDto) {
    return this.farmerPlansService.redeemCoupon(user, dto);
  }

  /** Farmer on STANDARD/PREMIUM: pick a specific Farm Advisor instead of the auto-assigned one. */
  @Roles(Role.FARMER, Role.CUSTOMER, Role.GARDENER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('choose-advisor')
  chooseAdvisor(@CurrentUser() user: AuthUser, @Body() dto: ChooseAdvisorDto) {
    return this.farmerPlansService.chooseAdvisor(user, dto.advisorId);
  }


  /** Admin/Super Admin: create a BASIC or PREMIUM plan coupon — open, locked to a farmer, or issued to an advisor */
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('coupons')
  createCoupon(@CurrentUser() user: AuthUser, @Body() dto: CreateFarmerPlanCouponDto) {
    return this.farmerPlansService.createCoupon(user, dto);
  }

  /** Advisor / Agent: self-service — generate their own plan coupon, debiting the generation cost from their wallet. */
  @Roles(Role.ADVISOR, Role.AGENT)
  @Post('coupons/generate')
  generateOwnCoupon(@CurrentUser() user: AuthUser, @Body() dto: GenerateAdvisorCouponDto) {
    return this.farmerPlansService.generateOwnCoupon(user, dto);
  }

  /** Super Admin: deactivate an unused coupon so it can no longer be redeemed — never deleted, stays in history. */
  @Roles(Role.SUPER_ADMIN)
  @Patch('coupons/:id/deactivate')
  deactivateCoupon(@Param('id') id: string) {
    return this.farmerPlansService.deactivateCoupon(id);
  }

  /** Advisor: list coupons issued to them, to apply to any of their assigned farmers */
  @Roles(Role.ADVISOR)
  @Get('coupons/mine')
  listMineForAdvisor(@CurrentUser() user: AuthUser) {
    return this.farmerPlansService.listMineForAdvisor(user);
  }

  /** Agent: list coupons issued to them, to hand out to farmers — earns a commission on redemption */
  @Roles(Role.AGENT)
  @Get('coupons/mine-partner')
  listMineForBusinessPartner(@CurrentUser() user: AuthUser) {
    return this.farmerPlansService.listMineForBusinessPartner(user);
  }

  /** Public: view the current plan prices/commission splits for visitors and plan comparison chart */
  @Public()
  @Get('pricing')
  getPricing() {
    return this.farmerPlansService.getPricing();
  }

  /** Super Admin only: edit a plan's price/commission split */
  @Roles(Role.SUPER_ADMIN)
  @Patch('pricing/:plan')
  updatePricing(@CurrentUser() user: AuthUser, @Param('plan') plan: FarmerSubscriptionPlan, @Body() dto: UpdateFarmerPlanPricingDto) {
    return this.farmerPlansService.updatePricing(user, plan, dto);
  }

  /** Super Admin only: delete a specific plan duration rate */
  @Roles(Role.SUPER_ADMIN)
  @Delete('pricing/item/:id')
  deletePricing(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.farmerPlansService.deletePricing(user, id);
  }

  /** Admin/Super Admin (or Operator with VIEW_FARMER_PLANS): list all plan coupons */
  @UseGuards(OperatorPermissionGuard)
  @RequireOperatorPermission(OperatorPermission.VIEW_FARMER_PLANS)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.OPERATOR)
  @Get('coupons')
  listAllCoupons() {
    return this.farmerPlansService.listAllCoupons();
  }

  /** Super Admin/Accountant: Comprehensive financial accounting summary of all plan coupon direct income & wallet debits */
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.ACCOUNTANT)
  @Get('financial-summary')
  getCouponFinancialSummary() {
    return this.farmerPlansService.getCouponFinancialSummary();
  }

  /** Admin/Super Admin (or Operator with VIEW_FARMER_PLANS): list all farmer plan records */
  @UseGuards(OperatorPermissionGuard)
  @RequireOperatorPermission(OperatorPermission.VIEW_FARMER_PLANS)
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.OPERATOR)
  @Get('all')
  listAllFarmerPlans() {
    return this.farmerPlansService.listAllFarmerPlans();
  }

  /** Advisor/Admin/Agent: look up a farmer by King ID or mobile to verify Name, Mobile & Address before assigning a plan */
  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN, Role.AGENT)
  @Get('lookup-farmer')
  lookupFarmer(@Query('query') query: string) {
    return this.farmerPlansService.lookupFarmerForPlan(query);
  }

  /** Advisor/Admin/Agent: apply any generated coupon directly to a target farmer without requiring manual entry */
  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN, Role.AGENT)
  @Post('apply-direct')
  applyCouponToFarmerDirectly(@CurrentUser() user: AuthUser, @Body() dto: ApplyCouponToFarmerDto) {
    return this.farmerPlansService.applyCouponToFarmerDirectly(user, dto);
  }

  /** Advisor: directly assign their plan to a farmer by King ID, debiting FarmsKing share from advisor wallet and crediting FarmsKing wallet */
  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('advisor-assign-direct')
  advisorAssignDirect(
    @CurrentUser() user: AuthUser,
    @Body() dto: { farmerIdOrKingId: string; plan: string; daysGranted: number; category?: string },
  ) {
    return this.farmerPlansService.advisorAssignPlanDirect(user, dto);
  }

  /** Admin/Super Admin: activate or extend a farmer's plan directly, optionally selecting an advisor to credit share */
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('grant-days')
  grantDaysDirectly(@Body() dto: GrantFarmerPlanDaysDto) {
    return this.farmerPlansService.grantDaysDirectly(dto);
  }

  /** Farmer / Authenticated User: Activate free trial till 30/9/2026 with Super Advisor Plan */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
    Role.MANAGER,
    Role.SUPERVISOR,
    Role.LABOUR,
  )
  @Post('activate-trial')
  activateTrial(@CurrentUser() user: AuthUser) {
    return this.farmerPlansService.activateTrial(user);
  }


  /** Any authenticated user role: list all available user guide documentation books */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
  )
  @Get('admin/docs/list')
  getAdminDocsList() {
    return this.farmerPlansService.getAdminDocsList();
  }

  /** Any authenticated user role: download or view content of a specific user guide book in PDF/HTML with language selection */
  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
  )
  @Get('admin/docs/download/:docKey')
  downloadAdminDocContent(@Param('docKey') docKey: string, @Query('lang') lang?: string) {
    return this.farmerPlansService.downloadAdminDocContent(docKey, lang || 'pa');
  }

}

