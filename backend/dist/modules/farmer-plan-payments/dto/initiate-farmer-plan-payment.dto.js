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
exports.InitiateFarmerPlanPaymentDto = void 0;
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
class InitiateFarmerPlanPaymentDto {
}
exports.InitiateFarmerPlanPaymentDto = InitiateFarmerPlanPaymentDto;
__decorate([
    (0, class_validator_1.IsEnum)(client_1.FarmerSubscriptionPlan),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "targetPlan", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], InitiateFarmerPlanPaymentDto.prototype, "billingPeriodDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], InitiateFarmerPlanPaymentDto.prototype, "customAmount", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], InitiateFarmerPlanPaymentDto.prototype, "isAutoDebit", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "preferredGateway", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "selectedDoctorId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "selectedAdvisorId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "doctorKingId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "advisorKingId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "cropCycleId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], InitiateFarmerPlanPaymentDto.prototype, "useWalletPoints", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], InitiateFarmerPlanPaymentDto.prototype, "pointsToDeduct", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], InitiateFarmerPlanPaymentDto.prototype, "hiringModel", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], InitiateFarmerPlanPaymentDto.prototype, "monthlyPlanTier", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], InitiateFarmerPlanPaymentDto.prototype, "isUpgrade", void 0);
//# sourceMappingURL=initiate-farmer-plan-payment.dto.js.map