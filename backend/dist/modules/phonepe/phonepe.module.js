"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhonePeModule = void 0;
const common_1 = require("@nestjs/common");
const notifications_module_1 = require("../notifications/notifications.module");
const app_settings_module_1 = require("../app-settings/app-settings.module");
const farmer_plan_payments_module_1 = require("../farmer-plan-payments/farmer-plan-payments.module");
const orders_module_1 = require("../orders/orders.module");
const referrals_module_1 = require("../referrals/referrals.module");
const phonepe_service_1 = require("./phonepe.service");
const phonepe_webhook_controller_1 = require("./phonepe-webhook.controller");
let PhonePeModule = class PhonePeModule {
};
exports.PhonePeModule = PhonePeModule;
exports.PhonePeModule = PhonePeModule = __decorate([
    (0, common_1.Module)({
        imports: [
            notifications_module_1.NotificationsModule,
            referrals_module_1.ReferralsModule,
            (0, common_1.forwardRef)(() => app_settings_module_1.AppSettingsModule),
            (0, common_1.forwardRef)(() => farmer_plan_payments_module_1.FarmerPlanPaymentsModule),
            (0, common_1.forwardRef)(() => orders_module_1.OrdersModule),
        ],
        controllers: [phonepe_webhook_controller_1.PhonePeWebhookController],
        providers: [phonepe_service_1.PhonePeService],
        exports: [phonepe_service_1.PhonePeService],
    })
], PhonePeModule);
//# sourceMappingURL=phonepe.module.js.map