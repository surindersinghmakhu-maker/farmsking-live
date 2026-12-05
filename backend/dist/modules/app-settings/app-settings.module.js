"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppSettingsModule = void 0;
const common_1 = require("@nestjs/common");
const app_settings_controller_1 = require("./app-settings.controller");
const app_settings_service_1 = require("./app-settings.service");
const auth_module_1 = require("../auth/auth.module");
let AppSettingsModule = class AppSettingsModule {
};
exports.AppSettingsModule = AppSettingsModule;
exports.AppSettingsModule = AppSettingsModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        imports: [(0, common_1.forwardRef)(() => auth_module_1.AuthModule)],
        controllers: [app_settings_controller_1.AppSettingsController, app_settings_controller_1.PublicContactController],
        providers: [app_settings_service_1.AppSettingsService],
        exports: [app_settings_service_1.AppSettingsService],
    })
], AppSettingsModule);
//# sourceMappingURL=app-settings.module.js.map