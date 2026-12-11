import type { AuthUser } from '../../common/types/auth-user.type';
import { NotificationsService } from './notifications.service';
export declare class NotificationsController {
    private readonly notificationsService;
    constructor(notificationsService: NotificationsService);
    listMine(user: AuthUser): import(".prisma/client").Prisma.PrismaPromise<{
        id: string;
        createdAt: Date;
        data: import("@prisma/client/runtime/library").JsonValue | null;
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
        data: import("@prisma/client/runtime/library").JsonValue | null;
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
    registerPushToken(user: AuthUser, dto: {
        pushToken: string;
        platform?: string;
        preferredLanguage?: string;
    }): Promise<{
        success: boolean;
        message: string;
    } | {
        success: boolean;
        message?: undefined;
    }>;
    unregisterPushToken(user: AuthUser): Promise<{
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
