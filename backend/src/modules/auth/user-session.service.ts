import { Injectable, Optional } from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from '../redis/redis.service';
import { PrismaService } from '../prisma/prisma.service';

export interface UserSession {
  sessionId: string;
  userId: string;
  createdAt: number;
  lastActiveAt: number;
  deviceInfo?: string;
}

const SESSION_TTL_SEC = 365 * 24 * 60 * 60; // 1 year — keep users logged in until explicit logout
const REVOKED_TTL_SEC = 365 * 24 * 60 * 60;
const IDLE_TOUCH_SYNC_INTERVAL_MS = 60 * 1000; // throttle Redis writes to at most 1/min per user session
const PRESENCE_DB_SYNC_INTERVAL_MS = 60 * 1000; // throttle DB presence writes to at most 1/min per user
const ACTIVE_SESSION_WINDOW_MS = 5 * 60 * 1000;
const MAX_SOCKET_DELTA_MS = 30 * 60 * 1000;

@Injectable()
export class UserSessionService {
  // L1 in-memory caches synced with Redis when RedisService is connected
  private readonly userSessions = new Map<string, UserSession[]>();
  private readonly revokedSessionIds = new Set<string>();
  private readonly revokedBeforeEpochSec = new Map<string, number>();
  private readonly lastSeenAt = new Map<string, number>();
  private readonly onlineSocketCounts = new Map<string, number>();
  private readonly lastRedisTouchSync = new Map<string, number>();
  private readonly pendingOnlineSeconds = new Map<string, number>();
  private readonly lastDbPresenceSyncAt = new Map<string, number>();

  constructor(
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  private userSessionsKey(userId: string) {
    return `auth:sessions:user:${userId}`;
  }

  private revokedSessionKey(sessionId: string) {
    return `auth:sessions:revoked:${sessionId}`;
  }

  private revokedBeforeKey(userId: string) {
    return `auth:sessions:revoked_before:${userId}`;
  }

  private persistUserSessions(userId: string, sessions: UserSession[]) {
    void this.redisService?.set(this.userSessionsKey(userId), sessions, SESSION_TTL_SEC).catch(() => null);
  }

  private persistRevokedSession(sessionId: string) {
    void this.redisService?.set(this.revokedSessionKey(sessionId), true, REVOKED_TTL_SEC).catch(() => null);
  }

  private persistRevokedBefore(userId: string, epochSec: number) {
    void this.redisService?.set(this.revokedBeforeKey(userId), epochSec, REVOKED_TTL_SEC).catch(() => null);
  }

  /**
   * Creates/registers a new session.
   * Enforces rules:
   * 1. >1 active session -> triggers multiple logins warning alert flag.
   * 2. >2 active sessions -> automatically evicts oldest active session(s) so max 2 remain.
   */
  createSession(userId: string, deviceInfo?: string): {
    sessionId: string;
    totalActiveSessions: number;
    hasMultipleLogins: boolean;
    warningMessage?: string;
    evictedOldest: boolean;
  } {
    let sessions = this.userSessions.get(userId) || [];
    const now = Date.now();
    const INACTIVITY_EXPIRY_MS = 120 * 60 * 1000; // 120 minutes

    // Clean up expired sessions so dead sessions don't trigger false multiple-logins warnings
    sessions = sessions.filter((s) => now - s.lastActiveAt < INACTIVITY_EXPIRY_MS);

    // If logging in from the same device / client, replace that device's session cleanly
    if (deviceInfo) {
      sessions = sessions.filter((s) => s.deviceInfo !== deviceInfo);
    }

    const newSessionId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36);
    
    const newSession: UserSession = {
      sessionId: newSessionId,
      userId,
      createdAt: now,
      lastActiveAt: now,
      deviceInfo,
    };

    sessions.push(newSession);

    let evictedOldest = false;
    // Auto-logout oldest logins if count exceeds 2
    while (sessions.length > 2) {
      const evicted = sessions.shift(); // remove oldest session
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
    let warningMessage: string | undefined;

    if (evictedOldest) {
      warningMessage = '⚠️ Maximum 2 logins allowed! Your oldest session on another device was automatically logged out.';
    } else if (hasMultipleLogins) {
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

  /**
   * Async Redis-backed session validation (used by JwtStrategy & ChatGateway)
   * with seamless L1 fallback when Redis is unavailable.
   */
  async isValidSessionAsync(
    userId: string,
    sessionId?: string,
    tokenIatSec?: number,
    isStaffOrPartner?: boolean,
    isAdvisor?: boolean,
  ): Promise<boolean> {
    if (this.redisService) {
      const redisRevokedBefore = await this.redisService.get<number>(this.revokedBeforeKey(userId));
      if (typeof redisRevokedBefore === 'number') {
        this.revokedBeforeEpochSec.set(userId, redisRevokedBefore);
        if (tokenIatSec && tokenIatSec < redisRevokedBefore) {
          return false;
        }
      }
      if (sessionId) {
        const isRevokedInRedis = await this.redisService.get<boolean>(this.revokedSessionKey(sessionId));
        if (isRevokedInRedis) {
          this.revokedSessionIds.add(sessionId);
          return false;
        }
        if (!this.userSessions.has(userId)) {
          const redisSessions = await this.redisService.get<UserSession[]>(this.userSessionsKey(userId));
          if (Array.isArray(redisSessions)) {
            this.userSessions.set(userId, redisSessions);
          }
        }
      }
    }
    return this.isValidSession(userId, sessionId, tokenIatSec, isStaffOrPartner, isAdvisor);
  }

  /**
   * Validates whether a specific sessionId is still active for the user.
   * If isAdvisor is true, timeout is completely bypassed so advisor stays permanently logged in.
   * If isStaffOrPartner is true and not advisor, enforces 120-minute idle inactivity timeout.
   */
  isValidSession(userId: string, sessionId?: string, tokenIatSec?: number, isStaffOrPartner?: boolean, isAdvisor?: boolean): boolean {
    const revokedBefore = this.revokedBeforeEpochSec.get(userId);
    if (revokedBefore && tokenIatSec && tokenIatSec < revokedBefore) {
      return false;
    }
    if (!sessionId) return true; // backward compatibility for tokens without sid
    if (this.revokedSessionIds.has(sessionId)) {
      return false;
    }

    if (!this.userSessions.has(userId)) {
      // First request after fresh process restart: hydrate this active session cleanly unless revoked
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

    const sessions = this.userSessions.get(userId)!;
    const session = sessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      // For regular app users & advisors, re-hydrate if Redis/memory cache evicted it and it was never explicitly revoked
      if (!isStaffOrPartner) {
        const rehydrated: UserSession = {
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

    // Advisors stay logged in permanently with no inactivity timeout
    if (isAdvisor) {
      return true;
    }

    // 120-Minute Inactivity Idle Session Check for Staff, Admin & Partners
    if (isStaffOrPartner) {
      const STAFF_IDLE_TIMEOUT_MS = 120 * 60 * 1000; // 120 minutes (2 hours)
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

  private flushPresenceToDb(userId: string, now: number, force = false): void {
    if (!this.prisma?.user) return;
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

  private recordPresenceActivity(userId: string, forceFlush = false): void {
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

  touchActivity(userId: string): void {
    this.recordPresenceActivity(userId);
  }

  /**
   * Update last active timestamp for a session.
   */
  touchSession(userId: string, sessionId?: string): void {
    const now = Date.now();
    this.recordPresenceActivity(userId);
    if (!sessionId) return;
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

  setSocketConnected(userId: string, connected: boolean): void {
    const current = this.onlineSocketCounts.get(userId) ?? 0;
    if (connected) {
      this.onlineSocketCounts.set(userId, current + 1);
      this.recordPresenceActivity(userId);
    } else if (current <= 1) {
      this.recordPresenceActivity(userId, true);
      this.onlineSocketCounts.delete(userId);
    } else {
      this.onlineSocketCounts.set(userId, current - 1);
    }
  }

  getUserPresence(
    userId: string,
    onlineWindowMs = 5 * 60 * 1000,
  ): { isOnline: boolean; lastSeenAt: number | null; pendingOnlineSeconds: number } {
    const sockets = this.onlineSocketCounts.get(userId) ?? 0;
    const lastSeen = this.lastSeenAt.get(userId) ?? null;
    const isOnline = sockets > 0 || (lastSeen !== null && Date.now() - lastSeen <= onlineWindowMs);
    const pendingOnlineSeconds = this.pendingOnlineSeconds.get(userId) ?? 0;
    return { isOnline, lastSeenAt: lastSeen, pendingOnlineSeconds };
  }

  /**
   * Logs out all other active sessions for userId except currentSessionId.
   */
  logoutOtherSessions(userId: string, currentSessionId: string): { loggedOutCount: number } {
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

  /**
   * Removes a specific session for userId on explicit logout.
   */
  logoutSession(userId: string, sessionId: string): void {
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

  /**
   * Invalidates all active sessions and tokens issued before now (used after password reset or lock).
   */
  clearAllSessions(userId: string): void {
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

  /**
   * Returns current active sessions for a user.
   */
  getActiveSessions(userId: string): UserSession[] {
    return this.userSessions.get(userId) || [];
  }
}
