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
exports.NurseryController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const nursery_service_1 = require("./nursery.service");
let NurseryController = class NurseryController {
    constructor(nurseryService) {
        this.nurseryService = nurseryService;
    }
    getDashboard(user) {
        return this.nurseryService.getDashboard(user);
    }
    lookupKingId(q) {
        return this.nurseryService.lookupKingIdUser(q);
    }
    getMarketplace(q) {
        return this.nurseryService.getNurseryMarketplace(q);
    }
    createPlot(user, body) {
        return this.nurseryService.createPlot(user, body);
    }
    createBed(user, body) {
        return this.nurseryService.createBed(user, body);
    }
    startBatch(user, body) {
        return this.nurseryService.startBatch(user, body);
    }
    updateGermination(user, id, body) {
        return this.nurseryService.updateBatchGermination(user, id, body);
    }
    logGrafting(user, id, body) {
        return this.nurseryService.logBatchGrafting(user, id, body);
    }
    completeBatch(user, id, body) {
        return this.nurseryService.completeBatch(user, id, body);
    }
    updateBatchEstimatedQty(user, id, estimatedReadyQty) {
        return this.nurseryService.updateBatchEstimatedQty(user, id, estimatedReadyQty);
    }
    createInputCategory(user, name) {
        return this.nurseryService.createInputCategory(user, name);
    }
    recordPurchaseEntry(user, body) {
        return this.nurseryService.recordPurchaseEntry(user, body);
    }
    recordMultiItemSale(user, body) {
        return this.nurseryService.recordMultiItemSale(user, body);
    }
    createDose(user, body) {
        return this.nurseryService.createDoseSchedule(user, body);
    }
    updateDoseStatus(user, id, status, cost) {
        return this.nurseryService.updateDoseStatus(user, id, status, cost);
    }
    createLabourTask(user, body) {
        return this.nurseryService.createLabourTask(user, body);
    }
    completeLabourTask(user, id) {
        return this.nurseryService.completeLabourTask(user, id);
    }
    logStockLoss(user, id, body) {
        return this.nurseryService.logStockLoss(user, id, body);
    }
    adjustReadyStockQty(user, id, body) {
        return this.nurseryService.adjustReadyStockQty(user, id, body);
    }
    createSeedLot(user, body) {
        return this.nurseryService.createSeedLot(user, body);
    }
    recordTransaction(user, body) {
        return this.nurseryService.recordTransaction(user, body);
    }
    createBooking(user, body) {
        return this.nurseryService.createBookingOrder(user, body);
    }
    completeBooking(user, id, body) {
        return this.nurseryService.completeBookingOrder(user, id, body);
    }
    extendBookingValidDate(user, id, orderValidDate) {
        return this.nurseryService.extendBookingValidDate(user, id, orderValidDate);
    }
    cancelBookingOrder(user, id, body) {
        return this.nurseryService.cancelBookingOrder(user, id, body);
    }
    getMyCommissions(user) {
        return this.nurseryService.getMyCommissions(user);
    }
    transferToOwnFarm(user, body) {
        return this.nurseryService.transferToOwnFarm(user, body);
    }
};
exports.NurseryController = NurseryController;
__decorate([
    (0, common_1.Get)('dashboard'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "getDashboard", null);
__decorate([
    (0, common_1.Get)('lookup-king-id'),
    __param(0, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "lookupKingId", null);
__decorate([
    (0, common_1.Get)('marketplace'),
    __param(0, (0, common_1.Query)('q')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "getMarketplace", null);
__decorate([
    (0, common_1.Post)('plots'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createPlot", null);
__decorate([
    (0, common_1.Post)('beds'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createBed", null);
__decorate([
    (0, common_1.Post)('batches'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "startBatch", null);
__decorate([
    (0, common_1.Patch)('batches/:id/germination'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "updateGermination", null);
__decorate([
    (0, common_1.Patch)('batches/:id/grafting'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "logGrafting", null);
__decorate([
    (0, common_1.Post)('batches/:id/complete'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "completeBatch", null);
__decorate([
    (0, common_1.Patch)('batches/:id/estimated-qty'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('estimatedReadyQty')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Number]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "updateBatchEstimatedQty", null);
__decorate([
    (0, common_1.Post)('input-categories'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)('name')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createInputCategory", null);
__decorate([
    (0, common_1.Post)('purchases'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "recordPurchaseEntry", null);
__decorate([
    (0, common_1.Post)('sales'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "recordMultiItemSale", null);
__decorate([
    (0, common_1.Post)('doses'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createDose", null);
__decorate([
    (0, common_1.Patch)('doses/:id/status'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('status')),
    __param(3, (0, common_1.Body)('cost')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Number]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "updateDoseStatus", null);
__decorate([
    (0, common_1.Post)('labour-tasks'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createLabourTask", null);
__decorate([
    (0, common_1.Post)('labour-tasks/:id/complete'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "completeLabourTask", null);
__decorate([
    (0, common_1.Post)('stock/:id/loss'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "logStockLoss", null);
__decorate([
    (0, common_1.Patch)('stock/:id/adjust'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "adjustReadyStockQty", null);
__decorate([
    (0, common_1.Post)('seed-lots'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createSeedLot", null);
__decorate([
    (0, common_1.Post)('transactions'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "recordTransaction", null);
__decorate([
    (0, common_1.Post)('bookings'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "createBooking", null);
__decorate([
    (0, common_1.Post)('bookings/:id/complete'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "completeBooking", null);
__decorate([
    (0, common_1.Patch)('bookings/:id/extend'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)('orderValidDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "extendBookingValidDate", null);
__decorate([
    (0, common_1.Post)('bookings/:id/cancel'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "cancelBookingOrder", null);
__decorate([
    (0, common_1.Get)('my-commissions'),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "getMyCommissions", null);
__decorate([
    (0, common_1.Post)('transfer-to-farm'),
    (0, roles_decorator_1.Roles)(client_1.Role.NURSERY_OWNER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], NurseryController.prototype, "transferToOwnFarm", null);
exports.NurseryController = NurseryController = __decorate([
    (0, common_1.Controller)('nursery'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [nursery_service_1.NurseryService])
], NurseryController);
//# sourceMappingURL=nursery.controller.js.map