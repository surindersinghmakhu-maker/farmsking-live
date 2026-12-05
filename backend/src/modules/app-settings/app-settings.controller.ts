import { Body, Controller, Get, Headers, Optional, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthUser } from '../../common/types/auth-user.type';
import { AppSettingsService } from './app-settings.service';
import { PublicInquiryDto, UpdateAppSettingsDto } from './dto/update-app-settings.dto';
import { UserSessionService } from '../auth/user-session.service';

@Controller('app-settings')
export class AppSettingsController {
  constructor(
    private readonly appSettingsService: AppSettingsService,
    @Optional() private readonly jwtService?: JwtService,
    @Optional() private readonly userSessionService?: UserSessionService,
  ) {}

  /** Any visitor / user — needed to load branding, logo, app settings, UPI payee name */
  @Get()
  get() {
    return this.appSettingsService.get();
  }

  /** Any visitor / user — real contact details for the "Support"/"Contact Us" screens */
  @Get('support-contact')
  getSupportContact() {
    return this.appSettingsService.getSupportContact();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Patch()
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateAppSettingsDto) {
    return this.appSettingsService.update(user, dto);
  }

  /** Get live category & sub-category feature flags (Public for shop & home catalogs) */
  @Get('feature-flags')
  getFeatureFlags() {
    return this.appSettingsService.getFeatureFlags();
  }

  /** Update feature flags (Super Admin / Admin only) */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Patch('feature-flags')
  updateFeatureFlags(@CurrentUser() user: AuthUser, @Body() flags: any) {
    return this.appSettingsService.updateFeatureFlags(user, flags);
  }

  /** Get active dynamic SEO settings */
  @Get('seo')
  getSeo() {
    return this.appSettingsService.getSeo();
  }

  /** Update dynamic SEO settings */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Post('seo')
  updateSeo(@Body() dto: any) {
    return this.appSettingsService.updateSeo(dto);
  }

  /** Get all active system integrations (unmasked secrets restricted to SUPER_ADMIN; masked for ADMIN) */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Get('integrations')
  getIntegrations(@CurrentUser() user: AuthUser) {
    return this.appSettingsService.getIntegrationsForCaller(user);
  }

  /** Request Step-up 2FA OTP before saving critical API/service configuration */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Post('request-admin-action-otp')
  requestAdminActionOtp(@CurrentUser() user: AuthUser) {
    return this.appSettingsService.requestAdminActionOtp(user);
  }

  /** Update system integrations (Super Admin / Admin only) */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Patch('integrations')
  updateIntegrations(
    @CurrentUser() user: AuthUser,
    @Body() payload: any,
    @Headers('x-admin-otp') headerOtp?: string,
  ) {
    return this.appSettingsService.updateIntegrations(user, {
      ...payload,
      adminConfirmationOtp: payload?.adminConfirmationOtp || headerOtp,
    });
  }

  /** Get third-party service provider credentials & active providers */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Get('service-config')
  getServiceConfig(@CurrentUser() user: AuthUser) {
    return this.appSettingsService.getServiceConfigForCaller(user);
  }

  /** Update third-party service provider configuration */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Post('service-config')
  updateServiceConfig(
    @CurrentUser() user: AuthUser,
    @Body() body: any,
    @Headers('x-admin-otp') headerOtp?: string,
  ) {
    return this.appSettingsService.updateServiceConfig(user, {
      ...body,
      adminConfirmationOtp: body?.adminConfirmationOtp || headerOtp,
    });
  }

  @Get('public-master-data')
  getPublicMasterData() {
    return this.appSettingsService.getPublicMasterData();
  }

  /** Live empirical platform metrics directly queried from database with real verified telemetry */
  @Get('public-platform-metrics')
  getPublicPlatformMetrics() {
    return this.appSettingsService.getPublicPlatformMetrics();
  }

  /** Get live website visitor telemetry */
  @Get('visitor-stats')
  getVisitorStats() {
    return this.appSettingsService.getVisitorStats();
  }

  /** Public endpoint to record a page visit with geolocation and telemetry */
  @Post('record-visit')
  recordVisit(
    @Body()
    dto: {
      device?: string;
      path?: string;
      state?: string;
      city?: string;
      timezone?: string;
      screen?: string;
      browser?: string;
      os?: string;
      referrer?: string;
      orientation?: string;
      hardwareCores?: string;
      deviceMemory?: string;
      connectionType?: string;
      rttLatency?: string;
      downlinkSpeed?: string;
      language?: string;
      touchSupport?: string;
      platform?: 'APP' | 'WEB';
      sessionId?: string;
      isHeartbeat?: boolean;
    },
    @Req() req: any
  ) {
    const rawIp =
      req?.headers?.['cf-connecting-ip'] ||
      req?.headers?.['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req?.headers?.['x-real-ip'] ||
      req?.socket?.remoteAddress ||
      req?.ip ||
      '';

    const cfCity = req?.headers?.['cf-ipcity']?.toString();
    const cfRegion = req?.headers?.['cf-region']?.toString() || req?.headers?.['cf-region-code']?.toString();
    const cfCountry = req?.headers?.['cf-ipcountry']?.toString();
    const cfAsn = req?.headers?.['cf-ipasn']?.toString() || req?.headers?.['cf-ray']?.toString();

    // Update authenticated user's Last Seen & Online Time on every visit/heartbeat
    const authHeader: string | undefined = req?.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ') && this.jwtService && this.userSessionService) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const payload = this.jwtService.verify<{ sub?: string; sid?: string }>(token);
          if (payload?.sub) {
            this.userSessionService.touchSession(String(payload.sub), payload.sid ? String(payload.sid) : undefined);
          }
        } catch {
          // Ignore expired or invalid token on public visit endpoint
        }
      }
    }

    return this.appSettingsService.recordVisit(dto, {
      ip: rawIp,
      cfCity,
      cfRegion,
      cfCountry,
      cfAsn,
      userAgent: req?.headers?.['user-agent']?.toString(),
    });
  }

  /** Update visitor counter baseline (Super Admin only) */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @Patch('visitor-stats')
  updateVisitorStats(@CurrentUser() user: AuthUser, @Body() dto: any) {
    return this.appSettingsService.updateVisitorStats(user, dto);
  }
}

/** Public unauthenticated endpoint for website visitors & app public screens */
@Controller('public-contact')
export class PublicContactController {
  constructor(private readonly appSettingsService: AppSettingsService) {}

  @Get()
  getSupportContact() {
    return this.appSettingsService.getSupportContact();
  }

  /** Public master data for website visitors & mobile app startup without login */
  @Get('master-data')
  getPublicMasterData() {
    return this.appSettingsService.getPublicMasterData();
  }

  /** Public app settings for unauthenticated visitors */
  @Get('app-settings')
  getPublicAppSettings() {
    return this.appSettingsService.get();
  }

  /** Submit a public customer inquiry to Admin notifications, audit log & email helpdesk */
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('inquiry')
  submitPublicInquiry(@Body() dto: PublicInquiryDto) {
    return this.appSettingsService.submitPublicInquiry(dto);
  }
}


