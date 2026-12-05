"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PartiesModule = void 0;
const common_1 = require("@nestjs/common");
const parties_controller_1 = require("./parties.controller");
const public_parties_controller_1 = require("./public-parties.controller");
const parties_service_1 = require("./parties.service");
const chat_module_1 = require("../chat/chat.module");
const market_rates_module_1 = require("../market-rates/market-rates.module");
let PartiesModule = class PartiesModule {
};
exports.PartiesModule = PartiesModule;
exports.PartiesModule = PartiesModule = __decorate([
    (0, common_1.Module)({
        imports: [chat_module_1.ChatModule, market_rates_module_1.MarketRatesModule],
        controllers: [parties_controller_1.PartiesController, public_parties_controller_1.PublicPartiesController],
        providers: [parties_service_1.PartiesService],
        exports: [parties_service_1.PartiesService],
    })
], PartiesModule);
//# sourceMappingURL=parties.module.js.map