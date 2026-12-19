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
exports.OrdersService = void 0;
exports.extractOrderRecipient = extractOrderRecipient;
const email_service_1 = require("../email/email.service");
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
const sms_service_1 = require("../sms/sms.service");
const referrals_service_1 = require("../referrals/referrals.service");
const crypto_1 = require("crypto");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const coupons_service_1 = require("../coupons/coupons.service");
const wallet_service_1 = require("../wallet/wallet.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const phonepe_service_1 = require("../phonepe/phonepe.service");
const shiprocket_service_1 = require("../shiprocket/shiprocket.service");
const cashfree_service_1 = require("../cashfree/cashfree.service");
const auth_user_util_1 = require("../../common/utils/auth-user.util");
const upi_util_1 = require("../../common/utils/upi.util");
const tax_compliance_util_1 = require("../../common/utils/tax-compliance.util");
const billing_service_1 = require("./billing.service");
const DETAIL_INCLUDE = {
    items: { include: { product: { select: { id: true, name: true, imageUrl: true, categorySlug: true, weightKg: true, isCodAllowed: true, gstPercentage: true, hsnCode: true } }, sellerStore: true } },
    subOrders: { include: { sellerStore: { select: { id: true, storeName: true, slug: true, sellerType: true, rtoBearer: true, rtoSharedVendorRatio: true, gstin: true, commissionRate: true } } } },
    customer: { select: { id: true, name: true, mobile: true, state: true } },
    packedBy: { select: { id: true, name: true } },
    dispatchedBy: { select: { id: true, name: true } },
};
function extractOrderRecipient(deliveryAddress, customerUser) {
    let recipientName = customerUser?.name || 'Valued Customer';
    let recipientMobile = customerUser?.mobile || '';
    if (deliveryAddress) {
        const nameMatch = deliveryAddress.match(/Name:\s*([^,\n]+)/i);
        if (nameMatch && nameMatch[1].trim()) {
            recipientName = nameMatch[1].trim();
        }
        const mobileMatch = deliveryAddress.match(/Mobile:\s*([0-9]{10})/i);
        if (mobileMatch && mobileMatch[1].trim()) {
            recipientMobile = mobileMatch[1].trim();
        }
    }
    return { recipientName, recipientMobile };
}
function generateOrderNumber() {
    return `ORD-${Date.now().toString(36).toUpperCase()}-${(0, crypto_1.randomBytes)(2).toString('hex').toUpperCase()}`;
}
let OrdersService = class OrdersService {
    constructor(prisma, notificationsService, couponsService, walletService, appSettingsService, phonePeService, shiprocketService, cashfreeService, billingService, emailService, whatsappBotService, smsService, referralsService) {
        this.prisma = prisma;
        this.notificationsService = notificationsService;
        this.couponsService = couponsService;
        this.walletService = walletService;
        this.appSettingsService = appSettingsService;
        this.phonePeService = phonePeService;
        this.shiprocketService = shiprocketService;
        this.cashfreeService = cashfreeService;
        this.billingService = billingService;
        this.emailService = emailService;
        this.whatsappBotService = whatsappBotService;
        this.smsService = smsService;
        this.referralsService = referralsService;
    }
    resolveEffectiveUnitPrice(product, quantity) {
        const unitPrice = Number(product.price);
        const isWholesale = product.bulkDiscountMinQty &&
            product.bulkDiscountPercentage &&
            quantity >= product.bulkDiscountMinQty;
        const effective = isWholesale
            ? unitPrice * (1 - Number(product.bulkDiscountPercentage) / 100)
            : unitPrice;
        return Number(effective.toFixed(2));
    }
    resolveStoreCommissionRate(product, store, categoryCommissions) {
        if (product?.commissionOverridePercentage != null) {
            return Number(product.commissionOverridePercentage);
        }
        const catSlug = String(product?.categorySlug || product?.category || '').toLowerCase();
        if (categoryCommissions && typeof categoryCommissions === 'object') {
            if ((catSlug.includes('fertilizer') || catSlug.includes('khad')) && categoryCommissions.fertilizer != null) {
                return Number(categoryCommissions.fertilizer);
            }
            if (catSlug.includes('seed') && categoryCommissions.seeds != null) {
                return Number(categoryCommissions.seeds);
            }
            if ((catSlug.includes('pesticide') || catSlug.includes('spray')) && categoryCommissions.spray != null) {
                return Number(categoryCommissions.spray);
            }
            if ((catSlug.includes('plant') || catSlug.includes('garden')) && categoryCommissions.livePlants != null) {
                return Number(categoryCommissions.livePlants);
            }
            if (catSlug.includes('feed') && categoryCommissions.feed != null) {
                return Number(categoryCommissions.feed);
            }
        }
        return Number(store?.commissionRate ?? 8.0);
    }
    async getCategoryCommissionsMap(storeIds) {
        const map = new Map();
        if (storeIds.length === 0)
            return map;
        try {
            const rows = await this.prisma.$queryRaw(client_1.Prisma.sql `SELECT "id", "categoryCommissions" FROM "seller_stores" WHERE "id" IN (${client_1.Prisma.join(storeIds)})`);
            for (const r of rows) {
                if (r.categoryCommissions && typeof r.categoryCommissions === 'object') {
                    map.set(r.id, r.categoryCommissions);
                }
            }
        }
        catch {
        }
        return map;
    }
    isOrderStaff(user) {
        return ((0, auth_user_util_1.hasActiveRole)(user, client_1.Role.ADMIN) ||
            (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SUPER_ADMIN) ||
            (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.MANAGER) ||
            (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.OPERATOR));
    }
    async create(customer, dto) {
        const isStaff = this.isOrderStaff(customer);
        const targetCustomerId = (isStaff && dto.customerId) ? dto.customerId : customer.id;
        const productIds = dto.items.map((i) => i.productId);
        const products = await this.prisma.product.findMany({
            where: { id: { in: productIds }, isActive: true },
            include: { sellerStore: true },
        });
        const productMap = new Map(products.map((p) => [p.id, p]));
        let totalWeightKg = 0;
        let anyCodDisabled = false;
        const customerUser = await this.prisma.user.findUnique({ where: { id: targetCustomerId } });
        if (!customerUser) {
            throw new common_1.NotFoundException(`Customer account not found.`);
        }
        for (const item of dto.items) {
            const product = productMap.get(item.productId);
            if (!product) {
                throw new common_1.NotFoundException(`Product ${item.productId} not found or unavailable.`);
            }
            if (product.stockQty < item.quantity) {
                throw new common_1.BadRequestException(`Not enough stock for "${product.name}" (available: ${product.stockQty}).`);
            }
            const itemWeight = (product.weightKg || 0.5) * item.quantity;
            totalWeightKg += itemWeight;
            if (!product.isCodAllowed) {
                anyCodDisabled = true;
            }
        }
        const isCodRequested = dto.paymentMode === 'COD';
        const storeSettings = (await this.appSettingsService.get());
        const isStoreCodGlobalEnabled = storeSettings?.featureFlags?.storeCodEnabled ?? true;
        if (isCodRequested && !isStoreCodGlobalEnabled) {
            throw new common_1.BadRequestException('Cash on Delivery (COD) is currently disabled by Admin for store purchases. Please choose online payment or UPI.');
        }
        if (isCodRequested && (totalWeightKg >= 25 || anyCodDisabled)) {
            throw new common_1.BadRequestException('Cash on Delivery is disabled for this order due to package weight (>= 25kg) or restricted items like Khad/Spray. Please choose online payment.');
        }
        const subtotal = Number(dto.items
            .reduce((sum, item) => {
            const p = productMap.get(item.productId);
            return sum + this.resolveEffectiveUnitPrice(p, item.quantity) * item.quantity;
        }, 0)
            .toFixed(2));
        const couponResult = dto.couponCode ? await this.couponsService.getActiveForOrder(dto.couponCode, subtotal) : null;
        const discountAmount = couponResult?.discountAmount ?? 0;
        const postCouponAmount = Number(Math.max(0, subtotal - discountAmount).toFixed(2));
        const settings = dto.useWalletBalance ? (await this.appSettingsService.get()) : null;
        const storeIds = Array.from(new Set(products.map((p) => p.sellerStoreId).filter((sid) => Boolean(sid))));
        const categoryCommMap = await this.getCategoryCommissionsMap(storeIds);
        const integrations = await this.appSettingsService.getIntegrations();
        const activeGateway = integrations?.gateway?.routing?.ecommerceStoreGateway || integrations?.gateway?.activeGateway || 'CASHFREE';
        const allowTestEnv = process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_PAYMENTS === 'true';
        const isTestPaymentMode = allowTestEnv && (activeGateway === 'TEST_MODE' || dto.paymentMode === 'TEST_MODE');
        const isOnlineTest = isTestPaymentMode && (dto.paymentMode === client_1.OrderPaymentMode.ONLINE || dto.paymentMode === 'TEST_MODE');
        const order = await this.prisma.$transaction(async (tx) => {
            let totalAmount = postCouponAmount;
            let walletDeduction = 0;
            let walletPlatformFee = 0;
            let walletGstAmount = 0;
            let platformExpense = false;
            let totalWalletDeduction = 0;
            if (dto.useWalletBalance && postCouponAmount > 0) {
                await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${targetCustomerId} FOR UPDATE`;
                const [credits, debits] = await Promise.all([
                    tx.walletTransaction.aggregate({
                        where: { userId: targetCustomerId, type: client_1.WalletTransactionType.CREDIT },
                        _sum: { amount: true },
                    }),
                    tx.walletTransaction.aggregate({
                        where: { userId: targetCustomerId, type: client_1.WalletTransactionType.DEBIT },
                        _sum: { amount: true },
                    }),
                ]);
                const walletBalance = Math.max(0, Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0));
                if (walletBalance >= 1) {
                    const taxEnabled = settings?.walletTaxEnabled ?? true;
                    let feeRate = 0;
                    let gstRate = 0;
                    if (taxEnabled) {
                        feeRate = (settings?.walletUsagePlatformFeePercent ?? 2.0) / 100;
                        gstRate = (settings?.walletUsageGstPercent ?? 18.0) / 100;
                        platformExpense = true;
                    }
                    const costMultiplier = 1 + feeRate + feeRate * gstRate;
                    const maxUsableForOrder = Math.floor((walletBalance / costMultiplier) * 100) / 100;
                    const tenPercentCap = Number((postCouponAmount * 0.10).toFixed(2));
                    const maxStorePointsCap = Math.min(100, tenPercentCap);
                    walletDeduction = Number(Math.min(maxStorePointsCap, maxUsableForOrder).toFixed(2));
                    walletPlatformFee = Number((walletDeduction * feeRate).toFixed(2));
                    walletGstAmount = Number((walletPlatformFee * gstRate).toFixed(2));
                    totalWalletDeduction = Number((walletDeduction + walletPlatformFee + walletGstAmount).toFixed(2));
                    if (totalWalletDeduction > walletBalance) {
                        const safeRatio = walletBalance / totalWalletDeduction;
                        walletDeduction = Number((walletDeduction * safeRatio).toFixed(2));
                        walletPlatformFee = Number((walletPlatformFee * safeRatio).toFixed(2));
                        walletGstAmount = Number(Math.max(0, walletBalance - walletDeduction - walletPlatformFee).toFixed(2));
                        totalWalletDeduction = Number((walletDeduction + walletPlatformFee + walletGstAmount).toFixed(2));
                    }
                    totalAmount = Number(Math.max(0, postCouponAmount - walletDeduction).toFixed(2));
                }
            }
            const created = await tx.customerOrder.create({
                data: {
                    customerId: targetCustomerId,
                    orderNumber: generateOrderNumber(),
                    totalAmount,
                    deliveryAddress: dto.deliveryAddress,
                    paymentMode: dto.paymentMode === 'TEST_MODE' ? client_1.OrderPaymentMode.ONLINE : (dto.paymentMode ?? client_1.OrderPaymentMode.COD),
                    paymentStatus: isOnlineTest ? client_1.OrderPaymentStatus.PAID : client_1.OrderPaymentStatus.PENDING,
                    status: isOnlineTest ? client_1.OrderStatus.CONFIRMED : client_1.OrderStatus.PLACED,
                    phonepePaymentState: isOnlineTest ? 'PAYMENT_SUCCESS_TEST_MODE' : undefined,
                    phonepeMerchantOrderId: isOnlineTest ? `TEST-ORDER-${Date.now()}` : undefined,
                    couponId: couponResult?.coupon.id,
                    discountAmount: couponResult ? discountAmount : undefined,
                    walletUsedAmount: walletDeduction > 0 ? walletDeduction : undefined,
                    walletPlatformFee: walletPlatformFee > 0 ? walletPlatformFee : undefined,
                    walletGstAmount: walletGstAmount > 0 ? walletGstAmount : undefined,
                    platformExpense,
                    items: {
                        create: dto.items.map((item) => {
                            const product = productMap.get(item.productId);
                            const effectivePrice = this.resolveEffectiveUnitPrice(product, item.quantity);
                            const itemSubtotal = Number((effectivePrice * item.quantity).toFixed(2));
                            const isGstRegistered = (0, tax_compliance_util_1.isValidGstin)(product.sellerStore?.gstin);
                            const settle = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                                grossAmount: itemSubtotal,
                                gstPercentage: Number(product.gstPercentage || 0),
                                commissionPercent: Number(product.sellerStore?.commissionRate ?? 8.0),
                                isSellerGstRegistered: isGstRegistered,
                            });
                            return {
                                productId: product.id,
                                productName: product.name,
                                quantity: item.quantity,
                                price: effectivePrice,
                                sellerStoreId: product.sellerStoreId,
                                subtotal: itemSubtotal,
                                tcsAmount: settle.tcsAmount,
                            };
                        }),
                    },
                },
                include: DETAIL_INCLUDE,
            });
            for (const item of dto.items) {
                const res = await tx.product.updateMany({
                    where: { id: item.productId, stockQty: { gte: item.quantity } },
                    data: { stockQty: { decrement: item.quantity } },
                });
                if (res.count === 0) {
                    const p = productMap.get(item.productId);
                    throw new common_1.ConflictException(`Insufficient stock for "${p?.name || item.productId}". Please refresh cart.`);
                }
            }
            if (couponResult) {
                const couponClaim = await tx.coupon.updateMany({
                    where: {
                        id: couponResult.coupon.id,
                        isActive: true,
                        usedCount: { lt: couponResult.coupon.usageLimit },
                    },
                    data: { usedCount: { increment: 1 } },
                });
                if (couponClaim.count === 0) {
                    throw new common_1.ConflictException('This coupon has reached its usage limit.');
                }
                await tx.couponRedemption.create({
                    data: {
                        couponId: couponResult.coupon.id,
                        customerId: targetCustomerId,
                        orderId: created.id,
                        orderAmount: subtotal,
                        discountAmount,
                        commissionAmount: couponResult.commissionAmount,
                    },
                });
            }
            const isPendingOnlineOrder = created.paymentMode === client_1.OrderPaymentMode.ONLINE && created.paymentStatus !== client_1.OrderPaymentStatus.PAID;
            if (totalWalletDeduction > 0 && !isPendingOnlineOrder) {
                await tx.walletTransaction.create({
                    data: {
                        userId: targetCustomerId,
                        type: client_1.WalletTransactionType.DEBIT,
                        amount: totalWalletDeduction,
                        reason: `Paid for Order #${created.orderNumber}${walletPlatformFee > 0 ? ` (incl. ₹${(walletPlatformFee + walletGstAmount).toFixed(2)} platform fee & GST)` : ''}`,
                    },
                });
            }
            const vendorGroupMap = new Map();
            for (const item of dto.items) {
                const product = productMap.get(item.productId);
                const storeId = product.sellerStoreId || 'PLATFORM';
                const existing = vendorGroupMap.get(storeId) || [];
                existing.push(item);
                vendorGroupMap.set(storeId, existing);
            }
            for (const [storeId, groupItems] of vendorGroupMap.entries()) {
                if (storeId === 'PLATFORM')
                    continue;
                const store = await tx.sellerStore.findUnique({ where: { id: storeId } });
                if (!store)
                    continue;
                let groupSubtotal = 0;
                let groupCommissionAmount = 0;
                let groupCommissionGstAmount = 0;
                let groupTcsAmount = 0;
                const isStoreGst = (0, tax_compliance_util_1.isValidGstin)(store.gstin);
                const catComm = categoryCommMap.get(storeId);
                groupItems.forEach((item) => {
                    const product = productMap.get(item.productId);
                    const effectivePrice = this.resolveEffectiveUnitPrice(product, item.quantity);
                    const itemSub = Number((effectivePrice * item.quantity).toFixed(2));
                    const commRate = this.resolveStoreCommissionRate(product, store, catComm);
                    const settle = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                        grossAmount: itemSub,
                        gstPercentage: Number(product.gstPercentage || 0),
                        commissionPercent: commRate,
                        isSellerGstRegistered: isStoreGst,
                    });
                    groupSubtotal += itemSub;
                    groupCommissionAmount += settle.commissionAmount;
                    groupCommissionGstAmount += settle.commissionGstAmount;
                    groupTcsAmount += settle.tcsAmount;
                });
                const vendorNetPayout = Number(Math.max(0, groupSubtotal - groupCommissionAmount - groupCommissionGstAmount - groupTcsAmount).toFixed(2));
                await tx.subOrder.create({
                    data: {
                        orderId: created.id,
                        sellerStoreId: storeId,
                        subtotal: Number(groupSubtotal.toFixed(2)),
                        commissionAmount: Number(groupCommissionAmount.toFixed(2)),
                        vendorNetPayout,
                        orderStatus: isOnlineTest ? client_1.SubOrderStatus.ACCEPTED : client_1.SubOrderStatus.PLACED,
                    },
                });
            }
            return created;
        });
        if (isOnlineTest) {
            this.triggerShiprocketSubOrders(order.id).catch((err) => console.warn('Shiprocket dispatch notice for test-paid order:', err));
        }
        this.billingService.createInvoicesForOrder(order.id).catch((err) => console.warn('Billing & GST Invoice auto-generation notice:', err));
        this.notifyCustomer(targetCustomerId, '🛒 Order Booked Successfully', `Your FarmsKing Order #${order.orderNumber} of ₹${order.totalAmount} has been booked successfully.`, order.id, 'ORDER_PLACED_SMS').catch((err) => console.warn('Order booking SMS notification notice:', err));
        return order;
    }
    async triggerShiprocketSubOrders(orderId) {
        const order = await this.prisma.customerOrder.findUnique({
            where: { id: orderId },
            include: {
                items: { include: { product: true, sellerStore: true } },
                subOrders: { include: { sellerStore: true } },
                customer: true,
            },
        });
        if (!order)
            return;
        for (const subOrder of order.subOrders) {
            const store = subOrder.sellerStore;
            const pickupNickname = store.shiprocketPickupLocationId ||
                store.shiprocketPickupNickname ||
                `HUB_${store.slug.substring(0, 10).toUpperCase()}`;
            const vendorItems = order.items.filter((i) => i.sellerStoreId === store.id);
            if (vendorItems.length === 0)
                continue;
            const subOrderItems = vendorItems.map((i) => ({
                name: i.productName,
                sku: i.product?.sku || 'FK-PROD',
                units: i.quantity,
                sellingPrice: Number(i.price),
                hsn: i.product?.hsnCode || '120991',
            }));
            try {
                const totalWeight = vendorItems.reduce((acc, curr) => acc + (curr.product?.weightKg || 0.5) * curr.quantity, 0);
                const srRes = await this.shiprocketService.createShipmentOrder({
                    orderId: `${order.orderNumber}-${store.id.substring(0, 4)}`,
                    customerOrderId: order.id,
                    paymentMethod: order.paymentMode === client_1.OrderPaymentMode.COD ? 'COD' : 'Prepaid',
                    orderDate: new Date().toISOString().split('T')[0],
                    pickupLocation: pickupNickname,
                    billingCustomerName: order.customer.name,
                    billingAddress: order.deliveryAddress || 'Customer Address',
                    billingCity: order.customer.district || 'Ludhiana',
                    billingPincode: order.customer.pincode || '141001',
                    billingState: order.customer.state || 'Punjab',
                    billingCountry: 'India',
                    billingPhone: order.customer.mobile,
                    weight: totalWeight || 0.5,
                    orderItems: subOrderItems,
                }, store.id);
                if (srRes?.order_id) {
                    await this.prisma.subOrder.update({
                        where: { id: subOrder.id },
                        data: {
                            shiprocketOrderId: srRes.order_id.toString(),
                            shiprocketShipmentId: srRes.shipment_id?.toString(),
                        },
                    });
                }
            }
            catch (err) {
                console.warn(`Shiprocket shipment creation failed for store ${store.storeName}:`, err);
            }
        }
    }
    findMine(user) {
        return this.prisma.customerOrder.findMany({
            where: { customerId: user.id },
            take: 150,
            include: DETAIL_INCLUDE,
            orderBy: { orderDate: 'desc' },
        });
    }
    findAll(status) {
        return this.prisma.customerOrder.findMany({
            where: status ? { status } : {},
            take: 200,
            include: DETAIL_INCLUDE,
            orderBy: { orderDate: 'desc' },
        });
    }
    findFulfillmentQueue() {
        return this.prisma.customerOrder.findMany({
            where: {
                status: { in: [client_1.OrderStatus.PLACED, client_1.OrderStatus.CONFIRMED, client_1.OrderStatus.PACKING, client_1.OrderStatus.PACKED, client_1.OrderStatus.DISPATCHED] },
            },
            take: 300,
            include: DETAIL_INCLUDE,
            orderBy: { orderDate: 'asc' },
        });
    }
    async findOneOrThrow(user, id) {
        const order = await this.prisma.customerOrder.findFirst({
            where: { OR: [{ id }, { orderNumber: id }] },
            include: DETAIL_INCLUDE,
        });
        if (!order) {
            throw new common_1.NotFoundException('Order not found.');
        }
        const isOrderSeller = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SELLER) &&
            (order.subOrders?.some((so) => so.sellerStore?.sellerId === user.id) ||
                order.items?.some((it) => it.sellerStore?.sellerId === user.id));
        if (order.customerId !== user.id && !isOrderSeller && !this.isOrderStaff(user)) {
            throw new common_1.ForbiddenException('You do not have access to this order.');
        }
        return order;
    }
    async trackPublicOrder(query) {
        const q = (query || '').trim();
        if (!q) {
            throw new common_1.BadRequestException('Order number or tracking ID is required.');
        }
        const order = await this.prisma.customerOrder.findFirst({
            where: {
                OR: [{ orderNumber: q }, { trackingId: q }, { id: q }],
            },
            select: {
                id: true,
                orderNumber: true,
                status: true,
                orderDate: true,
                deliveryDate: true,
                dispatchedAt: true,
                packedAt: true,
                courierName: true,
                trackingId: true,
                paymentMode: true,
                paymentStatus: true,
                totalAmount: true,
                items: {
                    select: { id: true, productName: true, quantity: true, price: true },
                },
                shippingLogs: {
                    select: { status: true, courierName: true, awbCode: true, deliveredAt: true, updatedAt: true },
                    orderBy: { updatedAt: 'desc' },
                    take: 5,
                },
            },
        });
        if (!order) {
            throw new common_1.NotFoundException(`No consignment found matching "${q}".`);
        }
        return order;
    }
    async getUpiLink(user, id) {
        const order = await this.findOneOrThrow(user, id);
        const settings = await this.appSettingsService.get();
        let upiId = settings.upiId;
        let upiPayeeName = settings.upiPayeeName;
        try {
            const integrations = await this.appSettingsService.getIntegrations();
            if (integrations?.gateway?.providers?.upiDirect?.upiId) {
                upiId = integrations.gateway.providers.upiDirect.upiId;
            }
            if (integrations?.gateway?.providers?.upiDirect?.payeeName) {
                upiPayeeName = integrations.gateway.providers.upiDirect.payeeName;
            }
        }
        catch { }
        if (!upiId) {
            throw new common_1.BadRequestException('UPI payment is not configured yet. Please contact support.');
        }
        const upiLink = (0, upi_util_1.buildUpiPaymentLink)({
            amount: Number(order.totalAmount),
            note: order.orderNumber,
            transactionRef: order.orderNumber,
            payeeVpa: upiId,
            payeeName: upiPayeeName ?? undefined,
        });
        return { upiLink, amount: Number(order.totalAmount), orderNumber: order.orderNumber };
    }
    async initiateCashfreePayment(user, id) {
        const order = await this.findOneOrThrow(user, id);
        const staffRoles = [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN, client_1.Role.OPERATOR];
        if (order.customerId !== user.id && !staffRoles.includes(user.role)) {
            throw new common_1.ForbiddenException('You cannot pay for this order.');
        }
        if (order.paymentStatus === client_1.OrderPaymentStatus.PAID) {
            throw new common_1.ConflictException('This order has already been paid for.');
        }
        const integrations = await this.appSettingsService.getIntegrations();
        const activeGateway = integrations?.gateway?.routing?.ecommerceStoreGateway || integrations?.gateway?.activeGateway || 'CASHFREE';
        const allowTestEnv = process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_PAYMENTS === 'true';
        if (allowTestEnv && activeGateway === 'TEST_MODE') {
            await this.prisma.customerOrder.update({
                where: { id },
                data: {
                    phonepeMerchantOrderId: `TEST-ORDER-${Date.now()}`,
                    phonepePaymentState: 'PAYMENT_SUCCESS_TEST_MODE',
                    paymentStatus: client_1.OrderPaymentStatus.PAID,
                    status: client_1.OrderStatus.CONFIRMED,
                },
                include: DETAIL_INCLUDE,
            });
            await this.prisma.subOrder.updateMany({
                where: { orderId: id },
                data: { orderStatus: client_1.SubOrderStatus.ACCEPTED },
            });
            this.triggerShiprocketSubOrders(id).catch((err) => console.warn('Shiprocket dispatch notice for test-paid order:', err));
            return { isTestPayment: true, paymentSessionId: null, orderId: order.orderNumber };
        }
        if (activeGateway === 'PHONEPE') {
            try {
                const appBaseUrl = (process.env.APP_URL || 'https://farmsking.in').replace(/\/$/, '');
                const phonePeRes = await this.phonePeService.createPayment(order.orderNumber, Number(order.totalAmount), `${appBaseUrl}/orders?order_id=${order.orderNumber}&status=success`);
                await this.prisma.customerOrder.update({
                    where: { id },
                    data: {
                        phonepeMerchantOrderId: order.orderNumber,
                        phonepePaymentState: phonePeRes.state,
                        paymentStatus: client_1.OrderPaymentStatus.PENDING,
                    },
                });
                return {
                    paymentSessionId: null,
                    orderId: phonePeRes.orderId,
                    paymentLink: phonePeRes.redirectUrl,
                };
            }
            catch (phonePeErr) {
                console.warn('PhonePe order payment failed, falling back to Cashfree:', phonePeErr);
            }
        }
        const splits = order.subOrders.map(subOrder => ({
            cashfreeVendorId: subOrder.sellerStore?.cashfreeVendorId,
            itemSubtotal: Number(subOrder.subtotal),
            commissionRate: Number(subOrder.sellerStore.commissionRate ?? 8.0),
            isGstRegistered: Boolean(subOrder.sellerStore?.gstin && subOrder.sellerStore.gstin.trim().length >= 15),
        })).filter(s => s.cashfreeVendorId);
        const result = await this.cashfreeService.createSplitOrder({
            orderId: order.orderNumber,
            amount: Number(order.totalAmount),
            customerId: order.customerId,
            customerPhone: order.customer.mobile,
            customerName: order.customer.name,
            splits: splits,
        });
        await this.prisma.customerOrder.update({
            where: { id },
            data: { phonepeMerchantOrderId: result.orderId, phonepePaymentState: result.orderStatus, paymentStatus: client_1.OrderPaymentStatus.PENDING },
        });
        return { paymentSessionId: result.paymentSessionId, orderId: result.orderId, paymentLink: result.paymentLink };
    }
    async getCashfreePaymentStatus(user, id) {
        const order = await this.findOneOrThrow(user, id);
        const result = await this.cashfreeService.verifyPayment(order.orderNumber);
        const paymentStatus = result.order_status === 'PAID' ? client_1.OrderPaymentStatus.PAID : result.order_status === 'FAILED' ? client_1.OrderPaymentStatus.FAILED : client_1.OrderPaymentStatus.PENDING;
        if (order.paymentStatus !== paymentStatus) {
            await this.prisma.customerOrder.update({
                where: { id },
                data: { paymentStatus, phonepePaymentState: result.order_status },
            });
        }
        return { paymentStatus };
    }
    async fulfillPaidOrder(orderIdentifier, opts) {
        const order = await this.prisma.customerOrder.findFirst({
            where: {
                OR: [
                    { id: orderIdentifier },
                    { orderNumber: orderIdentifier },
                    { phonepeMerchantOrderId: orderIdentifier },
                ],
            },
            include: DETAIL_INCLUDE,
        });
        if (!order) {
            return null;
        }
        if (typeof opts?.paidAmount === 'number' && Number(order.totalAmount) > 0) {
            if (opts.paidAmount + 0.01 < Number(order.totalAmount)) {
                throw new common_1.BadRequestException(`Paid amount ₹${opts.paidAmount} is less than order total ₹${order.totalAmount}.`);
            }
        }
        const intendedWalletDebit = Number((Number(order.walletUsedAmount ?? 0) +
            Number(order.walletPlatformFee ?? 0) +
            Number(order.walletGstAmount ?? 0)).toFixed(2));
        const walletFeeAndGst = Number((Number(order.walletPlatformFee ?? 0) + Number(order.walletGstAmount ?? 0)).toFixed(2));
        const claimed = await this.prisma.$transaction(async (tx) => {
            const claimRes = await tx.customerOrder.updateMany({
                where: { id: order.id, paymentStatus: { not: client_1.OrderPaymentStatus.PAID } },
                data: {
                    paymentStatus: client_1.OrderPaymentStatus.PAID,
                    status: order.status === client_1.OrderStatus.PLACED ? client_1.OrderStatus.CONFIRMED : order.status,
                    phonepeMerchantOrderId: opts?.gatewayOrderId?.trim() || order.phonepeMerchantOrderId || order.orderNumber,
                    phonepePaymentState: opts?.state?.trim() || 'PAID',
                },
            });
            if (claimRes.count > 0 && intendedWalletDebit > 0) {
                const existingDebit = await tx.walletTransaction.findFirst({
                    where: {
                        userId: order.customerId,
                        type: client_1.WalletTransactionType.DEBIT,
                        reason: { contains: `Order #${order.orderNumber}` },
                    },
                    select: { id: true },
                });
                if (!existingDebit) {
                    await tx.$executeRaw `SELECT "id" FROM "users" WHERE "id" = ${order.customerId} FOR UPDATE`;
                    const [credits, debits] = await Promise.all([
                        tx.walletTransaction.aggregate({
                            where: { userId: order.customerId, type: client_1.WalletTransactionType.CREDIT },
                            _sum: { amount: true },
                        }),
                        tx.walletTransaction.aggregate({
                            where: { userId: order.customerId, type: client_1.WalletTransactionType.DEBIT },
                            _sum: { amount: true },
                        }),
                    ]);
                    const liveBalance = Math.max(0, Number(credits._sum.amount ?? 0) - Number(debits._sum.amount ?? 0));
                    const actualDebit = Number(Math.min(liveBalance, intendedWalletDebit).toFixed(2));
                    if (actualDebit > 0) {
                        await tx.walletTransaction.create({
                            data: {
                                userId: order.customerId,
                                type: client_1.WalletTransactionType.DEBIT,
                                amount: actualDebit,
                                reason: `Paid for Order #${order.orderNumber}${walletFeeAndGst > 0 ? ` (incl. ₹${walletFeeAndGst.toFixed(2)} platform fee & GST)` : ''}`,
                            },
                        });
                    }
                }
            }
            return claimRes;
        });
        if (claimed.count === 0) {
            return order;
        }
        await this.prisma.subOrder.updateMany({
            where: { orderId: order.id, orderStatus: client_1.SubOrderStatus.PLACED },
            data: { orderStatus: client_1.SubOrderStatus.ACCEPTED },
        });
        await this.ensurePendingSellerPayoutsForOrder(order.id).catch((err) => console.warn('Pending seller payout creation notice:', err));
        await this.creditCouponCommission(order.id).catch((err) => console.warn('Paid order coupon commission credit notice:', err));
        if (this.referralsService && Number(order.totalAmount) > 0) {
            await this.referralsService
                .creditLifetimeRoyalty(order.customerId, Number(order.totalAmount), 'STORE_PURCHASE', `ORDER-${order.id}`)
                .catch((err) => console.warn('Paid order lifetime royalty notice:', err));
        }
        this.triggerShiprocketSubOrders(order.id).catch((err) => console.warn('Shiprocket dispatch trigger notice for paid order:', err));
        await this.notifyCustomer(order.customerId, '💳 Payment Received', `Payment of ₹${order.totalAmount} for FarmsKing Order #${order.orderNumber} has been verified and confirmed.`, order.id, 'ORDER_CONFIRMED_SMS');
        return this.prisma.customerOrder.findUnique({ where: { id: order.id }, include: DETAIL_INCLUDE });
    }
    async markPaymentPaid(operator, id, transactionId, paymentNotes) {
        const order = await this.findOneOrThrow(operator, id);
        if (order.paymentStatus === client_1.OrderPaymentStatus.PAID) {
            return order;
        }
        return this.fulfillPaidOrder(id, {
            gatewayOrderId: transactionId?.trim() || order.phonepeMerchantOrderId || `MANUAL-${Date.now()}`,
            state: paymentNotes?.trim() || 'VERIFIED_BY_ADMIN',
            source: 'MANUAL',
        });
    }
    async submitPaymentUtr(customer, id, utrNumber) {
        const order = await this.findOneOrThrow(customer, id);
        if (order.customerId !== customer.id && !this.isOrderStaff(customer)) {
            throw new common_1.ForbiddenException('You cannot update payment reference for this order.');
        }
        const integrations = await this.appSettingsService.getIntegrations();
        const activeGateway = integrations?.gateway?.routing?.ecommerceStoreGateway || integrations?.gateway?.activeGateway || 'CASHFREE';
        const allowTestEnv = process.env.NODE_ENV !== 'production' || process.env.ALLOW_TEST_PAYMENTS === 'true';
        const isTestPayment = allowTestEnv &&
            (activeGateway === 'TEST_MODE' || utrNumber.toUpperCase().includes('TEST') || utrNumber === '123456');
        if (isTestPayment) {
            return this.fulfillPaidOrder(id, {
                gatewayOrderId: utrNumber.trim(),
                state: 'PAYMENT_SUCCESS_TEST_MODE',
                source: 'TEST_MODE',
            });
        }
        return this.prisma.customerOrder.update({
            where: { id },
            data: {
                phonepeMerchantOrderId: utrNumber.trim(),
                phonepePaymentState: 'UTR_SUBMITTED_BY_CUSTOMER',
                paymentStatus: client_1.OrderPaymentStatus.PENDING,
            },
            include: DETAIL_INCLUDE,
        });
    }
    async notifyCustomer(customerId, title, body, orderId, eventType, meta) {
        await this.notificationsService.create(customerId, client_1.NotificationType.SYSTEM, title, body, { orderId, eventType });
        try {
            const [customer, order] = await Promise.all([
                this.prisma.user.findUnique({
                    where: { id: customerId },
                    select: { id: true, name: true, mobile: true, email: true },
                }),
                this.prisma.customerOrder.findUnique({
                    where: { id: orderId },
                    include: {
                        items: true,
                    },
                }),
            ]);
            if (customer) {
                const orderNum = order?.orderNumber || orderId.slice(-8).toUpperCase();
                const orderTotal = Number(order?.totalAmount ?? 0);
                const { recipientName, recipientMobile } = extractOrderRecipient(order?.deliveryAddress, customer);
                const targetEmail = customer.email && !customer.email.includes('placeholder') ? customer.email : null;
                if (targetEmail) {
                    if (eventType === 'ORDER_PLACED_SMS') {
                        this.emailService
                            .sendOrderPlacedConfirmationEmail(targetEmail, recipientName, {
                            orderNumber: orderNum,
                            totalAmount: orderTotal,
                            paymentMode: order?.paymentMode,
                            deliveryAddress: order?.deliveryAddress || undefined,
                            items: (order?.items || []).map((i) => ({
                                productName: i.productName,
                                quantity: i.quantity,
                                price: Number(i.price),
                            })),
                        })
                            .catch((err) => console.warn('[OrdersService] Customer order confirmation email error:', err?.message));
                    }
                    else {
                        this.emailService
                            .sendOrderLifecycleEmail(targetEmail, recipientName, {
                            orderNumber: orderNum,
                            statusTitle: title,
                            statusDescription: body,
                            totalAmount: orderTotal,
                            courierName: meta?.courierName,
                            trackingNumber: meta?.trackingNumber,
                        })
                            .catch((err) => console.warn('[OrdersService] Customer order status email error:', err?.message));
                    }
                }
                if (eventType === 'ORDER_PLACED_SMS') {
                    try {
                        const integrations = await this.appSettingsService.getIntegrations();
                        const adminEmail = integrations?.projectMasterData?.smtp?.fromEmail ||
                            integrations?.projectMasterData?.supportEmail ||
                            integrations?.projectMasterData?.contactEmail ||
                            process.env.ADMIN_EMAIL ||
                            'farmskingindia@gmail.com';
                        if (adminEmail && !adminEmail.includes('placeholder')) {
                            this.emailService
                                .sendAdminOrderAlertEmail(adminEmail, {
                                orderNumber: orderNum,
                                totalAmount: orderTotal,
                                customerName: recipientName,
                                customerMobile: recipientMobile || customer.mobile || 'N/A',
                                deliveryAddress: order?.deliveryAddress || undefined,
                                itemCount: order?.items?.length || 1,
                                paymentMode: order?.paymentMode,
                            })
                                .catch((err) => console.warn('[OrdersService] Admin order alert email error:', err?.message));
                        }
                    }
                    catch (adminMailErr) {
                        console.warn('[OrdersService] Admin email lookup error:', adminMailErr?.message);
                    }
                }
                const targetMobile = recipientMobile || customer.mobile;
                if (targetMobile) {
                    if (eventType === 'ORDER_PLACED_SMS') {
                        this.smsService
                            .sendOrderPlacedSms(targetMobile, recipientName, orderNum, orderTotal)
                            .catch((err) => console.warn('[OrdersService] SMS notification error:', err?.message));
                    }
                    else {
                        const smsBody = `FarmsKing Order #${orderNum}: ${title}. ${body}. Track: https://farmsking.in/order-tracking`;
                        this.smsService
                            .sendTextMessage(targetMobile, smsBody, eventType)
                            .catch((err) => console.warn('[OrdersService] SMS status update error:', err?.message));
                    }
                }
                if (targetMobile && !targetMobile.startsWith('G_')) {
                    const itemsList = (order?.items || [])
                        .map((i) => `• ${i.productName} (Qty: ${i.quantity}) - ₹${Number(i.price) * i.quantity}`)
                        .join('\n');
                    const waText = `📦 *FarmsKing Order Update*\n*Order #${orderNum}*\n\n*${title}*\n${body}\n${orderTotal > 0 ? `Total Amount: *₹${orderTotal}*\n` : ''}${itemsList ? `\n*Items:*\n${itemsList}\n` : ''}${order?.deliveryAddress ? `\n📍 *Delivery Address:* ${order.deliveryAddress}\n` : ''}\nTrack your order anytime: https://farmsking.in/order-tracking\n- _FARMSKING TECHNOLOGIES PRIVATE LIMITED_`;
                    this.whatsappBotService
                        .sendDirectTextMessage(targetMobile, waText)
                        .catch((err) => console.warn('[OrdersService] WhatsApp alert error:', err?.message));
                }
            }
        }
        catch (notifyErr) {
            console.warn('[OrdersService] notifyCustomer multi-channel notice:', notifyErr?.message);
        }
    }
    async confirm(user, id) {
        const order = await this.findOneOrThrow(user, id);
        if (order.status !== client_1.OrderStatus.PLACED) {
            throw new common_1.ConflictException('Only newly placed orders can be confirmed.');
        }
        const updated = await this.prisma.customerOrder.update({ where: { id }, data: { status: client_1.OrderStatus.CONFIRMED }, include: DETAIL_INCLUDE });
        await this.prisma.subOrder.updateMany({
            where: { orderId: id },
            data: { orderStatus: client_1.SubOrderStatus.ACCEPTED },
        });
        await this.notifyCustomer(order.customerId, '✅ Order Confirmed', `Your FarmsKing Order #${order.orderNumber} has been confirmed by seller. Packing in progress.`, id, 'ORDER_CONFIRMED_SMS');
        if (order.paymentStatus === client_1.OrderPaymentStatus.PAID || order.paymentMode !== client_1.OrderPaymentMode.COD) {
            if (order.paymentStatus === client_1.OrderPaymentStatus.PAID) {
                await this.creditCouponCommission(id);
            }
        }
        this.triggerShiprocketSubOrders(order.id).catch((err) => console.warn('Shiprocket confirm trigger notice:', err));
        return updated;
    }
    async creditCouponCommission(orderId) {
        const claimed = await this.prisma.couponRedemption.updateMany({
            where: { orderId, creditedAt: null },
            data: { creditedAt: new Date() },
        });
        if (claimed.count === 0) {
            return;
        }
        const redemption = await this.prisma.couponRedemption.findFirst({
            where: { orderId },
            include: { coupon: true },
        });
        if (!redemption) {
            return;
        }
        await this.walletService.credit(redemption.coupon.businessPartnerId, Number(redemption.commissionAmount), `Commission from coupon ${redemption.coupon.code}`, { couponRedemptionId: redemption.id });
    }
    async cancel(user, id) {
        const order = await this.findOneOrThrow(user, id);
        const isStaff = this.isOrderStaff(user);
        if (order.customerId !== user.id && !isStaff) {
            throw new common_1.ForbiddenException('You cannot cancel this order.');
        }
        if (order.status === client_1.OrderStatus.DISPATCHED || order.status === client_1.OrderStatus.DELIVERED || order.status === client_1.OrderStatus.CANCELLED) {
            throw new common_1.ConflictException(`An order that is ${order.status.toLowerCase()} cannot be cancelled.`);
        }
        if (!isStaff && order.status !== client_1.OrderStatus.PLACED) {
            throw new common_1.ConflictException('This order has already been confirmed and can no longer be cancelled. Please contact support.');
        }
        const updated = await this.prisma.$transaction(async (tx) => {
            const result = await tx.customerOrder.update({
                where: { id },
                data: { status: client_1.OrderStatus.CANCELLED, cancelledAt: new Date() },
                include: DETAIL_INCLUDE,
            });
            await tx.subOrder.updateMany({
                where: { orderId: id },
                data: { orderStatus: client_1.SubOrderStatus.CANCELLED },
            });
            await Promise.all(order.items
                .filter((item) => item.productId)
                .map((item) => tx.product.update({ where: { id: item.productId }, data: { stockQty: { increment: item.quantity } } })));
            const creditedRedemption = await tx.couponRedemption.findFirst({
                where: { orderId: id, creditedAt: { not: null } },
                include: { coupon: true },
            });
            if (creditedRedemption && Number(creditedRedemption.commissionAmount) > 0) {
                const existingClawback = await tx.walletTransaction.findFirst({
                    where: {
                        userId: creditedRedemption.coupon.businessPartnerId,
                        type: client_1.WalletTransactionType.DEBIT,
                        reason: { contains: `Clawback for Cancelled Order #${order.orderNumber}` },
                    },
                });
                if (!existingClawback) {
                    await tx.walletTransaction.create({
                        data: {
                            userId: creditedRedemption.coupon.businessPartnerId,
                            type: client_1.WalletTransactionType.DEBIT,
                            amount: Number(creditedRedemption.commissionAmount),
                            reason: `Clawback for Cancelled Order #${order.orderNumber}`,
                            couponRedemptionId: creditedRedemption.id,
                        },
                    });
                }
            }
            return result;
        });
        await this.notifyCustomer(order.customerId, '❌ Order Cancelled', `Your FarmsKing Order #${order.orderNumber} has been cancelled.`, id, 'ORDER_CANCELLED_SMS');
        return updated;
    }
    async startPacking(operator, id) {
        const order = await this.findOneOrThrow(operator, id);
        if (order.status !== client_1.OrderStatus.CONFIRMED) {
            throw new common_1.ConflictException('Only confirmed orders can start packing.');
        }
        await this.prisma.subOrder.updateMany({ where: { orderId: id }, data: { orderStatus: client_1.SubOrderStatus.ACCEPTED } });
        return this.prisma.customerOrder.update({ where: { id }, data: { status: client_1.OrderStatus.PACKING }, include: DETAIL_INCLUDE });
    }
    async markPacked(operator, id) {
        const order = await this.findOneOrThrow(operator, id);
        if (order.status !== client_1.OrderStatus.PACKING && order.status !== client_1.OrderStatus.CONFIRMED) {
            throw new common_1.ConflictException('This order is not ready to be marked as packed.');
        }
        await this.prisma.subOrder.updateMany({ where: { orderId: id }, data: { orderStatus: client_1.SubOrderStatus.PACKED } });
        const packedOrder = await this.prisma.customerOrder.update({
            where: { id },
            data: { status: client_1.OrderStatus.PACKED, packedById: operator.id, packedAt: new Date() },
            include: DETAIL_INCLUDE,
        });
        await this.notifyCustomer(order.customerId, '🎁 Order Ready & Packed', `Your FarmsKing Order #${order.orderNumber} is packed and ready for dispatch.`, id, 'ORDER_PACKED_SMS');
        return packedOrder;
    }
    async dispatch(operator, id, dto) {
        const order = await this.findOneOrThrow(operator, id);
        if (order.status !== client_1.OrderStatus.PACKED) {
            throw new common_1.ConflictException('Only packed orders can be dispatched.');
        }
        await this.prisma.subOrder.updateMany({ where: { orderId: id }, data: { orderStatus: client_1.SubOrderStatus.SHIPPED } });
        const updated = await this.prisma.customerOrder.update({
            where: { id },
            data: {
                status: client_1.OrderStatus.DISPATCHED,
                dispatchedById: operator.id,
                dispatchedAt: new Date(),
                courierName: dto.courierName,
                trackingId: dto.trackingId,
            },
            include: DETAIL_INCLUDE,
        });
        await this.notifyCustomer(order.customerId, '🚚 Order Dispatched', `Your FarmsKing Order #${order.orderNumber} has been dispatched via ${dto.courierName}${dto.trackingId ? ` (Tracking ID: ${dto.trackingId})` : ''}.`, id, 'ORDER_DISPATCHED_SMS');
        return updated;
    }
    async markDelivered(user, id) {
        const order = await this.findOneOrThrow(user, id);
        if (order.status !== client_1.OrderStatus.DISPATCHED) {
            throw new common_1.ConflictException('Only dispatched orders can be marked delivered.');
        }
        const updated = await this.prisma.customerOrder.update({
            where: { id },
            data: { status: client_1.OrderStatus.DELIVERED, deliveryDate: new Date() },
            include: DETAIL_INCLUDE,
        });
        await this.prisma.subOrder.updateMany({
            where: { orderId: id },
            data: { orderStatus: client_1.SubOrderStatus.DELIVERED },
        });
        await this.ensurePendingSellerPayoutsForOrder(order.id).catch((err) => console.warn('Delivered payout creation notice:', err));
        if (this.referralsService && updated.paymentStatus === client_1.OrderPaymentStatus.PAID && Number(updated.totalAmount) > 0) {
            await this.referralsService
                .creditLifetimeRoyalty(updated.customerId, Number(updated.totalAmount), 'STORE_PURCHASE', `ORDER-${updated.id}`)
                .catch((err) => console.warn('Delivered order lifetime royalty notice:', err));
        }
        await this.notifyCustomer(order.customerId, '📦 Order Delivered', `Your FarmsKing Order #${order.orderNumber} has been delivered successfully. Thank you for shopping with FarmsKing!`, id, 'ORDER_DELIVERED_SMS');
        return updated;
    }
    async ensurePendingSellerPayoutsForOrder(orderId) {
        const order = await this.prisma.customerOrder.findUnique({
            where: { id: orderId },
            include: {
                items: { include: { product: true, sellerStore: true } },
            },
        });
        if (!order)
            return;
        const storeIds = Array.from(new Set(order.items.map((i) => i.sellerStoreId).filter((s) => Boolean(s))));
        const categoryCommMap = await this.getCategoryCommissionsMap(storeIds);
        const sellerMap = new Map();
        for (const item of order.items) {
            if (!item.sellerStoreId || !item.sellerStore)
                continue;
            const entry = sellerMap.get(item.sellerStoreId) || { store: item.sellerStore, items: [] };
            entry.items.push(item);
            sellerMap.set(item.sellerStoreId, entry);
        }
        for (const [sellerStoreId, group] of sellerMap.entries()) {
            const store = group.store;
            const isGstRegistered = (0, tax_compliance_util_1.isValidGstin)(store?.gstin);
            const catComm = categoryCommMap.get(sellerStoreId);
            let totalGross = 0;
            let totalCommission = 0;
            let totalCommissionGst = 0;
            let totalTcs = 0;
            let netPayout = 0;
            const itemBreakdowns = [];
            for (const item of group.items) {
                const itemSub = Number(item.subtotal || Number(item.price) * item.quantity);
                const commRate = this.resolveStoreCommissionRate(item.product, store, catComm);
                const calc = (0, tax_compliance_util_1.computeMarketplaceSettlement)({
                    grossAmount: itemSub,
                    gstPercentage: Number(item.product?.gstPercentage || 0),
                    commissionPercent: commRate,
                    isSellerGstRegistered: isGstRegistered,
                });
                totalGross += itemSub;
                totalCommission += calc.commissionAmount;
                totalCommissionGst += calc.commissionGstAmount;
                totalTcs += calc.tcsAmount;
                netPayout += calc.netSellerPayout;
                itemBreakdowns.push({
                    id: item.id,
                    itemComm: calc.commissionAmount,
                    itemTcs: calc.tcsAmount,
                    itemNet: calc.netSellerPayout,
                });
            }
            const payoutRefNo = `PAY-${order.orderNumber}-${sellerStoreId.substring(0, 6)}`;
            const existing = await this.prisma.sellerPayout.findUnique({ where: { payoutRefNo } });
            if (existing)
                continue;
            const createdPayout = await this.prisma.sellerPayout.create({
                data: {
                    sellerStoreId,
                    payoutRefNo,
                    totalGrossAmount: Number(totalGross.toFixed(2)),
                    totalCommissionAmount: Number(totalCommission.toFixed(2)),
                    commissionGstAmount: Number(totalCommissionGst.toFixed(2)),
                    totalTcsAmount: Number(totalTcs.toFixed(2)),
                    netPayoutAmount: Number(netPayout.toFixed(2)),
                    status: client_1.SellerPayoutStatus.PENDING,
                },
            });
            for (const br of itemBreakdowns) {
                await this.prisma.customerOrderItem.update({
                    where: { id: br.id },
                    data: {
                        commissionAmount: br.itemComm,
                        tcsAmount: br.itemTcs,
                        sellerPayoutAmount: br.itemNet,
                        sellerPayoutId: createdPayout.id,
                    },
                });
            }
        }
    }
    async processRtoSubOrder(subOrderId, rtoShippingFee) {
        const subOrder = await this.prisma.subOrder.findUnique({
            where: { id: subOrderId },
            include: { sellerStore: true },
        });
        if (!subOrder) {
            throw new common_1.NotFoundException('SubOrder not found.');
        }
        const rtoBearer = subOrder.sellerStore.rtoBearer || client_1.RtoBearer.VENDOR;
        const sharedRatio = Number(subOrder.sellerStore.rtoSharedVendorRatio || 50.0);
        let vendorRtoFee = 0;
        if (rtoBearer === client_1.RtoBearer.VENDOR) {
            vendorRtoFee = rtoShippingFee;
        }
        else if (rtoBearer === client_1.RtoBearer.SHARED) {
            vendorRtoFee = (rtoShippingFee * sharedRatio) / 100;
        }
        const newNetPayout = Number(subOrder.vendorNetPayout) - vendorRtoFee;
        return this.prisma.subOrder.update({
            where: { id: subOrderId },
            data: {
                orderStatus: client_1.SubOrderStatus.RTO_DELIVERED,
                rtoFee: rtoShippingFee,
                vendorNetPayout: newNetPayout,
                settlementStatus: 'DEDUCTED',
            },
        });
    }
    async generateFarmerBillOfSupply(user, orderId) {
        const order = await this.findOneOrThrow(user, orderId);
        const farmerItems = order.items.filter((item) => item.sellerStore?.sellerType === client_1.SellerType.FARMER || !item.sellerStore?.gstin);
        const items = farmerItems.length > 0 ? farmerItems : order.items;
        const invoices = items.map((item) => {
            const store = item.sellerStore;
            const unitPrice = Number(item.price || 0);
            const totalPrice = unitPrice * item.quantity;
            return {
                invoiceNumber: `FARM-BOS-${order.orderNumber}-${item.id.substring(0, 4)}`,
                invoiceDate: order.createdAt || order.created_at,
                taxType: 'Tax Exempt (0% GST under Section 23 of CGST Act 2017)',
                seller: {
                    storeName: store?.storeName || 'Registered Farmer Producer',
                    farmerName: store?.legalName || store?.bankBeneficiaryName || store?.storeName || 'Farmer Producer',
                    kingId: store?.sellerId ? `KING-${store.sellerId.substring(0, 8).toUpperCase()}` : 'FARMER-DIRECT',
                    pickupAddress: store?.pickupAddress || 'Farm Direct Pickup',
                    pickupCity: store?.pickupCity || '',
                    pickupState: store?.pickupState || '',
                    pickupPincode: store?.pickupPincode || '',
                    panNumber: store?.panNumber || 'Form 60 / Exempt Primary Producer',
                    fssaiNo: store?.fssaiNo || undefined,
                    agriLicenseNo: store?.agriLicenseNo || undefined,
                },
                buyer: {
                    name: order.customer?.name || 'Valued Customer',
                    mobile: order.customer?.mobile || '',
                    deliveryAddress: order.deliveryAddress,
                },
                product: {
                    id: item.productId,
                    name: item.product?.name || item.productName || 'Farm Product',
                    hsnCode: item.product?.hsnCode || (item.product?.categorySlug === 'pesticides' ? '380899' : '120991'),
                    quantity: item.quantity,
                    unitPrice,
                    totalPrice,
                },
                statutoryDeclaration: 'Self-certified agricultural produce / farm seed cultivated by registered farmer. Exempt from GST registration under Section 23(1)(b) of Central Goods and Services Tax (CGST) Act 2017. Shipped via Pan-India Courier Network.',
            };
        });
        return {
            orderNumber: order.orderNumber,
            orderStatus: order.status,
            paymentMode: order.paymentMode,
            paymentStatus: order.paymentStatus,
            invoices,
        };
    }
    async getOrderInvoices(user, orderId) {
        await this.findOneOrThrow(user, orderId);
        return this.prisma.orderInvoice.findMany({
            where: { orderId },
            orderBy: { createdAt: 'asc' },
        });
    }
    async getInvoiceHtml(user, invoiceId) {
        const invoice = await this.prisma.orderInvoice.findUnique({
            where: { id: invoiceId },
            include: {
                order: { select: { customerId: true } },
                sellerStore: { select: { sellerId: true } },
            },
        });
        if (!invoice) {
            throw new common_1.NotFoundException('Invoice not found.');
        }
        const isStaff = this.isOrderStaff(user);
        const isBuyer = invoice.order?.customerId === user.id;
        const isSeller = (0, auth_user_util_1.hasActiveRole)(user, client_1.Role.SELLER) && invoice.sellerStore?.sellerId === user.id;
        if (!isStaff && !isBuyer && !isSeller) {
            throw new common_1.ForbiddenException('You do not have permission to view this invoice.');
        }
        return this.billingService.renderInvoiceHtml(invoice);
    }
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = __decorate([
    (0, common_1.Injectable)(),
    __param(7, (0, common_1.Inject)((0, common_1.forwardRef)(() => cashfree_service_1.CashfreeService))),
    __param(12, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        notifications_service_1.NotificationsService,
        coupons_service_1.CouponsService,
        wallet_service_1.WalletService,
        app_settings_service_1.AppSettingsService,
        phonepe_service_1.PhonePeService,
        shiprocket_service_1.ShiprocketService,
        cashfree_service_1.CashfreeService,
        billing_service_1.BillingService,
        email_service_1.EmailService,
        whatsapp_service_1.WhatsappBotService,
        sms_service_1.SmsService,
        referrals_service_1.ReferralsService])
], OrdersService);
//# sourceMappingURL=orders.service.js.map