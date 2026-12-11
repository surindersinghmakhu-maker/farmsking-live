"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutomationCronModule = void 0;
const common_1 = require("@nestjs/common");
const notifications_module_1 = require("../notifications/notifications.module");
const king_connect_module_1 = require("../king-connect/king-connect.module");
const media_store_module_1 = require("../media-store/media-store.module");
const wallet_module_1 = require("../wallet/wallet.module");
const weather_module_1 = require("../weather/weather.module");
const automation_cron_service_1 = require("./automation-cron.service");
let AutomationCronModule = class AutomationCronModule {
};
exports.AutomationCronModule = AutomationCronModule;
exports.AutomationCronModule = AutomationCronModule = __decorate([
    (0, common_1.Module)({
        imports: [notifications_module_1.NotificationsModule, king_connect_module_1.KingConnectModule, media_store_module_1.MediaStoreModule, wallet_module_1.WalletModule, weather_module_1.WeatherModule],
        providers: [automation_cron_service_1.AutomationCronService],
        exports: [automation_cron_service_1.AutomationCronService],
    })
], AutomationCronModule);
//# sourceMappingURL=automation-cron.module.js.map