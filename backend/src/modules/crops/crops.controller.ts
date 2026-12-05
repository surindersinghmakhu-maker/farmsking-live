import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { CropsService } from './crops.service';
import { CreateCropDto } from './dto/create-crop.dto';
import { UpdateCropDto } from './dto/update-crop.dto';
import { RejectCropDto } from './dto/reject-crop.dto';
import { UpdateCropScheduleDto } from './dto/update-crop-schedule.dto';
import { SubmitCropToAdvisorDto } from './dto/submit-crop-to-advisor.dto';
import { AcceptCropByAdvisorDto } from './dto/accept-crop.dto';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(
  Role.CUSTOMER,
  Role.FARMER,
  Role.GARDENER,
  Role.ADVISOR,
  Role.AGENT,
  Role.ADMIN,
  Role.SUPER_ADMIN,
  Role.OPERATOR,
  Role.SUPERVISOR,
)
@Controller('crops')
export class CropsController {
  constructor(private readonly cropsService: CropsService) {}

  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
    Role.SUPERVISOR,
  )
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCropDto) {
    return this.cropsService.create(user, dto);
  }

  @Roles(Role.ADVISOR)
  @Get('advisor/pending')
  listPendingForAdvisor(@CurrentUser() user: AuthUser) {
    return this.cropsService.listPendingForAdvisor(user);
  }

  @Roles(Role.ADVISOR)
  @Get('advisor/accepted')
  listAcceptedForAdvisor(@CurrentUser() user: AuthUser) {
    return this.cropsService.listAcceptedForAdvisor(user);
  }

  @Roles(Role.FARMER)
  @Post(':id/submit-to-advisor')
  submitToAdvisor(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto?: SubmitCropToAdvisorDto,
  ) {
    return this.cropsService.submitToAdvisor(user, id, dto);
  }

  @Roles(Role.FARMER)
  @Post(':id/cancel-submission')
  cancelSubmission(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.cancelSubmission(user, id);
  }

  @Roles(Role.FARMER)
  @Post(':id/withdraw-from-advisor')
  withdrawFromAdvisor(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.withdrawFromAdvisor(user, id);
  }

  @Roles(Role.FARMER)
  @Post(':id/resume-care')
  resumeCare(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.resumeCare(user, id);
  }

  @Roles(Role.ADVISOR)
  @Post(':id/accept')
  acceptByAdvisor(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto?: AcceptCropByAdvisorDto,
  ) {
    return this.cropsService.acceptByAdvisor(user, id, dto);
  }

  @Roles(Role.ADVISOR)
  @Post(':id/reject')
  rejectByAdvisor(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: RejectCropDto) {
    return this.cropsService.rejectByAdvisor(user, id, dto.reason);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('admin/decline-reviews')
  listDeclineReviewsForAdmin() {
    return this.cropsService.listDeclineReviewsForAdmin();
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/admin-resolve-decline')
  resolveDeclineReviewByAdmin(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: { action: 'REASSIGN' | 'REFUND'; newAdvisorId?: string; notes?: string },
  ) {
    return this.cropsService.resolveDeclineReviewByAdmin(user, id, dto);
  }

  @Roles(Role.FARMER, Role.ADVISOR)
  @Patch(':id/schedule')
  updateAssignedSchedule(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCropScheduleDto) {
    return this.cropsService.updateAssignedSchedule(user, id, dto.assignedSchedule);
  }

  @Roles(Role.ADVISOR, Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/complete-requirement')
  completeRequirement(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body()
    body?: {
      notes?: string;
      schedule?: string;
      solutionTitle?: string;
      solutionDosage?: string;
      solutionDate?: string;
    },
  ) {
    return this.cropsService.completeRequirement(
      user,
      id,
      body?.notes,
      body?.schedule,
      body?.solutionTitle,
      body?.solutionDosage,
      body?.solutionDate,
    );
  }

  @Roles(Role.FARMER, Role.CUSTOMER, Role.GARDENER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post(':id/rate-advisor')
  rateAdvisor(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { rating: number; feedback?: string },
  ) {
    return this.cropsService.rateAdvisor(user, id, body.rating, body?.feedback);
  }

  @Roles(
    Role.CUSTOMER,
    Role.FARMER,
    Role.GARDENER,
    Role.ADVISOR,
    Role.AGENT,
    Role.ADMIN,
    Role.SUPER_ADMIN,
    Role.OPERATOR,
    Role.SUPERVISOR,
  )
  @Get('mine')
  listMineForFarmer(@CurrentUser() user: AuthUser) {
    return this.cropsService.listMineForFarmer(user);
  }

  @Get('plot/:plotId')
  findAllForPlot(@CurrentUser() user: AuthUser, @Param('plotId') plotId: string) {
    return this.cropsService.findAllForPlot(user, plotId);
  }

  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @Get('lookup/:cropId')
  lookupByCropId(@Param('cropId') cropId: string) {
    return this.cropsService.lookupByCropId(cropId);
  }

  @Get(':id/activities')
  getFullActivities(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.getFullCropActivities(user, id);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.findOneOrThrow(user, id);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateCropDto) {
    return this.cropsService.update(user, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.cropsService.remove(user, id);
  }
}
