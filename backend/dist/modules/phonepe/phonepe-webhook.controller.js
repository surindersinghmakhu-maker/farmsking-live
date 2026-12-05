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
var PhonePeWebhookController_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhonePeWebhookController = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const phonepe_service_1 = require("./phonepe.service");
const farmer_plan_payments_service_1 = require("../farmer-plan-payments/farmer-plan-payments.service");
const orders_service_1 = require("../orders/orders.service");
const referrals_service_1 = require("../referrals/referrals.service");
let PhonePeWebhookController = PhonePeWebhookController_1 = class PhonePeWebhookController {
    constructor(prisma, phonePeService, notificationsService, farmerPlanPaymentsService, referralsService, ordersService) {
        this.prisma = prisma;
        this.phonePeService = phonePeService;
        this.notificationsService = notificationsService;
        this.farmerPlanPaymentsService = farmerPlanPaymentsService;
        this.referralsService = referralsService;
        this.ordersService = ordersService;
        this.logger = new common_1.Logger(PhonePeWebhookController_1.name);
    }
    async getStatus(merchantOrderId) {
        try {
            const res = await this.phonePeService.checkStatus(merchantOrderId);
            if (res.state === 'COMPLETED') {
                await this.handleSuccessFulfillment(merchantOrderId, res.orderId, res.amount / 100);
            }
            return { success: true, ...res };
        }
        catch (err) {
            return { success: false, state: 'PENDING', message: err?.message || 'Status check failed' };
        }
    }
    async handleWebhook(authorization, body) {
        if (!(await this.phonePeService.verifyWebhookAuth(authorization))) {
            this.logger.warn('Rejected PhonePe webhook with invalid Authorization header.');
            return { status: 'ignored' };
        }
        const merchantOrderId = body.payload?.merchantOrderId;
        if (!merchantOrderId) {
            return { status: 'ignored' };
        }
        if (body.payload.state === 'COMPLETED') {
            await this.handleSuccessFulfillment(merchantOrderId, body.payload.orderId, body.payload.amount / 100);
            return { status: 'ok' };
        }
        if (merchantOrderId.startsWith('PLAN-')) {
            const requestId = merchantOrderId.replace('PLAN-', '');
            if (body.payload.state === 'FAILED') {
                await this.prisma.farmerPlanPaymentRequest.updateMany({
                    where: { id: requestId, status: client_1.PlanPaymentStatus.PENDING },
                    data: { status: client_1.PlanPaymentStatus.REJECTED, rejectionReason: 'PhonePe payment failed or cancelled.' },
                });
            }
            return { status: 'ok' };
        }
        const order = await this.prisma.customerOrder.findFirst({
            where: {
                OR: [
                    { phonepeMerchantOrderId: merchantOrderId },
                    { orderNumber: merchantOrderId },
                ],
            },
        });
        if (!order) {
            this.logger.warn(`PhonePe webhook for unknown merchantOrderId: ${merchantOrderId}`);
            return { status: 'ignored' };
        }
        const nextStatus = body.payload.state === 'FAILED' ? client_1.OrderPaymentStatus.FAILED : client_1.OrderPaymentStatus.PENDING;
        if (order.paymentStatus !== nextStatus) {
            await this.prisma.customerOrder.update({
                where: { id: order.id },
                data: { paymentStatus: nextStatus, phonepePaymentState: body.payload.state },
            });
            if (nextStatus === client_1.OrderPaymentStatus.FAILED) {
                await this.notificationsService.create(order.customerId, client_1.NotificationType.SYSTEM, 'Payment failed', `Payment for order ${order.orderNumber} could not be completed. You can retry from My Orders.`, { orderId: order.id });
            }
        }
        return { status: 'ok' };
    }
    async handleSuccessFulfillment(merchantOrderId, phonepeOrderId, amountRupees) {
        if (merchantOrderId.startsWith('PLAN-')) {
            const requestId = merchantOrderId.replace('PLAN-', '');
            const planReq = await this.prisma.farmerPlanPaymentRequest.findUnique({
                where: { id: requestId },
                select: { amount: true },
            });
            if (!planReq) {
                this.logger.warn(`PhonePe plan request ${requestId} not found.`);
                return;
            }
            if (Number(planReq.amount) > 0 && amountRupees + 0.01 < Number(planReq.amount)) {
                this.logger.error(`PhonePe amount mismatch for ${merchantOrderId}: paid=${amountRupees}, expected=${planReq.amount}`);
                return;
            }
            await this.farmerPlanPaymentsService.fulfillPaymentRequest(requestId, `PHONEPE-${phonepeOrderId || 'PAID'}`);
            this.logger.log(`PhonePe plan payment ${requestId} fulfilled.`);
            return;
        }
        if (this.ordersService) {
            await this.ordersService.fulfillPaidOrder(merchantOrderId, {
                gatewayOrderId: merchantOrderId,
                state: 'COMPLETED',
                paidAmount: amountRupees,
                source: 'PHONEPE',
            });
            return;
        }
        const order = await this.prisma.customerOrder.findFirst({
            where: {
                OR: [
                    { phonepeMerchantOrderId: merchantOrderId },
                    { orderNumber: merchantOrderId },
                ],
            },
        });
        if (order && order.paymentStatus !== client_1.OrderPaymentStatus.PAID) {
            if (Number(order.totalAmount) > 0 && amountRupees + 0.01 < Number(order.totalAmount)) {
                this.logger.error(`PhonePe amount mismatch for order ${order.orderNumber}: paid=${amountRupees}, expected=${order.totalAmount}`);
                return;
            }
            await this.prisma.customerOrder.update({
                where: { id: order.id },
                data: {
                    paymentStatus: client_1.OrderPaymentStatus.PAID,
                    status: client_1.OrderStatus.CONFIRMED,
                    phonepePaymentState: 'COMPLETED',
                },
            });
            await this.prisma.subOrder.updateMany({
                where: { orderId: order.id },
                data: { orderStatus: client_1.SubOrderStatus.ACCEPTED },
            });
            if (this.referralsService && Number(order.totalAmount) > 0) {
                await this.referralsService
                    .creditLifetimeRoyalty(order.customerId, Number(order.totalAmount), 'STORE_PURCHASE', `ORDER-${order.id}`)
                    .catch((err) => this.logger.warn(`PhonePe lifetime royalty notice for ${order.orderNumber}: ${err?.message}`));
            }
            await this.notificationsService.create(order.customerId, client_1.NotificationType.SYSTEM, 'Payment received', `Payment for order ${order.orderNumber} was successful.`, { orderId: order.id });
        }
    }
};
exports.PhonePeWebhookController = PhonePeWebhookController;
__decorate([
    (0, common_1.Get)('status/:merchantOrderId'),
    __param(0, (0, common_1.Param)('merchantOrderId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PhonePeWebhookController.prototype, "getStatus", null);
__decorate([
    (0, common_1.Post)('webhook'),
    (0, common_1.HttpCode)(200),
    __param(0, (0, common_1.Headers)('authorization')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], PhonePeWebhookController.prototype, "handleWebhook", null);
exports.PhonePeWebhookController = PhonePeWebhookController = PhonePeWebhookController_1 = __decorate([
    (0, common_1.Controller)('payments/phonepe'),
    __param(3, (0, common_1.Inject)((0, common_1.forwardRef)(() => farmer_plan_payments_service_1.FarmerPlanPaymentsService))),
    __param(4, (0, common_1.Optional)()),
    __param(5, (0, common_1.Optional)()),
    __param(5, (0, common_1.Inject)((0, common_1.forwardRef)(() => orders_service_1.OrdersService))),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        phonepe_service_1.PhonePeService,
        notifications_service_1.NotificationsService,
        farmer_plan_payments_service_1.FarmerPlanPaymentsService,
        referrals_service_1.ReferralsService,
        orders_service_1.OrdersService])
], PhonePeWebhookController);
//# sourceMappingURL=phonepe-webhook.controller.js.map