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
exports.UpdateActiveRolesDto = exports.ASSIGNABLE_CHECKBOX_ROLES = void 0;
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const client_1 = require("@prisma/client");
const auth_user_util_1 = require("../../../common/utils/auth-user.util");
exports.ASSIGNABLE_CHECKBOX_ROLES = [
    client_1.Role.CUSTOMER,
    client_1.Role.FARMER,
    client_1.Role.GARDENER,
    client_1.Role.SUPERVISOR,
    client_1.Role.LABOUR,
    client_1.Role.AGENT,
    client_1.Role.SELLER,
    client_1.Role.ADVISOR,
    client_1.Role.TRADER,
    client_1.Role.NURSERY_OWNER,
];
class UpdateActiveRolesDto {
}
exports.UpdateActiveRolesDto = UpdateActiveRolesDto;
__decorate([
    (0, class_transformer_1.Transform)(({ value }) => (Array.isArray(value) ? value.map(auth_user_util_1.normalizeRoleAlias) : value)),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsIn)(exports.ASSIGNABLE_CHECKBOX_ROLES, { each: true }),
    __metadata("design:type", Array)
], UpdateActiveRolesDto.prototype, "activeRoles", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['FARM', 'GARDEN']),
    __metadata("design:type", Object)
], UpdateActiveRolesDto.prototype, "advisorType", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(exports.ASSIGNABLE_CHECKBOX_ROLES),
    __metadata("design:type", String)
], UpdateActiveRolesDto.prototype, "primaryRole", void 0);
//# sourceMappingURL=update-active-roles.dto.js.map