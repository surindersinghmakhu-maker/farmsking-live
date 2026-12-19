"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var CashfreeService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CashfreeService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_service_1 = require("../prisma/prisma.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const farmer_plan_payments_service_1 = require("../farmer-plan-payments/farmer-plan-payments.service");
const orders_service_1 = require("../orders/orders.service");
const referrals_service_1 = require("../referrals/referrals.service");
const client_1 = require("@prisma/client");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const tax_compliance_util_1 = require("../../common/utils/tax-compliance.util");
const crypto = __importStar(require("crypto"));
let CashfreeService = CashfreeService_1 = class CashfreeService {
    constructor(configService, prisma, farmerPlanPaymentsService, referralsService, appSettingsService, ordersService) {
        this.configService = configService;
        this.prisma = prisma;
        this.farmerPlanPaymentsService = farmerPlanPaymentsService;
        this.referralsService = referralsService;
        this.appSettingsService = appSettingsService;
        this.ordersService = ordersService;
        this.logger = new common_1.Logger(CashfreeService_1.name);
        this.appId = this.configService.get('CASHFREE_APP_ID') || '';
        this.secretKey = this.configService.get('CASHFREE_SECRET_KEY') || '';
        const env = this.configService.get('CASHFREE_ENV') || 'SANDBOX';
        this.baseUrl = env.toUpperCase() === 'PRODUCTION'
            ? 'https://api.cashfree.com/pg'
            : 'https://sandbox.cashfree.com/pg';
    }
    async getConfig() {
        let providerCfg = null;
        try {
            const integrations = await this.appSettingsService?.getIntegrations();
            providerCfg = integrations?.gateway?.providers?.cashfree;
        }
        catch {
        }
        const appId = (providerCfg?.appId || this.appId || '').trim();
        const secretKey = (providerCfg?.secretKey || this.secretKey || '').trim();
        const envRaw = (providerCfg?.env || this.configService.get('CASHFREE_ENV') || 'SANDBOX').toUpperCase();
        const isProduction = envRaw === 'PRODUCTION' && !!appId && !appId.startsWith('TEST');
        return {
            appId,
            secretKey,
            isProduction,
            baseUrl: isProduction ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
            subBaseUrl: isProduction ? 'https://api.cashfree.com/sub' : 'https://sandbox.cashfree.com/sub',
            checkoutBaseUrl: isProduction ? 'https://payments.cashfree.com/order/#' : 'https://payments-test.cashfree.com/order/#',
        };
    }
    getCheckoutBaseUrl() {
        const env = this.configService.get('CASHFREE_ENV') || 'SANDBOX';
        const isSandbox = env.toUpperCase() !== 'PRODUCTION' || !this.appId || this.appId.startsWith('TEST');
        return isSandbox
            ? 'https://payments-test.cashfree.com/order/#'
            : 'https://payments.cashfree.com/order/#';
    }
    async getDynamicHeaders(cfg) {
        const resolved = cfg ?? (await this.getConfig());
        if (!resolved.appId || !resolved.secretKey) {
            throw new common_1.BadRequestException('Cashfree credentials are not configured.');
        }
        return {
            'x-client-id': resolved.appId,
            'x-client-secret': resolved.secretKey,
            'x-api-version': '2023-08-01',
            'Content-Type': 'application/json',
        };
    }
    getHeaders() {
        return {
            'x-client-id': this.appId,
            'x-client-secret': this.secretKey,
            'x-api-version': '2023-08-01',
            'Content-Type': 'application/json',
        };
    }
    async createOrderForCaller(user, dto) {
        const orderId = String(dto.orderId || '').trim();
        if (!orderId) {
            throw new common_1.BadRequestException('Order ID is required.');
        }
        const isStaff = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN);
        let authoritativeAmount = 0;
        if (orderId.startsWith('PLAN-')) {
            const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
                where: { id: orderId.replace('PLAN-', '') },
                select: { farmerId: true, amount: true, status: true },
            });
            if (!req)
                throw new common_1.NotFoundException('Plan payment request not found.');
            if (!isStaff && req.farmerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized payment request access.');
            if (req.status === client_1.PlanPaymentStatus.CONFIRMED)
                throw new common_1.BadRequestException('This payment has already been confirmed.');
            authoritativeAmount = Number(req.amount);
        }
        else if (orderId.startsWith('GCARD-')) {
            const req = await this.prisma.gardenerPlanPaymentRequest.findUnique({
                where: { id: orderId.replace('GCARD-', '') },
                select: { gardenerId: true, amount: true, status: true },
            });
            if (!req)
                throw new common_1.NotFoundException('Garden Card payment request not found.');
            if (!isStaff && req.gardenerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized payment request access.');
            if (req.status === client_1.PlanPaymentStatus.CONFIRMED)
                throw new common_1.BadRequestException('This payment has already been confirmed.');
            authoritativeAmount = Number(req.amount);
        }
        else if (orderId.startsWith('WALLET-')) {
            const walletMatch = /^WALLET-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i.exec(orderId);
            const ownerId = walletMatch?.[1];
            if (!ownerId || (!isStaff && ownerId !== user.id)) {
                throw new common_1.ForbiddenException('You can only create a wallet recharge for your own account.');
            }
            const reqAmt = Number(dto.amount ?? 0);
            if (!Number.isFinite(reqAmt) || reqAmt < 1 || reqAmt > 100000) {
                throw new common_1.BadRequestException('Wallet top-up amount must be between ₹1 and ₹1,00,000.');
            }
            authoritativeAmount = Number(reqAmt.toFixed(2));
        }
        else {
            const order = await this.prisma.customerOrder.findUnique({
                where: { orderNumber: orderId },
                select: { customerId: true, totalAmount: true, paymentStatus: true },
            });
            if (!order)
                throw new common_1.NotFoundException('Store order not found.');
            if (!isStaff && order.customerId !== user.id)
                throw new common_1.ForbiddenException('Unauthorized order payment access.');
            if (order.paymentStatus === client_1.OrderPaymentStatus.PAID)
                throw new common_1.BadRequestException('Order is already paid.');
            authoritativeAmount = Number(order.totalAmount);
        }
        if (!Number.isFinite(authoritativeAmount) || authoritativeAmount <= 0) {
            throw new common_1.BadRequestException('Payable order amount must be greater than zero.');
        }
        return this.createStandardOrder({
            orderId,
            amount: authoritativeAmount,
            customerId: user.id,
            customerPhone: dto.customerPhone || user.mobile,
            customerName: dto.customerName || user.name,
        });
    }
    async createVendorOnCashfree(dto) {
        const endpoint = `${this.baseUrl}/easy-split/vendors`;
        const payload = {
            vendor_id: dto.vendorId,
            status: 'ACTIVE',
            name: dto.name,
            email: dto.email,
            phone: dto.phone,
            verify_account: true,
            bank_details: dto.bankAccountNo && dto.bankIfsc ? {
                account_number: dto.bankAccountNo,
                account_holder: dto.bankAccountHolderName || dto.name,
                ifsc: dto.bankIfsc,
            } : undefined,
            upi_details: dto.upiId ? {
                vpa: dto.upiId,
                account_holder: dto.name,
            } : undefined,
            kyc_details: dto.gstin ? {
                gstin: dto.gstin,
            } : undefined,
        };
        try {
            this.logger.log(`Creating Cashfree Vendor: ${dto.vendorId}`);
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(payload),
            });
            const resData = await response.json();
            if (!response.ok) {
                this.logger.error(`Cashfree Vendor Creation Failed: ${JSON.stringify(resData)}`);
                if (resData?.code === 'vendor_already_exists') {
                    return { vendor_id: dto.vendorId, status: 'EXISTS' };
                }
                throw new common_1.BadRequestException(resData?.message || 'Cashfree Vendor registration failed.');
            }
            await this.prisma.sellerStore.updateMany({
                where: { id: dto.vendorId },
                data: { cashfreeVendorId: resData.vendor_id || dto.vendorId },
            });
            return resData;
        }
        catch (error) {
            this.logger.error('Error calling Cashfree Vendor API:', error);
            throw new common_1.InternalServerErrorException(error.message || 'Cashfree API error');
        }
    }
    async createSplitOrder(dto) {
        const endpoint = `${this.baseUrl}/orders`;
        const rawSplits = dto.splits.map((split) => {
            const calc = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                grossAmount: split.itemSubtotal,
                gstPercentage: Number(split.gstPercentage || 0),
                commissionPercent: Number(split.commissionRate ?? 8.0),
                isSellerGstRegistered: Boolean(split.isGstRegistered),
            });
            return {
                vendor_id: split.cashfreeVendorId,
                amount: calc.netSellerPayout,
            };
        });
        const totalVendorSplits = rawSplits.reduce((s, x) => s + x.amount, 0);
        const scaleFactor = totalVendorSplits > dto.amount && totalVendorSplits > 0 ? dto.amount / totalVendorSplits : 1;
        const orderSplits = rawSplits
            .map((s) => ({
            vendor_id: s.vendor_id,
            amount: Number((s.amount * scaleFactor).toFixed(2)),
            percentage: undefined,
        }))
            .filter((s) => s.amount > 0);
        const payload = {
            order_id: dto.orderId,
            order_amount: dto.amount,
            order_currency: 'INR',
            customer_details: {
                customer_id: dto.customerId,
                customer_name: dto.customerName || 'FarmsKing Customer',
                customer_phone: dto.customerPhone,
            },
            order_splits: orderSplits.length > 0 ? orderSplits : undefined,
            order_meta: {
                return_url: `${(process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '')}/order-status?order_id={order_id}`,
                notify_url: `${(process.env.BACKEND_URL || process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '')}/api/v1/cashfree/webhook`,
            },
        };
        try {
            this.logger.log(`Creating Cashfree Order: ${dto.orderId}`);
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(payload),
            });
            const resData = await response.json();
            if (!response.ok) {
                this.logger.error(`Cashfree Order Creation Failed: ${JSON.stringify(resData)}`);
                throw new common_1.BadRequestException(resData?.message || 'Cashfree Order creation failed.');
            }
            return {
                orderId: resData.order_id,
                paymentSessionId: resData.payment_session_id,
                paymentLink: `${this.getCheckoutBaseUrl()}${resData.payment_session_id}`,
                orderStatus: resData.order_status,
            };
        }
        catch (error) {
            this.logger.error('Error creating Cashfree split order:', error);
            throw new common_1.InternalServerErrorException(error.message || 'Cashfree Split Order creation failed.');
        }
    }
    async createStandardOrder(dto) {
        const endpoint = `${this.baseUrl}/orders`;
        const payload = {
            order_id: dto.orderId,
            order_amount: dto.amount,
            order_currency: 'INR',
            customer_details: {
                customer_id: dto.customerId,
                customer_name: dto.customerName || 'FarmsKing User',
                customer_phone: dto.customerPhone || '9999999999',
            },
            order_meta: {
                return_url: `${(process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '')}/payment-status?order_id={order_id}`,
                notify_url: `${(process.env.BACKEND_URL || 'https://api.farmsking.in').replace(/\/$/, '')}/api/v1/cashfree/webhook`,
            },
        };
        try {
            this.logger.log(`Creating Cashfree Standard Order: ${dto.orderId}`);
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(payload),
            });
            const resData = await response.json();
            if (!response.ok) {
                this.logger.error(`Cashfree Order Creation Failed: ${JSON.stringify(resData)}`);
                throw new common_1.BadRequestException(resData?.message || 'Cashfree Order creation failed.');
            }
            return {
                orderId: resData.order_id,
                paymentSessionId: resData.payment_session_id,
                paymentLink: `${this.getCheckoutBaseUrl()}${resData.payment_session_id}`,
                orderStatus: resData.order_status,
            };
        }
        catch (error) {
            this.logger.error('Error creating Cashfree standard order:', error);
            throw new common_1.InternalServerErrorException(error.message || 'Cashfree Order creation failed.');
        }
    }
    async createSubscription(dto) {
        const subBaseUrl = this.baseUrl.includes('sandbox')
            ? 'https://sandbox.cashfree.com/sub'
            : 'https://api.cashfree.com/sub';
        const payload = {
            subscriptionId: dto.subscriptionId,
            planId: `PLAN_${(dto.planName || 'VIP').toUpperCase().replace(/\s+/g, '_')}`,
            customerName: dto.customerName || 'FarmsKing Farmer',
            customerPhone: dto.customerPhone || '9999999999',
            customerEmail: dto.customerEmail || 'farmskingindia@gmail.com',
            authModes: ['UPI', 'ENACH', 'CARD'],
            amount: dto.amount,
            returnUrl: `https://farmsking.in/payment-status?sub_id={sub_id}`,
            notificationChannels: ['SMS', 'EMAIL'],
        };
        try {
            this.logger.log(`Creating Cashfree Recurring Subscription: ${dto.subscriptionId}`);
            const response = await fetch(`${subBaseUrl}/subscriptions`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(payload),
            });
            const resData = await response.json();
            if (!response.ok) {
                this.logger.warn(`Cashfree direct Subscriptions API status ${response.status}. Falling back to standard PG checkout.`);
                const stdOrder = await this.createStandardOrder({
                    orderId: dto.subscriptionId,
                    amount: dto.amount,
                    customerId: dto.customerId,
                    customerPhone: dto.customerPhone,
                    customerName: dto.customerName,
                });
                return {
                    subscriptionId: dto.subscriptionId,
                    paymentSessionId: stdOrder.paymentSessionId,
                    subscriptionLink: `https://payments.cashfree.com/order/#${stdOrder.paymentSessionId}`,
                };
            }
            return {
                subscriptionId: resData.subscriptionId || dto.subscriptionId,
                paymentSessionId: resData.paymentSessionId || null,
                subscriptionLink: resData.authLink || resData.subscriptionLink || `https://payments.cashfree.com/subscriptions/${resData.subscriptionId || dto.subscriptionId}`,
            };
        }
        catch (error) {
            this.logger.warn('Cashfree subscription creation fallback to standard order:', error?.message);
            const stdOrder = await this.createStandardOrder({
                orderId: dto.subscriptionId,
                amount: dto.amount,
                customerId: dto.customerId,
                customerPhone: dto.customerPhone,
                customerName: dto.customerName,
            });
            return {
                subscriptionId: dto.subscriptionId,
                paymentSessionId: stdOrder.paymentSessionId,
                subscriptionLink: `https://payments.cashfree.com/order/#${stdOrder.paymentSessionId}`,
            };
        }
    }
    async verifyPayment(orderId, caller) {
        const isAdmin = caller ? (0, auth_user_util_1.hasActiveRole)(caller, client_1.Role.ADMIN) || (0, auth_user_util_1.hasActiveRole)(caller, client_1.Role.SUPER_ADMIN) : false;
        if (caller && !isAdmin) {
            if (orderId.startsWith('WALLET-')) {
                const walletMatch = /^WALLET-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i.exec(orderId);
                const ownerId = walletMatch?.[1];
                if (!ownerId || ownerId !== caller.id) {
                    throw new common_1.ForbiddenException('You can only verify your own wallet top-up order.');
                }
            }
            else if (orderId.startsWith('PLAN-')) {
                const req = await this.prisma.farmerPlanPaymentRequest.findUnique({
                    where: { id: orderId.replace('PLAN-', '') },
                    select: { farmerId: true },
                });
                if (!req || req.farmerId !== caller.id) {
                    throw new common_1.ForbiddenException('You can only verify your own plan payment order.');
                }
            }
            else if (orderId.startsWith('GCARD-')) {
                const req = await this.prisma.gardenerPlanPaymentRequest.findUnique({
                    where: { id: orderId.replace('GCARD-', '') },
                    select: { gardenerId: true },
                });
                if (!req || req.gardenerId !== caller.id) {
                    throw new common_1.ForbiddenException('You can only verify your own garden card payment order.');
                }
            }
            else if (!orderId.startsWith('DOC-')) {
                const order = await this.prisma.customerOrder.findUnique({
                    where: { orderNumber: orderId },
                    select: { customerId: true },
                });
                if (!order || order.customerId !== caller.id) {
                    throw new common_1.ForbiddenException('You can only verify your own order payment.');
                }
            }
        }
        const endpoint = `${this.baseUrl}/orders/${orderId}`;
        try {
            const response = await fetch(endpoint, {
                method: 'GET',
                headers: this.getHeaders(),
            });
            const resData = await response.json();
            if (!response.ok) {
                throw new common_1.BadRequestException(resData?.message || 'Failed to verify Cashfree order');
            }
            if (resData.order_status === 'PAID') {
                if (orderId.startsWith('PLAN-')) {
                    await this.handlePlanPaymentSuccess(orderId, resData);
                }
                else if (orderId.startsWith('GCARD-')) {
                    await this.handleGardenerPlanPaymentSuccess(orderId, resData);
                }
                else if (orderId.startsWith('WALLET-')) {
                    await this.handleWalletTopupSuccess(orderId, resData);
                }
                else if (orderId.startsWith('DOC-')) {
                    await this.handleDoctorConsultationSuccess(orderId);
                }
                else {
                    await this.handlePaymentSuccess(orderId, resData);
                }
            }
            return resData;
        }
        catch (error) {
            if (error instanceof common_1.ForbiddenException || error instanceof common_1.BadRequestException) {
                throw error;
            }
            this.logger.error(`Error verifying Cashfree order ${orderId}:`, error);
            throw new common_1.InternalServerErrorException('Error verifying payment status');
        }
    }
    async handlePaymentSuccess(orderId, cashfreeData) {
        const order = await this.prisma.customerOrder.findUnique({
            where: { orderNumber: orderId },
            include: {
                items: {
                    include: {
                        sellerStore: true,
                        product: {
                            select: {
                                gstPercentage: true,
                            },
                        },
                    },
                },
            },
        });
        if (!order) {
            this.logger.warn(`Order ${orderId} not found in database for payment confirmation.`);
            return;
        }
        const paidAmount = Number(cashfreeData?.order_amount ?? 0);
        const expectedAmount = Number(order.totalAmount ?? 0);
        if (expectedAmount > 0 && paidAmount + 0.01 < expectedAmount) {
            this.logger.error(`Cashfree amount mismatch for order ${orderId}: paid=${paidAmount}, expected=${expectedAmount}`);
            throw new common_1.BadRequestException('Paid amount does not match the order total.');
        }
        await this.prisma.customerOrder.update({
            where: { id: order.id },
            data: {
                paymentStatus: client_1.OrderPaymentStatus.PAID,
                phonepeMerchantOrderId: cashfreeData?.order_id || orderId,
                phonepePaymentState: cashfreeData?.order_status || 'PAID',
            },
        });
        const sellerMap = new Map();
        for (const item of order.items) {
            if (!item.sellerStoreId)
                continue;
            const subtotal = Number(item.subtotal || Number(item.price) * item.quantity);
            const existing = sellerMap.get(item.sellerStoreId) || { storeId: item.sellerStoreId, subtotal: 0, items: [] };
            existing.subtotal += subtotal;
            existing.items.push(item);
            sellerMap.set(item.sellerStoreId, existing);
        }
        for (const [sellerStoreId, data] of sellerMap.entries()) {
            const store = await this.prisma.sellerStore.findUnique({ where: { id: sellerStoreId } });
            const commissionRate = Number(store?.commissionRate ?? 8.0);
            const isGstRegistered = (0, tax_compliance_util_1.isValidGstin)(store?.gstin);
            let totalCommission = 0;
            let totalCommissionGst = 0;
            let totalTcs = 0;
            let netPayoutAmount = 0;
            for (const item of data.items) {
                const itemSubtotal = Number(item.subtotal || Number(item.price) * item.quantity);
                const gstPct = Number(item.product?.gstPercentage || 0);
                const calc = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                    grossAmount: itemSubtotal,
                    gstPercentage: gstPct,
                    commissionPercent: commissionRate,
                    isSellerGstRegistered: isGstRegistered,
                });
                totalCommission += calc.commissionAmount;
                totalCommissionGst += calc.commissionGstAmount;
                totalTcs += calc.tcsAmount;
                netPayoutAmount += calc.netSellerPayout;
            }
            const payoutStatus = client_1.SellerPayoutStatus.PENDING;
            const payoutRefNo = `PAY-${order.orderNumber}-${sellerStoreId.substring(0, 6)}`;
            const payoutRecord = await this.prisma.sellerPayout.upsert({
                where: { payoutRefNo },
                create: {
                    sellerStoreId,
                    payoutRefNo,
                    totalGrossAmount: Number(data.subtotal.toFixed(2)),
                    totalCommissionAmount: Number(totalCommission.toFixed(2)),
                    commissionGstAmount: Number(totalCommissionGst.toFixed(2)),
                    totalTcsAmount: Number(totalTcs.toFixed(2)),
                    netPayoutAmount: Number(netPayoutAmount.toFixed(2)),
                    status: payoutStatus,
                    paidAt: null,
                },
                update: {
                    status: payoutStatus,
                },
            });
            for (const item of data.items) {
                const itemSubtotal = Number(item.subtotal || Number(item.price) * item.quantity);
                const gstPct = Number(item.product?.gstPercentage || 0);
                const calc = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                    grossAmount: itemSubtotal,
                    gstPercentage: gstPct,
                    commissionPercent: commissionRate,
                    isSellerGstRegistered: isGstRegistered,
                });
                await this.prisma.customerOrderItem.update({
                    where: { id: item.id },
                    data: {
                        subtotal: itemSubtotal,
                        commissionAmount: calc.commissionAmount,
                        tcsAmount: calc.tcsAmount,
                        sellerPayoutAmount: calc.netSellerPayout,
                        sellerPayoutId: payoutRecord.id,
                    },
                });
            }
        }
        if (this.referralsService && Number(order.totalAmount) > 0) {
            await this.referralsService
                .creditLifetimeRoyalty(order.customerId, Number(order.totalAmount), 'STORE_PURCHASE', `ORDER-${order.id}`)
                .catch((err) => this.logger.warn(`Cashfree lifetime royalty notice for ${order.orderNumber}: ${err?.message}`));
        }
    }
    async handleWebhook(body, signature, timestamp, rawBody) {
        if (!this.secretKey || this.secretKey === 'TEST_SECRET_KEY') {
            throw new common_1.UnauthorizedException('Cashfree webhook secret is not configured.');
        }
        if (!signature || !timestamp || !rawBody) {
            throw new common_1.UnauthorizedException('Missing Cashfree webhook signature headers.');
        }
        const signedPayload = `${timestamp}${rawBody}`;
        const expected = crypto.createHmac('sha256', this.secretKey).update(signedPayload).digest('base64');
        const expectedBuf = Buffer.from(expected, 'utf8');
        const signatureBuf = Buffer.from(signature, 'utf8');
        if (expectedBuf.length !== signatureBuf.length || !crypto.timingSafeEqual(expectedBuf, signatureBuf)) {
            throw new common_1.UnauthorizedException('Invalid Cashfree webhook signature.');
        }
        this.logger.log(`Cashfree Webhook received: ${JSON.stringify(body)}`);
        const orderId = body?.data?.order?.order_id;
        if (!orderId || typeof orderId !== 'string' || !/^[A-Za-z0-9_-]{3,80}$/.test(orderId)) {
            return { status: 'IGNORED' };
        }
        try {
            const endpoint = `${this.baseUrl}/orders/${orderId}`;
            const response = await fetch(endpoint, {
                method: 'GET',
                headers: this.getHeaders(),
            });
            const resData = await response.json();
            if (!response.ok || resData.order_status !== 'PAID') {
                this.logger.warn(`Cashfree Webhook Spoof Attempt or Not Paid: ${orderId}`);
                return { status: 'VERIFICATION_FAILED_OR_NOT_PAID' };
            }
            if (orderId.startsWith('PLAN-')) {
                await this.handlePlanPaymentSuccess(orderId, resData);
            }
            else if (orderId.startsWith('GCARD-')) {
                await this.handleGardenerPlanPaymentSuccess(orderId, resData);
            }
            else if (orderId.startsWith('WALLET-')) {
                await this.handleWalletTopupSuccess(orderId, resData);
            }
            else if (orderId.startsWith('DOC-')) {
                await this.handleDoctorConsultationSuccess(orderId);
            }
            else {
                await this.handlePaymentSuccess(orderId, resData);
            }
            return { status: 'SUCCESS' };
        }
        catch (e) {
            if (e instanceof common_1.UnauthorizedException)
                throw e;
            this.logger.error(`Cashfree Webhook verification failed for ${orderId}: ${e.message}`);
            return { status: 'ERROR' };
        }
    }
    async handleWalletTopupSuccess(orderId, cashfreeData) {
        const uuidMatch = /^WALLET-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:-(\d+))?/i.exec(orderId);
        const parts = orderId.split('-');
        const userId = uuidMatch?.[1] || (parts.length >= 3 ? parts.slice(1, -1).join('-') : '');
        const amount = Number(cashfreeData?.order_amount || (uuidMatch?.[2] ?? parts[parts.length - 1]));
        if (!userId || !Number.isFinite(amount) || amount <= 0) {
            return;
        }
        const orderMarker = `(Order: ${orderId})`;
        await this.prisma.$transaction(async (tx) => {
            const existingCredit = await tx.walletTransaction.findFirst({
                where: {
                    userId,
                    reason: { contains: orderMarker },
                },
                select: { id: true },
            });
            if (existingCredit) {
                return;
            }
            const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
            if (!user)
                return;
            await tx.walletTransaction.create({
                data: {
                    userId,
                    amount,
                    type: 'CREDIT',
                    reason: `Cashfree Online Wallet Recharge ₹${amount} ${orderMarker}`,
                },
            });
        });
    }
    async handleDoctorConsultationSuccess(orderId) {
        this.logger.log(`Doctor consultation payment confirmed for order: ${orderId}`);
    }
    async handlePlanPaymentSuccess(orderId, cashfreeData) {
        const requestId = orderId.replace('PLAN-', '');
        const request = await this.prisma.farmerPlanPaymentRequest.findUnique({
            where: { id: requestId },
            select: { amount: true },
        });
        if (!request) {
            this.logger.warn(`Cashfree plan payment request ${requestId} not found.`);
            return;
        }
        const paidAmount = Number(cashfreeData?.order_amount ?? 0);
        if (Number(request.amount) > 0 && paidAmount + 0.01 < Number(request.amount)) {
            this.logger.error(`Cashfree amount mismatch for ${orderId}: paid=${paidAmount}, expected=${request.amount}`);
            throw new common_1.BadRequestException('Paid amount does not match plan fee.');
        }
        await this.farmerPlanPaymentsService?.fulfillPaymentRequest(requestId, 'CASHFREE-AUTO');
    }
    async handleGardenerPlanPaymentSuccess(orderId, cashfreeData) {
        const requestId = orderId.replace('GCARD-', '');
        const request = await this.prisma.gardenerPlanPaymentRequest.findUnique({
            where: { id: requestId },
        });
        if (!request || request.status !== 'PENDING')
            return;
        const paidAmount = Number(cashfreeData?.order_amount ?? 0);
        if (Number(request.amount) > 0 && paidAmount + 0.01 < Number(request.amount)) {
            this.logger.error(`Cashfree amount mismatch for ${orderId}: paid=${paidAmount}, expected=${request.amount}`);
            throw new common_1.BadRequestException('Paid amount does not match Garden Card fee.');
        }
        const settings = this.appSettingsService ? await this.appSettingsService.get().catch(() => null) : null;
        const fullPlanPrice = settings
            ? Number(request.plan === 'VIP' ? settings.gardenerVipCardPrice : settings.gardenerProCardPrice)
            : Number(request.amount);
        const walletPointsUsed = Math.max(0, Number((fullPlanPrice - Number(request.amount)).toFixed(2)));
        await this.prisma.$transaction(async (tx) => {
            if (walletPointsUsed > 0) {
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${request.gardenerId} FOR UPDATE`;
                const [credits, debits] = await Promise.all([
                    tx.walletTransaction.aggregate({ where: { userId: request.gardenerId, type: 'CREDIT' }, _sum: { amount: true } }),
                    tx.walletTransaction.aggregate({ where: { userId: request.gardenerId, type: 'DEBIT' }, _sum: { amount: true } }),
                ]);
                const bal = Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0);
                if (bal + 0.0001 < walletPointsUsed) {
                    throw new common_1.BadRequestException('Insufficient wallet points balance to activate Gardener plan.');
                }
                await tx.walletTransaction.create({
                    data: {
                        userId: request.gardenerId,
                        type: 'DEBIT',
                        amount: walletPointsUsed,
                        reason: `Gardener ${request.plan} Plan activation (${walletPointsUsed} Pts, 1 Pt = ₹1)`,
                    },
                });
            }
            await tx.gardenerPlanPaymentRequest.update({
                where: { id: requestId },
                data: { status: client_1.PlanPaymentStatus.CONFIRMED, paidAt: new Date() },
            });
            const now = new Date();
            const existingPlan = await tx.gardenerPlan.findUnique({ where: { gardenerId: request.gardenerId } });
            const baseEnd = existingPlan?.endDate && existingPlan.endDate > now ? existingPlan.endDate : now;
            const nextEndDate = new Date(baseEnd.getTime() + 365 * 24 * 60 * 60 * 1000);
            await tx.gardenerPlan.upsert({
                where: { gardenerId: request.gardenerId },
                create: {
                    gardenerId: request.gardenerId,
                    plan: request.plan,
                    startDate: now,
                    endDate: nextEndDate,
                    expiredAt: null,
                },
                update: {
                    plan: request.plan,
                    startDate: now,
                    endDate: nextEndDate,
                    expiredAt: null,
                },
            });
            const gardener = await tx.user.findUnique({ where: { id: request.gardenerId } });
            const address = gardener ? [gardener.village, gardener.district, gardener.state, gardener.pincode].filter(Boolean).join(', ') : 'Registered Address';
            if (gardener && (0, auth_user_util_1.hasActiveRole)(gardener, client_1.Role.GARDENER)) {
                const giftOrderNumber = `GIFT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
                await tx.customerOrder.create({
                    data: {
                        customerId: request.gardenerId,
                        orderNumber: giftOrderNumber,
                        totalAmount: 0,
                        discountAmount: request.amount,
                        deliveryAddress: address,
                        paymentMode: client_1.OrderPaymentMode.ONLINE,
                        paymentStatus: 'PAID',
                        items: {
                            create: [
                                {
                                    productName: `Flower Seeds Gift Pack (${request.plan} Plan Offer)`,
                                    quantity: 1,
                                    price: request.amount,
                                    sellerStoreId: null,
                                    subtotal: request.amount,
                                }
                            ]
                        }
                    }
                });
            }
        });
        if (Number(request.amount) > 0 && this.referralsService) {
            await this.referralsService
                .creditLifetimeRoyalty(request.gardenerId, Number(request.amount), 'PLAN_PURCHASE', `GCARD-${requestId}`)
                .catch((err) => this.logger.warn(`Lifetime royalty skip GCARD-${requestId}: ${err?.message}`));
        }
    }
};
exports.CashfreeService = CashfreeService;
exports.CashfreeService = CashfreeService = CashfreeService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Optional)()),
    __param(2, (0, common_1.Inject)((0, common_1.forwardRef)(() => farmer_plan_payments_service_1.FarmerPlanPaymentsService))),
    __param(3, (0, common_1.Optional)()),
    __param(4, (0, common_1.Optional)()),
    __param(4, (0, common_1.Inject)((0, common_1.forwardRef)(() => app_settings_service_1.AppSettingsService))),
    __param(5, (0, common_1.Optional)()),
    __param(5, (0, common_1.Inject)((0, common_1.forwardRef)(() => orders_service_1.OrdersService))),
    __metadata("design:paramtypes", [config_1.ConfigService,
        prisma_service_1.PrismaService,
        farmer_plan_payments_service_1.FarmerPlanPaymentsService,
        referrals_service_1.ReferralsService,
        app_settings_service_1.AppSettingsService,
        orders_service_1.OrdersService])
], CashfreeService);
//# sourceMappingURL=cashfree.service.js.map