"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CashfreeModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_module_1 = require("../prisma/prisma.module");
const app_settings_module_1 = require("../app-settings/app-settings.module");
const farmer_plan_payments_module_1 = require("../farmer-plan-payments/farmer-plan-payments.module");
const orders_module_1 = require("../orders/orders.module");
const nursery_module_1 = require("../nursery/nursery.module");
const referrals_module_1 = require("../referrals/referrals.module");
const cashfree_service_1 = require("./cashfree.service");
const cashfree_controller_1 = require("./cashfree.controller");
let CashfreeModule = class CashfreeModule {
};
exports.CashfreeModule = CashfreeModule;
exports.CashfreeModule = CashfreeModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule,
            prisma_module_1.PrismaModule,
            referrals_module_1.ReferralsModule,
            (0, common_1.forwardRef)(() => app_settings_module_1.AppSettingsModule),
            (0, common_1.forwardRef)(() => farmer_plan_payments_module_1.FarmerPlanPaymentsModule),
            (0, common_1.forwardRef)(() => orders_module_1.OrdersModule),
            (0, common_1.forwardRef)(() => nursery_module_1.NurseryModule),
        ],
        controllers: [cashfree_controller_1.CashfreeController],
        providers: [cashfree_service_1.CashfreeService],
        exports: [cashfree_service_1.CashfreeService],
    })
], CashfreeModule);
//# sourceMappingURL=cashfree.module.js.map