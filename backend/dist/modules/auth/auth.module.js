"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const jwt_1 = require("@nestjs/jwt");
const passport_1 = require("@nestjs/passport");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const jwt_strategy_1 = require("./jwt.strategy");
const whatsapp_module_1 = require("../whatsapp/whatsapp.module");
const app_settings_module_1 = require("../app-settings/app-settings.module");
const wallet_module_1 = require("../wallet/wallet.module");
const uploads_module_1 = require("../uploads/uploads.module");
const notifications_module_1 = require("../notifications/notifications.module");
const referrals_module_1 = require("../referrals/referrals.module");
const user_session_service_1 = require("./user-session.service");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [
            passport_1.PassportModule,
            whatsapp_module_1.WhatsappBotModule,
            app_settings_module_1.AppSettingsModule,
            wallet_module_1.WalletModule,
            uploads_module_1.UploadsModule,
            notifications_module_1.NotificationsModule,
            referrals_module_1.ReferralsModule,
            jwt_1.JwtModule.registerAsync({
                imports: [config_1.ConfigModule],
                inject: [config_1.ConfigService],
                useFactory: (configService) => ({
                    secret: configService.getOrThrow('JWT_SECRET'),
                    signOptions: {
                        expiresIn: configService.get('JWT_EXPIRATION', '3650d'),
                    },
                }),
            }),
        ],
        controllers: [auth_controller_1.AuthController],
        providers: [auth_service_1.AuthService, jwt_strategy_1.JwtStrategy, user_session_service_1.UserSessionService],
        exports: [jwt_1.JwtModule, user_session_service_1.UserSessionService],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map