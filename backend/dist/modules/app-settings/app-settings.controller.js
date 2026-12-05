"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PublicContactController = exports.AppSettingsController = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const throttler_1 = require("@nestjs/throttler");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const app_settings_service_1 = require("./app-settings.service");
const update_app_settings_dto_1 = require("./dto/update-app-settings.dto");
const user_session_service_1 = require("../auth/user-session.service");
let AppSettingsController = class AppSettingsController {
    constructor(appSettingsService, jwtService, userSessionService) {
        this.appSettingsService = appSettingsService;
        this.jwtService = jwtService;
        this.userSessionService = userSessionService;
    }
    get() {
        return this.appSettingsService.get();
    }
    getSupportContact() {
        return this.appSettingsService.getSupportContact();
    }
    update(user, dto) {
        return this.appSettingsService.update(user, dto);
    }
    getFeatureFlags() {
        return this.appSettingsService.getFeatureFlags();
    }
    updateFeatureFlags(user, flags) {
        return this.appSettingsService.updateFeatureFlags(user, flags);
    }
    getSeo() {
        return this.appSettingsService.getSeo();
    }
    updateSeo(dto) {
        return this.appSettingsService.updateSeo(dto);
    }
    getIntegrations(user) {
        return this.appSettingsService.getIntegrationsForCaller(user);
    }
    requestAdminActionOtp(user) {
        return this.appSettingsService.requestAdminActionOtp(user);
    }
    updateIntegrations(user, payload, headerOtp) {
        return this.appSettingsService.updateIntegrations(user, {
            ...payload,
            adminConfirmationOtp: payload?.adminConfirmationOtp || headerOtp,
        });
    }
    getServiceConfig(user) {
        return this.appSettingsService.getServiceConfigForCaller(user);
    }
    updateServiceConfig(user, body, headerOtp) {
        return this.appSettingsService.updateServiceConfig(user, {
            ...body,
            adminConfirmationOtp: body?.adminConfirmationOtp || headerOtp,
        });
    }
    getPublicMasterData() {
        return this.appSettingsService.getPublicMasterData();
    }
    getPublicPlatformMetrics() {
        return this.appSettingsService.getPublicPlatformMetrics();
    }
    getVisitorStats() {
        return this.appSettingsService.getVisitorStats();
    }
    recordVisit(dto, req) {
        const rawIp = req?.headers?.['cf-connecting-ip'] ||
            req?.headers?.['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
            req?.headers?.['x-real-ip'] ||
            req?.socket?.remoteAddress ||
            req?.ip ||
            '';
        const cfCity = req?.headers?.['cf-ipcity']?.toString();
        const cfRegion = req?.headers?.['cf-region']?.toString() || req?.headers?.['cf-region-code']?.toString();
        const cfCountry = req?.headers?.['cf-ipcountry']?.toString();
        const cfAsn = req?.headers?.['cf-ipasn']?.toString() || req?.headers?.['cf-ray']?.toString();
        const authHeader = req?.headers?.authorization;
        if (authHeader && authHeader.startsWith('Bearer ') && this.jwtService && this.userSessionService) {
            const token = authHeader.slice(7).trim();
            if (token) {
                try {
                    const payload = this.jwtService.verify(token);
                    if (payload?.sub) {
                        this.userSessionService.touchSession(String(payload.sub), payload.sid ? String(payload.sid) : undefined);
                    }
                }
                catch {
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
    updateVisitorStats(user, dto) {
        return this.appSettingsService.updateVisitorStats(user, dto);
    }
};
exports.AppSettingsController = AppSettingsController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "get", null);
__decorate([
    (0, common_1.Get)('support-contact'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getSupportContact", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Patch)(),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, update_app_settings_dto_1.UpdateAppSettingsDto]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "update", null);
__decorate([
    (0, common_1.Get)('feature-flags'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getFeatureFlags", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Patch)('feature-flags'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "updateFeatureFlags", null);
__decorate([
    (0, common_1.Get)('seo'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getSeo", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Post)('seo'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "updateSeo", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Get)('integrations'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getIntegrations", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Post)('request-admin-action-otp'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "requestAdminActionOtp", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Patch)('integrations'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('x-admin-otp')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "updateIntegrations", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Get)('service-config'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getServiceConfig", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Post)('service-config'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Headers)('x-admin-otp')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "updateServiceConfig", null);
__decorate([
    (0, common_1.Get)('public-master-data'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getPublicMasterData", null);
__decorate([
    (0, common_1.Get)('public-platform-metrics'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getPublicPlatformMetrics", null);
__decorate([
    (0, common_1.Get)('visitor-stats'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "getVisitorStats", null);
__decorate([
    (0, common_1.Post)('record-visit'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "recordVisit", null);
__decorate([
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.SUPER_ADMIN, client_1.Role.ADMIN),
    (0, common_1.Patch)('visitor-stats'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AppSettingsController.prototype, "updateVisitorStats", null);
exports.AppSettingsController = AppSettingsController = __decorate([
    (0, common_1.Controller)('app-settings'),
    __param(1, (0, common_1.Optional)()),
    __param(2, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [app_settings_service_1.AppSettingsService,
        jwt_1.JwtService,
        user_session_service_1.UserSessionService])
], AppSettingsController);
let PublicContactController = class PublicContactController {
    constructor(appSettingsService) {
        this.appSettingsService = appSettingsService;
    }
    getSupportContact() {
        return this.appSettingsService.getSupportContact();
    }
    getPublicMasterData() {
        return this.appSettingsService.getPublicMasterData();
    }
    getPublicAppSettings() {
        return this.appSettingsService.get();
    }
    submitPublicInquiry(dto) {
        return this.appSettingsService.submitPublicInquiry(dto);
    }
};
exports.PublicContactController = PublicContactController;
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PublicContactController.prototype, "getSupportContact", null);
__decorate([
    (0, common_1.Get)('master-data'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PublicContactController.prototype, "getPublicMasterData", null);
__decorate([
    (0, common_1.Get)('app-settings'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PublicContactController.prototype, "getPublicAppSettings", null);
__decorate([
    (0, throttler_1.Throttle)({ default: { limit: 5, ttl: 60_000 } }),
    (0, common_1.Post)('inquiry'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [update_app_settings_dto_1.PublicInquiryDto]),
    __metadata("design:returntype", void 0)
], PublicContactController.prototype, "submitPublicInquiry", null);
exports.PublicContactController = PublicContactController = __decorate([
    (0, common_1.Controller)('public-contact'),
    __metadata("design:paramtypes", [app_settings_service_1.AppSettingsService])
], PublicContactController);
//# sourceMappingURL=app-settings.controller.js.map