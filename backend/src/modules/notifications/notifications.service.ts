import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma, Role } from '@prisma/client';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';

if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'farmsking-510606';
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (clientEmail && privateKey) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
      projectId,
    });
  } else {
    initializeApp({ projectId });
  }
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async registerPushToken(user: AuthUser, pushToken: string, platform?: string, preferredLanguage?: string) {
    const trimmed = typeof pushToken === 'string' ? pushToken.trim() : '';
    if (!trimmed) {
      return { success: false, message: 'Push token is required.' };
    }
    const normalizedLang = typeof preferredLanguage === 'string' ? preferredLanguage.trim().toLowerCase() : '';
    const validLang = normalizedLang === 'pa' || normalizedLang === 'hi' || normalizedLang === 'en' ? normalizedLang : undefined;
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        pushToken: trimmed,
        pushPlatform: platform ? platform.trim().slice(0, 32) : null,
        ...(validLang ? { preferredLanguage: validLang } : {}),
      },
    });
    return { success: true };
  }

  async unregisterPushToken(user: AuthUser) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { pushToken: null, pushPlatform: null },
    });
    return { success: true };
  }

  private stringifyPushData(data?: unknown): Record<string, string> {
    if (!data || typeof data !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (value === undefined || value === null) continue;
      out[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
    return out;
  }

  private async sendPushToTokens(tokens: string[], title: string, body: string, data?: unknown): Promise<void> {
    const uniqueTokens = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
    if (uniqueTokens.length === 0) return;

    const expoTokens = uniqueTokens.filter(
      (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['),
    );
    const fcmTokens = uniqueTokens.filter(
      (t) => !t.startsWith('ExponentPushToken[') && !t.startsWith('ExpoPushToken['),
    );

    if (expoTokens.length > 0) {
      for (let i = 0; i < expoTokens.length; i += 100) {
        const chunk = expoTokens.slice(i, i + 100);
        try {
          const messages = chunk.map((to) => ({
            to,
            sound: 'default',
            priority: 'high',
            channelId: 'default',
            ttl: 86400,
            title,
            body,
            data: data && typeof data === 'object' ? data : {},
          }));
          const res = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'Accept-Encoding': 'gzip, deflate',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(messages),
          });
          if (!res.ok) {
            this.logger.warn(`Expo push HTTP ${res.status}: ${await res.text()}`);
          } else {
            const payload = (await res.json().catch(() => null)) as
              | { data?: Array<{ status?: string; message?: string; details?: { error?: string } }> }
              | null;
            const tickets = Array.isArray(payload?.data) ? payload.data : [];
            const unregistered: string[] = [];
            tickets.forEach((ticket, idx) => {
              if (ticket?.status === 'error') {
                this.logger.warn(`Expo push ticket error: ${ticket.message || ticket.details?.error || 'unknown'}`);
                if (ticket.details?.error === 'DeviceNotRegistered' && chunk[idx]) {
                  unregistered.push(chunk[idx]);
                }
              }
            });
            if (unregistered.length > 0) {
              await this.prisma.user
                .updateMany({
                  where: { pushToken: { in: unregistered } },
                  data: { pushToken: null, pushPlatform: null },
                })
                .catch(() => {});
            }
          }
        } catch (err) {
          this.logger.warn(`Expo push dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    if (fcmTokens.length > 0) {
      const stringData = this.stringifyPushData(data);
      for (let i = 0; i < fcmTokens.length; i += 500) {
        const chunk = fcmTokens.slice(i, i + 500);
        try {
          const response = await getMessaging().sendEachForMulticast({
            tokens: chunk,
            notification: { title, body },
            data: stringData,
            android: {
              priority: 'high',
              ttl: 86400 * 1000,
              notification: {
                sound: 'default',
                channelId: 'default',
                priority: 'max',
                visibility: 'public',
                defaultSound: true,
                defaultVibrateTimings: true,
              },
            },
            apns: {
              payload: {
                aps: { sound: 'default' },
              },
            },
          });
          if (response.failureCount > 0) {
            const invalidTokens: string[] = [];
            response.responses.forEach((resp, idx) => {
              if (!resp.success) {
                const code = resp.error?.code;
                if (
                  code === 'messaging/registration-token-not-registered' ||
                  code === 'messaging/invalid-registration-token'
                ) {
                  invalidTokens.push(chunk[idx]);
                }
              }
            });
            if (invalidTokens.length > 0) {
              await this.prisma.user
                .updateMany({
                  where: { pushToken: { in: invalidTokens } },
                  data: { pushToken: null, pushPlatform: null },
                })
                .catch(() => {});
            }
          }
        } catch (err) {
          this.logger.warn(`FCM push dispatch skipped/failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  }

  /** Sends a direct push notification (e.g. WhatsApp-style chat message) without polluting the System Alerts bell list. */
  async sendDirectPushToUser(
    userId: string,
    title: string,
    body: string,
    data?: Record<string, unknown>,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationsEnabled: true, pushToken: true },
    });
    if (!user?.notificationsEnabled || !user?.pushToken) {
      return;
    }
    void this.sendPushToTokens([user.pushToken], title, body, data);
  }

  /** Fire-and-forget style creator used by other services when an action should alert a user. Skips silently if the user has notifications turned off. */
  async create(userId: string, type: NotificationType, title: string, body: string, data?: Prisma.InputJsonValue) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { notificationsEnabled: true, pushToken: true },
    });
    if (user && !user.notificationsEnabled) {
      return null;
    }

    // Ensure crop-related notifications always carry the crop name in both data and body
    const dataObj: Record<string, unknown> =
      data && typeof data === 'object' && !Array.isArray(data) ? { ...(data as Record<string, unknown>) } : {};
    let resolvedCropName = typeof dataObj.cropName === 'string' ? dataObj.cropName.trim() : '';
    if (!resolvedCropName && typeof dataObj.cropCycleId === 'string' && dataObj.cropCycleId) {
      const cycle = await this.prisma.cropCycle.findUnique({
        where: { id: dataObj.cropCycleId },
        select: { cropName: true },
      });
      if (cycle?.cropName) resolvedCropName = cycle.cropName;
    } else if (!resolvedCropName && typeof dataObj.cropProblemId === 'string' && dataObj.cropProblemId) {
      const problem = await this.prisma.cropProblem.findUnique({
        where: { id: dataObj.cropProblemId },
        select: { cropCycle: { select: { cropName: true } } },
      });
      if (problem?.cropCycle?.cropName) resolvedCropName = problem.cropCycle.cropName;
    }

    let finalBody = body;
    if (resolvedCropName) {
      dataObj.cropName = resolvedCropName;
      const lowerTitle = title.toLowerCase();
      const lowerBody = body.toLowerCase();
      if (!lowerTitle.includes(resolvedCropName.toLowerCase()) && !lowerBody.includes(resolvedCropName.toLowerCase())) {
        finalBody = `[Crop: ${resolvedCropName}] ${body}`;
      }
    }

    const finalData = Object.keys(dataObj).length > 0 ? (dataObj as Prisma.InputJsonValue) : data;
    const created = await this.prisma.notification.create({ data: { userId, type, title, body: finalBody, data: finalData } });
    if (user?.pushToken) {
      void this.sendPushToTokens([user.pushToken], title, finalBody, {
        notificationId: created.id,
        type,
        ...dataObj,
      });
    }
    return created;
  }

  listMine(user: AuthUser) {
    const nowMs = Date.now();
    const cutoff48h = new Date(nowMs - 48 * 3600 * 1000);
    const cutoff24h = new Date(nowMs - 24 * 3600 * 1000);
    return this.prisma.notification.findMany({
      where: {
        userId: user.id,
        OR: [
          { isRead: false },
          {
            isRead: true,
            createdAt: { gte: cutoff48h },
            OR: [
              { readAt: { gte: cutoff24h } },
              { readAt: null, createdAt: { gte: cutoff24h } },
            ],
          },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getUnreadCount(user: AuthUser) {
    const count = await this.prisma.notification.count({ where: { userId: user.id, isRead: false } });
    return { count };
  }

  async markRead(user: AuthUser, id: string) {
    const notification = await this.prisma.notification.findFirst({ where: { id, userId: user.id } });
    if (!notification) {
      throw new NotFoundException('Notification not found.');
    }
    return this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllRead(user: AuthUser) {
    await this.prisma.notification.updateMany({
      where: { userId: user.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { success: true };
  }

  /** Admin: Broadcast notification to All Farmers, All Sellers, or All Users */
  async broadcastNotification(
    user: AuthUser,
    dto: {
      targetGroup: 'ALL_FARMERS' | 'ALL_SELLERS' | 'ALL_USERS';
      title: string;
      body: string;
      category?: string;
      schemeUrl?: string;
      productId?: string;
    },
  ) {
    let whereClause: Prisma.UserWhereInput = { deletedAt: null };

    if (dto.targetGroup === 'ALL_FARMERS') {
      whereClause = {
        deletedAt: null,
        OR: [
          { role: Role.FARMER },
          { roles: { has: Role.FARMER } },
        ],
      };
    } else if (dto.targetGroup === 'ALL_SELLERS') {
      whereClause = {
        deletedAt: null,
        OR: [
          { role: Role.TRADER },
          { roles: { has: Role.TRADER } },
          { sellerStore: { isNot: null } },
        ],
      };
    }

    const promotedProduct = dto.productId
      ? await this.prisma.product.findUnique({
          where: { id: dto.productId },
          select: { id: true, name: true },
        })
      : null;

    const productRoute = promotedProduct ? `/(user)/(tabs)/shop?productId=${promotedProduct.id}` : null;

    const recipients = await this.prisma.user.findMany({
      where: whereClause,
      select: { id: true, mobile: true, name: true, notificationsEnabled: true, pushToken: true },
    });

    if (recipients.length === 0) {
      return { success: true, count: 0, message: 'No recipients matched the target group.' };
    }

    const data = recipients.map((r) => ({
      userId: r.id,
      type: NotificationType.SYSTEM,
      title: dto.title,
      body: dto.body,
      data: {
        category: dto.category || (promotedProduct ? 'PRODUCT_PROMO' : 'BROADCAST'),
        schemeUrl: dto.schemeUrl || null,
        productId: promotedProduct?.id || null,
        productName: promotedProduct?.name || null,
        route: productRoute,
        targetGroup: dto.targetGroup,
        sentByAdminId: user.id,
      },
    }));

    await this.prisma.notification.createMany({
      data,
    });

    const pushTokens = recipients
      .filter((r) => r.notificationsEnabled && r.pushToken)
      .map((r) => r.pushToken as string);

    if (pushTokens.length > 0) {
      void this.sendPushToTokens(pushTokens, dto.title, dto.body, {
        category: dto.category || (promotedProduct ? 'PRODUCT_PROMO' : 'BROADCAST'),
        schemeUrl: dto.schemeUrl || '',
        productId: promotedProduct?.id || '',
        route: productRoute || '',
        targetGroup: dto.targetGroup,
      });
    }

    return {
      success: true,
      count: recipients.length,
      targetGroup: dto.targetGroup,
      message: `Successfully broadcast message to ${recipients.length} recipients!`,
    };
  }
}
