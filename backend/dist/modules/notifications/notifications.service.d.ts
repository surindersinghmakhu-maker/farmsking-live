import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../../common/types/auth-user.type';
export declare class NotificationsService {
    private readonly prisma;
    private readonly logger;
    constructor(prisma: PrismaService);
    registerPushToken(user: AuthUser, pushToken: string, platform?: string, preferredLanguage?: string): Promise<{
        success: boolean;
        message: string;
    } | {
        success: boolean;
        message?: undefined;
    }>;
    unregisterPushToken(user: AuthUser): Promise<{
        success: boolean;
    }>;
    private stringifyPushData;
    private sendPushToTokens;
    sendDirectPushToUser(userId: string, title: string, body: string, data?: Record<string, unknown>): Promise<void>;
    create(userId: string, type: NotificationType, title: string, body: string, data?: Prisma.InputJsonValue): Promise<{
        id: string;
        createdAt: Date;
        data: Prisma.JsonValue | null;
        body: string;
        title: string;
        type: import(".prisma/client").$Enums.NotificationType;
        isRead: boolean;
        readAt: Date | null;
        userId: string;
    } | null>;
    listMine(user: AuthUser): Prisma.PrismaPromise<{
        id: string;
        createdAt: Date;
        data: Prisma.JsonValue | null;
        body: string;
        title: string;
        type: import(".prisma/client").$Enums.NotificationType;
        isRead: boolean;
        readAt: Date | null;
        userId: string;
    }[]>;
    getUnreadCount(user: AuthUser): Promise<{
        count: number;
    }>;
    markRead(user: AuthUser, id: string): Promise<{
        id: string;
        createdAt: Date;
        data: Prisma.JsonValue | null;
        body: string;
        title: string;
        type: import(".prisma/client").$Enums.NotificationType;
        isRead: boolean;
        readAt: Date | null;
        userId: string;
    }>;
    markAllRead(user: AuthUser): Promise<{
        success: boolean;
    }>;
    broadcastNotification(user: AuthUser, dto: {
        targetGroup: 'ALL_FARMERS' | 'ALL_SELLERS' | 'ALL_USERS';
        title: string;
        body: string;
        category?: string;
        schemeUrl?: string;
        productId?: string;
    }): Promise<{
        success: boolean;
        count: number;
        message: string;
        targetGroup?: undefined;
    } | {
        success: boolean;
        count: number;
        targetGroup: "ALL_FARMERS" | "ALL_SELLERS" | "ALL_USERS";
        message: string;
    }>;
}
