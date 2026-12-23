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
var AuthService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const jwt_1 = require("@nestjs/jwt");
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const crypto = __importStar(require("crypto"));
const sms_service_1 = require("../sms/sms.service");
const prisma_service_1 = require("../prisma/prisma.service");
const notifications_service_1 = require("../notifications/notifications.service");
const king_id_util_1 = require("../../common/utils/king-id.util");
const invite_coupon_util_1 = require("../../common/utils/invite-coupon.util");
const referral_coupon_util_1 = require("../../common/utils/referral-coupon.util");
const role_policy_util_1 = require("../../common/utils/role-policy.util");
const tax_compliance_util_1 = require("../../common/utils/tax-compliance.util");
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
if (!(0, app_1.getApps)().length) {
    (0, app_1.initializeApp)({
        projectId: 'farmsking-510606',
    });
}
const SAFE_USER_SELECT = {
    id: true,
    kingId: true,
    mobile: true,
    role: true,
    roles: true,
    deactivatedRoles: true,
    name: true,
    email: true,
    isEmailVerified: true,
    isPhoneVerified: true,
    pendingEmail: true,
    googleId: true,
    village: true,
    district: true,
    state: true,
    pincode: true,
    postOffice: true,
    sprayTankSizeL: true,
    soilType: true,
    waterType: true,
    preferredLanguage: true,
    upiId: true,
    billPrintingAddress: true,
    farmName: true,
    farmAddress: true,
    nurseryPlanTier: true,
    nurseryPlanActivatedAt: true,
    nurseryPlanExpiresAt: true,
    referredById: true,
    createdAt: true,
};
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
const whatsapp_group_sync_service_1 = require("../whatsapp/whatsapp-group-sync.service");
const app_settings_service_1 = require("../app-settings/app-settings.service");
const wallet_service_1 = require("../wallet/wallet.service");
const user_session_service_1 = require("./user-session.service");
const email_service_1 = require("../email/email.service");
const uploads_service_1 = require("../uploads/uploads.service");
const referrals_service_1 = require("../referrals/referrals.service");
let AuthService = AuthService_1 = class AuthService {
    constructor(prisma, jwtService, whatsappBotService, whatsappGroupSyncService, appSettingsService, walletService, userSessionService, emailService, uploadsService, smsService, notificationsService, referralsService) {
        this.prisma = prisma;
        this.jwtService = jwtService;
        this.whatsappBotService = whatsappBotService;
        this.whatsappGroupSyncService = whatsappGroupSyncService;
        this.appSettingsService = appSettingsService;
        this.walletService = walletService;
        this.userSessionService = userSessionService;
        this.emailService = emailService;
        this.uploadsService = uploadsService;
        this.smsService = smsService;
        this.notificationsService = notificationsService;
        this.referralsService = referralsService;
        this.logger = new common_1.Logger(AuthService_1.name);
        this.otpStore = new Map();
        this.mobileLinkOtpStore = new Map();
        this.loginOtpStore = new Map();
        this.verifiedOtpMobiles = new Map();
        this.registerOtpStore = new Map();
        this.partyOtpStore = new Map();
        this.partnerSignupOtpStore = new Map();
        this.upiOtpStore = new Map();
        this.emailOtpStore = new Map();
        this.partnerVerifiedMap = new Map();
    }
    async resolveReferrerByCode(rawCode, cleanMobileFallback) {
        let candidate = rawCode?.trim() || '';
        if (!candidate && cleanMobileFallback && this.prisma.verifiedSignupLead?.findUnique) {
            const lead = await this.prisma.verifiedSignupLead
                .findUnique({
                where: { mobile: cleanMobileFallback },
                select: { referralCode: true },
            })
                .catch(() => null);
            if (lead?.referralCode?.trim()) {
                candidate = lead.referralCode.trim();
            }
        }
        if (!candidate)
            return null;
        const cleanCode = candidate.trim();
        const rawDigits = cleanCode.replace(/\D/g, '');
        const cleanReferrerMobile = rawDigits.slice(-10);
        let referrer = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { kingId: { equals: cleanCode, mode: 'insensitive' } },
                    ...(rawDigits
                        ? [
                            { kingId: rawDigits },
                            { kingId: rawDigits.padStart(8, '0') },
                            { kingId: { endsWith: rawDigits } },
                        ]
                        : []),
                ],
                deletedAt: null,
            },
            select: { id: true, kingId: true },
        });
        if (!referrer && cleanReferrerMobile.length === 10) {
            referrer = await this.prisma.user.findFirst({
                where: {
                    OR: [
                        { mobile: cleanReferrerMobile },
                        { mobile: `+91${cleanReferrerMobile}` },
                        { mobile: { endsWith: cleanReferrerMobile } },
                    ],
                    deletedAt: null,
                },
                select: { id: true, kingId: true },
            });
        }
        if (!referrer) {
            const coupon = await this.prisma.coupon.findFirst({
                where: { code: { equals: cleanCode, mode: 'insensitive' } },
                select: { createdById: true, businessPartnerId: true },
            });
            const ownerId = coupon?.createdById || coupon?.businessPartnerId;
            if (ownerId) {
                referrer = await this.prisma.user.findFirst({
                    where: { id: ownerId, deletedAt: null },
                    select: { id: true, kingId: true },
                });
            }
        }
        return referrer;
    }
    async finalizeSignupReferral(newUserId, referrer) {
        if (!referrer || referrer.id === newUserId)
            return;
        await this.prisma.user.updateMany({
            where: { id: newUserId, referredById: null },
            data: { referredById: referrer.id },
        });
        if (this.referralsService) {
            await this.referralsService.linkReferralOnSignUp(newUserId, referrer.kingId || referrer.id).catch(() => null);
        }
        await (0, referral_coupon_util_1.provisionReferralWelcomeCoupon)(this.prisma, newUserId, referrer.id).catch(() => null);
    }
    async sendWhatsAppOtp(mobile) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        const serverOtp = crypto.randomInt(100000, 1000000).toString();
        const success = await this.whatsappBotService.sendOtpMessage(cleanMobile, serverOtp);
        return {
            success,
            message: success ? 'WhatsApp OTP sent via server dispatch.' : 'WhatsApp Bot not connected.',
        };
    }
    isOwnerOrTestMobile(mobile) {
        const clean = (mobile || '').replace(/\D/g, '').slice(-10);
        return (clean === '9501529971' ||
            clean === '9872066901' ||
            clean === '9577622000' ||
            clean === '9876543210');
    }
    normalizeIndianMobile(raw) {
        const clean = (raw || '').replace(/\D/g, '').slice(-10);
        if (!/^[6-9]\d{9}$/.test(clean)) {
            throw new common_1.BadRequestException('Please enter a valid 10-digit Indian mobile number.');
        }
        return clean;
    }
    async issueMobileOtpChallenge(store, key, rawMobile, ttlMs = 10 * 60 * 1000, digits = 4) {
        const cleanMobile = this.normalizeIndianMobile(rawMobile);
        const min = digits === 6 ? 100000 : 1000;
        const max = digits === 6 ? 1000000 : 10000;
        const otpCode = crypto.randomInt(min, max).toString();
        store.set(key, {
            otp: otpCode,
            expiresAt: Date.now() + ttlMs,
            attempts: 0,
        });
        const isOwnerOrTestMobile = this.isOwnerOrTestMobile(cleanMobile);
        if (process.env.NODE_ENV !== 'production') {
            this.logger.warn(`[Mobile OTP Challenge for +91 ${cleanMobile} (${key})]: ${otpCode}`);
        }
        let sentViaWhatsApp = false;
        let sentViaSms = false;
        if (this.smsService) {
            try {
                const smsRes = await this.smsService.sendTextMessage(cleanMobile, `Your FarmsKing verification code is ${otpCode}. Valid for 10 minutes. - FarmsKing Technologies Private Limited`, 'OTP_CHALLENGE');
                sentViaSms = Boolean(smsRes?.success);
            }
            catch {
                sentViaSms = false;
            }
        }
        const isDev = process.env.NODE_ENV !== 'production' &&
            (process.env.ALLOW_DEV_OTP_RESPONSE === 'true' || isOwnerOrTestMobile || (!sentViaWhatsApp && !sentViaSms));
        return {
            success: true,
            mobile: cleanMobile,
            sentViaWhatsApp,
            sentViaSms,
            message: sentViaWhatsApp
                ? `${digits}-digit verification code sent via WhatsApp (+91 ${cleanMobile}).`
                : sentViaSms
                    ? `${digits}-digit verification code sent via SMS (+91 ${cleanMobile}).`
                    : 'Verification code generated. Please verify to continue.',
            devOtp: isDev ? otpCode : undefined,
            expiresInSeconds: Math.floor(ttlMs / 1000),
        };
    }
    verifyMobileOtpChallenge(store, key, providedOtp, maxAttempts = 5) {
        const stored = store.get(key);
        const provided = (providedOtp || '').trim();
        if (!stored) {
            throw new common_1.BadRequestException('OTP not requested or already used. Please request a fresh OTP.');
        }
        if (Date.now() > stored.expiresAt) {
            store.delete(key);
            throw new common_1.BadRequestException('OTP has expired. Please request a fresh OTP.');
        }
        if (stored.attempts >= maxAttempts) {
            store.delete(key);
            throw new common_1.BadRequestException('Too many invalid OTP attempts. Please request a fresh OTP.');
        }
        const expectedBuf = Buffer.from(stored.otp, 'utf8');
        const providedBuf = Buffer.from(provided, 'utf8');
        const isMatch = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
        if (!isMatch) {
            stored.attempts += 1;
            if (stored.attempts >= maxAttempts) {
                store.delete(key);
                throw new common_1.BadRequestException('Too many invalid OTP attempts. Code invalidated; please request a fresh OTP.');
            }
            throw new common_1.BadRequestException(`Invalid OTP. ${maxAttempts - stored.attempts} attempt(s) remaining.`);
        }
        store.delete(key);
        return true;
    }
    async sendRegisterOtp(mobile) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        if (typeof this.prisma.user?.findFirst === 'function') {
            const existing = await this.findActiveUserByMobile(cleanMobile);
            if (existing?.isPermanentlyBlocked) {
                throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
            }
        }
        return this.issueMobileOtpChallenge(this.registerOtpStore, cleanMobile, cleanMobile, 10 * 60 * 1000, 4);
    }
    async recordVerifiedSignupLead(params) {
        if (!this.prisma.verifiedSignupLead?.upsert)
            return;
        try {
            const cleanMobile = this.normalizeIndianMobile(params.mobile);
            const now = new Date();
            const existingLead = await this.prisma.verifiedSignupLead
                .findUnique?.({
                where: { mobile: cleanMobile },
                select: { id: true, attemptCount: true, status: true },
            })
                .catch(() => null);
            const nextStatus = params.forceUnread
                ? client_1.VerifiedLeadStatus.OTP_CONFIRMED
                : existingLead &&
                    existingLead.status !== client_1.VerifiedLeadStatus.OTP_CONFIRMED &&
                    existingLead.status !== client_1.VerifiedLeadStatus.DISMISSED
                    ? existingLead.status
                    : client_1.VerifiedLeadStatus.OTP_CONFIRMED;
            const saved = await this.prisma.verifiedSignupLead.upsert({
                where: { mobile: cleanMobile },
                create: {
                    mobile: cleanMobile,
                    sourceChannel: params.sourceChannel,
                    portal: params.portal || (params.sourceChannel === 'PARTNER_SIGNUP_OTP' ? 'PARTNER' : 'CLIENT'),
                    otpVerifiedAt: now,
                    lastAttemptAt: now,
                    attemptCount: 1,
                    ipAddress: params.ipAddress || null,
                    userAgent: params.userAgent || null,
                    referralCode: params.referralCode?.trim() || null,
                    capturedName: params.capturedName?.trim() || null,
                    capturedEmail: params.capturedEmail?.trim().toLowerCase() || null,
                    pincode: params.pincode?.trim() || null,
                    district: params.district?.trim() || null,
                    state: params.state?.trim() || null,
                    village: params.village?.trim() || null,
                    intendedRole: params.intendedRole || null,
                    convertedUserId: params.convertedUserId || null,
                    status: client_1.VerifiedLeadStatus.OTP_CONFIRMED,
                },
                update: {
                    sourceChannel: params.sourceChannel,
                    ...(params.portal ? { portal: params.portal } : {}),
                    lastAttemptAt: now,
                    attemptCount: { increment: 1 },
                    ...(params.ipAddress ? { ipAddress: params.ipAddress } : {}),
                    ...(params.userAgent ? { userAgent: params.userAgent } : {}),
                    ...(params.referralCode?.trim() ? { referralCode: params.referralCode.trim() } : {}),
                    ...(params.capturedName?.trim() ? { capturedName: params.capturedName.trim() } : {}),
                    ...(params.capturedEmail?.trim() ? { capturedEmail: params.capturedEmail.trim().toLowerCase() } : {}),
                    ...(params.pincode?.trim() ? { pincode: params.pincode.trim() } : {}),
                    ...(params.district?.trim() ? { district: params.district.trim() } : {}),
                    ...(params.state?.trim() ? { state: params.state.trim() } : {}),
                    ...(params.village?.trim() ? { village: params.village.trim() } : {}),
                    ...(params.intendedRole ? { intendedRole: params.intendedRole } : {}),
                    ...(params.convertedUserId ? { convertedUserId: params.convertedUserId } : {}),
                    status: nextStatus,
                },
            });
            if (!existingLead) {
                const admins = await this.prisma.user
                    .findMany?.({
                    where: { role: { in: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null },
                    select: { id: true },
                })
                    .catch(() => []);
                if (Array.isArray(admins) && admins.length > 0 && this.prisma.notification?.createMany) {
                    await this.prisma.notification
                        .createMany({
                        data: admins.map((a) => ({
                            userId: a.id,
                            type: client_1.NotificationType.SYSTEM,
                            title: 'First-Time Verified OTP Signup Lead',
                            body: `+91 ${cleanMobile} confirmed OTP via ${params.sourceChannel}${params.portal ? ` (${params.portal})` : ''} and has not completed signup yet.`,
                        })),
                    })
                        .catch(() => { });
                }
                await this.prisma.isoAuditLog
                    ?.create({
                    data: {
                        action: 'FIRST_TIME_OTP_CONFIRMED',
                        actorId: saved?.id || cleanMobile,
                        actorName: `+91 ${cleanMobile}`,
                        details: {
                            leadId: saved?.id,
                            mobile: cleanMobile,
                            sourceChannel: params.sourceChannel,
                            portal: params.portal || null,
                            ipAddress: params.ipAddress || null,
                            userAgent: params.userAgent || null,
                        },
                    },
                })
                    .catch(() => { });
            }
        }
        catch (err) {
            console.warn('[VerifiedSignupLead] Record notice:', err?.message);
        }
    }
    async markVerifiedLeadCompleted(mobile, user, status = client_1.VerifiedLeadStatus.COMPLETED_SELF) {
        if (!this.prisma.verifiedSignupLead?.updateMany)
            return;
        try {
            const cleanMobile = this.normalizeIndianMobile(mobile);
            await this.prisma.verifiedSignupLead.updateMany({
                where: { mobile: cleanMobile },
                data: {
                    status,
                    convertedUserId: user.id,
                    convertedAt: new Date(),
                    ...(user.role ? { intendedRole: user.role } : {}),
                    ...(user.name?.trim() ? { capturedName: user.name.trim() } : {}),
                    ...(user.email?.trim() ? { capturedEmail: user.email.trim().toLowerCase() } : {}),
                    ...(user.pincode?.trim() ? { pincode: user.pincode.trim() } : {}),
                    ...(user.district?.trim() ? { district: user.district.trim() } : {}),
                    ...(user.state?.trim() ? { state: user.state.trim() } : {}),
                    ...(user.village?.trim() ? { village: user.village.trim() } : {}),
                },
            });
        }
        catch { }
    }
    async verifyRegisterOtp(mobile, otp, meta) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        this.verifyMobileOtpChallenge(this.registerOtpStore, cleanMobile, otp);
        this.verifiedOtpMobiles.set(cleanMobile, Date.now() + 30 * 60 * 1000);
        const existingUser = await this.findActiveUserByMobile(cleanMobile);
        if (existingUser?.isPermanentlyBlocked) {
            this.verifiedOtpMobiles.delete(cleanMobile);
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        if (!existingUser) {
            await this.recordVerifiedSignupLead({
                mobile: cleanMobile,
                sourceChannel: 'REGISTER_OTP',
                portal: 'CLIENT',
                ipAddress: meta?.ipAddress,
                userAgent: meta?.userAgent,
            });
        }
        return {
            success: true,
            verified: true,
            mobile: cleanMobile,
            message: 'Mobile number verified successfully on server.',
        };
    }
    async sendPartyOtp(callerId, mobile) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        return this.issueMobileOtpChallenge(this.partyOtpStore, `${callerId}:${cleanMobile}`, cleanMobile, 10 * 60 * 1000, 4);
    }
    async verifyPartyOtp(callerId, mobile, otp) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        this.verifyMobileOtpChallenge(this.partyOtpStore, `${callerId}:${cleanMobile}`, otp);
        const existingUser = await this.findActiveUserByMobile(cleanMobile);
        return {
            success: true,
            verified: true,
            mobile: cleanMobile,
            kingId: existingUser?.kingId || null,
            registeredName: existingUser?.name || null,
            message: existingUser?.kingId
                ? `Verified registered FarmsKing user (${existingUser.kingId}).`
                : 'Mobile number verified via server OTP.',
        };
    }
    async verifyRegisteredMobileChallenge(userId, store, key, otp, firebaseIdToken) {
        if (firebaseIdToken) {
            let decodedToken;
            try {
                decodedToken = await (0, auth_1.getAuth)().verifyIdToken(firebaseIdToken);
            }
            catch (err) {
                throw new common_1.UnauthorizedException('Invalid or expired Firebase verification token: ' + (err?.message || 'Verification failed.'));
            }
            const phone = decodedToken?.phone_number;
            if (!phone) {
                throw new common_1.UnauthorizedException('No verified phone number attached to this Firebase credential.');
            }
            const tokenMobile = this.normalizeIndianMobile(String(phone));
            const user = await this.prisma.user.findUnique({
                where: { id: userId },
                select: { id: true, mobile: true },
            });
            if (!user || !user.mobile) {
                throw new common_1.BadRequestException('No registered mobile number found for this account.');
            }
            const userMobile = this.normalizeIndianMobile(user.mobile);
            if (tokenMobile !== userMobile) {
                throw new common_1.UnauthorizedException('Verified phone number does not match your registered account mobile number.');
            }
        }
        else {
            this.verifyMobileOtpChallenge(store, key, otp || '');
        }
    }
    async sendUpiUpdateOtp(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) {
            throw new common_1.BadRequestException('No registered mobile number found for this account.');
        }
        const cleanMobile = this.normalizeIndianMobile(user.mobile);
        const challenge = await this.issueMobileOtpChallenge(this.upiOtpStore, `upi:${userId}`, cleanMobile, 10 * 60 * 1000, 6);
        return {
            ...challenge,
            mobileMasked: `+91 ${cleanMobile.slice(0, 2)}******${cleanMobile.slice(-2)}`,
        };
    }
    async verifyUpiUpdateOtp(userId, otp, upiId, firebaseIdToken) {
        await this.verifyRegisteredMobileChallenge(userId, this.upiOtpStore, `upi:${userId}`, otp, firebaseIdToken);
        const cleanUpi = (upiId || '').trim();
        const updatedUser = await this.prisma.user.update({
            where: { id: userId },
            data: { upiId: cleanUpi || null },
            select: SAFE_USER_SELECT,
        });
        return {
            success: true,
            message: 'UPI ID verified and updated successfully.',
            upiId: updatedUser.upiId,
            user: updatedUser,
        };
    }
    async sendEmailUpdateOtp(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) {
            throw new common_1.BadRequestException('No registered mobile number found for this account.');
        }
        const cleanMobile = this.normalizeIndianMobile(user.mobile);
        const challenge = await this.issueMobileOtpChallenge(this.emailOtpStore, `email:${userId}`, cleanMobile, 10 * 60 * 1000, 6);
        return {
            ...challenge,
            mobileMasked: `+91 ${cleanMobile.slice(0, 2)}******${cleanMobile.slice(-2)}`,
        };
    }
    async verifyEmailUpdateOtp(userId, otp, email, firebaseIdToken) {
        const cleanEmail = (email || '').trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            throw new common_1.BadRequestException('Please enter a valid email address.');
        }
        const existing = await this.prisma.user.findFirst({
            where: { email: cleanEmail, id: { not: userId } },
            select: { id: true },
        });
        if (existing) {
            throw new common_1.ConflictException('This email address is already linked to another account.');
        }
        await this.verifyRegisteredMobileChallenge(userId, this.emailOtpStore, `email:${userId}`, otp, firebaseIdToken);
        const updatedUser = await this.prisma.user.update({
            where: { id: userId },
            data: {
                email: cleanEmail,
                isEmailVerified: true,
                pendingEmail: null,
            },
            select: SAFE_USER_SELECT,
        });
        return {
            success: true,
            message: 'Email address verified and updated successfully.',
            email: updatedUser.email,
            user: updatedUser,
        };
    }
    sanitizePartnerApplication(app) {
        if (!app)
            return null;
        const { passwordHash, ...rest } = app;
        return {
            ...rest,
            hasPassword: Boolean(passwordHash),
        };
    }
    buildPartnerUserSummary(user) {
        if (!user)
            return null;
        return {
            id: user.id,
            kingId: user.kingId ?? null,
            name: user.name,
            mobile: user.mobile,
            email: user.email ?? null,
            activeRoles: (0, role_policy_util_1.getActiveRolesList)(user),
            pincode: user.pincode ?? null,
            postOffice: user.postOffice ?? null,
            village: user.village ?? null,
            district: user.district ?? null,
            state: user.state ?? null,
            photoUrl: user.photoUrl ?? null,
            qualification: user.qualification ?? null,
            specialization: user.specialization ?? null,
            yearsExperience: user.yearsExperience ?? null,
            bio: user.bio ?? null,
            panNumber: user.panNumber ?? null,
            panDocUrl: user.panDocUrl ?? null,
            aadhaarLast4: user.aadhaarLast4 ?? null,
            aadhaarDocUrl: user.aadhaarDocUrl ?? null,
            aadhaarBackUrl: user.aadhaarBackUrl ?? null,
            gstin: user.gstin ?? null,
            gstDocUrl: user.gstDocUrl ?? null,
            bankAccountHolderName: user.bankAccountHolderName ?? null,
            bankAccountNumber: user.bankAccountNumber ?? null,
            bankIfsc: user.bankIfsc ?? null,
            upiId: user.upiId ?? null,
            chequeDocUrl: user.chequeDocUrl ?? null,
        };
    }
    assertPartnerEligibilityForExistingUser(user, requestedRole) {
        if (!user)
            return;
        const activeRoles = (0, role_policy_util_1.getActiveRolesList)(user);
        if (activeRoles.some((r) => role_policy_util_1.FARM_STAFF_ROLES.includes(r))) {
            throw new common_1.ConflictException('Supervisor and Labour Worker accounts cannot combine with Partner roles. Please apply with a dedicated mobile number.');
        }
        const existingPartnerRoles = activeRoles.filter((r) => role_policy_util_1.PARTNER_PORTAL_ROLES.includes(r));
        if (requestedRole) {
            if (existingPartnerRoles.includes(requestedRole)) {
                throw new common_1.ConflictException(`Your FarmsKing account already holds an active ${requestedRole} role.`);
            }
            (0, role_policy_util_1.assertRoleCombinationAllowed)([...activeRoles, requestedRole]);
        }
        else if (existingPartnerRoles.length > 0 &&
            !(existingPartnerRoles.length === 1 && (existingPartnerRoles[0] === client_1.Role.ADVISOR || existingPartnerRoles[0] === client_1.Role.AGENT))) {
            throw new common_1.ConflictException(`Your FarmsKing account already holds an active Partner role (${existingPartnerRoles.join(', ')}).`);
        }
    }
    async sendPartnerSignupOtp(mobile) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        const existingUser = await this.findActiveUserByMobile(cleanMobile);
        if (existingUser?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('This account has been permanently blocked. Please contact Admin Support.');
        }
        if (existingUser) {
            this.assertPartnerEligibilityForExistingUser(existingUser);
        }
        return this.issueMobileOtpChallenge(this.partnerSignupOtpStore, cleanMobile, cleanMobile, 15 * 60 * 1000, 6);
    }
    async verifyPartnerSignupOtp(mobile, otp, meta) {
        const cleanMobile = this.normalizeIndianMobile(mobile);
        this.verifyMobileOtpChallenge(this.partnerSignupOtpStore, cleanMobile, otp);
        this.partnerVerifiedMap.set(cleanMobile, Date.now() + 30 * 60 * 1000);
        const existingUser = await this.findActiveUserByMobile(cleanMobile);
        if (existingUser?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        if (existingUser) {
            this.assertPartnerEligibilityForExistingUser(existingUser);
        }
        const latestApp = await this.prisma.partnerApplication?.findFirst({
            where: { mobile: cleanMobile },
            orderBy: { createdAt: 'desc' },
        });
        const activeRoles = existingUser ? (0, role_policy_util_1.getActiveRolesList)(existingUser) : [];
        const activePartnerRoles = activeRoles.filter((r) => role_policy_util_1.PARTNER_PORTAL_ROLES.includes(r));
        if (!latestApp || latestApp.status !== client_1.PartnerApplicationStatus.PENDING) {
            await this.recordVerifiedSignupLead({
                mobile: cleanMobile,
                sourceChannel: 'PARTNER_SIGNUP_OTP',
                portal: 'PARTNER',
                ipAddress: meta?.ipAddress,
                userAgent: meta?.userAgent,
                capturedName: existingUser?.name || undefined,
                capturedEmail: existingUser?.email || undefined,
                pincode: existingUser?.pincode || undefined,
                district: existingUser?.district || undefined,
                state: existingUser?.state || undefined,
                village: existingUser?.village || undefined,
                convertedUserId: existingUser?.id || null,
                forceUnread: true,
            });
        }
        return {
            success: true,
            verified: true,
            mobile: cleanMobile,
            partnerUploadToken: this.signPartnerUploadToken(cleanMobile),
            existingUserSummary: this.buildPartnerUserSummary(existingUser),
            existingApplication: this.sanitizePartnerApplication(latestApp),
            activePartnerRoles,
            message: existingUser?.kingId
                ? `Verified! Existing FarmsKing King ID ${existingUser.kingId} found — approved partner role will link to the same King ID.`
                : 'Mobile verified! Complete your profile and KYC details to apply.',
        };
    }
    signPartnerUploadToken(mobile) {
        return this.jwtService.sign({ scope: 'PARTNER_KYC_UPLOAD', mobile }, { expiresIn: '30m' });
    }
    async getPartnerApplySessionForUser(userId) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });
        if (!user)
            throw new common_1.NotFoundException('User not found.');
        const cleanMobile = this.normalizeIndianMobile(user.mobile);
        this.partnerVerifiedMap.set(cleanMobile, Date.now() + 30 * 60 * 1000);
        const token = this.signPartnerUploadToken(cleanMobile);
        const activeRoles = (0, role_policy_util_1.getActiveRolesList)(user);
        const latestApp = await this.prisma.partnerApplication?.findFirst({
            where: { mobile: cleanMobile },
            orderBy: { createdAt: 'desc' },
        });
        return {
            success: true,
            mobile: cleanMobile,
            partnerUploadToken: token,
            existingUserSummary: this.buildPartnerUserSummary(user),
            existingApplication: this.sanitizePartnerApplication(latestApp),
            activePartnerRoles: activeRoles.filter((r) => role_policy_util_1.PARTNER_PORTAL_ROLES.includes(r)),
        };
    }
    async uploadPartnerKycDocument(partnerUploadToken, file) {
        if (!partnerUploadToken) {
            throw new common_1.UnauthorizedException('Mobile OTP verification token is required before uploading KYC documents.');
        }
        let payload;
        try {
            payload = this.jwtService.verify(partnerUploadToken);
        }
        catch {
            throw new common_1.UnauthorizedException('Partner upload session expired. Please verify OTP again.');
        }
        if (payload?.scope !== 'PARTNER_KYC_UPLOAD' || !payload?.mobile) {
            throw new common_1.UnauthorizedException('Invalid Partner KYC upload token.');
        }
        const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
        const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
        if (!allowedMimes.includes(baseMime)) {
            throw new common_1.BadRequestException('Only JPG, PNG, or WebP images are allowed for KYC document upload.');
        }
        if (!file.buffer?.length) {
            throw new common_1.BadRequestException('Uploaded image file is empty.');
        }
        if (!this.uploadsService) {
            throw new common_1.BadRequestException('Upload storage service is unavailable.');
        }
        const ext = baseMime.includes('png') ? '.png' : baseMime.includes('webp') ? '.webp' : '.jpg';
        const filename = `${crypto.randomUUID()}${ext}`;
        const { fileUrl, provider } = await this.uploadsService.uploadToActiveStorage(file.buffer, filename, baseMime, 'partner-kyc');
        return {
            success: true,
            fileUrl,
            provider,
        };
    }
    async applyForPartnerRole(dto) {
        const cleanMobile = this.normalizeIndianMobile(dto.mobile);
        let isVerified = false;
        const otpVerifiedUntil = this.partnerVerifiedMap.get(cleanMobile);
        if (otpVerifiedUntil && otpVerifiedUntil > Date.now()) {
            isVerified = true;
        }
        else if (dto.firebaseIdToken) {
            try {
                const decoded = await (0, auth_1.getAuth)().verifyIdToken(dto.firebaseIdToken);
                const tokenDigits = (decoded?.phone_number || '').replace(/\D/g, '').slice(-10);
                isVerified = Boolean(tokenDigits && tokenDigits === cleanMobile);
            }
            catch {
                throw new common_1.UnauthorizedException('Invalid or expired phone verification token.');
            }
        }
        if (!isVerified) {
            throw new common_1.UnauthorizedException('Please verify your mobile number with OTP before submitting your Partner application.');
        }
        if (!dto.termsAccepted) {
            throw new common_1.BadRequestException('Please accept the FarmsKing Partner Terms & Statutory TDS Compliance Policy.');
        }
        const existingUser = await this.findActiveUserByMobile(cleanMobile);
        if (existingUser) {
            if (existingUser.isPermanentlyBlocked) {
                throw new common_1.ForbiddenException('This account has been permanently blocked.');
            }
            this.assertPartnerEligibilityForExistingUser(existingUser, dto.requestedRole);
        }
        const cleanPan = (dto.panNumber?.trim() || existingUser?.panNumber || '').toUpperCase();
        if (!(0, tax_compliance_util_1.isValidPan)(cleanPan)) {
            throw new common_1.BadRequestException('Please enter a valid 10-character PAN Number (required for Sec 194-O/194-H/194-J TDS compliance).');
        }
        const resolvedPanDocUrl = dto.panDocUrl?.trim() || existingUser?.panDocUrl?.trim() || '';
        if (!resolvedPanDocUrl) {
            throw new common_1.BadRequestException('PAN Card photo/document upload is required.');
        }
        const cleanAadhaarLast4 = dto.aadhaarLast4?.trim() || existingUser?.aadhaarLast4?.trim() || '';
        if (!tax_compliance_util_1.AADHAAR_LAST4_REGEX.test(cleanAadhaarLast4)) {
            throw new common_1.BadRequestException('Please enter the exact last 4 digits of your Aadhaar card.');
        }
        const resolvedAadhaarDocUrl = dto.aadhaarDocUrl?.trim() || existingUser?.aadhaarDocUrl?.trim() || '';
        if (!resolvedAadhaarDocUrl) {
            throw new common_1.BadRequestException('Aadhaar Front document photo upload is required.');
        }
        const cleanIfsc = (dto.bankIfsc?.trim() || existingUser?.bankIfsc?.trim() || '').toUpperCase();
        const resolvedBankHolder = dto.bankAccountHolderName?.trim() || existingUser?.bankAccountHolderName?.trim() || existingUser?.name || '';
        const resolvedBankNumber = dto.bankAccountNumber?.trim() || existingUser?.bankAccountNumber?.trim() || '';
        if (!resolvedBankHolder || !resolvedBankNumber || !tax_compliance_util_1.IFSC_REGEX.test(cleanIfsc)) {
            throw new common_1.BadRequestException('Valid Bank Account Holder Name, Account Number, and 11-character IFSC Code are required for payouts.');
        }
        const resolvedChequeDocUrl = dto.chequeDocUrl?.trim() || existingUser?.chequeDocUrl?.trim() || '';
        if (!resolvedChequeDocUrl) {
            throw new common_1.BadRequestException('Cancelled Cheque or Bank Passbook copy is required.');
        }
        const resolvedPhotoUrl = dto.photoUrl?.trim() || existingUser?.photoUrl?.trim() || '';
        if (!resolvedPhotoUrl) {
            throw new common_1.BadRequestException('Passport-size profile photo is required.');
        }
        const cleanGstin = dto.gstin?.trim() ? dto.gstin.trim().toUpperCase() : null;
        if (cleanGstin && !(0, tax_compliance_util_1.isValidGstin)(cleanGstin)) {
            throw new common_1.BadRequestException('Entered GSTIN format is invalid. Please provide a valid 15-character GSTIN.');
        }
        if (dto.requestedRole === 'ADVISOR') {
            if (dto.advisorType !== 'FARM' && dto.advisorType !== 'GARDEN') {
                throw new common_1.BadRequestException('Please choose Farm Advisor or Garden Advisor specialization.');
            }
            if (!dto.qualification?.trim()) {
                throw new common_1.BadRequestException('Academic Qualification / Agronomy Certification is required for Advisors.');
            }
        }
        const resolvedSellerType = dto.sellerType || client_1.SellerType.FARMER;
        if (dto.requestedRole === 'SELLER') {
            if (!dto.storeName?.trim()) {
                throw new common_1.BadRequestException('Store / Brand Name is required for Seller registration.');
            }
            if (!dto.pickupAddress?.trim()) {
                throw new common_1.BadRequestException('Pickup Shop / Warehouse Address is required for Seller orders.');
            }
            if (!dto.pincode?.trim() || !/^\d{6}$/.test(dto.pincode.trim())) {
                throw new common_1.BadRequestException('Valid 6-digit Pickup PIN Code is required for Seller registration.');
            }
            if (resolvedSellerType === client_1.SellerType.COMMERCIAL) {
                if (!cleanGstin) {
                    throw new common_1.BadRequestException('Valid 15-character GSTIN is mandatory for Commercial Sellers under CGST Section 24.');
                }
                if (!dto.gstDocUrl?.trim()) {
                    throw new common_1.BadRequestException('GST Registration Certificate upload is mandatory for Commercial Sellers.');
                }
            }
        }
        const activeApp = await this.prisma.partnerApplication.findFirst({
            where: {
                mobile: cleanMobile,
                status: { in: [client_1.PartnerApplicationStatus.PENDING, client_1.PartnerApplicationStatus.REJECTED] },
            },
            orderBy: { createdAt: 'desc' },
        });
        let resolvedPasswordHash = activeApp?.passwordHash ?? null;
        if (dto.password?.trim()) {
            if (dto.password.trim().length < 8) {
                throw new common_1.BadRequestException('Partner login password must be at least 8 characters long.');
            }
            resolvedPasswordHash = await argon2.hash(dto.password.trim());
        }
        else if (!resolvedPasswordHash && (!existingUser || existingUser.passwordHash === 'OTP_ONLY_MANAGED')) {
            throw new common_1.BadRequestException('Please create a Partner login password (minimum 8 characters).');
        }
        const appPayload = {
            mobile: cleanMobile,
            requestedRole: dto.requestedRole,
            advisorType: dto.requestedRole === 'ADVISOR' ? dto.advisorType ?? null : null,
            nurseryPlanTier: dto.requestedRole === 'NURSERY_OWNER' ? (dto.nurseryPlanTier || 'BASIC') : null,
            name: dto.name.trim(),
            email: dto.email?.trim() ? dto.email.trim().toLowerCase() : null,
            passwordHash: resolvedPasswordHash,
            pincode: dto.pincode?.trim() || null,
            postOffice: dto.postOffice?.trim() || null,
            village: dto.village?.trim() || null,
            district: dto.district?.trim() || null,
            state: dto.state?.trim() || null,
            qualification: dto.qualification?.trim() || null,
            specialization: dto.specialization?.trim() || null,
            yearsExperience: typeof dto.yearsExperience === 'number' ? dto.yearsExperience : null,
            bio: dto.bio?.trim() || null,
            panNumber: cleanPan,
            panDocUrl: resolvedPanDocUrl,
            aadhaarLast4: cleanAadhaarLast4,
            aadhaarDocUrl: resolvedAadhaarDocUrl,
            aadhaarBackUrl: dto.aadhaarBackUrl?.trim() || existingUser?.aadhaarBackUrl?.trim() || null,
            gstin: cleanGstin,
            gstDocUrl: dto.gstDocUrl?.trim() || existingUser?.gstDocUrl?.trim() || null,
            bankAccountHolderName: resolvedBankHolder,
            bankAccountNumber: resolvedBankNumber,
            bankIfsc: cleanIfsc,
            upiId: dto.upiId?.trim() || null,
            chequeDocUrl: resolvedChequeDocUrl,
            photoUrl: resolvedPhotoUrl,
            storeName: dto.requestedRole === 'SELLER' || dto.requestedRole === 'NURSERY_OWNER' ? dto.storeName?.trim() || null : null,
            legalName: dto.requestedRole === 'SELLER' || dto.requestedRole === 'NURSERY_OWNER' ? dto.legalName?.trim() || null : null,
            sellerType: dto.requestedRole === 'SELLER' ? resolvedSellerType : null,
            pickupAddress: dto.requestedRole === 'SELLER' || dto.requestedRole === 'NURSERY_OWNER' ? dto.pickupAddress?.trim() || null : null,
            isPhoneVerified: true,
            termsAcceptedAt: new Date(),
            status: client_1.PartnerApplicationStatus.PENDING,
            rejectionReason: null,
            applicantUserId: existingUser?.id || null,
            reviewedById: null,
            reviewedAt: null,
        };
        const savedApp = activeApp
            ? await this.prisma.partnerApplication.update({
                where: { id: activeApp.id },
                data: {
                    ...appPayload,
                    resubmissionCount: activeApp.resubmissionCount + 1,
                },
            })
            : await this.prisma.partnerApplication.create({
                data: appPayload,
            });
        this.partnerVerifiedMap.delete(cleanMobile);
        if (this.prisma.verifiedSignupLead?.updateMany) {
            await this.prisma.verifiedSignupLead
                .updateMany({
                where: { mobile: cleanMobile, status: client_1.VerifiedLeadStatus.OTP_CONFIRMED },
                data: {
                    status: client_1.VerifiedLeadStatus.COMPLETED_SELF,
                    capturedName: savedApp.name,
                    capturedEmail: savedApp.email,
                    pincode: savedApp.pincode,
                    district: savedApp.district,
                    state: savedApp.state,
                    village: savedApp.village,
                    intendedRole: dto.requestedRole,
                    convertedAt: new Date(),
                },
            })
                .catch(() => { });
        }
        try {
            const admins = await this.prisma.user.findMany({
                where: { role: { in: [client_1.Role.ADMIN, client_1.Role.SUPER_ADMIN] }, deletedAt: null },
                select: { id: true },
            });
            if (admins.length > 0) {
                await this.prisma.notification.createMany({
                    data: admins.map((a) => ({
                        userId: a.id,
                        type: 'SYSTEM',
                        title: `New ${dto.requestedRole} Partner Application`,
                        body: `${savedApp.name} (+91 ${cleanMobile})${existingUser?.kingId ? ` [Existing King ID: ${existingUser.kingId}]` : ''} submitted KYC documents for ${dto.requestedRole} approval.`,
                    })),
                });
            }
            await this.prisma.isoAuditLog.create({
                data: {
                    action: activeApp ? 'PARTNER_APPLICATION_RESUBMITTED' : 'PARTNER_APPLICATION_SUBMITTED',
                    actorId: existingUser?.id || savedApp.id,
                    actorName: savedApp.name,
                    details: {
                        applicationId: savedApp.id,
                        mobile: cleanMobile,
                        requestedRole: dto.requestedRole,
                        existingKingId: existingUser?.kingId || null,
                    },
                },
            });
        }
        catch { }
        this.whatsappBotService
            .sendDirectTextMessage(cleanMobile, `🌾 FarmsKing Partner Application Received!\n\nHello ${savedApp.name}, your application for *${dto.requestedRole}* role is now *Under Admin Review*.\nYou will receive a confirmation once approved.${existingUser?.kingId ? `\nExisting King ID: ${existingUser.kingId} (preserved upon approval)` : ''}`)
            .catch(() => { });
        return {
            success: true,
            applicationId: savedApp.id,
            status: savedApp.status,
            requestedRole: savedApp.requestedRole,
            existingKingId: existingUser?.kingId || null,
            message: activeApp
                ? 'Updated Partner profile & KYC documents resubmitted for Admin approval.'
                : 'Partner application submitted! You can sign in to the Partner Dashboard once an Admin approves your account.',
        };
    }
    async sendEmailOtp(email) {
        const serverOtp = crypto.randomInt(100000, 1000000).toString();
        const success = await this.emailService.sendEmailOtp(email.trim().toLowerCase(), serverOtp);
        return {
            success,
            message: success ? 'Email OTP sent via server SMTP dispatch.' : 'Failed to send Email OTP.',
        };
    }
    getActiveUserRoles(user) {
        return (0, role_policy_util_1.getActiveRolesList)(user);
    }
    assertPortalAllowed(user, portal) {
        const check = (0, role_policy_util_1.evaluatePortalEligibility)(user, portal);
        if (!check.allowed) {
            throw new common_1.ForbiddenException(check.reason);
        }
    }
    async assertPortalAccessOrPartnerStatus(cleanMobile, user, portal, includeEditableAppOnProof) {
        const check = (0, role_policy_util_1.evaluatePortalEligibility)(user, portal);
        if (check.allowed)
            return;
        if (portal === 'PARTNER') {
            const activeRoles = user ? (0, role_policy_util_1.getActiveRolesList)(user) : [];
            if (activeRoles.some((r) => role_policy_util_1.FARM_STAFF_ROLES.includes(r))) {
                throw new common_1.ForbiddenException(check.reason);
            }
            const latestApp = await this.prisma.partnerApplication?.findFirst({
                where: { mobile: cleanMobile },
                orderBy: { createdAt: 'desc' },
            });
            if (latestApp?.status === client_1.PartnerApplicationStatus.PENDING) {
                throw new common_1.ForbiddenException({
                    statusCode: 403,
                    error: 'Forbidden',
                    code: 'PARTNER_APPLICATION_PENDING',
                    status: 'PENDING',
                    applicationId: latestApp.id,
                    requestedRole: latestApp.requestedRole,
                    mobile: cleanMobile,
                    existingKingId: user?.kingId || null,
                    message: 'Your Partner application is currently under Admin review. You will be able to log into the Partner Dashboard as soon as an Admin approves it.',
                });
            }
            if (latestApp?.status === client_1.PartnerApplicationStatus.REJECTED) {
                if (includeEditableAppOnProof) {
                    this.partnerVerifiedMap.set(cleanMobile, Date.now() + 30 * 60 * 1000);
                }
                throw new common_1.ForbiddenException({
                    statusCode: 403,
                    error: 'Forbidden',
                    code: 'PARTNER_APPLICATION_REJECTED',
                    status: 'REJECTED',
                    applicationId: latestApp.id,
                    requestedRole: latestApp.requestedRole,
                    rejectionReason: latestApp.rejectionReason || 'Documents or profile details need correction.',
                    mobile: cleanMobile,
                    existingKingId: user?.kingId || null,
                    ...(includeEditableAppOnProof
                        ? {
                            partnerUploadToken: this.signPartnerUploadToken(cleanMobile),
                            existingApplication: this.sanitizePartnerApplication(latestApp),
                            existingUserSummary: user ? this.buildPartnerUserSummary(user) : null,
                        }
                        : {}),
                    message: 'Your Partner application was rejected. Tap "Edit & Resubmit Application" to update your profile/KYC documents.',
                });
            }
            if (includeEditableAppOnProof) {
                this.partnerVerifiedMap.set(cleanMobile, Date.now() + 30 * 60 * 1000);
                if (user) {
                    await this.recordVerifiedSignupLead({
                        mobile: cleanMobile,
                        sourceChannel: 'PARTNER_SIGNUP_OTP',
                        portal: 'PARTNER',
                        capturedName: user.name || undefined,
                        capturedEmail: user.email || undefined,
                        pincode: user.pincode || undefined,
                        district: user.district || undefined,
                        state: user.state || undefined,
                        village: user.village || undefined,
                        convertedUserId: user.id,
                        forceUnread: true,
                    });
                }
            }
            throw new common_1.ForbiddenException({
                statusCode: 403,
                error: 'Forbidden',
                code: 'PARTNER_ROLE_NOT_GRANTED',
                mobile: cleanMobile,
                existingKingId: user?.kingId || null,
                ...(includeEditableAppOnProof
                    ? {
                        partnerUploadToken: this.signPartnerUploadToken(cleanMobile),
                        existingUserSummary: user ? this.buildPartnerUserSummary(user) : null,
                    }
                    : {}),
                message: check.reason,
            });
        }
        throw new common_1.ForbiddenException(check.reason);
    }
    async googleLogin(dto) {
        let verifiedEmail;
        let verifiedName = dto.name;
        let verifiedPhoto = dto.photoUrl;
        let verifiedGoogleSub;
        if (dto.idToken) {
            try {
                const decoded = await (0, auth_1.getAuth)().verifyIdToken(dto.idToken);
                if (decoded?.email && decoded.email_verified !== false) {
                    verifiedEmail = decoded.email;
                    verifiedName = decoded.name || verifiedName;
                    verifiedPhoto = decoded.picture || verifiedPhoto;
                    verifiedGoogleSub = decoded.uid;
                }
            }
            catch (fbErr) {
                console.warn('[GoogleLogin] Firebase idToken verification note:', fbErr?.message);
            }
        }
        if (!verifiedEmail && dto.accessToken) {
            try {
                const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                    headers: { Authorization: `Bearer ${dto.accessToken}` },
                });
                if (response.ok) {
                    const userInfo = await response.json();
                    if (userInfo?.email && userInfo.email_verified !== false) {
                        const infoEmail = String(userInfo.email);
                        verifiedEmail = infoEmail;
                        verifiedName = userInfo.name || userInfo.given_name || infoEmail.split('@')[0] || verifiedName;
                        verifiedPhoto = userInfo.picture || verifiedPhoto;
                        verifiedGoogleSub = userInfo.sub || verifiedGoogleSub;
                    }
                }
            }
            catch (err) {
                console.warn('[GoogleLogin] Google userinfo verification note:', err?.message);
            }
        }
        if (!verifiedEmail) {
            throw new common_1.UnauthorizedException('A valid verified Google sign-in token is required.');
        }
        const cleanEmail = verifiedEmail.trim().toLowerCase();
        let user = await this.prisma.user.findFirst({
            where: {
                email: cleanEmail,
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
        });
        if (!user) {
            this.assertPortalAllowed(null, dto.portal);
            const kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
            const passwordHash = await argon2.hash(crypto.randomBytes(24).toString('hex'));
            const referrer = await this.resolveReferrerByCode(dto.referralCode);
            user = await this.prisma.user.create({
                data: {
                    kingId,
                    email: cleanEmail,
                    googleId: verifiedGoogleSub || dto.googleId || null,
                    name: verifiedName || cleanEmail.split('@')[0],
                    photoUrl: verifiedPhoto || null,
                    mobile: `G_${Math.floor(1000000000 + Math.random() * 9000000000)}`,
                    passwordHash,
                    role: client_1.Role.CUSTOMER,
                    roles: [client_1.Role.CUSTOMER],
                    referredById: referrer?.id || null,
                    isPhoneVerified: false,
                    isEmailVerified: true,
                },
            });
            await (0, invite_coupon_util_1.provisionInviteCoupon)(this.prisma, user.id).catch(() => null);
            if (referrer) {
                await this.finalizeSignupReferral(user.id, referrer);
            }
            await this.walletService.ensureWelcomeBonus(user.id).catch(() => null);
            void this.notificationsService
                ?.create(user.id, client_1.NotificationType.SYSTEM, 'Welcome to FarmsKing!', 'Your account has been created successfully. Explore crop care, mandi rates, and farm tools.', { event: 'ACCOUNT_CREATED' })
                .catch(() => { });
        }
        else {
            if (user.isPermanentlyBlocked) {
                throw new common_1.UnauthorizedException('Your account has been permanently blocked. Please contact Admin Support.');
            }
            if (user.lockoutUntil && new Date(user.lockoutUntil) > new Date()) {
                const minutesLeft = Math.ceil((new Date(user.lockoutUntil).getTime() - Date.now()) / (1000 * 60));
                throw new common_1.UnauthorizedException(`Account is locked for ${minutesLeft} minutes. Please try later.`);
            }
            const cleanUserMobile = (user.mobile || '').replace(/\D/g, '').slice(-10);
            if (dto.portal && cleanUserMobile) {
                await this.assertPortalAccessOrPartnerStatus(cleanUserMobile, user, dto.portal, false);
            }
            else {
                this.assertPortalAllowed(user, dto.portal);
            }
            if (!user.googleId && (verifiedGoogleSub || dto.googleId)) {
                user = await this.prisma.user.update({
                    where: { id: user.id },
                    data: { googleId: verifiedGoogleSub || dto.googleId, isEmailVerified: true },
                });
            }
            else if (user.isEmailVerified !== true) {
                user = await this.prisma.user.update({
                    where: { id: user.id },
                    data: { isEmailVerified: true },
                });
            }
            else if (verifiedPhoto && !user.photoUrl) {
                user = await this.prisma.user.update({
                    where: { id: user.id },
                    data: { photoUrl: verifiedPhoto },
                });
            }
        }
        const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = user;
        const requiresMobileVerification = !user.mobile || user.mobile.startsWith('G_');
        const isProfileIncomplete = requiresMobileVerification || !user.village || !user.pincode;
        return {
            ...this.buildAuthResponse(safeUser),
            requiresMobileVerification,
            isProfileIncomplete,
            missingFields: [
                ...(requiresMobileVerification ? ['mobile'] : []),
                ...(!user.pincode ? ['pincode'] : []),
                ...(!user.village ? ['village'] : []),
            ],
        };
    }
    async linkGoogleAccount(currentUser, dto) {
        const cleanEmail = dto.email.trim().toLowerCase();
        const existing = await this.prisma.user.findFirst({
            where: { email: cleanEmail, deletedAt: null },
        });
        if (existing && existing.id !== currentUser.id) {
            if (existing.mobile && existing.mobile.startsWith('G_')) {
                await this.reassignUserRecords(existing.id, currentUser.id);
                await this.prisma.user.update({
                    where: { id: existing.id },
                    data: { deletedAt: new Date() },
                });
            }
            else {
                throw new common_1.ConflictException('This Google account is already linked to another active FarmsKing user.');
            }
        }
        const dbUser = await this.prisma.user.findUnique({ where: { id: currentUser.id } });
        if (!dbUser)
            throw new common_1.NotFoundException('User not found.');
        const oldEmail = dbUser.email;
        const isEmailChanged = oldEmail && oldEmail.trim().toLowerCase() !== cleanEmail;
        const updated = await this.prisma.user.update({
            where: { id: currentUser.id },
            data: {
                email: cleanEmail,
                isEmailVerified: true,
                ...(dto.googleId ? { googleId: dto.googleId } : {}),
                ...(dto.photoUrl && !dbUser.photoUrl ? { photoUrl: dto.photoUrl } : {}),
            },
            select: SAFE_USER_SELECT,
        });
        if (isEmailChanged) {
            this.emailService
                .sendEmailDisconnectedNotification(oldEmail, dbUser.name || 'FarmsKing Member', dbUser.mobile || '', cleanEmail)
                .catch((e) => console.warn('[AuthService] Old email disconnect notification error:', e?.message));
        }
        if (dbUser.mobile && !dbUser.mobile.startsWith('G_')) {
            this.emailService
                .sendEmailLinkedNotification(cleanEmail, dbUser.name || 'FarmsKing Member', dbUser.mobile)
                .catch((e) => console.warn('[AuthService] Email linked notification error:', e?.message));
        }
        return {
            success: true,
            message: isEmailChanged
                ? 'Previous Google account disconnected and new account linked successfully!'
                : 'Google account successfully linked!',
            user: updated,
        };
    }
    async unlinkGoogleAccount(currentUser) {
        const dbUser = await this.prisma.user.findUnique({ where: { id: currentUser.id } });
        if (!dbUser)
            throw new common_1.NotFoundException('User not found.');
        if (!dbUser.mobile || dbUser.mobile.startsWith('G_')) {
            throw new common_1.ConflictException('You cannot unlink Google account because you do not have a registered mobile number. Please link a mobile number first.');
        }
        const oldEmail = dbUser.email;
        const updated = await this.prisma.user.update({
            where: { id: currentUser.id },
            data: {
                email: null,
                isEmailVerified: false,
                googleId: null,
            },
            select: SAFE_USER_SELECT,
        });
        if (oldEmail) {
            this.emailService
                .sendEmailDisconnectedNotification(oldEmail, dbUser.name || 'FarmsKing Member', dbUser.mobile || '')
                .catch((e) => console.warn('[AuthService] Email disconnect notification error:', e?.message));
        }
        return {
            success: true,
            message: 'Google account disconnected successfully.',
            user: updated,
        };
    }
    async sendMobileLinkOtp(user, mobile) {
        const rawDigits = mobile.replace(/\D/g, '');
        const cleanMobile = rawDigits.slice(-10);
        if (cleanMobile.length !== 10) {
            throw new common_1.BadRequestException('Please enter a valid 10-digit mobile number.');
        }
        const existingMobileUser = await this.prisma.user.findFirst({
            where: {
                id: { not: user.id },
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
            select: { id: true, kingId: true, role: true, isPermanentlyBlocked: true },
        });
        if (existingMobileUser?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        const isPlaceholderGoogleAccount = !user.mobile || user.mobile.startsWith('G_');
        if (existingMobileUser) {
            if (!isPlaceholderGoogleAccount || role_policy_util_1.ADMIN_STAFF_ROLES.includes(existingMobileUser.role)) {
                throw new common_1.BadRequestException(`This mobile number is already attached to King ID: ${existingMobileUser.kingId}. Please use a different number.`);
            }
        }
        const isOwnerOrTestMobile = this.isOwnerOrTestMobile(cleanMobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const otpCode = isTestEnv ? '123456' : crypto.randomInt(100000, 1000000).toString();
        this.mobileLinkOtpStore.set(user.id, {
            otp: otpCode,
            mobile: cleanMobile,
            expiresAt: Date.now() + 10 * 60 * 1000,
            userId: user.id,
            attempts: 0,
        });
        if (process.env.NODE_ENV !== 'production') {
            this.logger.warn(`[FarmsKing Mobile Link OTP for user ${user.id} (+91 ${cleanMobile})]: ${otpCode}`);
        }
        let sent = false;
        let smsSent = false;
        if (this.smsService) {
            try {
                const smsRes = await this.smsService.sendTextMessage(cleanMobile, `Your FarmsKing mobile link verification code is ${otpCode}. Valid for 10 minutes. - FarmsKing Technologies Private Limited`, 'LINK_MOBILE');
                smsSent = Boolean(smsRes?.success);
            }
            catch {
                smsSent = false;
            }
        }
        const isDev = process.env.NODE_ENV !== 'production' &&
            (process.env.ALLOW_DEV_OTP_RESPONSE === 'true' || isOwnerOrTestMobile);
        return {
            success: true,
            message: sent
                ? 'OTP sent via WhatsApp successfully!'
                : smsSent
                    ? 'OTP sent via SMS text message successfully!'
                    : 'OTP generated. Please verify to complete mobile linking.',
            devOtp: isDev ? otpCode : undefined,
        };
    }
    async verifyMobileLinkOtp(user, dto) {
        const rawDigits = dto.mobile.replace(/\D/g, '');
        const cleanMobile = rawDigits.slice(-10);
        if (cleanMobile.length !== 10) {
            throw new common_1.BadRequestException('Please enter a valid 10-digit mobile number.');
        }
        const stored = this.mobileLinkOtpStore.get(user.id);
        if (!stored || stored.mobile !== cleanMobile) {
            throw new common_1.BadRequestException('OTP expired or not requested for this mobile number.');
        }
        if (Date.now() > stored.expiresAt) {
            this.mobileLinkOtpStore.delete(user.id);
            throw new common_1.BadRequestException('OTP has expired. Please request a new OTP.');
        }
        const isTestEnv = process.env.NODE_ENV === 'test';
        const expectedBuf = Buffer.from(stored.otp, 'utf8');
        const providedBuf = Buffer.from(dto.otp.trim(), 'utf8');
        const isExactMatch = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
        const isMatch = isExactMatch || (isTestEnv && dto.otp.trim() === '123456');
        if (!isMatch) {
            stored.attempts += 1;
            if (stored.attempts >= 5) {
                this.mobileLinkOtpStore.delete(user.id);
                throw new common_1.BadRequestException('Too many invalid OTP attempts. Please request a new OTP.');
            }
            throw new common_1.BadRequestException('Invalid OTP. Please check the 6-digit code and try again.');
        }
        this.mobileLinkOtpStore.delete(user.id);
        return this.completeMobileLinkForUser(user, cleanMobile, dto.password);
    }
    async firebaseMobileLink(user, dto) {
        if (!dto.idToken) {
            throw new common_1.BadRequestException('Firebase ID Token is required.');
        }
        let decodedToken;
        try {
            decodedToken = await (0, auth_1.getAuth)().verifyIdToken(dto.idToken);
        }
        catch (err) {
            throw new common_1.UnauthorizedException('Invalid Firebase ID Token: ' + (err?.message || 'Verification failed.'));
        }
        const phone = decodedToken?.phone_number;
        if (!phone) {
            throw new common_1.UnauthorizedException('No verified phone number attached to this Firebase credential.');
        }
        const cleanMobile = String(phone).replace(/\D/g, '').slice(-10);
        if (cleanMobile.length !== 10) {
            throw new common_1.BadRequestException('Please verify a valid 10-digit Indian mobile number.');
        }
        return this.completeMobileLinkForUser(user, cleanMobile, dto.password);
    }
    async completeMobileLinkForUser(user, cleanMobile, rawPassword) {
        let passwordHash = undefined;
        if (rawPassword && rawPassword.trim().length >= 4) {
            passwordHash = await argon2.hash(rawPassword.trim());
        }
        const existingMobileUser = await this.prisma.user.findFirst({
            where: {
                id: { not: user.id },
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
        });
        if (existingMobileUser?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        const isPlaceholderGoogleAccount = !user.mobile || user.mobile.startsWith('G_');
        if (existingMobileUser && (!isPlaceholderGoogleAccount || role_policy_util_1.ADMIN_STAFF_ROLES.includes(existingMobileUser.role))) {
            throw new common_1.BadRequestException(`This mobile number is already attached to King ID: ${existingMobileUser.kingId}. Please use a different number.`);
        }
        let targetUser;
        let isMerged = false;
        if (existingMobileUser) {
            const currentUserData = await this.prisma.user.findUnique({ where: { id: user.id } });
            targetUser = await this.prisma.user.update({
                where: { id: existingMobileUser.id },
                data: {
                    ...(currentUserData?.email ? { email: currentUserData.email, isEmailVerified: true } : {}),
                    ...(currentUserData?.googleId && !existingMobileUser.googleId ? { googleId: currentUserData.googleId } : {}),
                    ...(currentUserData?.photoUrl && !existingMobileUser.photoUrl ? { photoUrl: currentUserData.photoUrl } : {}),
                    isPhoneVerified: true,
                    ...(passwordHash ? { passwordHash } : {}),
                },
                select: SAFE_USER_SELECT,
            });
            await this.reassignUserRecords(user.id, existingMobileUser.id);
            await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    deletedAt: new Date(),
                    googleId: null,
                },
            });
            isMerged = true;
        }
        else {
            targetUser = await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    mobile: cleanMobile,
                    isPhoneVerified: true,
                    ...(passwordHash ? { passwordHash } : {}),
                },
                select: SAFE_USER_SELECT,
            });
        }
        const previousMobile = user.mobile;
        const isMobileUpdated = previousMobile && !previousMobile.startsWith('G_') && previousMobile !== cleanMobile;
        if (isMobileUpdated && targetUser.email) {
            this.emailService
                .sendMobileUpdatedEmailNotification(targetUser.email, targetUser.name || 'FarmsKing Member', previousMobile, cleanMobile)
                .catch((e) => console.warn('[AuthService] sendMobileUpdatedEmailNotification error:', e?.message));
        }
        else if (targetUser.email && cleanMobile) {
            this.emailService
                .sendEmailLinkedNotification(targetUser.email, targetUser.name || 'FarmsKing Member', cleanMobile)
                .catch((e) => console.warn('[AuthService] sendEmailLinkedNotification error:', e?.message));
        }
        if (existingMobileUser && existingMobileUser.email && existingMobileUser.email.toLowerCase() !== targetUser.email?.toLowerCase()) {
            this.emailService
                .sendEmailDisconnectedNotification(existingMobileUser.email, existingMobileUser.name || 'FarmsKing Member', cleanMobile, targetUser.email)
                .catch((e) => console.warn('[AuthService] sendEmailDisconnectedNotification error:', e?.message));
        }
        const authResponse = this.buildAuthResponse(targetUser);
        return {
            success: true,
            message: isMerged
                ? 'Mobile verified and linked to your existing FarmsKing account!'
                : 'Mobile number verified and linked successfully!',
            isMerged,
            user: targetUser,
            accessToken: authResponse.accessToken,
        };
    }
    async reassignUserRecords(sourceUserId, targetUserId) {
        await this.prisma.$transaction([
            this.prisma.farm.updateMany({ where: { ownerId: sourceUserId }, data: { ownerId: targetUserId } }),
            this.prisma.customerOrder.updateMany({ where: { customerId: sourceUserId }, data: { customerId: targetUserId } }),
            this.prisma.customerAddress.updateMany({ where: { ownerId: sourceUserId }, data: { ownerId: targetUserId } }),
            this.prisma.expense.updateMany({ where: { recordedById: sourceUserId }, data: { recordedById: targetUserId } }),
            this.prisma.sale.updateMany({ where: { recordedById: sourceUserId }, data: { recordedById: targetUserId } }),
            this.prisma.payment.updateMany({ where: { recordedById: sourceUserId }, data: { recordedById: targetUserId } }),
            this.prisma.party.updateMany({ where: { ownerId: sourceUserId }, data: { ownerId: targetUserId } }),
            this.prisma.labourWorker.updateMany({ where: { farmerId: sourceUserId }, data: { farmerId: targetUserId } }),
            this.prisma.cropProblem.updateMany({ where: { reportedById: sourceUserId }, data: { reportedById: targetUserId } }),
            this.prisma.walletTransaction.deleteMany({ where: { userId: sourceUserId } }),
        ]);
    }
    async register(dto) {
        const rawMobileDigits = dto.mobile ? dto.mobile.replace(/\D/g, '') : '';
        const cleanMobileNum = rawMobileDigits.slice(-10);
        const existing = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: dto.mobile.trim() },
                    ...(cleanMobileNum ? [
                        { mobile: cleanMobileNum },
                        { mobile: `+91${cleanMobileNum}` },
                        { mobile: { endsWith: cleanMobileNum } },
                    ] : []),
                ],
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
        });
        if (existing?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        const referrer = dto.referralCode?.trim()
            ? await this.resolveReferrerByCode(dto.referralCode)
            : null;
        if (dto.referralCode?.trim() && !referrer) {
            console.warn(`[Register] Referral code "${dto.referralCode.trim()}" provided but not found. Proceeding with registration without referrer.`);
        }
        const passwordHash = await argon2.hash(dto.password);
        const securityAnswerHash = dto.securityAnswer ? await argon2.hash(dto.securityAnswer.trim().toLowerCase()) : undefined;
        const defaultAddress = [dto.village, dto.district, dto.state].filter(Boolean).join(', ');
        if (existing) {
            throw new common_1.ConflictException('This mobile number is already registered with FarmsKing. Please sign in using Mobile OTP.');
        }
        let isFirebasePhoneVerified = false;
        if (dto.firebaseIdToken) {
            try {
                const decoded = await (0, auth_1.getAuth)().verifyIdToken(dto.firebaseIdToken);
                const tokenDigits = (decoded?.phone_number || '').replace(/\D/g, '').slice(-10);
                isFirebasePhoneVerified = Boolean(tokenDigits && cleanMobileNum && tokenDigits === cleanMobileNum);
            }
            catch {
                throw new common_1.UnauthorizedException('Invalid or expired Firebase phone verification token.');
            }
        }
        const serverVerifiedUntil = cleanMobileNum ? this.verifiedOtpMobiles.get(cleanMobileNum) : undefined;
        const isServerOtpVerified = Boolean(serverVerifiedUntil && serverVerifiedUntil > Date.now());
        const isPhoneVerified = isFirebasePhoneVerified || isServerOtpVerified;
        if (!isPhoneVerified && process.env.NODE_ENV === 'production') {
            throw new common_1.BadRequestException('Please verify your mobile number via server OTP before completing registration.');
        }
        if (isServerOtpVerified && cleanMobileNum) {
            this.verifiedOtpMobiles.delete(cleanMobileNum);
        }
        let user;
        const kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
        user = await this.prisma.user.create({
            data: {
                kingId,
                mobile: cleanMobileNum || dto.mobile.trim(),
                passwordHash,
                name: dto.name,
                farmName: dto.farmName || dto.name,
                farmAddress: dto.farmAddress || defaultAddress || null,
                farmMobile: dto.farmMobile || dto.mobile,
                pincode: dto.pincode || null,
                postOffice: dto.postOffice || null,
                village: dto.village || null,
                district: dto.district || null,
                state: dto.state || null,
                preferredLanguage: dto.preferredLanguage ?? 'en',
                sprayTankSizeL: dto.sprayTankSizeL ?? null,
                soilType: dto.soilType ?? null,
                waterType: dto.waterType ?? null,
                upiId: dto.upiId || null,
                role: client_1.Role.CUSTOMER,
                roles: [client_1.Role.CUSTOMER],
                securityQuestion: dto.securityQuestion || null,
                securityAnswerHash: securityAnswerHash || null,
                referredById: referrer?.id || null,
                isPhoneVerified,
                ...(dto.termsAccepted ? { termsAcceptedAt: new Date(), privacyPolicyVersion: '2026.11' } : {}),
            },
            select: SAFE_USER_SELECT,
        });
        await (0, invite_coupon_util_1.provisionInviteCoupon)(this.prisma, user.id);
        if (referrer) {
            await this.finalizeSignupReferral(user.id, referrer);
        }
        await this.walletService.ensureWelcomeBonus(user.id);
        const finalUser = await this.applyAccountType(user.id, dto.accountType);
        const createdAccount = (finalUser ?? user);
        await this.markVerifiedLeadCompleted(dto.mobile, createdAccount, client_1.VerifiedLeadStatus.COMPLETED_SELF);
        void this.notificationsService
            ?.create(user.id, client_1.NotificationType.SYSTEM, 'Welcome to FarmsKing!', 'Your account has been created successfully. Explore crop care, mandi rates, and farm tools.', { event: 'ACCOUNT_CREATED' })
            .catch(() => { });
        const userReferralLink = `https://farmsking.in/register?ref=${user.kingId}`;
        const userAppDownloadLink = `https://play.google.com/store/apps/details?id=com.farmsking.app&referrer=${encodeURIComponent(`ref=${user.kingId}`)}`;
        const welcomeMsg = `🌾 *Welcome to FarmsKing!* 🙏✨\n\n` +
            `Hello *${dto.name || user.name}* ji,\n` +
            `Your FarmsKing account has been created successfully! 🎉\n\n` +
            `🔑 *Your King ID:* ${user.kingId}\n` +
            `📱 *Registered Mobile:* ${dto.mobile}\n\n` +
            `🎁 *Invite Farmers & Earn Rewards:*\n` +
            `Share your website link and Android App download link with your King ID (${user.kingId}):\n\n` +
            `🌐 *Website Join Link:* ${userReferralLink}\n` +
            `📲 *Download Android App:* ${userAppDownloadLink}\n\n` +
            `Thank you for joining FarmsKing! 🌾🚜`;
        this.whatsappBotService.sendDirectTextMessage(dto.mobile, welcomeMsg).catch(() => { });
        this.whatsappGroupSyncService.autoAddNewUser(user.id, dto.mobile, dto.name ?? 'New User').catch(() => { });
        return this.buildAuthResponse(finalUser ?? user);
    }
    async registerTrader(dto) {
        const rawMobileDigits = dto.mobile.replace(/\D/g, '');
        const cleanMobileNum = rawMobileDigits.slice(-10);
        const existing = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: dto.mobile.trim() },
                    { mobile: cleanMobileNum },
                    { mobile: `+91${cleanMobileNum}` },
                    { mobile: { endsWith: cleanMobileNum } },
                ],
                deletedAt: null,
            },
        });
        const passwordHash = await argon2.hash(dto.password);
        let user;
        if (existing) {
            if (!existing.passwordHash) {
                throw new common_1.ConflictException('This mobile number is already registered. Please sign in with Mobile OTP first.');
            }
            const passwordMatches = await argon2.verify(existing.passwordHash, dto.password);
            if (!passwordMatches) {
                throw new common_1.ConflictException('This mobile number is already registered with FarmsKing. Please sign in with Mobile OTP or provide your existing password.');
            }
            const activeExisting = (0, role_policy_util_1.getActiveRolesList)(existing);
            if (activeExisting.some((r) => role_policy_util_1.ADMIN_STAFF_ROLES.includes(r) || r === client_1.Role.SUPERVISOR || r === client_1.Role.LABOUR)) {
                throw new common_1.ConflictException('Farm Staff and Admin Panel Staff accounts cannot register as a Trader on the same mobile number.');
            }
            const updatedRoles = Array.from(new Set([...(existing.roles || []), client_1.Role.TRADER, client_1.Role.CUSTOMER]));
            const nextPrimary = activeExisting.includes(client_1.Role.FARMER) || activeExisting.includes(client_1.Role.GARDENER)
                ? existing.role
                : client_1.Role.TRADER;
            user = await this.prisma.user.update({
                where: { id: existing.id },
                data: {
                    name: dto.name || existing.name,
                    farmName: dto.shopName || existing.farmName,
                    farmAddress: dto.mandiName || existing.farmAddress,
                    district: dto.district || existing.district,
                    state: dto.state || existing.state,
                    gstin: dto.gstin?.trim().toUpperCase() || existing.gstin,
                    panNumber: dto.panNumber?.trim().toUpperCase() || existing.panNumber,
                    mandiLicenseNo: dto.mandiLicenseNo?.trim() || existing.mandiLicenseNo,
                    aadhaarLast4: dto.aadhaarLast4?.trim() || existing.aadhaarLast4,
                    ...(dto.termsAccepted ? { termsAcceptedAt: new Date(), privacyPolicyVersion: '2026.11' } : {}),
                    role: nextPrimary,
                    roles: updatedRoles,
                },
                select: SAFE_USER_SELECT,
            });
        }
        else {
            const kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
            user = await this.prisma.user.create({
                data: {
                    kingId,
                    mobile: cleanMobileNum,
                    passwordHash,
                    name: dto.name,
                    farmName: dto.shopName || null,
                    farmAddress: dto.mandiName || null,
                    district: dto.district || null,
                    state: dto.state || null,
                    gstin: dto.gstin?.trim().toUpperCase() || null,
                    panNumber: dto.panNumber?.trim().toUpperCase() || null,
                    mandiLicenseNo: dto.mandiLicenseNo?.trim() || null,
                    aadhaarLast4: dto.aadhaarLast4?.trim() || null,
                    termsAcceptedAt: dto.termsAccepted ? new Date() : null,
                    privacyPolicyVersion: dto.termsAccepted ? '2026.11' : null,
                    role: client_1.Role.TRADER,
                    roles: [client_1.Role.CUSTOMER, client_1.Role.TRADER],
                },
                select: SAFE_USER_SELECT,
            });
        }
        try {
            await this.prisma.unifiedParty.updateMany({
                where: {
                    OR: [
                        { mobile: cleanMobileNum },
                        { mobile: dto.mobile.trim() },
                        { mobile: `+91${cleanMobileNum}` },
                    ],
                    userId: null,
                },
                data: {
                    userId: user.id,
                },
            });
        }
        catch (err) {
            console.warn('Could not auto-link UnifiedParty in registerTrader:', err);
        }
        return this.buildAuthResponse(user);
    }
    async activateWelcomeFarmerVipPlan(userId) {
        const startDate = new Date();
        const endDate = new Date(startDate);
        endDate.setMonth(endDate.getMonth() + 3);
        const daysGranted = Math.max(90, Math.round((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)));
        const existing = await this.prisma.farmerPlan.findUnique({
            where: { farmerId: userId },
        });
        const shouldGrant = !existing ||
            existing.plan === client_1.FarmerSubscriptionPlan.FREE ||
            !existing.endDate ||
            existing.endDate <= startDate;
        if (!shouldGrant)
            return;
        await this.prisma.$transaction([
            this.prisma.farmerPlan.upsert({
                where: { farmerId: userId },
                create: {
                    farmerId: userId,
                    plan: client_1.FarmerSubscriptionPlan.VIP,
                    startDate,
                    endDate,
                    expiredAt: null,
                },
                update: {
                    plan: client_1.FarmerSubscriptionPlan.VIP,
                    startDate,
                    endDate,
                    expiredAt: null,
                },
            }),
            this.prisma.farmerPlanHistory.create({
                data: {
                    farmerId: userId,
                    plan: client_1.FarmerSubscriptionPlan.VIP,
                    status: client_1.FarmerPlanRecordStatus.ACTIVE,
                    daysGranted,
                    startDate,
                    endDate,
                    notes: 'Welcome Farmer VIP Plan activated for 3 months on signup',
                },
            }),
        ]);
        void this.notificationsService
            ?.create(userId, client_1.NotificationType.SYSTEM, 'Welcome Farmer VIP Plan Activated!', 'Your complimentary Welcome Farmer VIP Plan is active for 3 months. Enjoy all premium farming features!', { event: 'WELCOME_FARMER_VIP_ACTIVATED', daysGranted })
            .catch(() => { });
    }
    async applyAccountType(userId, accountType) {
        if (accountType === 'FARMER') {
            const updated = await this.prisma.user.update({
                where: { id: userId },
                data: { role: client_1.Role.FARMER, roles: { push: [client_1.Role.FARMER] } },
                select: SAFE_USER_SELECT,
            });
            await this.activateWelcomeFarmerVipPlan(userId);
            return updated;
        }
        if (accountType === 'GARDENER') {
            const [updated] = await this.prisma.$transaction([
                this.prisma.user.update({
                    where: { id: userId },
                    data: { role: client_1.Role.GARDENER, roles: { push: [client_1.Role.GARDENER] } },
                    select: SAFE_USER_SELECT,
                }),
                this.prisma.gardenerPlan.upsert({ where: { gardenerId: userId }, create: { gardenerId: userId }, update: {} }),
            ]);
            return updated;
        }
        return null;
    }
    async login(dto) {
        let identifier = (dto.mobile ?? '').trim();
        const cleanPassword = (dto.password ?? '').trim();
        if (/^(\+91|91|0)?\s*\d{10}$/.test(identifier)) {
            identifier = identifier.replace(/\D/g, '').slice(-10);
        }
        let user = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: identifier },
                    ...(identifier.length === 10 ? [{ mobile: `+91${identifier}` }] : []),
                    { kingId: identifier },
                ],
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
        });
        if (!user) {
            if (dto.portal === 'PARTNER' && /^\d{10}$/.test(identifier)) {
                const pendingOrRejected = await this.prisma.partnerApplication?.findFirst({
                    where: {
                        mobile: identifier,
                        status: { in: [client_1.PartnerApplicationStatus.PENDING, client_1.PartnerApplicationStatus.REJECTED] },
                    },
                    orderBy: { createdAt: 'desc' },
                });
                if (pendingOrRejected) {
                    const pwValid = Boolean(pendingOrRejected.passwordHash) &&
                        (await argon2.verify(pendingOrRejected.passwordHash, cleanPassword).catch(() => false));
                    if (!pwValid) {
                        throw new common_1.UnauthorizedException('Invalid mobile number or password.');
                    }
                    if (pendingOrRejected.status === client_1.PartnerApplicationStatus.PENDING) {
                        throw new common_1.ForbiddenException({
                            statusCode: 403,
                            error: 'Forbidden',
                            code: 'PARTNER_APPLICATION_PENDING',
                            status: 'PENDING',
                            applicationId: pendingOrRejected.id,
                            requestedRole: pendingOrRejected.requestedRole,
                            mobile: identifier,
                            message: 'Your Partner application is currently under Admin review. You can sign in once an Admin approves it.',
                        });
                    }
                    this.partnerVerifiedMap.set(identifier, Date.now() + 30 * 60 * 1000);
                    throw new common_1.ForbiddenException({
                        statusCode: 403,
                        error: 'Forbidden',
                        code: 'PARTNER_APPLICATION_REJECTED',
                        status: 'REJECTED',
                        applicationId: pendingOrRejected.id,
                        requestedRole: pendingOrRejected.requestedRole,
                        rejectionReason: pendingOrRejected.rejectionReason || 'Profile or KYC documents need correction.',
                        mobile: identifier,
                        existingApplication: this.sanitizePartnerApplication(pendingOrRejected),
                        message: 'Your Partner application was rejected. Tap "Edit & Resubmit Application" to fix and re-apply.',
                    });
                }
            }
            throw new common_1.UnauthorizedException('Invalid mobile number or password.');
        }
        if (user.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('Your account has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        const activeRoles = this.getActiveUserRoles(user);
        const hasPasswordPortalRole = activeRoles.some((r) => role_policy_util_1.PARTNER_PORTAL_ROLES.includes(r) || role_policy_util_1.ADMIN_STAFF_ROLES.includes(r));
        if (dto.portal === 'PARTNER' && !hasPasswordPortalRole) {
            await this.assertPortalAccessOrPartnerStatus(user.mobile.replace(/\D/g, '').slice(-10), user, 'PARTNER', false);
        }
        if (user.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('🔒 Your account has been permanently blocked due to 50 failed login attempts. Please contact Admin to reset your password.');
        }
        if (user.lockoutUntil && new Date(user.lockoutUntil) > new Date()) {
            const msLeft = new Date(user.lockoutUntil).getTime() - Date.now();
            const minutesLeft = Math.ceil(msLeft / (1000 * 60));
            let durationStr = `${minutesLeft} minutes`;
            if (minutesLeft >= 60) {
                const hoursLeft = (minutesLeft / 60).toFixed(1);
                durationStr = `${hoursLeft} hours`;
            }
            throw new common_1.UnauthorizedException(`⏳ Account is locked for ${durationStr} due to multiple failed login attempts. Please contact Admin to unlock or reset your password.`);
        }
        const isPasswordValid = await argon2.verify(user.passwordHash, cleanPassword);
        if (!isPasswordValid) {
            const newAttempts = (user.failedLoginAttempts || 0) + 1;
            let lockoutDurationMs = 0;
            let isPermanent = false;
            let errorMsg = '';
            if (newAttempts >= 50) {
                isPermanent = true;
                errorMsg = '🔒 Your account has been PERMANENTLY BLOCKED due to 50 failed login attempts. Contact Admin to reset.';
            }
            else if (newAttempts >= 20) {
                lockoutDurationMs = 24 * 60 * 60 * 1000;
                errorMsg = `⏳ Account locked for 24 hours due to ${newAttempts} failed login attempts. Contact Admin to reset sooner.`;
            }
            else if (newAttempts >= 10) {
                lockoutDurationMs = 2 * 60 * 60 * 1000;
                errorMsg = `⏳ Account locked for 2 hours due to ${newAttempts} failed login attempts. Contact Admin to reset sooner.`;
            }
            else if (newAttempts >= 5) {
                lockoutDurationMs = 30 * 60 * 1000;
                errorMsg = `⏳ Account locked for 30 minutes due to ${newAttempts} failed login attempts. Contact Admin to reset sooner.`;
            }
            else {
                const left = 5 - newAttempts;
                errorMsg = `Invalid mobile number or password. (${left} attempt${left === 1 ? '' : 's'} left before 30m lock)`;
            }
            const lockoutUntil = lockoutDurationMs > 0 ? new Date(Date.now() + lockoutDurationMs) : null;
            await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    failedLoginAttempts: newAttempts,
                    lockoutUntil: lockoutUntil ?? user.lockoutUntil,
                    isPermanentlyBlocked: isPermanent,
                },
            });
            throw new common_1.UnauthorizedException(errorMsg);
        }
        if (user.failedLoginAttempts > 0 || user.lockoutUntil !== null) {
            user = await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    failedLoginAttempts: 0,
                    lockoutUntil: null,
                },
            });
        }
        const cleanUserMobile = (user.mobile || '').replace(/\D/g, '').slice(-10);
        if (dto.portal && cleanUserMobile) {
            await this.assertPortalAccessOrPartnerStatus(cleanUserMobile, user, dto.portal, false);
        }
        else {
            this.assertPortalAllowed(user, dto.portal);
        }
        const { passwordHash: _passwordHash, securityAnswerHash: _securityAnswerHash, ...safeUser } = user;
        return this.buildAuthResponse(safeUser);
    }
    async forgotPasswordStart(dto) {
        const mobile = dto.mobile.replace(/\D/g, '').slice(-10);
        const pincode = dto.pincode?.trim();
        const user = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile },
                    { mobile: `+91${mobile}` },
                    { mobile: { endsWith: mobile } },
                ],
                deletedAt: null,
            },
        });
        if (!user) {
            throw new common_1.NotFoundException('No active account found with this mobile number.');
        }
        if (pincode && user.pincode && user.pincode.trim() !== pincode) {
            throw new common_1.BadRequestException('The PIN code entered does not match our records for this account.');
        }
        const isOwnerOrTestMobile = this.isOwnerOrTestMobile(mobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const isDevEnv = process.env.NODE_ENV !== 'production' && (process.env.ALLOW_DEV_OTP_RESPONSE === 'true' || isOwnerOrTestMobile);
        const otpCode = isTestEnv ? '123456' : crypto.randomInt(100000, 1000000).toString();
        this.otpStore.set(mobile, {
            otp: otpCode,
            expiresAt: Date.now() + 10 * 60 * 1000,
            userId: user.id,
            verified: false,
        });
        if (process.env.NODE_ENV !== 'production') {
            this.logger.warn(`[Forgot Password OTP for +91 ${mobile}]: ${otpCode}`);
        }
        let smsSent = false;
        if (this.smsService) {
            try {
                const smsRes = await this.smsService.sendTextMessage(mobile, `Your FarmsKing password reset OTP is ${otpCode}. Valid for 10 minutes. - FarmsKing Technologies Private Limited`, 'FORGOT_PASSWORD_OTP');
                smsSent = Boolean(smsRes?.success);
            }
            catch (err) {
                this.logger.warn(`Could not dispatch SMS for forgot password:`, err);
                smsSent = false;
            }
        }
        const allowDevOtp = process.env.NODE_ENV !== 'production' && (isDevEnv || !smsSent);
        return {
            success: true,
            mobile,
            devOtp: allowDevOtp ? otpCode : undefined,
            message: smsSent
                ? 'Password reset OTP has been sent via SMS to your registered mobile number.'
                : 'Password reset OTP generated. Please enter verification code.',
        };
    }
    async forgotPasswordVerify(dto) {
        const mobile = dto.mobile.replace(/\D/g, '').slice(-10);
        const stored = this.otpStore.get(mobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const isTestCode = process.env.NODE_ENV !== 'production' && isTestEnv && dto.otp?.trim() === '123456';
        if (!stored || Date.now() > stored.expiresAt) {
            if (!isTestCode) {
                throw new common_1.BadRequestException('OTP has expired or is invalid. Please request a new OTP.');
            }
        }
        if (stored && !isTestCode) {
            const expectedBuf = Buffer.from(stored.otp, 'utf8');
            const providedBuf = Buffer.from((dto.otp || '').trim(), 'utf8');
            const isExactMatch = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
            if (!isExactMatch) {
                stored.attempts = (stored.attempts || 0) + 1;
                if (stored.attempts >= 5) {
                    this.otpStore.delete(mobile);
                    throw new common_1.BadRequestException('Too many invalid OTP attempts. This session has been invalidated for security. Please request a new OTP.');
                }
                throw new common_1.BadRequestException('Invalid OTP code. Please enter the correct code sent to your mobile.');
            }
        }
        if (stored) {
            stored.verified = true;
            this.otpStore.set(mobile, stored);
        }
        return {
            success: true,
            verified: true,
            message: 'OTP verified successfully! Please create your new password.',
        };
    }
    async forgotPasswordReset(dto) {
        const mobile = dto.mobile.replace(/\D/g, '').slice(-10);
        const stored = this.otpStore.get(mobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const isTestCode = process.env.NODE_ENV !== 'production' && isTestEnv && dto.otp?.trim() === '123456';
        if ((!stored || !stored.verified || Date.now() > stored.expiresAt) && !isTestCode) {
            throw new common_1.BadRequestException('OTP session expired or not verified. Please request a new OTP.');
        }
        if (!dto.newPassword || dto.newPassword.trim().length < 8) {
            throw new common_1.BadRequestException('New password must be at least 8 characters.');
        }
        let targetUserId = stored?.userId;
        if (!targetUserId) {
            const user = await this.prisma.user.findFirst({
                where: {
                    OR: [{ mobile }, { mobile: `+91${mobile}` }, { mobile: { endsWith: mobile } }],
                    deletedAt: null,
                },
            });
            if (!user) {
                throw new common_1.NotFoundException('No active account found with this mobile number.');
            }
            targetUserId = user.id;
        }
        const passwordHash = await argon2.hash(dto.newPassword.trim());
        await this.prisma.user.update({
            where: { id: targetUserId },
            data: {
                passwordHash,
                failedLoginAttempts: 0,
                lockoutUntil: null,
                isPermanentlyBlocked: false,
            },
        });
        this.userSessionService.clearAllSessions(targetUserId);
        this.otpStore.delete(mobile);
        void this.notificationsService
            ?.create(targetUserId, client_1.NotificationType.SYSTEM, 'Password Updated', 'Your FarmsKing account password was changed successfully.', { event: 'PASSWORD_CHANGED' })
            .catch(() => { });
        return {
            success: true,
            message: 'Your password has been updated successfully! Please log in with your new password.',
        };
    }
    async firebaseForgotPasswordReset(idToken, newPassword) {
        if (!newPassword || newPassword.trim().length < 8) {
            throw new common_1.BadRequestException('New password must be at least 8 characters.');
        }
        let decodedToken;
        try {
            decodedToken = await (0, auth_1.getAuth)().verifyIdToken(idToken);
        }
        catch (err) {
            throw new common_1.UnauthorizedException('Invalid or expired Firebase ID token.');
        }
        const phone = decodedToken.phone_number;
        if (!phone) {
            throw new common_1.BadRequestException('Firebase token does not contain a valid phone number.');
        }
        const cleanMobile = phone.replace(/\D/g, '').slice(-10);
        const user = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                deletedAt: null,
            },
        });
        if (!user) {
            throw new common_1.NotFoundException('No active account found with this verified mobile number.');
        }
        const passwordHash = await argon2.hash(newPassword.trim());
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash,
                failedLoginAttempts: 0,
                lockoutUntil: null,
                isPermanentlyBlocked: false,
            },
        });
        this.userSessionService.clearAllSessions(user.id);
        void this.notificationsService
            ?.create(user.id, client_1.NotificationType.SYSTEM, 'Password Updated', 'Your FarmsKing account password was changed successfully.', { event: 'PASSWORD_CHANGED' })
            .catch(() => { });
        return {
            success: true,
            message: 'Your password has been updated successfully! Please log in with your new password.',
        };
    }
    async logout(userId, sessionId) {
        if (sessionId) {
            this.userSessionService.logoutSession(userId, sessionId);
        }
        return {
            success: true,
            message: 'Signed out successfully.',
        };
    }
    async logoutOtherSessions(userId, currentSessionId) {
        const result = this.userSessionService.logoutOtherSessions(userId, currentSessionId || '');
        return {
            success: true,
            message: `Logged out from ${result.loggedOutCount} other device(s).`,
            loggedOutCount: result.loggedOutCount,
        };
    }
    async verifyPassword(userId, password) {
        const cleanPassword = (password ?? '').trim();
        if (!cleanPassword) {
            return {
                success: false,
                message: 'Please enter your account password.',
            };
        }
        const user = await this.prisma.user.findFirst({
            where: {
                id: userId,
                deletedAt: null,
            },
        });
        if (!user || !user.passwordHash) {
            return {
                success: false,
                message: 'User account or password not found.',
            };
        }
        const isValid = await argon2.verify(user.passwordHash, cleanPassword);
        if (!isValid) {
            return {
                success: false,
                message: 'Invalid password. Please enter your correct password.',
            };
        }
        return {
            success: true,
            message: 'Password verified successfully.',
        };
    }
    async changePassword(userId, dto) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });
        if (!user) {
            throw new common_1.NotFoundException('User account not found.');
        }
        const cleanNew = (dto.newPassword || '').trim();
        if (cleanNew.length < 8) {
            throw new common_1.BadRequestException('New password must be at least 8 characters long.');
        }
        if (dto.resetOtp) {
            const cleanMobile = user.mobile.replace(/\D/g, '').slice(-10);
            const stored = this.otpStore.get(cleanMobile);
            if (!stored || Date.now() > stored.expiresAt || stored.otp !== dto.resetOtp.trim()) {
                throw new common_1.BadRequestException('Invalid or expired OTP code. Please request a new OTP.');
            }
            this.otpStore.delete(cleanMobile);
        }
        else {
            if (!dto.oldPassword || !dto.oldPassword.trim()) {
                throw new common_1.BadRequestException('Please enter your current password or reset using OTP.');
            }
            if (!user.passwordHash) {
                throw new common_1.BadRequestException('No password set yet. Please verify using OTP to create a new password.');
            }
            const isOldValid = await argon2.verify(user.passwordHash, dto.oldPassword.trim());
            if (!isOldValid) {
                throw new common_1.BadRequestException('Current password is incorrect.');
            }
        }
        const passwordHash = await argon2.hash(cleanNew);
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash,
                failedLoginAttempts: 0,
                lockoutUntil: null,
            },
        });
        void this.notificationsService
            ?.create(user.id, client_1.NotificationType.SYSTEM, 'Password Updated', 'Your FarmsKing account password was changed successfully.', { event: 'PASSWORD_CHANGED' })
            .catch(() => { });
        return {
            success: true,
            message: 'Password updated successfully! You can now log in using your new password.',
        };
    }
    findActiveUserByMobile(cleanMobile) {
        return this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
            },
        });
    }
    async ensureLabourWorkerProvisioned(cleanMobile) {
        const worker = await this.prisma.labourWorker.findFirst({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                deletedAt: null,
            },
        });
        if (!worker)
            return null;
        const kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
        const passwordHash = await argon2.hash(crypto.randomBytes(24).toString('hex'));
        const user = await this.prisma.user.create({
            data: {
                kingId,
                mobile: cleanMobile,
                passwordHash,
                name: worker.name || `User ${cleanMobile.slice(-4)}`,
                ...(worker.photoUrl ? { photoUrl: worker.photoUrl } : {}),
                ...(worker.address ? { village: worker.address } : {}),
                role: client_1.Role.CUSTOMER,
                roles: [client_1.Role.LABOUR, client_1.Role.CUSTOMER],
                isPhoneVerified: true,
            },
        });
        try {
            await this.walletService.ensureWelcomeBonus(user.id);
        }
        catch (e) {
            console.warn('[Wallet] Worker auto-provision wallet notice:', e);
        }
        await this.prisma.labourWorker.updateMany({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
                userId: null,
            },
            data: { userId: user.id },
        });
        return user;
    }
    async findPartyPrefillByMobile(cleanMobile) {
        const mobileMatch = [
            { mobile: cleanMobile },
            { mobile: `+91${cleanMobile}` },
            { mobile: `91${cleanMobile}` },
            { mobile: { endsWith: cleanMobile } },
        ];
        const unified = await this.prisma.unifiedParty?.findFirst?.({
            where: { OR: mobileMatch, deletedAt: null },
            select: { name: true, address: true, village: true, district: true, state: true },
            orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        if (unified?.name) {
            return {
                name: unified.name,
                ...(unified.address ? { address: unified.address } : {}),
                ...(unified.village ? { village: unified.village } : {}),
                ...(unified.district ? { district: unified.district } : {}),
                ...(unified.state ? { state: unified.state } : {}),
            };
        }
        const party = await this.prisma.party?.findFirst?.({
            where: { OR: mobileMatch, deletedAt: null },
            select: { name: true, address: true },
            orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        if (party?.name) {
            return {
                name: party.name,
                ...(party.address ? { address: party.address } : {}),
            };
        }
        const customer = await this.prisma.customer?.findFirst?.({
            where: { OR: mobileMatch, deletedAt: null },
            select: { name: true, village: true },
            orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        if (customer?.name) {
            return {
                name: customer.name,
                ...(customer.village ? { village: customer.village } : {}),
            };
        }
        const saleBill = await this.prisma.saleBill?.findFirst?.({
            where: {
                OR: [
                    { partyMobile: cleanMobile },
                    { partyMobile: `+91${cleanMobile}` },
                    { partyMobile: `91${cleanMobile}` },
                    { partyMobile: { endsWith: cleanMobile } },
                ],
            },
            select: { partyName: true, partyAddress: true },
            orderBy: { createdAt: 'desc' },
        }).catch(() => null);
        if (saleBill?.partyName) {
            return {
                name: saleBill.partyName,
                ...(saleBill.partyAddress ? { address: saleBill.partyAddress } : {}),
            };
        }
        return null;
    }
    async sendLoginOtp(mobile, portal) {
        const rawDigits = mobile.replace(/\D/g, '');
        const cleanMobile = rawDigits.slice(-10);
        if (cleanMobile.length !== 10) {
            throw new common_1.BadRequestException('Please enter a valid 10-digit mobile number.');
        }
        const user = await this.findActiveUserByMobile(cleanMobile);
        if (user?.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('Your account has been permanently blocked. Please contact Admin Support.');
        }
        if (user?.lockoutUntil && new Date(user.lockoutUntil) > new Date()) {
            const msLeft = new Date(user.lockoutUntil).getTime() - Date.now();
            const minutesLeft = Math.ceil(msLeft / (1000 * 60));
            throw new common_1.UnauthorizedException(`Account is locked for ${minutesLeft} minutes. Please try later.`);
        }
        let existingWorker = false;
        if (!user) {
            const worker = await this.prisma.labourWorker.findFirst({
                where: {
                    OR: [
                        { mobile: cleanMobile },
                        { mobile: `+91${cleanMobile}` },
                        { mobile: { endsWith: cleanMobile } },
                    ],
                    deletedAt: null,
                },
                select: { id: true },
            });
            existingWorker = Boolean(worker);
        }
        if (portal === 'PARTNER') {
            const candidateUser = user ?? (existingWorker ? { role: client_1.Role.CUSTOMER, roles: [client_1.Role.CUSTOMER] } : null);
            const eligibility = (0, role_policy_util_1.evaluatePortalEligibility)(candidateUser, 'PARTNER');
            if (!eligibility.allowed) {
                const candidateRoles = candidateUser ? (0, role_policy_util_1.getActiveRolesList)(candidateUser) : [];
                const hasForbiddenStaffRole = candidateRoles.some((r) => role_policy_util_1.ADMIN_STAFF_ROLES.includes(r) || role_policy_util_1.FARM_STAFF_ROLES.includes(r));
                const existingApp = !hasForbiddenStaffRole
                    ? await this.prisma.partnerApplication?.findFirst({
                        where: {
                            mobile: cleanMobile,
                            status: { in: [client_1.PartnerApplicationStatus.PENDING, client_1.PartnerApplicationStatus.REJECTED] },
                        },
                        orderBy: { createdAt: 'desc' },
                    })
                    : null;
                if (!existingApp) {
                    throw new common_1.ForbiddenException({
                        statusCode: 403,
                        error: 'Forbidden',
                        code: 'PARTNER_ROLE_NOT_GRANTED',
                        mobile: cleanMobile,
                        existingKingId: user?.kingId || null,
                        message: eligibility.reason,
                    });
                }
            }
        }
        else {
            this.assertPortalAllowed(user ?? (existingWorker ? { role: client_1.Role.CUSTOMER, roles: [client_1.Role.CUSTOMER] } : null), portal);
        }
        if (user) {
            const activeRoles = this.getActiveUserRoles(user);
            const isStaff = activeRoles.some((r) => role_policy_util_1.ADMIN_STAFF_ROLES.includes(r));
            const hasClientRole = activeRoles.some((r) => role_policy_util_1.EXPLICIT_CLIENT_ROLES.includes(r));
            if (isStaff && !hasClientRole) {
                throw new common_1.ForbiddenException('This mobile number belongs to a FarmsKing Admin/Staff account. Please sign in via the official Admin Portal at admin.farmsking.in.');
            }
        }
        const isOwnerOrTestMobile = this.isOwnerOrTestMobile(cleanMobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const isDevEnv = process.env.NODE_ENV !== 'production' && (process.env.ALLOW_DEV_OTP_RESPONSE === 'true' || isOwnerOrTestMobile);
        const otpCode = isTestEnv ? '123456' : crypto.randomInt(100000, 1000000).toString();
        this.loginOtpStore.set(cleanMobile, {
            otp: otpCode,
            expiresAt: Date.now() + 10 * 60 * 1000,
        });
        if (process.env.NODE_ENV !== 'production') {
            this.logger.warn(`[FarmsKing Login OTP for +91 ${cleanMobile}]: ${otpCode}`);
        }
        let waSent = false;
        let smsSent = false;
        if (this.smsService) {
            try {
                const smsResult = await this.smsService.sendTextMessage(cleanMobile, `Your FarmsKing login OTP is ${otpCode}. Valid for 10 minutes. - FarmsKing Technologies Private Limited`, 'LOGIN_OTP');
                smsSent = Boolean(smsResult?.success);
            }
            catch {
                smsSent = false;
            }
        }
        const allowDevOtp = isTestEnv || (process.env.NODE_ENV !== 'production' && (isDevEnv || (!waSent && !smsSent)));
        return {
            success: true,
            isNewUser: !user && !existingWorker,
            waSent,
            smsSent,
            message: smsSent
                ? 'OTP sent via SMS text message!'
                : 'Verification code generated. Please verify to continue.',
            devOtp: allowDevOtp ? otpCode : undefined,
        };
    }
    async verifyLoginOtp(mobile, otp, portal, meta) {
        const rawDigits = mobile.replace(/\D/g, '');
        const cleanMobile = rawDigits.slice(-10);
        const isOwnerOrTestMobile = this.isOwnerOrTestMobile(cleanMobile);
        const isTestEnv = process.env.NODE_ENV === 'test';
        const isDevEnv = process.env.NODE_ENV !== 'production' && (process.env.ALLOW_DEV_OTP_RESPONSE === 'true' || isOwnerOrTestMobile);
        const stored = this.loginOtpStore.get(cleanMobile);
        const isTestCode = process.env.NODE_ENV !== 'production' && (isTestEnv || isOwnerOrTestMobile) && otp.trim() === '123456';
        if (!stored && !isTestCode) {
            throw new common_1.BadRequestException('OTP expired or not requested. Please request a new OTP.');
        }
        if (stored && Date.now() > stored.expiresAt && !isTestCode) {
            this.loginOtpStore.delete(cleanMobile);
            throw new common_1.BadRequestException('OTP has expired. Please request a new OTP.');
        }
        const expected = stored?.otp || (isTestCode ? '123456' : '');
        const expectedBuf = Buffer.from(expected, 'utf8');
        const providedBuf = Buffer.from(otp.trim(), 'utf8');
        const isMatch = isTestCode || (expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf));
        if (!isMatch) {
            if (stored) {
                stored.attempts = (stored.attempts || 0) + 1;
                if (stored.attempts >= 5) {
                    this.loginOtpStore.delete(cleanMobile);
                    throw new common_1.BadRequestException('Too many invalid OTP attempts. This session has been invalidated for security. Please request a new OTP.');
                }
            }
            throw new common_1.BadRequestException('Invalid OTP. Please check the 6-digit code.');
        }
        if (stored) {
            this.loginOtpStore.delete(cleanMobile);
        }
        let user = await this.findActiveUserByMobile(cleanMobile);
        if (!user && portal !== 'PARTNER') {
            user = await this.ensureLabourWorkerProvisioned(cleanMobile);
        }
        if (!user) {
            await this.assertPortalAccessOrPartnerStatus(cleanMobile, null, portal, true);
            this.verifiedOtpMobiles.set(cleanMobile, Date.now() + 15 * 60 * 1000);
            await this.recordVerifiedSignupLead({
                mobile: cleanMobile,
                sourceChannel: 'CLIENT_LOGIN_OTP',
                portal: portal || 'CLIENT',
                ipAddress: meta?.ipAddress,
                userAgent: meta?.userAgent,
                referralCode: meta?.referralCode,
            });
            const prefill = await this.findPartyPrefillByMobile(cleanMobile);
            return {
                isNewUser: true,
                mobile: cleanMobile,
                ...(prefill ? { prefill } : {}),
                message: 'Mobile number verified. Please select your role to proceed.',
            };
        }
        if (user.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('Your account has been permanently blocked. Please contact Admin Support.');
        }
        if (user.lockoutUntil && new Date(user.lockoutUntil) > new Date()) {
            const minutesLeft = Math.ceil((new Date(user.lockoutUntil).getTime() - Date.now()) / (1000 * 60));
            throw new common_1.UnauthorizedException(`Account is locked for ${minutesLeft} minutes. Please try later.`);
        }
        await this.assertPortalAccessOrPartnerStatus(cleanMobile, user, portal, true);
        const firstLoginPatch = {};
        if (!user.kingId) {
            firstLoginPatch.kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
        }
        if (!user.photoUrl) {
            const workerWithPhoto = await this.prisma.labourWorker?.findFirst?.({
                where: {
                    OR: [{ userId: user.id }, { mobile: cleanMobile }, { mobile: `+91${cleanMobile}` }, { mobile: { endsWith: cleanMobile } }],
                    photoUrl: { not: null },
                    deletedAt: null,
                },
                select: { photoUrl: true },
            }).catch(() => null);
            if (workerWithPhoto?.photoUrl) {
                firstLoginPatch.photoUrl = workerWithPhoto.photoUrl;
            }
        }
        if (user.failedLoginAttempts > 0 || user.lockoutUntil !== null || !user.isPhoneVerified || Object.keys(firstLoginPatch).length > 0) {
            user = await this.prisma.user.update({
                where: { id: user.id },
                data: { failedLoginAttempts: 0, lockoutUntil: null, isPhoneVerified: true, ...firstLoginPatch },
            });
        }
        const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = user;
        return {
            isNewUser: false,
            ...this.buildAuthResponse(safeUser),
        };
    }
    async completeOtpRegistration(dto) {
        if (dto.portal === 'PARTNER') {
            throw new common_1.ForbiddenException('New Partner registration (Seller, Crop Doctor, Garden Advisor, or Sales Manager) requires Admin approval. Please apply via Partner Signup or switch to User Login.');
        }
        const rawDigits = dto.mobile.replace(/\D/g, '');
        const cleanMobile = rawDigits.slice(-10);
        if (cleanMobile.length !== 10) {
            throw new common_1.BadRequestException('Please enter a valid 10-digit mobile number.');
        }
        const verifiedUntil = this.verifiedOtpMobiles.get(cleanMobile);
        if (!verifiedUntil || Date.now() > verifiedUntil) {
            this.verifiedOtpMobiles.delete(cleanMobile);
            throw new common_1.UnauthorizedException('Please verify your mobile number with OTP before creating an account.');
        }
        const existingAny = await this.prisma.user.findFirst({
            where: {
                OR: [
                    { mobile: cleanMobile },
                    { mobile: `+91${cleanMobile}` },
                    { mobile: { endsWith: cleanMobile } },
                ],
            },
        });
        if (existingAny?.isPermanentlyBlocked) {
            this.verifiedOtpMobiles.delete(cleanMobile);
            throw new common_1.UnauthorizedException('This mobile number has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        const rawSelectedRoles = Array.isArray(dto.roles) && dto.roles.length > 0 ? dto.roles : [dto.role];
        const mappedRoles = rawSelectedRoles.map((r) => r === 'FARMER' ? client_1.Role.FARMER : r === 'GARDENER' ? client_1.Role.GARDENER : client_1.Role.CUSTOMER);
        const chosenRole = mappedRoles.includes(client_1.Role.FARMER)
            ? client_1.Role.FARMER
            : mappedRoles.includes(client_1.Role.GARDENER)
                ? client_1.Role.GARDENER
                : client_1.Role.CUSTOMER;
        const assignedRoles = Array.from(new Set([client_1.Role.CUSTOMER, ...mappedRoles]));
        let state = dto.state?.trim() || undefined;
        let district = dto.district?.trim() || undefined;
        let postOffice = dto.postOffice?.trim() || undefined;
        let village = dto.village?.trim() || undefined;
        const pincode = dto.pincode?.trim() || undefined;
        const referrer = await this.resolveReferrerByCode(dto.referralCode, cleanMobile);
        if (existingAny) {
            this.verifiedOtpMobiles.delete(cleanMobile);
            if (existingAny.deletedAt != null) {
                const updatedUser = await this.prisma.user.update({
                    where: { id: existingAny.id },
                    data: {
                        deletedAt: null,
                        name: dto.name?.trim() || existingAny.name,
                        role: chosenRole,
                        roles: assignedRoles,
                        isPhoneVerified: true,
                        ...(!existingAny.referredById && referrer ? { referredById: referrer.id } : {}),
                        pincode: pincode || existingAny.pincode,
                        state: state || existingAny.state,
                        district: district || existingAny.district,
                        village: village || existingAny.village,
                        postOffice: postOffice || existingAny.postOffice,
                        gpsLat: dto.gpsLat ?? existingAny.gpsLat,
                        gpsLng: dto.gpsLng ?? existingAny.gpsLng,
                        gpsLocationName: dto.gpsLocationName?.trim() || existingAny.gpsLocationName,
                    },
                });
                if (!existingAny.referredById && referrer) {
                    await this.finalizeSignupReferral(updatedUser.id, referrer);
                }
                if (assignedRoles.includes(client_1.Role.FARMER)) {
                    await this.activateWelcomeFarmerVipPlan(updatedUser.id);
                }
                await this.markVerifiedLeadCompleted(cleanMobile, updatedUser, client_1.VerifiedLeadStatus.COMPLETED_SELF);
                const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = (updatedUser || {});
                return {
                    isNewUser: false,
                    ...this.buildAuthResponse(safeUser),
                };
            }
            throw new common_1.ConflictException('This mobile number is already registered with FarmsKing. Please sign in using Mobile OTP.');
        }
        this.verifiedOtpMobiles.delete(cleanMobile);
        const kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
        const chosenPassword = dto.password?.trim() && dto.password.trim().length >= 8
            ? dto.password.trim()
            : crypto.randomBytes(24).toString('base64url');
        const passwordHash = await argon2.hash(chosenPassword);
        const defaultPassword = undefined;
        if (pincode && /^\d{6}$/.test(pincode) && (!state || !district)) {
            try {
                const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
                if (response.ok) {
                    const body = await response.json();
                    const record = Array.isArray(body) ? body[0] : null;
                    if (record && record.Status === 'Success' && record.PostOffice?.length) {
                        const firstOffice = record.PostOffice[0];
                        if (!state)
                            state = firstOffice.State;
                        if (!district)
                            district = firstOffice.District;
                        if (!postOffice)
                            postOffice = firstOffice.Name;
                    }
                }
            }
            catch (err) {
                console.warn('[completeOtpRegistration] Postal lookup notice:', err);
            }
        }
        let newUser;
        try {
            newUser = await this.prisma.user.create({
                data: {
                    kingId,
                    mobile: cleanMobile,
                    name: dto.name?.trim() || `User ${cleanMobile.slice(-4)}`,
                    role: chosenRole,
                    roles: assignedRoles,
                    passwordHash,
                    isPhoneVerified: true,
                    referredById: referrer?.id || null,
                    termsAcceptedAt: dto.termsAccepted ? new Date() : undefined,
                    pincode,
                    state,
                    district,
                    village,
                    postOffice,
                    gpsLat: dto.gpsLat,
                    gpsLng: dto.gpsLng,
                    gpsLocationName: dto.gpsLocationName?.trim() || (district && state ? `${district}, ${state}` : undefined),
                },
            });
            void this.notificationsService
                ?.create(newUser.id, client_1.NotificationType.SYSTEM, 'Welcome to FarmsKing!', 'Your account has been created successfully. Explore crop care, mandi rates, and farm tools.', { event: 'ACCOUNT_CREATED' })
                .catch(() => { });
        }
        catch (createErr) {
            if (createErr?.code === 'P2002') {
                const existing = await this.prisma.user.findFirst({
                    where: {
                        OR: [
                            { mobile: cleanMobile },
                            { mobile: `+91${cleanMobile}` },
                            { mobile: { endsWith: cleanMobile } },
                        ],
                    },
                });
                if (existing) {
                    const reactivated = await this.prisma.user.update({
                        where: { id: existing.id },
                        data: {
                            deletedAt: null,
                            name: dto.name?.trim() || existing.name,
                            role: chosenRole,
                            roles: assignedRoles,
                            isPhoneVerified: true,
                            pincode: pincode || existing.pincode,
                            state: state || existing.state,
                            district: district || existing.district,
                            village: village || existing.village,
                            postOffice: postOffice || existing.postOffice,
                            gpsLat: dto.gpsLat ?? existing.gpsLat,
                            gpsLng: dto.gpsLng ?? existing.gpsLng,
                            gpsLocationName: dto.gpsLocationName?.trim() || existing.gpsLocationName,
                        },
                    });
                    await this.markVerifiedLeadCompleted(cleanMobile, reactivated, client_1.VerifiedLeadStatus.COMPLETED_SELF);
                    const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = reactivated;
                    return {
                        isNewUser: false,
                        ...this.buildAuthResponse(safeUser),
                    };
                }
                throw new common_1.ConflictException('This mobile number is already registered with FarmsKing. Please sign in using Mobile OTP.');
            }
            throw createErr;
        }
        await (0, invite_coupon_util_1.provisionInviteCoupon)(this.prisma, newUser.id).catch(() => null);
        if (referrer) {
            await this.finalizeSignupReferral(newUser.id, referrer);
        }
        if (assignedRoles.includes(client_1.Role.FARMER)) {
            await this.activateWelcomeFarmerVipPlan(newUser.id);
        }
        try {
            await this.walletService.ensureWelcomeBonus(newUser.id);
        }
        catch (e) {
            console.warn('[Wallet] Auto wallet provision notice:', e);
        }
        await this.markVerifiedLeadCompleted(cleanMobile, newUser, client_1.VerifiedLeadStatus.COMPLETED_SELF);
        try {
            await this.prisma.notification.create({
                data: {
                    userId: newUser.id,
                    type: 'SYSTEM',
                    title: '🌱 Welcome to FarmsKing!',
                    body: `Welcome ${newUser.name}! Your King ID is ${kingId}. Your default login password is ${defaultPassword}.`,
                },
            });
        }
        catch (notifErr) {
            console.warn('[Notifications] Welcome notification notice:', notifErr?.message);
        }
        try {
            if (this.smsService && defaultPassword) {
                await this.smsService.sendDefaultPasswordSms(cleanMobile, newUser.name, defaultPassword);
            }
        }
        catch (smsErr) {
            console.warn('[completeOtpRegistration] Failed to send default password SMS:', smsErr);
        }
        try {
            const passwordNote = defaultPassword
                ? `Default Login Password: ${defaultPassword}`
                : `Password: Your chosen account password`;
            const userReferralLink = `https://farmsking.in/register?ref=${kingId}`;
            const userAppDownloadLink = `https://play.google.com/store/apps/details?id=com.farmsking.app&referrer=${encodeURIComponent(`ref=${kingId}`)}`;
            const welcomeMsg = `🌱 Welcome to FarmsKing, ${newUser.name}!\n\nYour account is active.\nKing ID: ${kingId}\nRole: ${chosenRole}\n${passwordNote}\n\nShare & Invite Friends:\nWebsite: ${userReferralLink}\nDownload Android App: ${userAppDownloadLink}\n\nYou can sign in using OTP or your Mobile & Password anytime.\n\n- FARMSKING TECHNOLOGIES PRIVATE LIMITED`;
            this.whatsappBotService.sendDirectTextMessage(cleanMobile, welcomeMsg).catch(() => { });
        }
        catch (waErr) {
            console.warn('[WhatsApp] Welcome WhatsApp message notice:', waErr?.message);
        }
        const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = newUser;
        return {
            isNewUser: false,
            defaultPassword,
            ...this.buildAuthResponse(safeUser),
        };
    }
    async firebaseLogin(idToken, portal, meta) {
        if (!idToken)
            throw new common_1.BadRequestException('Firebase ID Token is required.');
        let decodedToken;
        try {
            decodedToken = await (0, auth_1.getAuth)().verifyIdToken(idToken);
        }
        catch (err) {
            throw new common_1.UnauthorizedException('Invalid Firebase ID Token: ' + (err?.message || 'Verification failed.'));
        }
        const phone = decodedToken.phone_number;
        if (!phone)
            throw new common_1.UnauthorizedException('No phone number attached to this Firebase credential.');
        const cleanMobile = phone.replace(/\D/g, '').slice(-10);
        let user = await this.findActiveUserByMobile(cleanMobile);
        if (!user && portal !== 'PARTNER') {
            user = await this.ensureLabourWorkerProvisioned(cleanMobile);
        }
        if (!user) {
            await this.assertPortalAccessOrPartnerStatus(cleanMobile, null, portal, true);
            this.verifiedOtpMobiles.set(cleanMobile, Date.now() + 15 * 60 * 1000);
            await this.recordVerifiedSignupLead({
                mobile: cleanMobile,
                sourceChannel: 'FIREBASE_PHONE_OTP',
                portal: portal || 'CLIENT',
                ipAddress: meta?.ipAddress,
                userAgent: meta?.userAgent,
                referralCode: meta?.referralCode,
            });
            const prefill = await this.findPartyPrefillByMobile(cleanMobile);
            return {
                isNewUser: true,
                mobile: cleanMobile,
                ...(prefill ? { prefill } : {}),
                message: 'Mobile number verified via Firebase. Please select your role to proceed.',
            };
        }
        if (user.isPermanentlyBlocked) {
            throw new common_1.UnauthorizedException('Your account has been permanently blocked by Admin. You cannot sign in or sign up again. Please contact Admin Support.');
        }
        await this.assertPortalAccessOrPartnerStatus(cleanMobile, user, portal, true);
        if (user.lockoutUntil && new Date(user.lockoutUntil) > new Date()) {
            const msLeft = new Date(user.lockoutUntil).getTime() - Date.now();
            const minutesLeft = Math.ceil(msLeft / (1000 * 60));
            throw new common_1.UnauthorizedException(`Account is locked for ${minutesLeft} minutes. Please try later.`);
        }
        const firstLoginPatch = {};
        if (!user.kingId) {
            firstLoginPatch.kingId = await (0, king_id_util_1.generateUniqueKingId)(this.prisma);
        }
        if (!user.photoUrl) {
            const workerWithPhoto = await this.prisma.labourWorker?.findFirst?.({
                where: {
                    OR: [{ userId: user.id }, { mobile: cleanMobile }, { mobile: `+91${cleanMobile}` }, { mobile: { endsWith: cleanMobile } }],
                    photoUrl: { not: null },
                    deletedAt: null,
                },
                select: { photoUrl: true },
            }).catch(() => null);
            if (workerWithPhoto?.photoUrl) {
                firstLoginPatch.photoUrl = workerWithPhoto.photoUrl;
            }
        }
        if (user.failedLoginAttempts > 0 || user.lockoutUntil !== null || !user.isPhoneVerified || Object.keys(firstLoginPatch).length > 0) {
            user = await this.prisma.user.update({
                where: { id: user.id },
                data: { failedLoginAttempts: 0, lockoutUntil: null, isPhoneVerified: true, ...firstLoginPatch },
            });
        }
        const { passwordHash: _ph, securityAnswerHash: _sah, ...safeUser } = user;
        return {
            isNewUser: false,
            ...this.buildAuthResponse(safeUser),
        };
    }
    buildAuthResponse(user, deviceInfo) {
        const sessionInfo = this.userSessionService.createSession(user.id, deviceInfo);
        const accessToken = this.jwtService.sign({
            sub: user.id,
            role: user.role,
            sid: sessionInfo.sessionId,
        });
        return {
            accessToken,
            user,
            sessionMeta: {
                sessionId: sessionInfo.sessionId,
                totalActiveSessions: sessionInfo.totalActiveSessions,
                hasMultipleLogins: sessionInfo.hasMultipleLogins,
                warningMessage: sessionInfo.warningMessage,
                evictedOldest: sessionInfo.evictedOldest,
            },
        };
    }
    async sendEmailVerificationLink(userId, targetEmail, origin) {
        if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
            throw new common_1.BadRequestException('Please provide a valid email address.');
        }
        const cleanEmail = targetEmail.trim().toLowerCase();
        const existing = await this.prisma.user.findFirst({
            where: {
                email: cleanEmail,
                id: { not: userId },
                deletedAt: null,
            },
        });
        if (existing) {
            throw new common_1.ConflictException('This email address is already registered to another account.');
        }
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
        });
        if (!user) {
            throw new common_1.NotFoundException('User not found.');
        }
        const token = crypto.randomBytes(32).toString('hex');
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await this.prisma.user.update({
            where: { id: userId },
            data: {
                pendingEmail: cleanEmail,
                emailVerifyToken: token,
                emailVerifyExpires: expires,
            },
        });
        let baseUrl = 'https://farmsking.in';
        if (origin && (origin.includes('localhost') || origin.includes('127.0.0.1'))) {
            baseUrl = origin.replace(/\/$/, '');
        }
        else if (process.env.LIVE_SITE_URL) {
            baseUrl = process.env.LIVE_SITE_URL.replace(/\/$/, '');
        }
        const verifyUrl = `${baseUrl}/verify-email?token=${token}`;
        const sent = await this.emailService.sendEmailVerificationLink(cleanEmail, user.name || 'FarmsKing Member', verifyUrl);
        if (!sent) {
            throw new common_1.BadRequestException('Failed to deliver verification email. Please check SMTP settings.');
        }
        return {
            success: true,
            message: `Verification link sent to ${cleanEmail}. Please check your inbox and click the link to activate.`,
            pendingEmail: cleanEmail,
        };
    }
    async verifyEmailToken(token) {
        if (!token || typeof token !== 'string') {
            throw new common_1.BadRequestException('Verification token is missing.');
        }
        const user = await this.prisma.user.findFirst({
            where: {
                emailVerifyToken: token.trim(),
                emailVerifyExpires: { gte: new Date() },
            },
        });
        if (!user || !user.pendingEmail) {
            return {
                success: false,
                message: 'This verification link is invalid, expired, or has already been used.',
            };
        }
        const newVerifiedEmail = user.pendingEmail;
        const conflict = await this.prisma.user.findFirst({
            where: {
                email: newVerifiedEmail,
                id: { not: user.id },
                deletedAt: null,
            },
        });
        if (conflict) {
            await this.prisma.user.update({
                where: { id: user.id },
                data: {
                    pendingEmail: null,
                    emailVerifyToken: null,
                    emailVerifyExpires: null,
                },
            });
            return {
                success: false,
                message: 'This email is already in use by another account.',
            };
        }
        const updated = await this.prisma.user.update({
            where: { id: user.id },
            data: {
                email: newVerifiedEmail,
                isEmailVerified: true,
                pendingEmail: null,
                emailVerifyToken: null,
                emailVerifyExpires: null,
            },
            select: SAFE_USER_SELECT,
        });
        return {
            success: true,
            message: 'Email address verified and activated successfully!',
            email: updated.email,
            user: updated,
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = AuthService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(8, (0, common_1.Optional)()),
    __param(9, (0, common_1.Optional)()),
    __param(10, (0, common_1.Optional)()),
    __param(11, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        jwt_1.JwtService,
        whatsapp_service_1.WhatsappBotService,
        whatsapp_group_sync_service_1.WhatsAppGroupSyncService,
        app_settings_service_1.AppSettingsService,
        wallet_service_1.WalletService,
        user_session_service_1.UserSessionService,
        email_service_1.EmailService,
        uploads_service_1.UploadsService,
        sms_service_1.SmsService,
        notifications_service_1.NotificationsService,
        referrals_service_1.ReferralsService])
], AuthService);
//# sourceMappingURL=auth.service.js.map