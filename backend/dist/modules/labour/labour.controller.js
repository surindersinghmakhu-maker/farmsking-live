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
exports.LabourController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const jwt_auth_guard_1 = require("../../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../../common/guards/roles.guard");
const roles_decorator_1 = require("../../common/decorators/roles.decorator");
const current_user_decorator_1 = require("../../common/decorators/current-user.decorator");
const labour_service_1 = require("./labour.service");
const create_labour_worker_dto_1 = require("./dto/create-labour-worker.dto");
const create_work_entry_dto_1 = require("./dto/create-work-entry.dto");
const create_labour_payment_dto_1 = require("./dto/create-labour-payment.dto");
const effective_farmer_util_1 = require("../../common/utils/effective-farmer.util");
let LabourController = class LabourController {
    constructor(labourService) {
        this.labourService = labourService;
    }
    getLabourDashboard(user) {
        return this.labourService.getLabourDashboard(user.id);
    }
    searchByMobile(mobile) {
        return this.labourService.searchByMobile(mobile);
    }
    createWorker(user, dto) {
        return this.labourService.createWorker(user, dto);
    }
    getWorkers(user) {
        return this.labourService.getWorkersForFarmer(user);
    }
    updateWorker(user, id, dto) {
        return this.labourService.updateWorker(user, id, dto);
    }
    deleteWorker(user, id) {
        return this.labourService.deleteWorker(user, id);
    }
    async createWorkEntry(user, dto) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.createWorkEntry(farmerId, user.id, dto);
    }
    async getWorkEntries(user, workerId) {
        await this.labourService.assertSupervisorLabourAccess(user, 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.getWorkEntries(farmerId, workerId);
    }
    async updateWorkEntry(user, id, dto) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.updateWorkEntry(farmerId, id, dto);
    }
    async deleteWorkEntry(user, id) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.deleteWorkEntry(farmerId, id);
    }
    async createPayment(user, dto) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.createPayment(farmerId, user.id, dto);
    }
    async getPayments(user, workerId) {
        await this.labourService.assertSupervisorLabourAccess(user, 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.getPayments(farmerId, workerId);
    }
    async updatePayment(user, id, dto) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.updatePayment(farmerId, id, dto);
    }
    async deletePayment(user, id) {
        await this.labourService.assertSupervisorLabourAccess(user, 'entry');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.deletePayment(farmerId, id);
    }
    async getWorkerStatement(user, workerId) {
        await this.labourService.assertSupervisorLabourAccess(user, 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.getWorkerStatement(farmerId, workerId);
    }
    getMyWorkerTasks(user) {
        return this.labourService.getMyWorkerTasks(user.id);
    }
    async getFarmerWorkerTasks(user, workerId) {
        await this.labourService.assertSupervisorLabourAccess(user, 'view');
        const farmerId = (0, effective_farmer_util_1.getEffectiveFarmerId)(user);
        return this.labourService.getFarmerWorkerTasks(farmerId, workerId);
    }
    createLabourTask(user, body) {
        return this.labourService.createLabourTask(user, body);
    }
    updateLabourTaskStatus(user, id, body) {
        return this.labourService.updateLabourTaskStatus(user, id, body.status);
    }
    updateLabourTaskPhoto(user, id, body) {
        return this.labourService.updateLabourTaskPhoto(user, id, body.photoUrl);
    }
};
exports.LabourController = LabourController;
__decorate([
    (0, common_1.Get)('my-dashboard'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.CUSTOMER, client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "getLabourDashboard", null);
__decorate([
    (0, common_1.Get)('search-mobile'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, common_1.Query)('mobile')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "searchByMobile", null);
__decorate([
    (0, common_1.Post)('workers'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, create_labour_worker_dto_1.CreateLabourWorkerDto]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "createWorker", null);
__decorate([
    (0, common_1.Get)('workers'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "getWorkers", null);
__decorate([
    (0, common_1.Put)('workers/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, create_labour_worker_dto_1.UpdateLabourWorkerDto]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "updateWorker", null);
__decorate([
    (0, common_1.Delete)('workers/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.GARDENER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "deleteWorker", null);
__decorate([
    (0, common_1.Post)('work-entries'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, create_work_entry_dto_1.CreateWorkEntryDto]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "createWorkEntry", null);
__decorate([
    (0, common_1.Get)('work-entries'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('workerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "getWorkEntries", null);
__decorate([
    (0, common_1.Patch)('work-entries/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "updateWorkEntry", null);
__decorate([
    (0, common_1.Delete)('work-entries/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "deleteWorkEntry", null);
__decorate([
    (0, common_1.Post)('payments'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, create_labour_payment_dto_1.CreateLabourPaymentDto]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "createPayment", null);
__decorate([
    (0, common_1.Get)('payments'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('workerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "getPayments", null);
__decorate([
    (0, common_1.Patch)('payments/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "updatePayment", null);
__decorate([
    (0, common_1.Delete)('payments/:id'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "deletePayment", null);
__decorate([
    (0, common_1.Get)('statement/:workerId'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('workerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "getWorkerStatement", null);
__decorate([
    (0, common_1.Get)('tasks/my'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.CUSTOMER, client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "getMyWorkerTasks", null);
__decorate([
    (0, common_1.Get)('tasks'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Query)('workerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], LabourController.prototype, "getFarmerWorkerTasks", null);
__decorate([
    (0, common_1.Post)('tasks'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.CUSTOMER, client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "createLabourTask", null);
__decorate([
    (0, common_1.Patch)('tasks/:id/status'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.CUSTOMER, client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "updateLabourTaskStatus", null);
__decorate([
    (0, common_1.Patch)('tasks/:id/photo'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)(client_1.Role.CUSTOMER, client_1.Role.LABOUR, client_1.Role.FARMER, client_1.Role.SUPERVISOR, client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN),
    __param(0, (0, current_user_decorator_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], LabourController.prototype, "updateLabourTaskPhoto", null);
exports.LabourController = LabourController = __decorate([
    (0, common_1.Controller)('labour'),
    __metadata("design:paramtypes", [labour_service_1.LabourService])
], LabourController);
//# sourceMappingURL=labour.controller.js.map