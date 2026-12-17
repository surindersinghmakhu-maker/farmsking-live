import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { HiringModelType, Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { AdvisorAssignmentService } from './advisor-assignment.service';
import { CreateAdvisorAssignmentDto } from './dto/create-advisor-assignment.dto';
import { ListFarmersQueryDto } from './dto/list-farmers-query.dto';
import { RejectAssignmentDto } from './dto/reject-assignment.dto';
import { CreateAdvisorPlanDto } from './dto/create-advisor-plan.dto';
import { AdminApprovePlanDto, AdminRejectPlanDto } from './dto/admin-review-plan.dto';
import { UpdateDoctorSettingsDto } from './dto/update-doctor-settings.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('advisor-assignments')
export class AdvisorAssignmentController {
  constructor(private readonly advisorAssignmentService: AdvisorAssignmentService) {}

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('stats')
  getFarmerStats(@CurrentUser() user: AuthUser) {
    return this.advisorAssignmentService.getFarmerStats(user);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('farmers')
  findFarmers(@CurrentUser() user: AuthUser, @Query() query: ListFarmersQueryDto) {
    return this.advisorAssignmentService.findFarmersByStatus(user, query.status ?? 'ALL');
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('farmers/:farmerId')
  findFarmerDetail(@CurrentUser() user: AuthUser, @Param('farmerId') farmerId: string) {
    return this.advisorAssignmentService.findFarmerDetail(user, farmerId);
  }

  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('my-advisor')
  findMyAdvisor(@CurrentUser() user: AuthUser) {
    return this.advisorAssignmentService.findMyAdvisor(user);
  }

  /** Farmer/Gardener: their most recent still-open hire request, awaiting the advisor's accept/reject. */
  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('my-pending-request')
  findMyPendingRequest(@CurrentUser() user: AuthUser) {
    return this.advisorAssignmentService.findMyPendingRequest(user);
  }

  /** Public / Visitor / Farmer / Gardener: browse certified advisors and crop doctors matching type */
  @Public()
  @Get('available')
  listAvailableAdvisors(
    @CurrentUser() user?: AuthUser,
    @Query('advisorType') advisorType?: 'FARM' | 'GARDEN',
  ) {
    return this.advisorAssignmentService.listAvailableAdvisors(user, advisorType);
  }

  /** Farmer/Gardener: browse matching specialist advisors for a specific crop, checking category matching and quota status. */
  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('available-for-crop/:cropCycleId')
  listAvailableAdvisorsForCrop(
    @CurrentUser() user: AuthUser,
    @Param('cropCycleId') cropCycleId: string,
    @Query('hiringModel') hiringModel?: HiringModelType,
  ) {
    return this.advisorAssignmentService.listAvailableAdvisorsForCrop(user, cropCycleId, hiringModel);
  }

  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('choose-advisor/:advisorId')
  requestSpecificAdvisor(
    @CurrentUser() user: AuthUser,
    @Param('advisorId') advisorId: string,
    @Body() body?: { cropId?: string },
  ) {
    return this.advisorAssignmentService.requestSpecificAdvisor(user.id, advisorId, body?.cropId);
  }

  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('cancel-pending')
  cancelMyPendingRequest(@CurrentUser() user: AuthUser) {
    return this.advisorAssignmentService.cancelMyPendingRequest(user);
  }


  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAdvisorAssignmentDto) {
    return this.advisorAssignmentService.create(user, dto);
  }

  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN, Role.ADVISOR)
  @Post(':id/revoke')
  revoke(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.advisorAssignmentService.revoke(user, id);
  }

  @Roles(Role.GARDENER, Role.FARMER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/rate')
  rateConsultant(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { rating: number; review?: string },
  ) {
    return this.advisorAssignmentService.rateConsultantAssignment(user, id, Number(body?.rating), body?.review);
  }


  /** Advisor accepts a farmer's PENDING hire request. */
  @Roles(Role.ADVISOR)
  @Post(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.advisorAssignmentService.accept(user, id);
  }

  /** Advisor rejects a farmer's PENDING hire request — the farmer can send another request afterwards. */
  @Roles(Role.ADVISOR)
  @Post(':id/reject')
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RejectAssignmentDto) {
    return this.advisorAssignmentService.reject(user, id, dto.reason);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('pending-doctor-changes')
  findPendingDoctorChangeRequests() {
    return this.advisorAssignmentService.findPendingDoctorChangeRequests();
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/admin-approve-change')
  adminApproveDoctorChange(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.advisorAssignmentService.adminApproveDoctorChange(user, id);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/admin-reject-change')
  adminRejectDoctorChange(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.advisorAssignmentService.adminRejectDoctorChange(user, id, body?.reason);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('farmers/:farmerId/renewal-reminder')
  sendRenewalReminder(@CurrentUser() user: AuthUser, @Param('farmerId') farmerId: string) {
    return this.advisorAssignmentService.sendRenewalReminder(user, farmerId);
  }

  // ─── Advisor Custom Plans & Admin Review Workflow ─────────────

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('plans')
  createOrUpdateAdvisorPlan(@CurrentUser() user: AuthUser, @Body() dto: CreateAdvisorPlanDto) {
    return this.advisorAssignmentService.createOrUpdateAdvisorPlan(user, dto);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Get('plans/my-plans')
  getMyAdvisorPlans(@CurrentUser() user: AuthUser) {
    return this.advisorAssignmentService.getMyAdvisorPlans(user);
  }

  @Roles(Role.FARMER, Role.GARDENER, Role.CUSTOMER, Role.ADMIN, Role.SUPER_ADMIN, Role.ADVISOR)
  @Get('plans/doctor/:advisorId')
  getDoctorApprovedPlans(@Param('advisorId') advisorId: string) {
    return this.advisorAssignmentService.getDoctorApprovedPlans(advisorId);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('plans/admin/pending')
  getPendingAdvisorPlansForAdmin() {
    return this.advisorAssignmentService.getPendingAdvisorPlansForAdmin();
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('plans/:id/admin-approve')
  adminApproveAdvisorPlan(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto?: AdminApprovePlanDto,
  ) {
    return this.advisorAssignmentService.adminApproveAdvisorPlan(user, id, dto);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post('plans/:id/admin-reject')
  adminRejectAdvisorPlan(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto?: AdminRejectPlanDto,
  ) {
    return this.advisorAssignmentService.adminRejectAdvisorPlan(user, id, dto?.reason);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN, Role.FARMER, Role.GARDENER, Role.CUSTOMER)
  @Get('doctor-settings')
  getDoctorSettings(@CurrentUser() user: AuthUser, @Query('advisorId') advisorId?: string) {
    return this.advisorAssignmentService.getDoctorSettings(user, advisorId);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Patch('doctor-settings')
  updateDoctorSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateDoctorSettingsDto,
    @Query('advisorId') advisorId?: string,
  ) {
    return this.advisorAssignmentService.updateDoctorSettings(user, dto, advisorId);
  }
}
