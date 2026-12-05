import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';
export interface UserSession {
    sessionId: string;
    userId: string;
    createdAt: number;
    lastActiveAt: number;
    deviceInfo?: string;
}
export declare class UserSessionService {
    private readonly redisService?;
    private readonly prisma?;
    private readonly userSessions;
    private readonly revokedSessionIds;
    private readonly revokedBeforeEpochSec;
    private readonly lastSeenAt;
    private readonly onlineSocketCounts;
    private readonly lastRedisTouchSync;
    private readonly pendingOnlineSeconds;
    private readonly lastDbPresenceSyncAt;
    constructor(redisService?: RedisService | undefined, prisma?: PrismaService | undefined);
    private userSessionsKey;
    private revokedSessionKey;
    private revokedBeforeKey;
    private persistUserSessions;
    private persistRevokedSession;
    private persistRevokedBefore;
    createSession(userId: string, deviceInfo?: string): {
        sessionId: string;
        totalActiveSessions: number;
        hasMultipleLogins: boolean;
        warningMessage?: string;
        evictedOldest: boolean;
    };
    isValidSessionAsync(userId: string, sessionId?: string, tokenIatSec?: number, isStaffOrPartner?: boolean, isAdvisor?: boolean): Promise<boolean>;
    isValidSession(userId: string, sessionId?: string, tokenIatSec?: number, isStaffOrPartner?: boolean, isAdvisor?: boolean): boolean;
    private flushPresenceToDb;
    private recordPresenceActivity;
    touchActivity(userId: string): void;
    touchSession(userId: string, sessionId?: string): void;
    setSocketConnected(userId: string, connected: boolean): void;
    getUserPresence(userId: string, onlineWindowMs?: number): {
        isOnline: boolean;
        lastSeenAt: number | null;
        pendingOnlineSeconds: number;
    };
    logoutOtherSessions(userId: string, currentSessionId: string): {
        loggedOutCount: number;
    };
    logoutSession(userId: string, sessionId: string): void;
    clearAllSessions(userId: string): void;
    getActiveSessions(userId: string): UserSession[];
}
