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
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserSessionService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const redis_service_1 = require("../redis/redis.service");
const prisma_service_1 = require("../prisma/prisma.service");
const SESSION_TTL_SEC = 365 * 24 * 60 * 60;
const REVOKED_TTL_SEC = 365 * 24 * 60 * 60;
const IDLE_TOUCH_SYNC_INTERVAL_MS = 60 * 1000;
const PRESENCE_DB_SYNC_INTERVAL_MS = 60 * 1000;
const ACTIVE_SESSION_WINDOW_MS = 5 * 60 * 1000;
const MAX_SOCKET_DELTA_MS = 30 * 60 * 1000;
let UserSessionService = class UserSessionService {
    constructor(redisService, prisma) {
        this.redisService = redisService;
        this.prisma = prisma;
        this.userSessions = new Map();
        this.revokedSessionIds = new Set();
        this.revokedBeforeEpochSec = new Map();
        this.lastSeenAt = new Map();
        this.onlineSocketCounts = new Map();
        this.lastRedisTouchSync = new Map();
        this.pendingOnlineSeconds = new Map();
        this.lastDbPresenceSyncAt = new Map();
    }
    userSessionsKey(userId) {
        return `auth:sessions:user:${userId}`;
    }
    revokedSessionKey(sessionId) {
        return `auth:sessions:revoked:${sessionId}`;
    }
    revokedBeforeKey(userId) {
        return `auth:sessions:revoked_before:${userId}`;
    }
    persistUserSessions(userId, sessions) {
        void this.redisService?.set(this.userSessionsKey(userId), sessions, SESSION_TTL_SEC).catch(() => null);
    }
    persistRevokedSession(sessionId) {
        void this.redisService?.set(this.revokedSessionKey(sessionId), true, REVOKED_TTL_SEC).catch(() => null);
    }
    persistRevokedBefore(userId, epochSec) {
        void this.redisService?.set(this.revokedBeforeKey(userId), epochSec, REVOKED_TTL_SEC).catch(() => null);
    }
    createSession(userId, deviceInfo) {
        let sessions = this.userSessions.get(userId) || [];
        const now = Date.now();
        const INACTIVITY_EXPIRY_MS = 120 * 60 * 1000;
        sessions = sessions.filter((s) => now - s.lastActiveAt < INACTIVITY_EXPIRY_MS);
        if (deviceInfo) {
            sessions = sessions.filter((s) => s.deviceInfo !== deviceInfo);
        }
        const newSessionId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36);
        const newSession = {
            sessionId: newSessionId,
            userId,
            createdAt: now,
            lastActiveAt: now,
            deviceInfo,
        };
        sessions.push(newSession);
        let evictedOldest = false;
        while (sessions.length > 2) {
            const evicted = sessions.shift();
            if (evicted?.sessionId) {
                this.revokedSessionIds.add(evicted.sessionId);
                this.persistRevokedSession(evicted.sessionId);
            }
            evictedOldest = true;
        }
        this.userSessions.set(userId, sessions);
        this.lastSeenAt.set(userId, now);
        this.flushPresenceToDb(userId, now, true);
        this.persistUserSessions(userId, sessions);
        const totalActiveSessions = sessions.length;
        const hasMultipleLogins = totalActiveSessions > 1;
        let warningMessage;
        if (evictedOldest) {
            warningMessage = '⚠️ Maximum 2 logins allowed! Your oldest session on another device was automatically logged out.';
        }
        else if (hasMultipleLogins) {
            warningMessage = '⚠️ Warning: Account logged in on 2 devices! You can logout from other devices in Settings.';
        }
        return {
            sessionId: newSessionId,
            totalActiveSessions,
            hasMultipleLogins,
            warningMessage,
            evictedOldest,
        };
    }
    async isValidSessionAsync(userId, sessionId, tokenIatSec, isStaffOrPartner, isAdvisor) {
        if (this.redisService) {
            const redisRevokedBefore = await this.redisService.get(this.revokedBeforeKey(userId));
            if (typeof redisRevokedBefore === 'number') {
                this.revokedBeforeEpochSec.set(userId, redisRevokedBefore);
                if (tokenIatSec && tokenIatSec < redisRevokedBefore) {
                    return false;
                }
            }
            if (sessionId) {
                const isRevokedInRedis = await this.redisService.get(this.revokedSessionKey(sessionId));
                if (isRevokedInRedis) {
                    this.revokedSessionIds.add(sessionId);
                    return false;
                }
                if (!this.userSessions.has(userId)) {
                    const redisSessions = await this.redisService.get(this.userSessionsKey(userId));
                    if (Array.isArray(redisSessions)) {
                        this.userSessions.set(userId, redisSessions);
                    }
                }
            }
        }
        return this.isValidSession(userId, sessionId, tokenIatSec, isStaffOrPartner, isAdvisor);
    }
    isValidSession(userId, sessionId, tokenIatSec, isStaffOrPartner, isAdvisor) {
        const revokedBefore = this.revokedBeforeEpochSec.get(userId);
        if (revokedBefore && tokenIatSec && tokenIatSec < revokedBefore) {
            return false;
        }
        if (!sessionId)
            return true;
        if (this.revokedSessionIds.has(sessionId)) {
            return false;
        }
        if (!this.userSessions.has(userId)) {
            this.userSessions.set(userId, [
                {
                    sessionId,
                    userId,
                    createdAt: Date.now(),
                    lastActiveAt: Date.now(),
                },
            ]);
            return true;
        }
        const sessions = this.userSessions.get(userId);
        const session = sessions.find((s) => s.sessionId === sessionId);
        if (!session) {
            if (!isStaffOrPartner) {
                const rehydrated = {
                    sessionId,
                    userId,
                    createdAt: Date.now(),
                    lastActiveAt: Date.now(),
                };
                const nextSessions = [...sessions, rehydrated];
                this.userSessions.set(userId, nextSessions);
                this.persistUserSessions(userId, nextSessions);
                return true;
            }
            return false;
        }
        if (isAdvisor) {
            return true;
        }
        if (isStaffOrPartner) {
            const STAFF_IDLE_TIMEOUT_MS = 120 * 60 * 1000;
            const now = Date.now();
            if (now - session.lastActiveAt > STAFF_IDLE_TIMEOUT_MS) {
                this.revokedSessionIds.add(sessionId);
                this.persistRevokedSession(sessionId);
                const remaining = sessions.filter((s) => s.sessionId !== sessionId);
                this.userSessions.set(userId, remaining);
                this.persistUserSessions(userId, remaining);
                return false;
            }
        }
        return true;
    }
    flushPresenceToDb(userId, now, force = false) {
        if (!this.prisma?.user)
            return;
        const lastDbSync = this.lastDbPresenceSyncAt.get(userId) ?? 0;
        const pendingSec = this.pendingOnlineSeconds.get(userId) ?? 0;
        if (!force && now - lastDbSync < PRESENCE_DB_SYNC_INTERVAL_MS) {
            return;
        }
        this.lastDbPresenceSyncAt.set(userId, now);
        if (pendingSec > 0) {
            this.pendingOnlineSeconds.set(userId, 0);
        }
        void this.prisma.user
            .update({
            where: { id: userId },
            data: {
                lastSeenAt: new Date(now),
                ...(pendingSec > 0 ? { totalOnlineSeconds: { increment: pendingSec } } : {}),
            },
        })
            .catch(() => {
            if (pendingSec > 0) {
                this.pendingOnlineSeconds.set(userId, (this.pendingOnlineSeconds.get(userId) ?? 0) + pendingSec);
            }
        });
    }
    recordPresenceActivity(userId, forceFlush = false) {
        const now = Date.now();
        const prev = this.lastSeenAt.get(userId);
        const hasSocket = (this.onlineSocketCounts.get(userId) ?? 0) > 0;
        if (prev && now > prev) {
            const deltaMs = now - prev;
            const maxWindow = hasSocket ? MAX_SOCKET_DELTA_MS : ACTIVE_SESSION_WINDOW_MS;
            if (deltaMs <= maxWindow) {
                const addSec = Math.round(deltaMs / 1000);
                if (addSec > 0) {
                    this.pendingOnlineSeconds.set(userId, (this.pendingOnlineSeconds.get(userId) ?? 0) + addSec);
                }
            }
        }
        this.lastSeenAt.set(userId, now);
        this.flushPresenceToDb(userId, now, forceFlush);
    }
    touchActivity(userId) {
        this.recordPresenceActivity(userId);
    }
    touchSession(userId, sessionId) {
        const now = Date.now();
        this.recordPresenceActivity(userId);
        if (!sessionId)
            return;
        const sessions = this.userSessions.get(userId);
        if (sessions) {
            const session = sessions.find((s) => s.sessionId === sessionId);
            if (session) {
                session.lastActiveAt = now;
                const lastSync = this.lastRedisTouchSync.get(sessionId) ?? 0;
                if (now - lastSync >= IDLE_TOUCH_SYNC_INTERVAL_MS) {
                    this.lastRedisTouchSync.set(sessionId, now);
                    this.persistUserSessions(userId, sessions);
                }
            }
        }
    }
    setSocketConnected(userId, connected) {
        const current = this.onlineSocketCounts.get(userId) ?? 0;
        if (connected) {
            this.onlineSocketCounts.set(userId, current + 1);
            this.recordPresenceActivity(userId);
        }
        else if (current <= 1) {
            this.recordPresenceActivity(userId, true);
            this.onlineSocketCounts.delete(userId);
        }
        else {
            this.onlineSocketCounts.set(userId, current - 1);
        }
    }
    getUserPresence(userId, onlineWindowMs = 5 * 60 * 1000) {
        const sockets = this.onlineSocketCounts.get(userId) ?? 0;
        const lastSeen = this.lastSeenAt.get(userId) ?? null;
        const isOnline = sockets > 0 || (lastSeen !== null && Date.now() - lastSeen <= onlineWindowMs);
        const pendingOnlineSeconds = this.pendingOnlineSeconds.get(userId) ?? 0;
        return { isOnline, lastSeenAt: lastSeen, pendingOnlineSeconds };
    }
    logoutOtherSessions(userId, currentSessionId) {
        const sessions = this.userSessions.get(userId) || [];
        for (const s of sessions) {
            if (s.sessionId !== currentSessionId) {
                this.revokedSessionIds.add(s.sessionId);
            }
        }
        const remaining = sessions.filter((s) => s.sessionId === currentSessionId);
        const count = sessions.length - remaining.length;
        for (const s of sessions) {
            if (s.sessionId !== currentSessionId) {
                this.persistRevokedSession(s.sessionId);
            }
        }
        this.userSessions.set(userId, remaining);
        this.persistUserSessions(userId, remaining);
        return { loggedOutCount: count };
    }
    logoutSession(userId, sessionId) {
        if (sessionId) {
            this.revokedSessionIds.add(sessionId);
            this.persistRevokedSession(sessionId);
        }
        const sessions = this.userSessions.get(userId) || [];
        const remaining = sessions.filter((s) => s.sessionId !== sessionId);
        this.userSessions.set(userId, remaining);
        this.persistUserSessions(userId, remaining);
        if (remaining.length === 0) {
            this.recordPresenceActivity(userId, true);
            this.lastSeenAt.delete(userId);
        }
    }
    clearAllSessions(userId) {
        this.recordPresenceActivity(userId, true);
        const sessions = this.userSessions.get(userId) || [];
        for (const s of sessions) {
            this.revokedSessionIds.add(s.sessionId);
            this.persistRevokedSession(s.sessionId);
        }
        this.userSessions.set(userId, []);
        this.persistUserSessions(userId, []);
        const epochSec = Math.floor(Date.now() / 1000) + 1;
        this.revokedBeforeEpochSec.set(userId, epochSec);
        this.persistRevokedBefore(userId, epochSec);
        this.lastSeenAt.delete(userId);
        this.onlineSocketCounts.delete(userId);
    }
    getActiveSessions(userId) {
        return this.userSessions.get(userId) || [];
    }
};
exports.UserSessionService = UserSessionService;
exports.UserSessionService = UserSessionService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Optional)()),
    __param(1, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [redis_service_1.RedisService,
        prisma_service_1.PrismaService])
], UserSessionService);
//# sourceMappingURL=user-session.service.js.map