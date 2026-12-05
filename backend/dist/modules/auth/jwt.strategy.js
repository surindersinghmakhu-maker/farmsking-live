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
Object.defineProperty(exports, "__esModule", { value: true });
exports.JwtStrategy = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const passport_1 = require("@nestjs/passport");
const passport_jwt_1 = require("passport-jwt");
const prisma_service_1 = require("../prisma/prisma.service");
const user_session_service_1 = require("./user-session.service");
let JwtStrategy = class JwtStrategy extends (0, passport_1.PassportStrategy)(passport_jwt_1.Strategy) {
    constructor(configService, prisma, userSessionService) {
        super({
            jwtFromRequest: passport_jwt_1.ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.getOrThrow('JWT_SECRET'),
        });
        this.prisma = prisma;
        this.userSessionService = userSessionService;
    }
    async validate(payload) {
        const user = await this.prisma.user.findFirst({
            where: { id: payload.sub, deletedAt: null },
            select: {
                id: true,
                mobile: true,
                role: true,
                roles: true,
                deactivatedRoles: true,
                name: true,
                kingId: true,
                isSeniorDoctor: true,
                employerFarmerId: true,
                supervisorPermissions: true,
                operatorPermissions: true,
                adminStaffPermissions: true,
                isPermanentlyBlocked: true,
                lockoutUntil: true,
            },
        });
        if (!user) {
            throw new common_1.UnauthorizedException();
        }
        if (user.isPermanentlyBlocked || (user.lockoutUntil && new Date(user.lockoutUntil) > new Date())) {
            throw new common_1.UnauthorizedException('Your account is currently suspended or locked. Please contact Admin Support.');
        }
        const advisorRoles = [
            'ADVISOR',
            'FARM_ADVISOR',
            'GARDEN_ADVISOR',
            'AGRONOMIST',
            'DOCTOR',
            'GARDEN_EXPERT',
        ];
        const isAdvisor = advisorRoles.includes(user.role) ||
            (user.roles || []).some((r) => advisorRoles.includes(r)) ||
            Boolean(user.advisorType);
        const staffOrPartnerRoles = [
            'SELLER',
            'ADMIN',
            'SUPER_ADMIN',
            'SUPERVISOR',
            'LABOUR',
            'TRAINER',
            'TECHNICAL_TRAINER',
            'FIELD_OFFICER',
            'DELIVERY_PARTNER',
            'NURSERY_PARTNER',
            'OPERATOR',
            'MANAGER',
            'ACCOUNTANT',
        ];
        const isStaffOrPartner = !isAdvisor &&
            (staffOrPartnerRoles.includes(user.role) || (user.roles || []).some((r) => staffOrPartnerRoles.includes(r)));
        const isValid = await this.userSessionService.isValidSessionAsync(user.id, payload.sid, payload.iat, isStaffOrPartner, isAdvisor);
        if (!isValid) {
            throw new common_1.UnauthorizedException(isStaffOrPartner
                ? 'Session Terminated: Staff/Partner session expired due to 120 minutes of inactivity. Please log in again.'
                : 'Session Terminated: Please log in again to continue.');
        }
        if (payload.sid) {
            this.userSessionService.touchSession(user.id, payload.sid);
            user.sessionId = payload.sid;
        }
        else {
            this.userSessionService.touchActivity(user.id);
        }
        return user;
    }
};
exports.JwtStrategy = JwtStrategy;
exports.JwtStrategy = JwtStrategy = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        user_session_service_1.UserSessionService])
], JwtStrategy);
//# sourceMappingURL=jwt.strategy.js.map