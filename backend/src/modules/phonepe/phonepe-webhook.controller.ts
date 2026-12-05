import { Body, Controller, Get, Headers, HttpCode, Inject, Logger, Optional, Param, Post, forwardRef } from '@nestjs/common';
import { NotificationType, OrderPaymentStatus, OrderStatus, PlanPaymentStatus, SubOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PhonePeService } from './phonepe.service';
import { FarmerPlanPaymentsService } from '../farmer-plan-payments/farmer-plan-payments.service';
import { OrdersService } from '../orders/orders.service';
import { ReferralsService } from '../referrals/referrals.service';

interface PhonePeWebhookPayload {
  event: string;
  payload: {
    orderId: string;
    merchantOrderId: string;
    state: 'COMPLETED' | 'FAILED' | 'PENDING';
    amount: number;
  };
}

/** Public S2S webhook & Status Check — PhonePe calls this directly or frontend status check */
@Controller('payments/phonepe')
export class PhonePeWebhookController {
  private readonly logger = new Logger(PhonePeWebhookController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly phonePeService: PhonePeService,
    private readonly notificationsService: NotificationsService,
    @Inject(forwardRef(() => FarmerPlanPaymentsService))
    private readonly farmerPlanPaymentsService: FarmerPlanPaymentsService,
    @Optional() private readonly referralsService?: ReferralsService,
    @Optional() @Inject(forwardRef(() => OrdersService))
    private readonly ordersService?: OrdersService,
  ) {}

  @Get('status/:merchantOrderId')
  async getStatus(@Param('merchantOrderId') merchantOrderId: string) {
    try {
      const res = await this.phonePeService.checkStatus(merchantOrderId);
      if (res.state === 'COMPLETED') {
        await this.handleSuccessFulfillment(merchantOrderId, res.orderId, res.amount / 100);
      }
      return { success: true, ...res };
    } catch (err: any) {
      return { success: false, state: 'PENDING', message: err?.message || 'Status check failed' };
    }
  }

  @Post('webhook')
  @HttpCode(200)
  async handleWebhook(@Headers('authorization') authorization: string | undefined, @Body() body: PhonePeWebhookPayload) {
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
          where: { id: requestId, status: PlanPaymentStatus.PENDING },
          data: { status: PlanPaymentStatus.REJECTED, rejectionReason: 'PhonePe payment failed or cancelled.' },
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

    const nextStatus: OrderPaymentStatus =
      body.payload.state === 'FAILED' ? OrderPaymentStatus.FAILED : OrderPaymentStatus.PENDING;

    if (order.paymentStatus !== nextStatus) {
      await this.prisma.customerOrder.update({
        where: { id: order.id },
        data: { paymentStatus: nextStatus, phonepePaymentState: body.payload.state },
      });

      if (nextStatus === OrderPaymentStatus.FAILED) {
        await this.notificationsService.create(
          order.customerId,
          NotificationType.SYSTEM,
          'Payment failed',
          `Payment for order ${order.orderNumber} could not be completed. You can retry from My Orders.`,
          { orderId: order.id },
        );
      }
    }

    return { status: 'ok' };
  }

  private async handleSuccessFulfillment(merchantOrderId: string, phonepeOrderId: string, amountRupees: number) {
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
      await this.farmerPlanPaymentsService.fulfillPaymentRequest(
        requestId,
        `PHONEPE-${phonepeOrderId || 'PAID'}`,
      );
      this.logger.log(`PhonePe plan payment ${requestId} fulfilled.`);
      return;
    }

    // Customer order — delegate to unified idempotent OrdersService.fulfillPaidOrder()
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
    if (order && order.paymentStatus !== OrderPaymentStatus.PAID) {
      if (Number(order.totalAmount) > 0 && amountRupees + 0.01 < Number(order.totalAmount)) {
        this.logger.error(`PhonePe amount mismatch for order ${order.orderNumber}: paid=${amountRupees}, expected=${order.totalAmount}`);
        return;
      }
      await this.prisma.customerOrder.update({
        where: { id: order.id },
        data: {
          paymentStatus: OrderPaymentStatus.PAID,
          status: OrderStatus.CONFIRMED,
          phonepePaymentState: 'COMPLETED',
        },
      });
      await this.prisma.subOrder.updateMany({
        where: { orderId: order.id },
        data: { orderStatus: SubOrderStatus.ACCEPTED },
      });
      if (this.referralsService && Number(order.totalAmount) > 0) {
        await this.referralsService
          .creditLifetimeRoyalty(order.customerId, Number(order.totalAmount), 'STORE_PURCHASE', `ORDER-${order.id}`)
          .catch((err) => this.logger.warn(`PhonePe lifetime royalty notice for ${order.orderNumber}: ${err?.message}`));
      }
      await this.notificationsService.create(
        order.customerId,
        NotificationType.SYSTEM,
        'Payment received',
        `Payment for order ${order.orderNumber} was successful.`,
        { orderId: order.id },
      );
    }
  }
}
