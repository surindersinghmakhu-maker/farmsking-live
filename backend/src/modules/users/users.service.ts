import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AdminStaffPermission,
  AdvisorType,
  FarmerSubscriptionPlan,
  NotificationType,
  OperatorPermission,
  PartnerApplicationStatus,
  Prisma,
  Role,
  SellerKycStatus,
  SellerType,
  SupervisorPermission,
  VerifiedLeadStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { WhatsappBotService } from '../whatsapp/whatsapp.service';
import { EmailService } from '../email/email.service';
import { SmsService } from '../sms/sms.service';
import { UserSessionService } from '../auth/user-session.service';
import { CreateAdvisorDto } from './dto/create-advisor.dto';
import { CreateAssistantDoctorDto } from './dto/create-assistant-doctor.dto';
import { CreateStaffDto } from './dto/create-staff.dto';
import { CreateSupervisorDto } from './dto/create-supervisor.dto';
import { AppointSupervisorRequestDto, RespondSupervisorRequestDto } from './dto/appoint-supervisor-request.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateFarmerProfileDto } from './dto/update-farmer-profile.dto';
import { UpdateAdvisorProfileDto } from './dto/update-advisor-profile.dto';
import { UpdatePartnerProfileDto } from './dto/update-partner-profile.dto';
import { UpdateMyAddressDto } from './dto/update-my-address.dto';
import { AdminUpdateUserDto } from './dto/admin-update-user.dto';
import { ConvertVerifiedLeadDto, UpdateVerifiedLeadNotesDto } from './dto/convert-verified-lead.dto';
import { AdminCreateCategory, AdminCreateRoleKey, AdminCreateUserDto } from './dto/admin-create-user.dto';
import { WhatsAppGroupSyncService } from '../whatsapp/whatsapp-group-sync.service';
import { AuthUser } from '../../common/types/auth-user.type';
import { generateUniqueKingId } from '../../common/utils/king-id.util';
import {
  ADMIN_STAFF_ROLES,
  FARM_STAFF_ROLES,
  PARTNER_PORTAL_ROLES,
  assertRoleCombinationAllowed,
  getActiveRolesList,
  pickBestPrimaryRole,
} from '../../common/utils/role-policy.util';
import { provisionInviteCoupon } from '../../common/utils/invite-coupon.util';
import { UnauthorizedException } from '@nestjs/common';
import { getAuth } from 'firebase-admin/auth';
import { provisionPartnerReferralCoupon } from '../../common/utils/partner-coupon.util';
import { provisionReferralWelcomeCoupon } from '../../common/utils/referral-coupon.util';
import {
  ADVISOR_PROFILE_FIELDS,
  BUSINESS_PARTNER_PROFILE_FIELDS,
  getAdvisorPayoutProfileStatus,
  getPartnerProfileStatus as computePartnerProfileStatus,
} from '../../common/utils/partner-profile.util';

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
  preferredLanguage: true,
  notificationsEnabled: true,
  whatsappGroupEnabled: true,
  whatsappGroupJid: true,
  weatherAlertMinTempC: true,
  weatherAlertMaxTempC: true,
  weatherAlertRainEnabled: true,
  morningWeatherAlertEnabled: true,
  dailyLabourAlertEnabled: true,
  cropWeatherAlertEnabled: true,
  photoUrl: true,
  pincode: true,
  postOffice: true,
  sprayTankSizeL: true,
  soilType: true,
  waterType: true,
  maxActiveCrops: true,
  referredById: true,
  advisorType: true,
  operatorPermissions: true,
  adminStaffPermissions: true,
  supervisorPermissions: true,
  employerFarmerId: true,
  upiId: true,
  billPrintingAddress: true,
  farmName: true,
  farmAddress: true,
  farmMobile: true,
  nurseryPlanTier: true,
  nurseryPlanActivatedAt: true,
  nurseryPlanExpiresAt: true,
  isSeniorDoctor: true,
  seniorDoctorId: true,
  doctorConsultationFee: true,
  assignedStaffId: true,
  profileStatus: true,
  profileRejectionReason: true,
  kycVerified: true,
  termsAcceptedAt: true,
  createdAt: true,
  deletedAt: true,
  lastSeenAt: true,
  totalOnlineSeconds: true,
  isPermanentlyBlocked: true,
  sellerStore: {
    select: {
      id: true,
      storeName: true,
      kycStatus: true,
    },
  },
  employerFarmer: {
    select: {
      id: true,
      name: true,
      kingId: true,
      mobile: true,
      farmName: true,
    },
  },
  labourWorkerUser: {
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      farmerId: true,
      farmer: {
        select: {
          id: true,
          name: true,
          kingId: true,
          mobile: true,
          farmName: true,
        },
      },
    },
  },
} as const;

function generateTempPassword(): string {
  // 10-char alphanumeric temp password, e.g. "a1b2c3d4e5"
  return randomBytes(8).toString('hex').slice(0, 10);
}

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  private readonly deleteMeOtpStore = new Map<string, { otp: string; expiresAt: number; attempts: number }>();
  private readonly adminCreateOtpStore = new Map<string, { otp: string; expiresAt: number; attempts: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly walletService: WalletService,
    private readonly whatsappGroupSyncService: WhatsAppGroupSyncService,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly appSettingsService?: AppSettingsService,
    @Optional() private readonly whatsappBotService?: WhatsappBotService,
    @Optional() private readonly emailService?: EmailService,
    @Optional() private readonly userSessionService?: UserSessionService,
    @Optional() private readonly jwtService?: JwtService,
    @Optional() private readonly smsService?: SmsService,
  ) {}

  async onModuleInit() {
    // Intentionally left blank to avoid blocking app boot.
  }

  private stripDeletedMarkers(value: string): string {
    return value
      .trim()
      .replace(/^DEL_/i, '')
      .replace(/_del_[a-z0-9_]+$/i, '')
      .replace(/_\d{10,}$/i, '');
  }

  /** Generates a unique, changing character suffix for deleted mobile/email values so repeat deletions never collide. */
  private async generateUniqueDeletedIdentifier(
    currentValue: string | null | undefined,
    field: 'mobile' | 'email',
    fallbackId: string,
    excludeUserId?: string,
  ): Promise<string | null> {
    if (!currentValue) {
      if (field === 'email') return null;
      return `UNKNOWN_${fallbackId}_del_A`;
    }

    const base = this.stripDeletedMarkers(currentValue) || (field === 'mobile' ? `UNKNOWN_${fallbackId}` : currentValue);
    const prefix = `${base}_del_`;

    if (currentValue.startsWith(prefix)) {
      return currentValue;
    }

    const usedValues = new Set<string>();
    if (typeof this.prisma.user?.findMany === 'function') {
      try {
        const existing = await this.prisma.user.findMany({
          where: {
            [field]: { startsWith: prefix },
            ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
          },
          select: field === 'mobile' ? { mobile: true } : { email: true },
        });
        for (const row of existing) {
          const val = field === 'mobile' ? (row as { mobile?: string | null }).mobile : (row as { email?: string | null }).email;
          if (val) usedValues.add(val);
        }
      } catch {
        // Fallback to randomized suffix below if lookup fails
      }
    }

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let i = 0; i < alphabet.length; i += 1) {
      const candidate = `${prefix}${alphabet[i]}`;
      if (!usedValues.has(candidate)) {
        return candidate;
      }
    }

    for (let i = 0; i < alphabet.length; i += 1) {
      for (let j = 0; j < alphabet.length; j += 1) {
        const candidate = `${prefix}${alphabet[i]}${alphabet[j]}`;
        if (!usedValues.has(candidate)) {
          return candidate;
        }
      }
    }

    return `${prefix}${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  async list(query: ListUsersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const status = query.status ?? 'all';

    const conditions: Prisma.UserWhereInput[] = [
      // Hide unactivated / unlogged-in placeholder accounts that do not have a King ID yet
      { kingId: { not: null } },
    ];

    if (query.role) {
      conditions.push({
        OR: [
          { role: query.role },
          {
            AND: [
              { roles: { has: query.role } },
              { NOT: { deactivatedRoles: { has: query.role } } },
            ],
          },
        ],
      });
    }

    if (status === 'active') {
      conditions.push({ deletedAt: null });
    } else if (status === 'inactive') {
      conditions.push({ deletedAt: { not: null } });
    }

    if (query.search) {
      conditions.push({
        OR: [
          { name: { contains: query.search, mode: Prisma.QueryMode.insensitive } },
          { mobile: { contains: query.search } },
          { kingId: { contains: query.search, mode: Prisma.QueryMode.insensitive } },
        ],
      });
    }

    const where: Prisma.UserWhereInput = conditions.length > 0 ? { AND: conditions } : {};

    const [rawItems, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          ...SAFE_USER_SELECT,
          passwordHash: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const now = Date.now();
    const items = rawItems.map(({ passwordHash, ...rest }) => {
      const presence =
        !rest.deletedAt && !rest.isPermanentlyBlocked
          ? this.userSessionService?.getUserPresence(rest.id)
          : undefined;

      const isSelfDeleted = Boolean(!rest.isPermanentlyBlocked && rest.deletedAt);
      let daysSinceDeleted = 0;
      let daysRemainingToRestore = 0;
      let isGraceExpired = false;

      if (isSelfDeleted && rest.deletedAt) {
        const deletedTime = new Date(rest.deletedAt).getTime();
        daysSinceDeleted = Math.floor((now - deletedTime) / (1000 * 60 * 60 * 24));
        daysRemainingToRestore = Math.max(0, 14 - daysSinceDeleted);
        isGraceExpired = daysSinceDeleted > 14;
      }

      const isPermDeleted = Boolean(passwordHash === 'ACCOUNT_DELETED_PERMANENTLY' || isGraceExpired);
      const canRestore = rest.isPermanentlyBlocked ? true : (isSelfDeleted && !isGraceExpired);

      const liveLastSeenMs = presence?.lastSeenAt ?? 0;
      const dbLastSeenMs = rest.lastSeenAt ? new Date(rest.lastSeenAt).getTime() : 0;
      const effectiveLastSeenMs = Math.max(liveLastSeenMs, Number.isNaN(dbLastSeenMs) ? 0 : dbLastSeenMs);

      return {
        ...rest,
        isPermanentlyDeleted: isPermDeleted,
        isSelfDeleted,
        daysSinceDeleted,
        daysRemainingToRestore,
        isGraceExpired,
        canRestore,
        isOnline: Boolean(presence?.isOnline),
        lastSeenAt: effectiveLastSeenMs > 0 ? new Date(effectiveLastSeenMs).toISOString() : null,
        totalOnlineSeconds: (rest.totalOnlineSeconds ?? 0) + (presence?.pendingOnlineSeconds ?? 0),
      };
    });

    return { items, total, page, limit };
  }

  /** Advisor-facing type-search: active Agents matching a name or king id substring, capped small. */
  async searchBusinessPartners(q?: string) {
    const query = (q ?? '').trim();
    return this.prisma.user.findMany({
      where: {
        OR: [
          { role: Role.AGENT },
          {
            AND: [
              { roles: { has: Role.AGENT } },
              { NOT: { deactivatedRoles: { has: Role.AGENT } } },
            ],
          },
        ],
        deletedAt: null,
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: Prisma.QueryMode.insensitive } },
                { kingId: { contains: query, mode: Prisma.QueryMode.insensitive } },
              ],
            }
          : {}),
      },
      select: { id: true, name: true, kingId: true, mobile: true },
      orderBy: { name: 'asc' },
      take: 20,
    });
  }

  async createAdvisor(dto: CreateAdvisorDto) {
    const existing = await this.prisma.user.findUnique({ where: { mobile: dto.mobile } });
    if (existing) {
      throw new ConflictException('An account with this mobile number already exists.');
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await argon2.hash(tempPassword);
    const kingId = await generateUniqueKingId(this.prisma);

    const user = await this.prisma.user.create({
      data: {
        kingId,
        mobile: dto.mobile,
        passwordHash,
        name: dto.name,
        email: dto.email,
        village: dto.village,
        district: dto.district,
        state: dto.state,
        preferredLanguage: dto.preferredLanguage ?? 'en',
        role: Role.ADVISOR,
        roles: [Role.ADVISOR, Role.CUSTOMER],
        advisorType: dto.advisorType,
      },
      select: SAFE_USER_SELECT,
    });

    await provisionInviteCoupon(this.prisma, user.id);

    return { user, tempPassword };
  }

  async createAssistantDoctorBySenior(currentUser: AuthUser, dto: CreateAssistantDoctorDto) {
    const senior = await this.prisma.user.findUnique({
      where: { id: currentUser.id },
      select: { id: true, isSeniorDoctor: true, role: true, name: true },
    });

    if (currentUser.role !== Role.SUPER_ADMIN && currentUser.role !== Role.ADMIN && !senior?.isSeniorDoctor) {
      throw new ForbiddenException('Only Senior Doctors can create Assistant Doctors.');
    }

    const existing = await this.prisma.user.findUnique({ where: { mobile: dto.mobile } });
    if (existing) {
      throw new ConflictException('An account with this mobile number already exists.');
    }

    const initialPassword = dto.password?.trim() || generateTempPassword();
    const passwordHash = await argon2.hash(initialPassword);
    const kingId = await generateUniqueKingId(this.prisma);

    const user = await this.prisma.user.create({
      data: {
        kingId,
        mobile: dto.mobile,
        passwordHash,
        name: dto.name,
        role: Role.ADVISOR,
        roles: [Role.ADVISOR, Role.CUSTOMER],
        advisorType: dto.advisorType ?? 'FARM',
        isSeniorDoctor: false,
        seniorDoctorId: currentUser.id,
        doctorConsultationFee: dto.doctorConsultationFee ?? 300,
        specialization: dto.specialization || 'General Crop Care',
        qualification: dto.qualification || 'Assistant Crop Doctor',
        profileTitle: dto.profileTitle || 'Assistant Doctor',
      },
      select: SAFE_USER_SELECT,
    });

    await provisionInviteCoupon(this.prisma, user.id);

    return { user, tempPassword: initialPassword };
  }

  async getMyAssistantDoctors(currentUser: AuthUser) {
    return this.prisma.user.findMany({
      where: { seniorDoctorId: currentUser.id, deletedAt: null },
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }


  private async createStaff(dto: CreateStaffDto, role: Role) {
    const existing = await this.prisma.user.findUnique({ where: { mobile: dto.mobile } });
    if (existing) {
      throw new ConflictException('An account with this mobile number already exists.');
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await argon2.hash(tempPassword);
    const kingId = await generateUniqueKingId(this.prisma);

    const user = await this.prisma.user.create({
      data: {
        kingId,
        mobile: dto.mobile,
        passwordHash,
        name: dto.name,
        email: dto.email,
        village: dto.village,
        district: dto.district,
        state: dto.state,
        preferredLanguage: dto.preferredLanguage ?? 'en',
        role,
        roles: (role === Role.ADMIN || role === Role.SUPER_ADMIN || role === Role.ACCOUNTANT) ? [role] : [role, Role.CUSTOMER],
      },
      select: SAFE_USER_SELECT,
    });

    await provisionInviteCoupon(this.prisma, user.id);

    return { user, tempPassword };
  }

  /** Refetches the caller's own current record — used by the app to pick up freshly-granted roles without re-login. */
  async getMe(user: AuthUser) {
    return this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: SAFE_USER_SELECT });
  }

  /** Self-service Account Deletion Step 1: Server-side OTP dispatch */
  async requestDeleteMeOtp(user: AuthUser, mobile?: string) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, mobile: true, farmMobile: true, email: true, name: true },
    });
    if (!dbUser) {
      throw new NotFoundException('User account not found.');
    }

    const regDigits = (dbUser.mobile || '').replace(/\D/g, '').slice(-10);
    const farmDigits = (dbUser.farmMobile || '').replace(/\D/g, '').slice(-10);
    const requestedDigits = mobile ? mobile.replace(/\D/g, '').slice(-10) : regDigits;

    if (!requestedDigits || (requestedDigits !== regDigits && requestedDigits !== farmDigits)) {
      throw new BadRequestException('Please enter the 10-digit mobile number registered with this account.');
    }

    const otpCode = randomInt(100000, 1000000).toString();
    this.deleteMeOtpStore.set(user.id, {
      otp: otpCode,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    const isOwnerOrTestMobile =
      requestedDigits === '9876543210' ||
      requestedDigits === '9872138546' ||
      requestedDigits === '9815049546' ||
      requestedDigits === '9815349546' ||
      requestedDigits === '9988776655';

    const channels: string[] = [];

    if (this.smsService) {
      try {
        const smsRes = await this.smsService.sendTextMessage(
          requestedDigits,
          `Your FarmsKing account deletion verification code is ${otpCode}. Valid for 10 minutes. - FarmsKing Technologies Private Limited`,
          'DELETE_ACCOUNT_OTP',
        );
        if (smsRes?.success) channels.push('SMS');
      } catch (err: any) {
        this.logger.warn(`Failed to dispatch Delete Account SMS to ${requestedDigits}: ${err?.message}`);
      }
    }

    if (this.whatsappBotService) {
      try {
        const waRes = await this.whatsappBotService.sendOtpMessage(requestedDigits, otpCode);
        if (waRes?.success) channels.push('WhatsApp');
      } catch (err: any) {
        this.logger.warn(`Failed to dispatch Delete Account WhatsApp to ${requestedDigits}: ${err?.message}`);
      }
    }

    if (dbUser.email && !dbUser.email.includes('placeholder') && this.emailService) {
      try {
        const emailSent = await this.emailService.sendEmailOtp(dbUser.email, otpCode);
        if (emailSent) channels.push('Email');
      } catch (err: any) {
        this.logger.warn(`Failed to dispatch Delete Account Email to ${dbUser.email}: ${err?.message}`);
      }
    }

    const allowDevFallback =
      process.env.NODE_ENV !== 'production' ||
      process.env.ALLOW_DEV_OTP_RESPONSE === 'true';

    return {
      success: true,
      deliveredVia: channels,
      message:
        channels.length > 0
          ? `6-digit account deletion OTP sent via ${channels.join(' & ')}.`
          : 'Verification code generated for account deletion.',
      devOtp: allowDevFallback ? otpCode : undefined,
      expiresInSeconds: 600,
    };
  }

  /** Self-service Account Deletion (Google Play Store Policy Requirement): Soft-deletes & purges PII, profile, wallet balance, and photos. */
  async deleteMe(user: AuthUser, verification?: { otp?: string; firebaseIdToken?: string; portal?: string }) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        mobile: true,
        farmMobile: true,
        email: true,
        name: true,
        kingId: true,
        role: true,
        roles: true,
        deactivatedRoles: true,
      },
    });

    if (!dbUser) {
      throw new NotFoundException('User account not found.');
    }

    const regDigits = (dbUser.mobile || '').replace(/\D/g, '').slice(-10);
    const farmDigits = (dbUser.farmMobile || '').replace(/\D/g, '').slice(-10);

    let verified = false;

    if (verification?.firebaseIdToken) {
      try {
        const decoded = await getAuth().verifyIdToken(verification.firebaseIdToken);
        const tokenDigits = (decoded?.phone_number || '').replace(/\D/g, '').slice(-10);
        if (!tokenDigits || (tokenDigits !== regDigits && tokenDigits !== farmDigits)) {
          throw new UnauthorizedException('Verified phone number does not match this account.');
        }
        verified = true;
      } catch (err: any) {
        if (err instanceof UnauthorizedException) throw err;
        throw new UnauthorizedException('Invalid or expired Firebase phone verification token.');
      }
    } else if (verification?.otp?.trim()) {
      const provided = verification.otp.trim();
      const stored = this.deleteMeOtpStore.get(user.id);
      if (!stored) {
        throw new BadRequestException('No active deletion OTP found. Please request a fresh 6-digit verification code.');
      }
      if (Date.now() > stored.expiresAt) {
        this.deleteMeOtpStore.delete(user.id);
        throw new BadRequestException('Deletion OTP has expired. Please request a new verification code.');
      }
      if (stored.attempts >= 5) {
        this.deleteMeOtpStore.delete(user.id);
        throw new BadRequestException('Too many invalid OTP attempts. Please request a new verification code.');
      }
      const expectedBuf = Buffer.from(stored.otp, 'utf8');
      const providedBuf = Buffer.from(provided, 'utf8');
      const isMatch = expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
      if (!isMatch) {
        stored.attempts += 1;
        if (stored.attempts >= 5) {
          this.deleteMeOtpStore.delete(user.id);
          throw new BadRequestException('Too many invalid OTP attempts. Code invalidated; please request a fresh OTP.');
        }
        throw new BadRequestException(`Invalid 6-digit OTP code. ${5 - stored.attempts} attempt(s) remaining.`);
      }
      this.deleteMeOtpStore.delete(user.id);
      verified = true;
    }

    if (!verified) {
      throw new BadRequestException('Server-side OTP or Firebase phone verification is required before deleting your account.');
    }

    // Identify active roles across portals
    const allRoles: Role[] = Array.from(new Set([dbUser.role, ...(dbUser.roles || [])]));
    const currentDeactivatedRoles: Role[] = dbUser.deactivatedRoles || [];
    const activeRoles: Role[] = allRoles.filter((r) => !currentDeactivatedRoles.includes(r));

    const CLIENT_ROLES: Role[] = [Role.CUSTOMER, Role.FARMER, Role.GARDENER, Role.TRADER];
    const STAFF_ROLES: Role[] = [Role.SUPERVISOR, Role.LABOUR];
    const PARTNER_ROLES: Role[] = [Role.SELLER, Role.ADVISOR, Role.AGENT, Role.NURSERY_OWNER, Role.TECHNICAL_TRAINER];
    const ADMIN_ROLES: Role[] = [Role.ADMIN, Role.SUPER_ADMIN, Role.MANAGER, Role.OPERATOR, Role.ACCOUNTANT];

    const activeStaffRoles = activeRoles.filter((r) => STAFF_ROLES.includes(r));
    const activePartnerRoles = activeRoles.filter((r) => PARTNER_ROLES.includes(r));
    const activeAdminRoles = activeRoles.filter((r) => ADMIN_ROLES.includes(r));
    const activeClientRoles = activeRoles.filter((r) => CLIENT_ROLES.includes(r));

    const requestedPortal = (verification?.portal || '').toUpperCase();

    // 1. BLOCK STAFF & ADMIN SELF-DELETION
    if (requestedPortal === 'STAFF' || (activeStaffRoles.length > 0 && activeClientRoles.length === 0 && activePartnerRoles.length === 0)) {
      throw new BadRequestException(
        'Staff accounts (Supervisor / Labour Worker) cannot be deleted directly from the app. Staff attendance, salary, and field operations are managed directly by your employer farmer. Please contact your employer or admin to deactivate your staff role.'
      );
    }

    if (requestedPortal === 'ADMIN' || (activeAdminRoles.length > 0 && activeClientRoles.length === 0 && activePartnerRoles.length === 0)) {
      throw new BadRequestException(
        'Administrative governance accounts cannot be self-deleted from the mobile app. Please contact FarmsKing Board or Super Administrator.'
      );
    }

    // 2. PARTNER PORTAL DEACTIVATION (Not full deletion, phone is NOT renamed, King ID preserved)
    if (requestedPortal === 'PARTNER' || (activePartnerRoles.length > 0 && requestedPortal !== 'USER' && requestedPortal !== 'CLIENT')) {
      const newDeactivatedRoles = Array.from(new Set([...currentDeactivatedRoles, ...activePartnerRoles]));

      // Determine primary fallback role if primary role was a partner role
      let newPrimaryRole = dbUser.role;
      if (PARTNER_ROLES.includes(dbUser.role)) {
        newPrimaryRole = activeClientRoles[0] || Role.CUSTOMER;
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          role: newPrimaryRole,
          deactivatedRoles: newDeactivatedRoles,
          isApproved: false,
          profileStatus: 'DEACTIVATED',
          specialization: null,
          bio: null,
          yearsExperience: null,
        },
      });

      return {
        success: true,
        mode: 'PARTNER_DEACTIVATED',
        message: 'Your FarmsKing Partner account has been securely deactivated. Active business listings, consultations, and doctor availability have been suspended. Because your tax invoices, GST sale bills, and agronomy advice records are legally linked to your King ID under statutory compliance rules, historical ledgers remain safely preserved. To settle pending balances, invoices, or reactivate your account, please contact FarmsKing Admin.',
      };
    }

    // 3. CLIENT PORTAL DELETION (Farmer / Gardener / Consumer)
    // Check if user has active Staff or Partner roles
    if (activePartnerRoles.length > 0 || activeStaffRoles.length > 0) {
      const linkedTypes: string[] = [];
      if (activePartnerRoles.length > 0) linkedTypes.push(`Partner (${activePartnerRoles.join(', ')})`);
      if (activeStaffRoles.length > 0) linkedTypes.push(`Staff (${activeStaffRoles.join(', ')})`);

      throw new BadRequestException(
        `Your King ID (${dbUser.kingId || 'Active'}) has an active ${linkedTypes.join(' and ')} account linked to this phone number. Deleting this account would disrupt commercial records, bills, and employer audit trails. Please deactivate or close your ${linkedTypes.join(' and ')} account first before deleting your Farmer account.`
      );
    }

    // PROCEED WITH FULL MASTER CLIENT DELETION & ANONYMIZATION
    // 1. Zero out & clear remaining wallet balance — mark transaction clearly for audit
    try {
      const currentBalance = await this.walletService.getBalance(user.id);
      if (currentBalance > 0) {
        await this.walletService.debit(
          user.id,
          currentBalance,
          `Account Deleted — Wallet balance of ₹${currentBalance} debited. Reason: Account deletion by user.`,
        );
      }
      // If balance is already 0, nothing to debit — wallet is already clean
    } catch (e) {
      console.warn('Failed to clear wallet balance during account deletion:', e);
    }

    // 2. Soft-delete employer supervisor sub-accounts created under this account
    try {
      await this.prisma.user.updateMany({
        where: { employerFarmerId: user.id },
        data: { deletedAt: new Date() },
      });
    } catch (e) {
      console.warn('Failed to soft-delete supervisor sub-accounts:', e);
    }

    // 3. Scrub & anonymize PII — Google Play Store Account Deletion Policy Compliance.
    //    IMPORTANT: kingId is intentionally NOT changed — all linked historical records
    //    (bills, orders, salary entries, workers, wallet transactions) stay traceable across accounts.
    //    Mobile & Email get a changing character suffix (_del_A, _del_B, ...) so login is blocked
    //    and repeat deletions of the same mobile number never collide.
    const delMobile = (await this.generateUniqueDeletedIdentifier(dbUser.mobile, 'mobile', user.id, user.id))!;
    const delEmail = await this.generateUniqueDeletedIdentifier(dbUser.email, 'email', user.id, user.id);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        name: 'Deleted Account',
        mobile: delMobile,       // Appended changing _del_<char> so login is blocked and repeat deletes stay unique
        email: delEmail,         // Appended changing _del_<char>
        googleId: null,          // Clear unique googleId so user can sign in again with Google if needed
        // kingId intentionally preserved so linked records across accounts can continue referencing it
        photoUrl: null,
        village: null,
        district: null,
        state: null,
        pincode: null,
        postOffice: null,
        upiId: null,
        panNumber: null,
        panDocUrl: null,
        aadhaarLast4: null,
        aadhaarDocUrl: null,
        gstin: null,
        mandiLicenseNo: null,
        bankAccountNumber: null,
        bankIfsc: null,
        bankAccountHolderName: null,
        billPrintingAddress: null,
        farmName: null,
        farmAddress: null,
        farmMobile: null,
        specialization: null,
        bio: null,
        yearsExperience: null,
        gpsLat: null,
        gpsLng: null,
        gpsLocationName: null,
        securityQuestion: null,
        securityAnswerHash: null,
        passwordHash: 'ACCOUNT_DELETED_PERMANENTLY',
        isPermanentlyBlocked: true,
        deletedAt: new Date(),
      },
    });

    // 4. Auto-remove from WhatsApp Group
    this.whatsappGroupSyncService.autoRemoveUser(user.id, dbUser.mobile ?? '', dbUser.name ?? 'User').catch(() => {});

    return {
      success: true,
      mode: 'ACCOUNT_DELETED',
      message: 'Your FarmsKing Client account has been permanently deleted. Your mobile number has been unlinked and freed for new registration, while historical transaction ledgers remain safely preserved under your King ID.',
    };
  }

  /** Every user's shareable invite code — reuses their auto-issued personal Coupon (see provisionInviteCoupon). */
  async getMyInviteLink(user: AuthUser) {
    const coupon = await this.prisma.coupon.findFirst({
      where: { businessPartnerId: user.id, createdById: user.id },
      orderBy: { createdAt: 'asc' },
    });
    if (!coupon) {
      throw new NotFoundException('No invite code found for this account.');
    }
    return { code: coupon.code };
  }

  /** Every account this user directly referred in (via King ID at signup or a Super Admin manual link), with what each has earned them so far from their welcome-coupon redemptions. */
  async getMyReferrals(user: AuthUser) {
    const referrals = await this.prisma.user.findMany({
      where: { referredById: user.id },
      select: { id: true, name: true, kingId: true, mobile: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    const coupons = await this.prisma.coupon.findMany({
      where: { businessPartnerId: user.id, kind: 'REFERRAL_WELCOME' },
      select: {
        createdById: true,
        redemptions: { where: { creditedAt: { not: null } }, select: { commissionAmount: true } },
      },
    });
    const earnedByReferralId = new Map<string, number>();
    for (const c of coupons) {
      const total = c.redemptions.reduce((sum, r) => sum + Number(r.commissionAmount), 0);
      earnedByReferralId.set(c.createdById, (earnedByReferralId.get(c.createdById) ?? 0) + total);
    }

    return referrals.map((r) => ({ ...r, commissionEarned: earnedByReferralId.get(r.id) ?? 0 }));
  }

  /** Super Admin: manually link a customer's account to a referrer (by King ID) when they signed up without a referral code. Permanent — can only be set once. */
  async setReferrer(id: string, referredByKingId: string) {
    const user = await this.findActiveOrThrow(id);
    if (user.referredById) {
      throw new ConflictException('This account already has a referrer set — it cannot be changed.');
    }
    const referrer = await this.prisma.user.findUnique({ where: { kingId: referredByKingId.trim() }, select: { id: true } });
    if (!referrer) {
      throw new BadRequestException('No account found with that King ID.');
    }
    if (referrer.id === id) {
      throw new BadRequestException('An account cannot refer itself.');
    }
    await this.prisma.user.update({ where: { id }, data: { referredById: referrer.id } });
    await provisionReferralWelcomeCoupon(this.prisma, id, referrer.id);
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select: SAFE_USER_SELECT });
  }

  createTrainer(dto: CreateStaffDto) {
    return this.createStaff(dto, Role.TECHNICAL_TRAINER);
  }

  createOperator(dto: CreateStaffDto) {
    return this.createStaff(dto, Role.OPERATOR);
  }

  /** Self-serve: a CUSTOMER becomes a FARMER and gets a FREE FarmerPlan. */
  async becomeFarmer(user: AuthUser, dto?: UpdateFarmerProfileDto) {
    const existingUser = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { mobile: true, role: true, roles: true, deactivatedRoles: true },
    });

    const activeRoles = getActiveRolesList(existingUser);
    const isSuperAdminMobile = existingUser.mobile === '9872066901';
    if (!isSuperAdminMobile) {
      if (activeRoles.some((r) => ADMIN_STAFF_ROLES.includes(r))) {
        throw new ConflictException('Admin Panel staff accounts cannot hold Farmer role.');
      }
      if (activeRoles.some((r) => FARM_STAFF_ROLES.includes(r))) {
        throw new ConflictException(
          'Farm Staff accounts (Supervisor and Labour Worker) cannot become Farmers on the same mobile number.',
        );
      }
    }

    const currentRoles = existingUser.roles ?? [];
    const currentDeactivated = existingUser.deactivatedRoles ?? [];

    const rolesToAdd = isSuperAdminMobile
      ? [Role.SUPER_ADMIN, Role.ADMIN, Role.FARMER]
      : [Role.FARMER];

    const newRoles = Array.from(new Set([...currentRoles, ...rolesToAdd]));
    const newDeactivated = currentDeactivated.filter((r) => r !== Role.FARMER && r !== Role.SUPER_ADMIN);
    const primaryRole = isSuperAdminMobile ? Role.SUPER_ADMIN : Role.FARMER;

    const profileData: Prisma.UserUpdateInput = {};
    if (dto) {
      if (dto.name !== undefined) profileData.name = dto.name;
      if (dto.photoUrl !== undefined) profileData.photoUrl = dto.photoUrl;
      if (dto.sprayTankSizeL !== undefined) profileData.sprayTankSizeL = dto.sprayTankSizeL;
      if (dto.soilType !== undefined) profileData.soilType = dto.soilType;
      if (dto.waterType !== undefined) profileData.waterType = dto.waterType;
      if (dto.pincode !== undefined) profileData.pincode = dto.pincode;
      if (dto.postOffice !== undefined) profileData.postOffice = dto.postOffice;
      if (dto.village !== undefined) profileData.village = dto.village;
      if (dto.district !== undefined) profileData.district = dto.district;
      if (dto.state !== undefined) profileData.state = dto.state;
      if (dto.billPrintingAddress !== undefined) profileData.billPrintingAddress = dto.billPrintingAddress;
      if (dto.upiId !== undefined) profileData.upiId = dto.upiId;
      if (dto.farmName !== undefined) profileData.farmName = dto.farmName;
      if (dto.farmAddress !== undefined) profileData.farmAddress = dto.farmAddress;
      if (dto.farmMobile !== undefined) profileData.farmMobile = dto.farmMobile;
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          role: primaryRole,
          roles: newRoles,
          deactivatedRoles: newDeactivated,
          ...profileData,
        },
        select: SAFE_USER_SELECT,
      }),
      this.prisma.farmerPlan.upsert({
        where: { farmerId: user.id },
        create: {
          farmerId: user.id,
          plan: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? FarmerSubscriptionPlan.VIP : FarmerSubscriptionPlan.FREE,
          startDate: new Date(),
          endDate: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? new Date('2026-12-12T18:29:59.999Z') : null,
        },
        update: {},
      }),
    ]);
    return updated;
  }

  /** Self-serve: a CUSTOMER becomes a GARDENER and gets a FREE GardenerPlan. */
  async becomeGardener(user: AuthUser) {
    const existingUser = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { role: true, roles: true, deactivatedRoles: true },
    });

    const activeRoles = getActiveRolesList(existingUser);
    if (activeRoles.some((r) => ADMIN_STAFF_ROLES.includes(r))) {
      throw new ConflictException('Admin Panel staff accounts cannot hold Gardener role.');
    }
    if (activeRoles.some((r) => FARM_STAFF_ROLES.includes(r))) {
      throw new ConflictException(
        'Farm Staff accounts (Supervisor and Labour Worker) cannot become Gardeners on the same mobile number.',
      );
    }

    const currentRoles = existingUser.roles ?? [];
    const currentDeactivated = existingUser.deactivatedRoles ?? [];

    const rolesToAdd = [Role.GARDENER];

    const newRoles = Array.from(new Set([...currentRoles, ...rolesToAdd]));
    const newDeactivated = currentDeactivated.filter((r) => r !== Role.GARDENER);

    const [updated] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          role: Role.GARDENER,
          roles: newRoles,
          deactivatedRoles: newDeactivated,
        },
        select: SAFE_USER_SELECT,
      }),
      this.prisma.gardenerPlan.upsert({
        where: { gardenerId: user.id },
        create: { gardenerId: user.id },
        update: {},
      }),
    ]);
    return updated;
  }

  createAdmin(dto: CreateStaffDto) {
    return this.createStaff(dto, Role.ADMIN);
  }

  createManager(dto: CreateStaffDto) {
    return this.createStaff(dto, Role.MANAGER);
  }

  createAccountant(dto: CreateStaffDto) {
    return this.createStaff(dto, Role.ACCOUNTANT);
  }

  async updateAdminStaffPermissions(id: string, permissions: AdminStaffPermission[]) {
    const user = await this.findActiveOrThrow(id);
    if (user.role !== Role.ADMIN && user.role !== Role.MANAGER && user.role !== Role.OPERATOR) {
      throw new BadRequestException('Can only set staff permissions for Admin, Manager, or Operator accounts.');
    }
    return this.prisma.user.update({
      where: { id },
      data: { adminStaffPermissions: permissions },
      select: SAFE_USER_SELECT,
    });
  }

  async createSupervisorByFarmer(farmer: AuthUser, dto: CreateSupervisorDto) {
    const farmerPlan = await this.prisma.farmerPlan.findUnique({
      where: { farmerId: farmer.id },
    });
    const isVipOrSuper = farmerPlan?.plan === FarmerSubscriptionPlan.SUPER || farmerPlan?.plan === FarmerSubscriptionPlan.VIP;
    if (!isVipOrSuper && farmer.role !== Role.SUPER_ADMIN && farmer.role !== Role.ADMIN) {
      throw new ForbiddenException('Only farmers with VIP Membership (or Super Admin) can add Supervisors.');
    }

    const cleanMobile = dto.mobile.replace(/\D/g, '').slice(-10);
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { mobile: dto.mobile.trim() },
          { mobile: cleanMobile },
          { mobile: `+91${cleanMobile}` },
        ],
      },
    });

    if (existing) {
      // Domain Rule: A supervisor can work for only 1 farmer at a time!
      if (existing.employerFarmerId && existing.employerFarmerId !== farmer.id) {
        const currentEmployer = await this.prisma.user.findUnique({
          where: { id: existing.employerFarmerId },
          select: { name: true, kingId: true, mobile: true },
        });
        throw new ConflictException(
          `This supervisor is currently actively working under farmer "${currentEmployer?.name || 'Another Farmer'}" (${currentEmployer?.kingId || ''}). A supervisor cannot work for 2 farmers at the same time. They must resign from their current employer before joining a new farmer.`,
        );
      }

      if (existing.employerFarmerId === farmer.id) {
        const updated = await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            supervisorPermissions: dto.permissions ?? [
              SupervisorPermission.MANAGE_SPRAY_SCHEDULE,
              SupervisorPermission.MANAGE_LABOUR_EXPENSES,
              SupervisorPermission.CROP_DOCTOR_CHAT,
              SupervisorPermission.MANAGE_HARVEST_SALES,
            ],
            deletedAt: null,
          },
          select: SAFE_USER_SELECT,
        });
        return { supervisor: updated, tempPassword: '(Already Assigned)' };
      }

      // Existing user has resigned or was unassigned: link them as supervisor for this farmer ONLY if compatible!
      const activeExisting = getActiveRolesList(existing);
      const incompatibleRoles = activeExisting.filter(
        (r) => r !== Role.SUPERVISOR && r !== Role.LABOUR && r !== Role.CUSTOMER,
      );
      if (incompatibleRoles.length > 0) {
        throw new ConflictException(
          `This mobile number already holds active role (${incompatibleRoles.join(', ')}). A supervisor cannot combine with Farmer, Gardener, Agent, Seller, Advisor, Trader, or Staff roles.`,
        );
      }
      const updatedRoles = Array.from(new Set([...(existing.roles ?? []), Role.SUPERVISOR, Role.CUSTOMER]));
      const nextDeactivated = (existing.deactivatedRoles ?? []).filter((r) => r !== Role.SUPERVISOR);
      const updated = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          employerFarmerId: farmer.id,
          role: Role.SUPERVISOR,
          roles: updatedRoles,
          deactivatedRoles: nextDeactivated,
          supervisorPermissions: dto.permissions ?? [
            SupervisorPermission.MANAGE_SPRAY_SCHEDULE,
            SupervisorPermission.MANAGE_LABOUR_EXPENSES,
            SupervisorPermission.CROP_DOCTOR_CHAT,
            SupervisorPermission.MANAGE_HARVEST_SALES,
          ],
          deletedAt: null,
        },
        select: SAFE_USER_SELECT,
      });

      return { supervisor: updated, tempPassword: '(Existing Account Linked)' };
    }

    if (process.env.NODE_ENV === 'production' && !dto.firebaseIdToken) {
      throw new BadRequestException('Firebase ID Token is required.');
    }

    if (dto.firebaseIdToken) {
      try {
        const decoded = await getAuth().verifyIdToken(dto.firebaseIdToken);
        const fbPhone = decoded.phone_number;
        if (!fbPhone) throw new UnauthorizedException('No phone attached to Firebase credential.');
        const cleanFbMobile = fbPhone.replace(/\D/g, '').slice(-10);
        const cleanDtoMobile = dto.mobile.replace(/\D/g, '').slice(-10);
        if (cleanFbMobile !== cleanDtoMobile) {
          throw new UnauthorizedException('Verified phone number does not match requested mobile.');
        }
      } catch (err: any) {
        throw new UnauthorizedException('Invalid Firebase ID Token: ' + err.message);
      }
    }

    const initialPassword = dto.password?.trim() || generateTempPassword();
    const passwordHash = await argon2.hash(initialPassword);
    const kingId = await generateUniqueKingId(this.prisma);

    const supervisor = await this.prisma.user.create({
      data: {
        kingId,
        mobile: dto.mobile,
        passwordHash,
        name: dto.name,
        role: Role.SUPERVISOR,
        roles: [Role.SUPERVISOR, Role.CUSTOMER],
        employerFarmerId: farmer.id,
        supervisorPermissions: dto.permissions ?? [
          SupervisorPermission.MANAGE_SPRAY_SCHEDULE,
          SupervisorPermission.MANAGE_LABOUR_EXPENSES,
          SupervisorPermission.CROP_DOCTOR_CHAT,
          SupervisorPermission.MANAGE_HARVEST_SALES,
        ],
      },
      select: SAFE_USER_SELECT,
    });

    return { supervisor, tempPassword: initialPassword };
  }

  /** Farmer appoints a supervisor by King ID with specific features & permissions (View & Entry) */
  async appointSupervisorRequest(farmer: AuthUser, dto: AppointSupervisorRequestDto) {
    const cleanKing = dto.supervisorKingId.trim();
    const cleanDigits = cleanKing.replace(/\D/g, '');
    const cleanMobile = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '';

    const target = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { kingId: cleanKing.toUpperCase() },
          { mobile: cleanKing },
          ...(cleanMobile ? [{ mobile: { endsWith: cleanMobile } }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        kingId: true,
        mobile: true,
        employerFarmerId: true,
        role: true,
        roles: true,
        deactivatedRoles: true,
      },
    });

    if (!target) {
      throw new NotFoundException('Candidate not found matching King ID / Mobile number.');
    }

    if (target.id === farmer.id) {
      throw new BadRequestException('You cannot appoint yourself as your own supervisor.');
    }

    const activeTargetRoles = getActiveRolesList(target);
    const incompatibleTargetRoles = activeTargetRoles.filter(
      (r) => r !== Role.SUPERVISOR && r !== Role.LABOUR && r !== Role.CUSTOMER,
    );
    if (incompatibleTargetRoles.length > 0) {
      throw new ConflictException(
        `This account already holds an active role (${incompatibleTargetRoles.join(', ')}). Supervisors cannot combine with Farmer, Gardener, Agent, Seller, Advisor, Trader, or Staff roles.`,
      );
    }

    // Domain Rule: 1 supervisor can only work for 1 farmer at a time
    if (target.employerFarmerId && target.employerFarmerId !== farmer.id) {
      const currentEmployer = await this.prisma.user.findUnique({
        where: { id: target.employerFarmerId },
        select: { name: true, kingId: true },
      });
      throw new ConflictException(
        `This supervisor is currently actively working under farmer "${currentEmployer?.name || 'Another Farmer'}" (${currentEmployer?.kingId || ''}). A supervisor cannot work for 2 farmers at the same time. They must resign from their current employer first.`,
      );
    }

    const cfgJson = JSON.stringify(dto.featuresConfig || {});

    // Check if an existing pending request exists
    const existingRows: any[] = await this.prisma.$queryRawUnsafe(
      `SELECT id FROM "supervisor_requests" WHERE "farmerId" = $1 AND "supervisorId" = $2 AND "status" = 'PENDING' LIMIT 1`,
      farmer.id,
      target.id,
    );

    let requestId: string;
    if (existingRows && existingRows.length > 0) {
      requestId = existingRows[0].id;
      await this.prisma.$executeRawUnsafe(
        `UPDATE "supervisor_requests" SET "featuresConfig" = $1::jsonb, "note" = $2, "updatedAt" = NOW() WHERE "id" = $3`,
        cfgJson,
        dto.note || null,
        requestId,
      );
    } else {
      requestId = `sr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO "supervisor_requests" ("id", "farmerId", "supervisorId", "status", "featuresConfig", "note", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, 'PENDING', $4::jsonb, $5, NOW(), NOW())`,
        requestId,
        farmer.id,
        target.id,
        cfgJson,
        dto.note || null,
      );
    }

    // In-app notification to the supervisor candidate
    try {
      await this.notificationsService.create(
        target.id,
        NotificationType.SYSTEM,
        '🚜 Farm Supervisor Appointment Request',
        `Farmer ${farmer.name} (${farmer.kingId || ''}) has sent you an appointment request to manage their farm operations. Tap to view allowed features and accept or reject.`,
        { requestId, farmerId: farmer.id },
      );
    } catch (err: any) {
      // Non-blocking notification
    }

    return {
      success: true,
      message: `Appointment request sent to ${target.name} (${target.kingId || ''}). They can accept it directly in their dashboard.`,
      requestId,
      supervisor: {
        id: target.id,
        name: target.name,
        kingId: target.kingId,
        mobile: target.mobile,
      },
    };
  }

  /** Gets incoming requests for candidate/supervisor, or outgoing requests for farmer */
  async getSupervisorRequests(user: AuthUser) {
    try {
      const incoming: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT sr.id, sr."farmerId", sr."supervisorId", sr.status, sr."featuresConfig", sr.note, sr."createdAt",
                f.name as "farmerName", f."kingId" as "farmerKingId", f.mobile as "farmerMobile", f.village as "farmerVillage", f."farmName"
         FROM "supervisor_requests" sr
         JOIN "users" f ON f.id = sr."farmerId"
         WHERE sr."supervisorId" = $1 AND sr.status = 'PENDING'
         ORDER BY sr."createdAt" DESC`,
        user.id,
      );

      const outgoing: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT sr.id, sr."farmerId", sr."supervisorId", sr.status, sr."featuresConfig", sr.note, sr."createdAt", sr."respondedAt",
                s.name as "supervisorName", s."kingId" as "supervisorKingId", s.mobile as "supervisorMobile"
         FROM "supervisor_requests" sr
         JOIN "users" s ON s.id = sr."supervisorId"
         WHERE sr."farmerId" = $1
         ORDER BY sr."createdAt" DESC`,
        user.id,
      );

      const parseRows = (rows: any[]) =>
        rows.map((r) => ({
          ...r,
          featuresConfig: typeof r.featuresConfig === 'string' ? JSON.parse(r.featuresConfig) : (r.featuresConfig || {}),
        }));

      return {
        incoming: parseRows(incoming),
        outgoing: parseRows(outgoing),
      };
    } catch {
      return { incoming: [], outgoing: [] };
    }
  }

  /** Candidate supervisor accepts or rejects appointment request — zero Admin intervention */
  async respondToSupervisorRequest(user: AuthUser, requestId: string, dto: RespondSupervisorRequestDto) {
    const rows: any[] = await this.prisma.$queryRawUnsafe(
      `SELECT * FROM "supervisor_requests" WHERE "id" = $1 AND "supervisorId" = $2 LIMIT 1`,
      requestId,
      user.id,
    );

    if (!rows || rows.length === 0) {
      throw new NotFoundException('Appointment request not found.');
    }

    const request = rows[0];
    if (request.status !== 'PENDING') {
      throw new BadRequestException(`This request has already been ${request.status.toLowerCase()}.`);
    }

    if (dto.action === 'REJECT') {
      await this.prisma.$executeRawUnsafe(
        `UPDATE "supervisor_requests" SET "status" = 'REJECTED', "respondedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
        requestId,
      );

      try {
        await this.notificationsService.create(
          request.farmerId,
          NotificationType.SYSTEM,
          'Supervisor Request Declined',
          `${user.name} declined your farm supervisor appointment request.`,
        );
      } catch {}

      return { success: true, status: 'REJECTED', message: 'You have declined this supervisor request.' };
    }

    // Action: ACCEPT
    const currentUser = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (currentUser) {
      const activeExisting = getActiveRolesList(currentUser);
      const incompatible = activeExisting.filter(
        (r) => r !== Role.SUPERVISOR && r !== Role.LABOUR && r !== Role.CUSTOMER,
      );
      if (incompatible.length > 0) {
        throw new ConflictException(
          `Your account already holds active role (${incompatible.join(', ')}). Farm Supervisors cannot combine with Farmer, Gardener, Agent, Seller, Advisor, Trader, or Staff roles.`,
        );
      }
    }
    if (currentUser?.employerFarmerId && currentUser.employerFarmerId !== request.farmerId) {
      const employer = await this.prisma.user.findUnique({ where: { id: currentUser.employerFarmerId }, select: { name: true, kingId: true } });
      throw new ConflictException(
        `You are currently actively assigned to farmer "${employer?.name || 'Another Farmer'}" (${employer?.kingId || ''}). Please resign from that farmer before accepting a new appointment.`,
      );
    }

    const cfg = typeof request.featuresConfig === 'string' ? JSON.parse(request.featuresConfig) : (request.featuresConfig || {});
    const permissions: SupervisorPermission[] = [];
    if (cfg.spray?.view || cfg.spray?.entry) permissions.push(SupervisorPermission.MANAGE_SPRAY_SCHEDULE);
    if (cfg.labour?.view || cfg.labour?.entry) permissions.push(SupervisorPermission.MANAGE_LABOUR_EXPENSES);
    if (cfg.advisory?.view || cfg.advisory?.entry) permissions.push(SupervisorPermission.CROP_DOCTOR_CHAT);
    if (cfg.sales?.view || cfg.sales?.entry) permissions.push(SupervisorPermission.MANAGE_HARVEST_SALES);

    await this.prisma.$executeRawUnsafe(
      `UPDATE "supervisor_requests" SET "status" = 'ACCEPTED', "respondedAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
      requestId,
    );

    // Cancel or decline any other pending requests for this supervisor since they can only work for 1 farmer
    await this.prisma.$executeRawUnsafe(
      `UPDATE "supervisor_requests" SET "status" = 'CANCELLED', "updatedAt" = NOW() WHERE "supervisorId" = $1 AND "status" = 'PENDING'`,
      user.id,
    );

    const updatedRoles = Array.from(new Set([...(currentUser?.roles ?? []), Role.SUPERVISOR]));

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        employerFarmerId: request.farmerId,
        role: Role.SUPERVISOR,
        roles: updatedRoles,
        supervisorPermissions: permissions,
        deletedAt: null,
      },
    });

    await this.prisma.$executeRawUnsafe(
      `UPDATE "users" SET "supervisorFeaturesConfig" = $1::jsonb WHERE "id" = $2`,
      JSON.stringify(cfg),
      user.id,
    );

    const farmer = await this.prisma.user.findUnique({
      where: { id: request.farmerId },
      select: { id: true, name: true, kingId: true, mobile: true, farmName: true, village: true },
    });

    try {
      await this.notificationsService.create(
        request.farmerId,
        NotificationType.SYSTEM,
        '🎉 Supervisor Appointed!',
        `${user.name} accepted your request and is now your active Farm Supervisor.`,
        { supervisorId: user.id },
      );
    } catch {}

    return {
      success: true,
      status: 'ACCEPTED',
      message: `You are now the Farm Supervisor for ${farmer?.name || 'the farmer'}!`,
      employerFarmer: farmer,
      featuresConfig: cfg,
    };
  }

  /** Supervisor gets their active employer farmer and allowed features */
  async getActiveSupervisorAssignment(user: AuthUser) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        role: true,
        roles: true,
        employerFarmerId: true,
        supervisorPermissions: true,
        employerFarmer: {
          select: {
            id: true,
            name: true,
            kingId: true,
            mobile: true,
            village: true,
            district: true,
            state: true,
            farmName: true,
          },
        },
      },
    });

    if (!dbUser || !dbUser.employerFarmerId) {
      return { isAssigned: false, employerFarmer: null, featuresConfig: null };
    }

    let cfg = {};
    try {
      const rows: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT "supervisorFeaturesConfig" FROM "users" WHERE "id" = $1 LIMIT 1`,
        user.id,
      );
      if (rows && rows.length > 0 && rows[0].supervisorFeaturesConfig) {
        cfg = typeof rows[0].supervisorFeaturesConfig === 'string'
          ? JSON.parse(rows[0].supervisorFeaturesConfig)
          : rows[0].supervisorFeaturesConfig;
      }
    } catch {}

    return {
      isAssigned: true,
      employerFarmer: dbUser.employerFarmer,
      supervisorPermissions: dbUser.supervisorPermissions,
      featuresConfig: cfg,
    };
  }

  /** Farmer updates features (View & Entry) for an active supervisor */
  async updateSupervisorFeaturesConfig(farmer: AuthUser, supervisorId: string, featuresConfig: any) {
    const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor || supervisor.employerFarmerId !== farmer.id) {
      throw new NotFoundException('Supervisor not found under your account.');
    }

    const cfg = featuresConfig || {};
    const permissions: SupervisorPermission[] = [];
    if (cfg.spray?.view || cfg.spray?.entry) permissions.push(SupervisorPermission.MANAGE_SPRAY_SCHEDULE);
    if (cfg.labour?.view || cfg.labour?.entry) permissions.push(SupervisorPermission.MANAGE_LABOUR_EXPENSES);
    if (cfg.advisory?.view || cfg.advisory?.entry) permissions.push(SupervisorPermission.CROP_DOCTOR_CHAT);
    if (cfg.sales?.view || cfg.sales?.entry) permissions.push(SupervisorPermission.MANAGE_HARVEST_SALES);

    await this.prisma.user.update({
      where: { id: supervisorId },
      data: { supervisorPermissions: permissions },
    });

    await this.prisma.$executeRawUnsafe(
      `UPDATE "users" SET "supervisorFeaturesConfig" = $1::jsonb WHERE "id" = $2`,
      JSON.stringify(cfg),
      supervisorId,
    );

    return {
      success: true,
      message: 'Supervisor permissions and features updated successfully.',
      supervisorId,
      featuresConfig: cfg,
    };
  }

  async getMySupervisors(farmer: AuthUser) {
    const list = await this.prisma.user.findMany({
      where: { employerFarmerId: farmer.id, deletedAt: null },
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    if (list.length === 0) return [];

    try {
      const ids = list.map((u) => u.id);
      const configs: any[] = await this.prisma.$queryRawUnsafe(
        `SELECT id, "supervisorFeaturesConfig" FROM "users" WHERE id = ANY($1::text[])`,
        ids,
      );
      const configMap = new Map<string, any>();
      configs.forEach((c) => {
        const val = typeof c.supervisorFeaturesConfig === 'string'
          ? JSON.parse(c.supervisorFeaturesConfig)
          : (c.supervisorFeaturesConfig || {});
        configMap.set(c.id, val);
      });
      return list.map((u) => ({
        ...u,
        supervisorFeaturesConfig: configMap.get(u.id) || {},
      }));
    } catch {
      return list;
    }
  }

  async updateSupervisorPermissions(farmer: AuthUser, supervisorId: string, permissions: SupervisorPermission[]) {
    const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor || supervisor.employerFarmerId !== farmer.id) {
      throw new NotFoundException('Supervisor not found under your account.');
    }

    return this.prisma.user.update({
      where: { id: supervisorId },
      data: { supervisorPermissions: permissions },
      select: SAFE_USER_SELECT,
    });
  }

  /**
   * Resigns/releases a supervisor from their current employer farmer so they can join another farmer.
   * Account and King ID are preserved.
   */
  async resignSupervisor(actor: AuthUser, supervisorId: string) {
    const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor) {
      throw new NotFoundException('Supervisor not found.');
    }
    const isOwnerFarmer = supervisor.employerFarmerId === actor.id;
    const isSelf = supervisor.id === actor.id;
    const isAdmin = actor.role === Role.SUPER_ADMIN || actor.role === Role.ADMIN;

    if (!isOwnerFarmer && !isSelf && !isAdmin) {
      throw new ForbiddenException('Only the employer farmer, the supervisor themselves, or Admin can resign this supervisor.');
    }

    const updated = await this.prisma.user.update({
      where: { id: supervisorId },
      data: {
        employerFarmerId: null,
      },
      select: SAFE_USER_SELECT,
    });

    try {
      await this.prisma.$executeRawUnsafe(
        `UPDATE "users" SET "supervisorFeaturesConfig" = '{}'::jsonb WHERE "id" = $1`,
        supervisorId,
      );
      await this.prisma.$executeRawUnsafe(
        `UPDATE "supervisor_requests" SET "status" = 'RESIGNED', "updatedAt" = NOW() WHERE "supervisorId" = $1 AND "status" = 'ACCEPTED'`,
        supervisorId,
      );
    } catch {}

    return {
      success: true,
      message: `Supervisor ${supervisor.name} has resigned / been released. They can now join another farmer if appointed.`,
      supervisor: updated,
    };
  }

  /** Admin/Super Admin: Assigns or unassigns a supervisor to an employer farmer */
  async assignSupervisorEmployer(caller: AuthUser, supervisorId: string, employerFarmerId: string | null) {
    const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor) {
      throw new NotFoundException('Supervisor not found.');
    }
    if (caller.role !== Role.SUPER_ADMIN && caller.role !== Role.ADMIN) {
      throw new ForbiddenException('Only an Admin or Super Admin can assign a supervisor to an employer.');
    }

    if (employerFarmerId) {
      const employerFarmer = await this.prisma.user.findUnique({ where: { id: employerFarmerId } });
      if (!employerFarmer) {
        throw new NotFoundException('Target employer farmer not found.');
      }
    }

    const updatedRoles = Array.from(new Set([...(supervisor.roles ?? []), Role.SUPERVISOR]));

    const updated = await this.prisma.user.update({
      where: { id: supervisorId },
      data: {
        employerFarmerId,
        role: Role.SUPERVISOR,
        roles: updatedRoles,
      },
      select: SAFE_USER_SELECT,
    });

    return updated;
  }

  async deleteSupervisor(farmer: AuthUser, supervisorId: string) {
    const supervisor = await this.prisma.user.findUnique({ where: { id: supervisorId } });
    if (!supervisor || supervisor.employerFarmerId !== farmer.id) {
      throw new NotFoundException('Supervisor not found under your account.');
    }

    // Unlink employer so they are free, and soft delete only if farmer specifically removes
    await this.prisma.user.update({
      where: { id: supervisorId },
      data: { employerFarmerId: null },
    });

    return { success: true, message: 'Supervisor resigned / unlinked successfully.' };
  }

  private async findActiveOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return user;
  }

  /** Resolves a user's FarmsKing ID or Mobile Number to their account — used for appointing trainers, coupons, and wallet payouts. */
  async lookupByKingId(query: string) {
    const cleanQuery = query.trim();
    const cleanDigits = cleanQuery.replace(/\D/g, '');
    const cleanMobile = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '';

    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { kingId: cleanQuery.toUpperCase() },
          { mobile: cleanQuery },
          ...(cleanMobile ? [{ mobile: { endsWith: cleanMobile } }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        kingId: true,
        mobile: true,
        role: true,
        roles: true,
        employerFarmerId: true,
        village: true,
        district: true,
        state: true,
      },
    });
    if (!user) {
      throw new NotFoundException('No user found matching that King ID or Mobile number.');
    }

    let currentEmployerName: string | null = null;
    if (user.employerFarmerId) {
      const employer = await this.prisma.user.findUnique({
        where: { id: user.employerFarmerId },
        select: { name: true, kingId: true },
      });
      if (employer) {
        currentEmployerName = `${employer.name} (${employer.kingId || ''})`;
      }
    }

    return {
      ...user,
      currentEmployerName,
    };
  }

  /**
   * The Super Admin is the platform "owner" and can edit anyone. An Admin is a "manager" — they can
   * manage every operational role, but never another Admin or the Super Admin.
   */
  private assertCanManageTarget(caller: AuthUser, target: { role: Role; roles?: Role[]; deactivatedRoles?: Role[] }) {
    const targetIsTierRestricted =
      target.role === Role.ADMIN ||
      target.role === Role.SUPER_ADMIN ||
      (target.roles ?? []).includes(Role.ADMIN) ||
      (target.roles ?? []).includes(Role.SUPER_ADMIN);
    const callerIsSuperAdmin =
      caller.role === Role.SUPER_ADMIN ||
      ((caller.roles ?? []).includes(Role.SUPER_ADMIN) && !(caller.deactivatedRoles ?? []).includes(Role.SUPER_ADMIN));
    if (!callerIsSuperAdmin && targetIsTierRestricted) {
      throw new ForbiddenException('Only the Super Admin can manage Admin or Super Admin accounts.');
    }
  }

  async updateRole(caller: AuthUser, id: string, role: Role) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);
    if (user.deletedAt) {
      throw new ConflictException('Cannot change the role of a deactivated user.');
    }
    if (ADMIN_STAFF_ROLES.some((r) => user.role === r || (user.roles ?? []).includes(r))) {
      throw new ConflictException("An Admin Panel staff member's roles are single-role only and cannot be changed here.");
    }
    if (ADMIN_STAFF_ROLES.includes(role)) {
      throw new ConflictException('Admin Panel staff roles cannot be assigned via this endpoint.');
    }

    const activeAfterUpdate = Array.from(new Set([...getActiveRolesList(user), role, Role.CUSTOMER]));
    assertRoleCombinationAllowed(activeAfterUpdate);

    const isNewAdvisor = role === Role.ADVISOR && !user.roles.includes(Role.ADVISOR);
    const newDeactivatedRoles = (user.deactivatedRoles ?? []).filter((r) => r !== role);
    const targetRoles = Array.from(new Set([...user.roles, role, Role.CUSTOMER]));
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        role,
        roles: targetRoles,
        deactivatedRoles: newDeactivatedRoles,
        ...(isNewAdvisor ? { specialization: null, bio: null, yearsExperience: null, advisorType: null } : {}),
      },
      select: SAFE_USER_SELECT,
    });
    if (role === Role.AGENT && !user.roles.includes(Role.AGENT)) {
      await provisionPartnerReferralCoupon(this.prisma, id, caller.id);
    }

    // 📲 WhatsApp Group: add if assigned FARMER or ADVISOR role, remove if non-eligible
    const eligibleRoles: Role[] = [Role.FARMER, Role.ADVISOR];
    const hasRemainingEligible =
      eligibleRoles.includes(role) ||
      (user.roles ?? [])
        .filter((r) => !(user.deactivatedRoles ?? []).includes(r))
        .some((r) => eligibleRoles.includes(r));

    if (eligibleRoles.includes(role)) {
      this.whatsappGroupSyncService.autoAddNewUser(
        id,
        user.mobile ?? '',
        user.name ?? 'User',
      ).catch(() => {});
    } else if (!hasRemainingEligible) {
      this.whatsappGroupSyncService.autoRemoveUser(
        id,
        user.mobile ?? '',
        user.name ?? 'User',
      ).catch(() => {});
    }

    return updated;
  }

  /**
   * Checkbox-driven multi-role assignment for a user's account: `activeRoles` is the full desired
   * set of active roles. Anything newly checked is granted; anything unchecked that was previously
   * active gets deactivated — moved into `deactivatedRoles`, never removed from `roles` itself.
   * If the user's current primary `role` gets deactivated, the primary falls back to another still-
   * active role (or CUSTOMER). CUSTOMER itself can never be deactivated — it's the baseline role
   * every partner/client account keeps for life. Granting FARMER or GARDENER here also provisions
   * their FREE FarmerPlan/GardenerPlan record, same as the self-serve becomeFarmer/becomeGardener flow.
   */
  async updateActiveRoles(
    caller: AuthUser,
    id: string,
    activeRoles: Role[],
    advisorType?: AdvisorType | null,
    primaryRole?: Role,
  ) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);
    if (user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN) {
      throw new ConflictException("An admin's roles cannot be changed here.");
    }
    const isStaff = ADMIN_STAFF_ROLES.some(
      (r) => user.role === r || (user.roles ?? []).includes(r),
    );
    if (isStaff) {
      throw new ConflictException(
        'Admin Panel staff accounts (Super Admin, Admin, Manager, Operator, Technical Trainer) are single-role only and cannot be combined or edited here.',
      );
    }
    if (activeRoles.some((r) => ADMIN_STAFF_ROLES.includes(r))) {
      throw new ConflictException(
        'Admin Panel staff roles cannot be assigned here. Use Staff Management for dedicated single-role staff accounts.',
      );
    }
    if (!activeRoles.includes(Role.CUSTOMER)) {
      activeRoles = [...activeRoles, Role.CUSTOMER];
    }
    assertRoleCombinationAllowed(activeRoles);

    const currentRoles = user.roles ?? [];
    const currentDeactivated = user.deactivatedRoles ?? [];
    const currentActive = currentRoles.filter((r) => !currentDeactivated.includes(r));

    const toGrant = activeRoles.filter((r) => !currentRoles.includes(r));
    const toReactivate = activeRoles.filter((r) => currentDeactivated.includes(r));
    const toDeactivate = currentActive.filter((r) => !activeRoles.includes(r));

    const newRoles = [...currentRoles, ...toGrant];
    const newDeactivated = [
      ...currentDeactivated.filter((r) => !toReactivate.includes(r)),
      ...toDeactivate,
    ];

    // Clean primary role resolution
    let newPrimary: Role = user.role;
    if (primaryRole && activeRoles.includes(primaryRole)) {
      newPrimary = primaryRole;
    } else if (
      toDeactivate.includes(user.role) ||
      !activeRoles.includes(user.role) ||
      user.role === Role.CUSTOMER
    ) {
      newPrimary = pickBestPrimaryRole(activeRoles);
    }
    if (!newRoles.includes(newPrimary)) newRoles.push(newPrimary);

    const isAdvisorActive = activeRoles.includes(Role.ADVISOR);
    const finalAdvisorType = isAdvisorActive
      ? (advisorType || user.advisorType || AdvisorType.FARM)
      : null;

    const deactivatingSupervisor = toDeactivate.includes(Role.SUPERVISOR);
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        role: newPrimary,
        roles: newRoles,
        deactivatedRoles: newDeactivated,
        advisorType: finalAdvisorType,
        ...(deactivatingSupervisor ? { employerFarmerId: null, supervisorPermissions: [] } : {}),
      },
      select: SAFE_USER_SELECT,
    });
    if (toGrant.includes(Role.AGENT) || toReactivate.includes(Role.AGENT)) {
      await provisionPartnerReferralCoupon(this.prisma, id, caller.id);
    }
    if (toGrant.includes(Role.FARMER) || toReactivate.includes(Role.FARMER)) {
      await this.prisma.farmerPlan.upsert({
        where: { farmerId: id },
        create: {
          farmerId: id,
          plan: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? FarmerSubscriptionPlan.VIP : FarmerSubscriptionPlan.FREE,
          startDate: new Date(),
          endDate: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? new Date('2026-12-12T18:29:59.999Z') : null,
        },
        update: {},
      });
    }
    if (toGrant.includes(Role.GARDENER) || toReactivate.includes(Role.GARDENER)) {
      await this.prisma.gardenerPlan.upsert({ where: { gardenerId: id }, create: { gardenerId: id }, update: {} });
    }

    // 📲 WhatsApp Group: instant add when FARMER/ADVISOR is granted or reactivated
    const eligibleRoles: Role[] = [Role.FARMER, Role.ADVISOR];
    const gettingEligible = [...toGrant, ...toReactivate].some((r) => eligibleRoles.includes(r));
    const losingEligible = toDeactivate.some((r) => eligibleRoles.includes(r));

    if (gettingEligible) {
      this.whatsappGroupSyncService.autoAddNewUser(
        id,
        user.mobile ?? '',
        user.name ?? 'User',
      ).catch(() => {});
    } else if (losingEligible) {
      // Only remove from group if user has NO remaining eligible role
      const remainingEligible = newRoles
        .filter((r) => !newDeactivated.includes(r))
        .some((r) => eligibleRoles.includes(r));
      if (!remainingEligible) {
        this.whatsappGroupSyncService.autoRemoveUser(
          id,
          user.mobile ?? '',
          user.name ?? 'User',
        ).catch(() => {});
      }
    }

    return updated;
  }

  /** Super Admin/Admin: one aggregated view of everything about a user — farms, wallet, coupons redeemed, orders placed. */
  async getDetail(caller: AuthUser, id: string) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);

    const [farmCount, walletBalance, couponsUsed, orderCount, farmerPlan, gardenerPlan] = await Promise.all([
      this.prisma.farm.count({ where: { ownerId: id, deletedAt: null } }),
      this.walletService.getBalance(id),
      this.prisma.farmerPlanCoupon.findMany({
        where: { usedByFarmerId: id },
        select: { id: true, code: true, plan: true, daysGranted: true, usedAt: true },
        orderBy: { usedAt: 'desc' },
        take: 20,
      }),
      this.prisma.customerOrder.count({ where: { customerId: id } }),
      this.prisma.farmerPlan.findUnique({ where: { farmerId: id } }),
      this.prisma.gardenerPlan.findUnique({ where: { gardenerId: id } }),
    ]);

    const { passwordHash: _passwordHash, securityAnswerHash: _securityAnswerHash, ...safeUser } = user;

    const presence =
      !safeUser.deletedAt && !safeUser.isPermanentlyBlocked
        ? this.userSessionService?.getUserPresence(safeUser.id)
        : undefined;

    const liveLastSeenMs = presence?.lastSeenAt ?? 0;
    const dbLastSeenMs = (safeUser as any).lastSeenAt ? new Date((safeUser as any).lastSeenAt).getTime() : 0;
    const effectiveLastSeenMs = Math.max(liveLastSeenMs, Number.isNaN(dbLastSeenMs) ? 0 : dbLastSeenMs);

    return {
      user: {
        ...safeUser,
        isPermanentlyDeleted: _passwordHash === 'ACCOUNT_DELETED_PERMANENTLY',
        isOnline: Boolean(presence?.isOnline),
        lastSeenAt: effectiveLastSeenMs > 0 ? new Date(effectiveLastSeenMs).toISOString() : null,
        totalOnlineSeconds: ((safeUser as any).totalOnlineSeconds ?? 0) + (presence?.pendingOnlineSeconds ?? 0),
      },
      farmCount,
      walletBalance,
      couponsUsed,
      orderCount,
      farmerPlan,
      gardenerPlan,
    };
  }

  /** Super Admin/Admin: edit any field on a user's profile — shared fields plus whichever role-specific ones apply. */
  async adminUpdateUser(caller: AuthUser, id: string, dto: AdminUpdateUserDto) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);

    if (dto.mobile && dto.mobile !== user.mobile) {
      const existing = await this.prisma.user.findUnique({ where: { mobile: dto.mobile } });
      if (existing) {
        throw new ConflictException('Another account already uses this mobile number.');
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.mobile !== undefined ? { mobile: dto.mobile } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
        ...(dto.postOffice !== undefined ? { postOffice: dto.postOffice } : {}),
        ...(dto.village !== undefined ? { village: dto.village } : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.notificationsEnabled !== undefined ? { notificationsEnabled: dto.notificationsEnabled } : {}),
        ...(dto.whatsappGroupEnabled !== undefined ? { whatsappGroupEnabled: dto.whatsappGroupEnabled } : {}),
        ...(dto.whatsappGroupJid !== undefined ? { whatsappGroupJid: dto.whatsappGroupJid } : {}),
        ...(dto.specialization !== undefined ? { specialization: dto.specialization } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.yearsExperience !== undefined ? { yearsExperience: dto.yearsExperience } : {}),
        ...(dto.advisorType !== undefined ? { advisorType: dto.advisorType } : {}),
        ...(dto.qualification !== undefined ? { qualification: dto.qualification } : {}),
        ...(dto.profileTitle !== undefined ? { profileTitle: dto.profileTitle } : {}),
        ...(dto.sprayTankSizeL !== undefined ? { sprayTankSizeL: dto.sprayTankSizeL } : {}),
        ...(dto.soilType !== undefined ? { soilType: dto.soilType } : {}),
        ...(dto.waterType !== undefined ? { waterType: dto.waterType } : {}),
        ...(dto.alternativeMobile !== undefined ? { alternativeMobile: dto.alternativeMobile } : {}),
        ...(dto.panNumber !== undefined ? { panNumber: dto.panNumber } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
        ...(dto.billPrintingAddress !== undefined ? { billPrintingAddress: dto.billPrintingAddress } : {}),
        ...(dto.farmName !== undefined ? { farmName: dto.farmName } : {}),
        ...(dto.farmAddress !== undefined ? { farmAddress: dto.farmAddress } : {}),
        ...(dto.farmMobile !== undefined ? { farmMobile: dto.farmMobile } : {}),
        ...(dto.bankAccountNumber !== undefined ? { bankAccountNumber: dto.bankAccountNumber } : {}),
        ...(dto.bankIfsc !== undefined ? { bankIfsc: dto.bankIfsc } : {}),
        ...(dto.bankAccountHolderName !== undefined ? { bankAccountHolderName: dto.bankAccountHolderName } : {}),
        ...(dto.isSeniorDoctor !== undefined ? { isSeniorDoctor: dto.isSeniorDoctor } : {}),
        ...(dto.seniorDoctorId !== undefined ? { seniorDoctorId: dto.seniorDoctorId } : {}),
        ...(dto.doctorConsultationFee !== undefined ? { doctorConsultationFee: dto.doctorConsultationFee } : {}),
        ...(dto.employerFarmerId !== undefined ? { employerFarmerId: dto.employerFarmerId } : {}),
        ...(dto.maxActiveCrops !== undefined ? { maxActiveCrops: dto.maxActiveCrops } : {}),
        ...(dto.termsAccepted ? { termsAcceptedAt: new Date() } : {}),
      },
      select: {
        ...SAFE_USER_SELECT,
        specialization: true,
        bio: true,
        yearsExperience: true,
        qualification: true,
        profileTitle: true,
        sprayTankSizeL: true,
        soilType: true,
        waterType: true,
        alternativeMobile: true,
        panNumber: true,
        upiId: true,
        bankAccountNumber: true,
        bankIfsc: true,
        bankAccountHolderName: true,
      },
    });

    // 🔔 Instant WhatsApp Group add/remove based on switch toggle
    if (dto.whatsappGroupEnabled === true) {
      // User turned group switch ON → add them to group immediately
      this.whatsappGroupSyncService.autoAddNewUser(
        id,
        updatedUser.mobile ?? '',
        (updatedUser as any).name ?? 'User',
      ).catch(() => {});
    } else if (dto.whatsappGroupEnabled === false) {
      // User turned group switch OFF → remove them from group immediately
      this.whatsappGroupSyncService.autoRemoveUser(
        id,
        updatedUser.mobile ?? '',
        (updatedUser as any).name ?? 'User',
      ).catch(() => {});
    }

    return updatedUser;
  }

  /** Admin/Super Admin: set a new password for a user. The old password is a one-way hash and can never be shown —
   * this replaces it outright. Leaves `newPassword` unset to auto-generate a temp password (returned once). */
  async resetPassword(caller: AuthUser, id: string, newPassword?: string) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);

    const tempPassword = newPassword ?? generateTempPassword();
    const passwordHash = await argon2.hash(tempPassword);
    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockoutUntil: null,
        isPermanentlyBlocked: false,
      },
    });

    return { tempPassword };
  }

  /**
   * Counts all historical business, financial, agronomy, and platform entries
   * linked to a user to determine whether they can be hard-deleted or must be anonymized/blocked.
   */
  async countUserRelatedRecords(userId: string): Promise<number> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          _count: {
            select: {
              farms: true,
              gardens: true,
              customers: true,
              expensesRecorded: true,
              salesRecorded: true,
              paymentsRecorded: true,
              customerOrders: true,
              labourEntriesRecorded: true,
              labourWorkersCreated: true,
              fertilizersAdded: true,
              fertilizerUsagesRecorded: true,
              spraysRecorded: true,
              harvestsRecorded: true,
              advisorAssignmentsAsAdvisor: true,
              advisorAssignmentsAsFarmer: true,
              advisorSubscriptionsAsFarmer: true,
              cropProblemsReported: true,
              cropProblemsAssigned: true,
              callRequestsAsFarmer: true,
              callRequestsAsAdvisor: true,
              farmerPriceLockContracts: true,
              buyerPriceLockContracts: true,
              partnerAssignmentsAsPartner: true,
              couponsAsBusinessPartner: true,
            },
          },
        },
      });
      const counts = user?._count;
      if (!counts) return 0;
      return Object.values(counts).reduce((sum, n) => sum + (typeof n === 'number' ? n : 0), 0);
    } catch {
      return 0;
    }
  }

  async deactivate(caller: AuthUser, id: string) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);
    if (user.mobile === '9872066901') {
      throw new ConflictException('Primary Super Admin account 9872066901 cannot be blocked.');
    }
    if (caller.role !== Role.SUPER_ADMIN && (user.role === Role.ADMIN || user.role === Role.SUPER_ADMIN)) {
      throw new ConflictException('An admin account cannot be blocked.');
    }
    if (user.deletedAt || user.isPermanentlyBlocked) {
      throw new ConflictException('User is already blocked or deleted.');
    }

    // Check if the user has any entries across platform modules
    const relatedCount = await this.countUserRelatedRecords(id);

    // Case 1: Zero entries anywhere — permanently hard delete the empty account from the database
    if (relatedCount === 0) {
      await this.prisma.user.delete({ where: { id } });
      this.whatsappGroupSyncService.autoRemoveUser(id, user.mobile ?? '', user.name ?? 'User').catch(() => {});
      return {
        ...user,
        deletedAt: new Date(),
        isPermanentlyBlocked: true,
        wasHardDeleted: true,
        message: 'User had no associated entries or records and has been permanently deleted from the database.',
      };
    }

    // Case 2: User has existing entries — rename mobile to free it up, set isPermanentlyBlocked and preserve records for audit
    const delMobile = (await this.generateUniqueDeletedIdentifier(user.mobile, 'mobile', id, id))!;
    const delEmail = await this.generateUniqueDeletedIdentifier(user.email, 'email', id, id);

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        isPermanentlyBlocked: true,
        mobile: delMobile,
        email: delEmail,
      },
      select: SAFE_USER_SELECT,
    });

    // 📲 WhatsApp Group: remove blocked user from group
    this.whatsappGroupSyncService.autoRemoveUser(id, user.mobile ?? '', user.name ?? 'User').catch(() => {});

    return {
      ...updated,
      wasHardDeleted: false,
      message: `User has ${relatedCount} linked platform records. Mobile number has been unlinked and freed, and the account is preserved in audit archive.`,
    };
  }

  async reactivate(caller: AuthUser, id: string, dto?: { newMobile?: string; newName?: string }) {
    const user = await this.findActiveOrThrow(id);
    this.assertCanManageTarget(caller, user);

    if (!user.deletedAt && !user.isPermanentlyBlocked) {
      throw new ConflictException('User is already active.');
    }

    const isSelfDeleted = !user.isPermanentlyBlocked && Boolean(user.deletedAt);

    // 1. 14-Day Restoration Grace Window for self-deleted accounts
    if (isSelfDeleted && user.deletedAt) {
      const daysSinceDeleted = Math.floor((Date.now() - new Date(user.deletedAt).getTime()) / (1000 * 60 * 60 * 24));
      if (daysSinceDeleted > 14) {
        throw new ConflictException(
          `The 14-day restoration grace window has expired (${daysSinceDeleted} days elapsed). This account is permanently deleted and cannot be restored.`,
        );
      }
    }

    // 2. Mobile number resolution (use updated mobile if provided by admin, otherwise strip delete markers)
    let restoredMobile: string;
    if (dto?.newMobile?.trim()) {
      const cleanDigits = dto.newMobile.replace(/\D/g, '').slice(-10);
      if (cleanDigits.length !== 10) {
        throw new BadRequestException('Please provide a valid 10-digit mobile number to restore this account.');
      }
      restoredMobile = cleanDigits;
    } else {
      restoredMobile = this.stripDeletedMarkers(user.mobile);
    }

    const restoredEmail = user.email ? this.stripDeletedMarkers(user.email) : null;
    const restoredKingId = user.kingId ? user.kingId.replace(/_del_[a-z0-9_]+$/i, '') : undefined;

    const cleanDigits = restoredMobile.replace(/\D/g, '');
    const clean10 = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '';

    const existing = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        id: { not: id },
        OR: [
          { mobile: restoredMobile },
          ...(clean10 ? [{ mobile: clean10 }, { mobile: `+91${clean10}` }] : []),
        ],
      },
      select: { id: true, kingId: true, name: true },
    });
    if (existing) {
      throw new ConflictException(
        `Cannot restore: Mobile number ${restoredMobile} is already in use by active user (${existing.kingId || existing.name}). Please provide a new mobile number to restore this account.`,
      );
    }

    let targetName = user.name;
    if (dto?.newName?.trim() && dto.newName.trim() !== 'Deleted Account') {
      targetName = dto.newName.trim();
    } else if (user.name === 'Deleted Account') {
      targetName = `Restored User (${restoredKingId || restoredMobile.slice(-4)})`;
    }

    let newPasswordHash = user.passwordHash;
    if (user.passwordHash === 'ACCOUNT_DELETED_PERMANENTLY') {
      newPasswordHash = await argon2.hash(randomBytes(24).toString('hex'));
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        deletedAt: null,
        isPermanentlyBlocked: false,
        failedLoginAttempts: 0,
        lockoutUntil: null,
        mobile: restoredMobile,
        name: targetName,
        passwordHash: newPasswordHash,
        email: restoredEmail,
        ...(restoredKingId ? { kingId: restoredKingId } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    // 📲 WhatsApp Group: re-add if user holds FARMER or ADVISOR role
    const eligibleRoles: Role[] = [Role.FARMER, Role.ADVISOR];
    const isEligible =
      eligibleRoles.includes(user.role) ||
      (user.roles ?? [])
        .filter((r) => !(user.deactivatedRoles ?? []).includes(r))
        .some((r) => eligibleRoles.includes(r));

    if (isEligible) {
      this.whatsappGroupSyncService.autoAddNewUser(id, updated.mobile ?? '', updated.name ?? 'User').catch(() => {});
    }

    return updated;
  }

  /** Grants an Operator account read-only access to specific fixed areas — orders, coupons, users, wallets, farmer plans. */
  async updateOperatorPermissions(id: string, permissions: OperatorPermission[]) {
    const user = await this.findActiveOrThrow(id);
    if (user.role !== Role.OPERATOR) {
      throw new ConflictException('Only Operator accounts have grantable permissions.');
    }

    return this.prisma.user.update({
      where: { id },
      data: { operatorPermissions: permissions },
      select: SAFE_USER_SELECT,
    });
  }

  /**
   * Every role's self-service update for the shared profile fields (name, email, photo, address/PIN).
   * There is exactly one profile per mobile number regardless of how many roles it holds, so this is
   * the single write path for those fields — role-specific endpoints (farmer tank/soil/water, advisor
   * specialization/bio) only ever touch fields on top of this.
   */
  async updateMyAddress(user: AuthUser, dto: UpdateMyAddressDto) {
    let newPasswordHash: string | undefined = undefined;
    if (dto.password && dto.password.trim().length >= 4) {
      newPasswordHash = await argon2.hash(dto.password.trim());
    }

    let cleanMobile: string | undefined = undefined;
    if (dto.mobile && dto.mobile.trim()) {
      const rawDigits = dto.mobile.replace(/\D/g, '');
      const num = rawDigits.slice(-10);
      if (num.length === 10) {
        cleanMobile = num;
        const existing = await this.prisma.user.findFirst({
          where: {
            mobile: cleanMobile,
            deletedAt: null,
            id: { not: user.id },
          },
        });
        if (existing) {
          throw new ConflictException('An account with this mobile number already exists.');
        }
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(cleanMobile ? { mobile: cleanMobile } : {}),
        ...(newPasswordHash ? { passwordHash: newPasswordHash } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
        ...(dto.postOffice !== undefined ? { postOffice: dto.postOffice } : {}),
        ...(dto.village !== undefined ? { village: dto.village } : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.notificationsEnabled !== undefined ? { notificationsEnabled: dto.notificationsEnabled } : {}),
        ...(dto.whatsappGroupEnabled !== undefined ? { whatsappGroupEnabled: dto.whatsappGroupEnabled } : {}),
        ...(dto.weatherAlertMinTempC !== undefined ? { weatherAlertMinTempC: dto.weatherAlertMinTempC } : {}),
        ...(dto.weatherAlertMaxTempC !== undefined ? { weatherAlertMaxTempC: dto.weatherAlertMaxTempC } : {}),
        ...(dto.weatherAlertRainEnabled !== undefined ? { weatherAlertRainEnabled: dto.weatherAlertRainEnabled } : {}),
        ...(dto.morningWeatherAlertEnabled !== undefined ? { morningWeatherAlertEnabled: dto.morningWeatherAlertEnabled } : {}),
        ...(dto.dailyLabourAlertEnabled !== undefined ? { dailyLabourAlertEnabled: dto.dailyLabourAlertEnabled } : {}),
        ...(dto.cropWeatherAlertEnabled !== undefined ? { cropWeatherAlertEnabled: dto.cropWeatherAlertEnabled } : {}),
        ...(dto.locationPreference !== undefined ? { locationPreference: dto.locationPreference } : {}),
        ...(dto.gpsLat !== undefined ? { gpsLat: dto.gpsLat } : {}),
        ...(dto.gpsLng !== undefined ? { gpsLng: dto.gpsLng } : {}),
        ...(dto.gpsLocationName !== undefined ? { gpsLocationName: dto.gpsLocationName } : {}),
        ...(dto.billPrintingAddress !== undefined ? { billPrintingAddress: dto.billPrintingAddress } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
        ...(dto.farmName !== undefined ? { farmName: dto.farmName } : {}),
        ...(dto.farmAddress !== undefined ? { farmAddress: dto.farmAddress } : {}),
        ...(dto.farmMobile !== undefined ? { farmMobile: dto.farmMobile } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    // Keep linked LabourWorker photoUrl in sync only when a single worker uses this account (avoid overwriting co-workers on same mobile)
    if (dto.photoUrl !== undefined) {
      const workerCount = await this.prisma.labourWorker.count({
        where: { userId: user.id, deletedAt: null },
      });
      if (workerCount === 1) {
        await this.prisma.labourWorker.updateMany({
          where: { userId: user.id, deletedAt: null },
          data: { photoUrl: dto.photoUrl?.trim() || null },
        });
      }
    }

    if (dto.whatsappGroupEnabled === true) {
      this.whatsappGroupSyncService.autoAddNewUser(user.id, updated.mobile ?? '', updated.name ?? 'User').catch(() => {});
    } else if (dto.whatsappGroupEnabled === false) {
      this.whatsappGroupSyncService.autoRemoveUser(user.id, updated.mobile ?? '', updated.name ?? 'User').catch(() => {});
    }

    return updated;
  }

  /** Farmer self-service: fills in the onboarding fields an advisor needs (photo, tank size, soil/water type). */
  async updateFarmerProfile(user: AuthUser, dto: UpdateFarmerProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl } : {}),
        ...(dto.sprayTankSizeL !== undefined ? { sprayTankSizeL: dto.sprayTankSizeL } : {}),
        ...(dto.soilType !== undefined ? { soilType: dto.soilType } : {}),
        ...(dto.waterType !== undefined ? { waterType: dto.waterType } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
        ...(dto.postOffice !== undefined ? { postOffice: dto.postOffice } : {}),
        ...(dto.village !== undefined ? { village: dto.village } : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
        ...(dto.billPrintingAddress !== undefined ? { billPrintingAddress: dto.billPrintingAddress } : {}),
        ...(dto.farmName !== undefined ? { farmName: dto.farmName } : {}),
        ...(dto.farmAddress !== undefined ? { farmAddress: dto.farmAddress } : {}),
        ...(dto.farmMobile !== undefined ? { farmMobile: dto.farmMobile } : {}),
        ...(dto.whatsappGroupEnabled !== undefined ? { whatsappGroupEnabled: dto.whatsappGroupEnabled } : {}),
        ...(dto.termsAccepted ? { termsAcceptedAt: new Date() } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    // Keep linked LabourWorker photoUrl in sync only when a single worker uses this account (avoid overwriting co-workers on same mobile)
    if (dto.photoUrl !== undefined) {
      const workerCount = await this.prisma.labourWorker.count({
        where: { userId: user.id, deletedAt: null },
      });
      if (workerCount === 1) {
        await this.prisma.labourWorker.updateMany({
          where: { userId: user.id, deletedAt: null },
          data: { photoUrl: dto.photoUrl?.trim() || null },
        });
      }
    }

    if (dto.whatsappGroupEnabled === true) {
      this.whatsappGroupSyncService.autoAddNewUser(user.id, updated.mobile ?? '', updated.name ?? 'User').catch(() => {});
    } else if (dto.whatsappGroupEnabled === false) {
      this.whatsappGroupSyncService.autoRemoveUser(user.id, updated.mobile ?? '', updated.name ?? 'User').catch(() => {});
    }

    return updated;
  }

  /** Whether the farmer has filled all four advisor-onboarding fields yet. */
  async getFarmerProfileStatus(user: AuthUser) {
    const farmer = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { photoUrl: true, sprayTankSizeL: true, soilType: true, waterType: true },
    });
    if (!farmer) {
      throw new NotFoundException('User not found.');
    }

    const missingFields = (
      [
        ['photoUrl', farmer.photoUrl],
        ['sprayTankSizeL', farmer.sprayTankSizeL],
        ['soilType', farmer.soilType],
        ['waterType', farmer.waterType],
      ] as const
    )
      .filter(([, value]) => value === null || value === undefined)
      .map(([field]) => field);

    return { profileComplete: missingFields.length === 0, missingFields, profile: farmer };
  }

  /** Advisor self-service: photo, specialization/bio/experience, qualification/title, payout details, and contact details. */
  async updateAdvisorProfile(user: AuthUser, dto: UpdateAdvisorProfileDto) {
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.photoUrl !== undefined ? { photoUrl: dto.photoUrl } : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
        ...(dto.postOffice !== undefined ? { postOffice: dto.postOffice } : {}),
        ...(dto.specialization !== undefined ? { specialization: dto.specialization } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.yearsExperience !== undefined ? { yearsExperience: dto.yearsExperience } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.village !== undefined ? { village: dto.village } : {}),
        ...(dto.district !== undefined ? { district: dto.district } : {}),
        ...(dto.state !== undefined ? { state: dto.state } : {}),
        ...(dto.advisorType !== undefined ? { advisorType: dto.advisorType } : {}),
        ...(dto.notificationsEnabled !== undefined ? { notificationsEnabled: dto.notificationsEnabled } : {}),
        ...(dto.qualification !== undefined ? { qualification: dto.qualification } : {}),
        ...(dto.profileTitle !== undefined ? { profileTitle: dto.profileTitle } : {}),
        ...(dto.alternativeMobile !== undefined ? { alternativeMobile: dto.alternativeMobile } : {}),
        ...(dto.panNumber !== undefined ? { panNumber: dto.panNumber } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
        ...(dto.bankAccountNumber !== undefined ? { bankAccountNumber: dto.bankAccountNumber } : {}),
        ...(dto.bankIfsc !== undefined ? { bankIfsc: dto.bankIfsc } : {}),
        ...(dto.bankAccountHolderName !== undefined ? { bankAccountHolderName: dto.bankAccountHolderName } : {}),
        ...(dto.aadhaarLast4 !== undefined ? { aadhaarLast4: dto.aadhaarLast4 } : {}),
        ...(dto.aadhaarDocUrl !== undefined ? { aadhaarDocUrl: dto.aadhaarDocUrl } : {}),
        ...(dto.panDocUrl !== undefined ? { panDocUrl: dto.panDocUrl } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin } : {}),
        ...(dto.termsAccepted ? { termsAcceptedAt: new Date(), privacyPolicyVersion: '2026.11' } : {}),
        ...(dto.feePerConsultation !== undefined ? { feePerConsultation: dto.feePerConsultation } : {}),
        ...(dto.feePerCropSeason !== undefined ? { feePerCropSeason: dto.feePerCropSeason } : {}),
        ...(dto.feeVipMonthly !== undefined ? { feeVipMonthly: dto.feeVipMonthly } : {}),
        ...(dto.monthlyIncludedCrops !== undefined ? { monthlyIncludedCrops: dto.monthlyIncludedCrops } : {}),
        ...(dto.feeAdditionalCropMonthly !== undefined ? { feeAdditionalCropMonthly: dto.feeAdditionalCropMonthly } : {}),
        ...(dto.specializedCategories !== undefined ? { specializedCategories: dto.specializedCategories } : {}),
        ...(dto.specializedCrops !== undefined ? { specializedCrops: dto.specializedCrops } : {}),
      },
      select: {
        ...SAFE_USER_SELECT,
        photoUrl: true,
        pincode: true,
        postOffice: true,
        specialization: true,
        bio: true,
        yearsExperience: true,
        qualification: true,
        profileTitle: true,
        alternativeMobile: true,
        panNumber: true,
        upiId: true,
        bankAccountNumber: true,
        bankIfsc: true,
        bankAccountHolderName: true,
        feePerConsultation: true,
        feePerCropSeason: true,
        feeVipMonthly: true,
        monthlyIncludedCrops: true,
        feeAdditionalCropMonthly: true,
        specializedCategories: true,
        specializedCrops: true,
      },
    });
  }

  /** Whether the advisor has filled in their display profile + payout details required for their wallet to be withdrawable. */
  async getAdvisorProfileStatus(user: AuthUser) {
    const advisor = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: Object.fromEntries(ADVISOR_PROFILE_FIELDS.map((f) => [f, true])) as Record<
        (typeof ADVISOR_PROFILE_FIELDS)[number],
        true
      >,
    });
    if (!advisor) {
      throw new NotFoundException('User not found.');
    }
    return { ...getAdvisorPayoutProfileStatus(advisor), profile: advisor };
  }

  /** Agent self-service: payout details (UPI, bank account, PAN, alternative mobile, email). */
  async updatePartnerProfile(user: AuthUser, dto: UpdatePartnerProfileDto) {
    return this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.alternativeMobile !== undefined ? { alternativeMobile: dto.alternativeMobile } : {}),
        ...(dto.panNumber !== undefined ? { panNumber: dto.panNumber } : {}),
        ...(dto.upiId !== undefined ? { upiId: dto.upiId } : {}),
        ...(dto.bankAccountNumber !== undefined ? { bankAccountNumber: dto.bankAccountNumber } : {}),
        ...(dto.bankIfsc !== undefined ? { bankIfsc: dto.bankIfsc } : {}),
        ...(dto.bankAccountHolderName !== undefined ? { bankAccountHolderName: dto.bankAccountHolderName } : {}),
        ...(dto.aadhaarLast4 !== undefined ? { aadhaarLast4: dto.aadhaarLast4 } : {}),
        ...(dto.aadhaarDocUrl !== undefined ? { aadhaarDocUrl: dto.aadhaarDocUrl } : {}),
        ...(dto.panDocUrl !== undefined ? { panDocUrl: dto.panDocUrl } : {}),
        ...(dto.gstin !== undefined ? { gstin: dto.gstin } : {}),
        ...(dto.termsAccepted ? { termsAcceptedAt: new Date(), privacyPolicyVersion: '2026.11' } : {}),
      },
      select: {
        ...SAFE_USER_SELECT,
        alternativeMobile: true,
        panNumber: true,
        upiId: true,
        bankAccountNumber: true,
        bankIfsc: true,
        bankAccountHolderName: true,
      },
    });
  }

  /** Whether the Agent has filled in every payout field required for their wallet to be withdrawable. */
  async getPartnerProfileStatus(user: AuthUser) {
    const partner = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: Object.fromEntries(BUSINESS_PARTNER_PROFILE_FIELDS.map((f) => [f, true])) as Record<
        (typeof BUSINESS_PARTNER_PROFILE_FIELDS)[number],
        true
      >,
    });
    if (!partner) {
      throw new NotFoundException('User not found.');
    }
    return { ...computePartnerProfileStatus(partner), profile: partner };
  }

  /** Super Admin: anonymizes & soft-deletes a user account. KingID and all linked historical records
   *  (orders, bills, workers, wallet transactions) are retained for audit. Only PII is scrubbed.
   *  Mobile/Email get a DEL_ prefix so login is permanently blocked. Hard removal from DB is NOT done. */
  async deleteUserByAdmin(caller: AuthUser, id: string, adminConfirmationOtp?: string) {
    if (caller.role !== Role.SUPER_ADMIN && !caller.roles?.includes(Role.SUPER_ADMIN)) {
      throw new ForbiddenException('Only Super Admin can delete user records.');
    }
    if (caller.id === id) {
      throw new ConflictException('Super Admin cannot delete their own account.');
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('User record not found.');
    }
    if (user.mobile === '9872066901') {
      throw new ConflictException('Primary Super Admin account 9872066901 cannot be deleted.');
    }
    if (user.passwordHash === 'ACCOUNT_DELETED_PERMANENTLY') {
      throw new ConflictException('This user account is already permanently deleted.');
    }
    if (this.appSettingsService) {
      await this.appSettingsService.verifyAdminActionOtp(caller.id, adminConfirmationOtp);
    }

    // Check if the user has any entries across platform modules
    const relatedCount = await this.countUserRelatedRecords(id);
    if (relatedCount === 0) {
      await this.prisma.user.delete({ where: { id } });
      this.whatsappGroupSyncService.autoRemoveUser(id, user.mobile ?? '', user.name ?? 'User').catch(() => {});
      return {
        success: true,
        message: `Account for ${user.name} had no platform records and was permanently deleted from the database.`,
        wasHardDeleted: true,
      };
    }

    // User has existing entries: Soft-delete and rename mobile so records remain intact for statutory audit
    const delMobile = (await this.generateUniqueDeletedIdentifier(user.mobile, 'mobile', id, id))!;
    const delEmail = await this.generateUniqueDeletedIdentifier(user.email, 'email', id, id);

    await this.prisma.user.update({
      where: { id },
      data: {
        name: 'Deleted Account',
        mobile: delMobile,
        email: delEmail,
        googleId: null,
        // kingId → intentionally unchanged so linked records across accounts remain traceable
        photoUrl: null,
        village: null,
        district: null,
        state: null,
        pincode: null,
        postOffice: null,
        upiId: null,
        panNumber: null,
        panDocUrl: null,
        aadhaarLast4: null,
        aadhaarDocUrl: null,
        gstin: null,
        mandiLicenseNo: null,
        bankAccountNumber: null,
        bankIfsc: null,
        bankAccountHolderName: null,
        billPrintingAddress: null,
        farmName: null,
        farmAddress: null,
        farmMobile: null,
        specialization: null,
        bio: null,
        yearsExperience: null,
        gpsLat: null,
        gpsLng: null,
        gpsLocationName: null,
        securityQuestion: null,
        securityAnswerHash: null,
        passwordHash: 'ACCOUNT_DELETED_PERMANENTLY',
        isPermanentlyBlocked: true,
        deletedAt: new Date(),
      },
    });

    // 📲 WhatsApp Group: remove deleted user from WhatsApp group if present
    this.whatsappGroupSyncService.autoRemoveUser(id, user.mobile ?? '', user.name ?? 'User').catch(() => {});

    return {
      success: true,
      message: `Account for ${user.name} (${user.kingId ?? user.mobile}) has been anonymized. King ID and all linked historical records are retained for audit. Personal information permanently removed.`,
    };
  }

  /** Admin: Assign Staff Role & Staff ID to user, requiring profile completion & approval */
  async assignStaffRole(caller: AuthUser, dto: { userId: string; role: Role; staffId?: string; advisorType?: 'FARM' | 'GARDEN' }) {
    const user = await this.findActiveOrThrow(dto.userId);
    this.assertCanManageTarget(caller, user);

    const callerIsSuperAdmin =
      caller.role === Role.SUPER_ADMIN ||
      ((caller.roles ?? []).includes(Role.SUPER_ADMIN) && !(caller.deactivatedRoles ?? []).includes(Role.SUPER_ADMIN));
    if (!callerIsSuperAdmin && (dto.role === Role.SUPER_ADMIN || dto.role === Role.ADMIN)) {
      throw new ForbiddenException('Only the Super Admin can assign Admin or Super Admin roles.');
    }

    const activeExisting = getActiveRolesList(user);
    let nextRoles: Role[];
    const nextDeactivated = (user.deactivatedRoles ?? []).filter((r) => r !== dto.role);

    if (ADMIN_STAFF_ROLES.includes(dto.role)) {
      const conflicting = activeExisting.filter((r) => r !== dto.role && r !== Role.CUSTOMER);
      if (conflicting.length > 0) {
        throw new ConflictException(
          `Admin Panel Staff accounts (${dto.role}) must be single-role only and cannot be assigned to an account with active roles (${conflicting.join(', ')}). Create a dedicated staff account instead.`,
        );
      }
      nextRoles = [dto.role];
    } else {
      const candidateActive = Array.from(new Set([...activeExisting, dto.role, Role.CUSTOMER]));
      assertRoleCombinationAllowed(candidateActive);
      nextRoles = Array.from(new Set([...(user.roles || []), dto.role]));
    }

    const updated = await this.prisma.user.update({
      where: { id: dto.userId },
      data: {
        role: dto.role,
        roles: nextRoles,
        deactivatedRoles: nextDeactivated,
        assignedStaffId: dto.staffId || `STAFF-${Date.now().toString(36).toUpperCase()}`,
        advisorType: dto.advisorType || user.advisorType,
        profileStatus: 'PENDING_COMPLETION',
        isApproved: false,
      },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.isoAuditLog.create({
      data: {
        action: 'STAFF_ASSIGNMENT',
        actorId: caller.id,
        actorName: caller.name,
        details: {
          assignedUserId: user.id,
          assignedRole: dto.role,
          staffId: updated.assignedStaffId,
        },
      },
    });

    return updated;
  }

  /** Staff / Expert: Submit full profile completion for Admin verification */
  async submitProfileCompletion(currentUser: AuthUser, data: {
    qualification?: string;
    profileTitle?: string;
    specialization?: string;
    yearsExperience?: number;
    bio?: string;
    photoUrl?: string;
    upiId?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankAccountHolderName?: string;
    panNumber?: string;
    aadhaarLast4?: string;
    aadhaarDocUrl?: string;
    panDocUrl?: string;
    termsAccepted?: boolean;
    alternativeMobile?: string;
    billPrintingAddress?: string;
  }) {
    const user = await this.findActiveOrThrow(currentUser.id);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        qualification: data.qualification ?? user.qualification,
        profileTitle: data.profileTitle ?? user.profileTitle,
        specialization: data.specialization ?? user.specialization,
        yearsExperience: data.yearsExperience ?? user.yearsExperience,
        bio: data.bio ?? user.bio,
        photoUrl: data.photoUrl ?? user.photoUrl,
        upiId: data.upiId ?? user.upiId,
        bankAccountNumber: data.bankAccountNumber ?? user.bankAccountNumber,
        bankIfsc: data.bankIfsc ? data.bankIfsc.trim().toUpperCase() : user.bankIfsc,
        bankAccountHolderName: data.bankAccountHolderName ?? user.bankAccountHolderName,
        panNumber: data.panNumber ? data.panNumber.trim().toUpperCase() : user.panNumber,
        aadhaarLast4: data.aadhaarLast4 ?? user.aadhaarLast4,
        aadhaarDocUrl: data.aadhaarDocUrl ?? user.aadhaarDocUrl,
        panDocUrl: data.panDocUrl ?? user.panDocUrl,
        ...(data.termsAccepted ? { termsAcceptedAt: new Date(), privacyPolicyVersion: '2026.11' } : {}),
        alternativeMobile: data.alternativeMobile ?? user.alternativeMobile,
        billPrintingAddress: data.billPrintingAddress ?? user.billPrintingAddress,
        profileStatus: 'UNDER_REVIEW',
      },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.isoAuditLog.create({
      data: {
        action: 'PROFILE_SUBMISSION',
        actorId: currentUser.id,
        actorName: currentUser.name,
        details: {
          role: user.role,
          profileStatus: 'UNDER_REVIEW',
        },
      },
    });

    return updated;
  }

  /** Admin: List all pending staff/expert profile submissions */
  async getPendingApprovals() {
    return this.prisma.user.findMany({
      where: {
        profileStatus: 'UNDER_REVIEW',
        deletedAt: null,
      },
      select: SAFE_USER_SELECT,
      orderBy: { updatedAt: 'desc' },
    });
  }

  /** Admin: Approve staff/expert profile */
  async approveProfile(caller: AuthUser, userId: string) {
    const user = await this.findActiveOrThrow(userId);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        isApproved: true,
        profileStatus: 'APPROVED',
        profileRejectionReason: null,
      },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.isoAuditLog.create({
      data: {
        action: 'PROFILE_APPROVAL',
        actorId: caller.id,
        actorName: caller.name,
        details: {
          approvedUserId: userId,
          role: user.role,
          assignedStaffId: user.assignedStaffId,
        },
      },
    });

    return updated;
  }

  /** Admin: Reject staff/expert profile */
  async rejectProfile(caller: AuthUser, userId: string, reason: string) {
    const user = await this.findActiveOrThrow(userId);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        isApproved: false,
        profileStatus: 'REJECTED',
        profileRejectionReason: reason,
      },
      select: SAFE_USER_SELECT,
    });

    await this.prisma.isoAuditLog.create({
      data: {
        action: 'PROFILE_REJECTION',
        actorId: caller.id,
        actorName: caller.name,
        details: {
          rejectedUserId: userId,
          reason,
        },
      },
    });

    return updated;
  }

  /** Admin: List Partner self-signup applications with KYC & linked King ID summary */
  async listPartnerApplications(status?: string) {
    const cleanStatus = status?.toUpperCase();
    const where: any =
      cleanStatus && ['PENDING', 'APPROVED', 'REJECTED'].includes(cleanStatus)
        ? { status: cleanStatus as PartnerApplicationStatus }
        : {};

    const rows = await this.prisma.partnerApplication.findMany({
      where,
      include: {
        applicantUser: {
          select: {
            id: true,
            name: true,
            kingId: true,
            mobile: true,
            role: true,
            roles: true,
            deactivatedRoles: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return rows.map(({ passwordHash, ...rest }) => ({
      ...rest,
      hasPassword: Boolean(passwordHash),
    }));
  }

  /**
   * Admin: Approve a Partner Self-Signup application (requires Step-Up 2FA OTP).
   * - If mobile is already registered as Farmer/Gardener/Customer/Trader, keeps exact SAME King ID
   *   and merges the approved Partner role + KYC/documents onto the existing account.
   * - If mobile is new, provisions a brand new User with unique 8-digit King ID + welcome bonus.
   * - Provisions Partner referral coupon (for AGENT) or verified SellerStore (for SELLER).
   */
  async approvePartnerApplication(caller: AuthUser, applicationId: string, adminConfirmationOtp?: string) {
    if (this.appSettingsService) {
      await this.appSettingsService.verifyAdminActionOtp(caller.id, adminConfirmationOtp);
    }

    const existingApp = await this.prisma.partnerApplication.findUnique({
      where: { id: applicationId },
    });
    if (!existingApp) {
      throw new NotFoundException('Partner application not found.');
    }
    if (existingApp.status === PartnerApplicationStatus.APPROVED) {
      throw new ConflictException('This Partner application has already been approved.');
    }

    const cleanMobile = existingApp.mobile.replace(/\D/g, '').slice(-10);

    const txResult = await this.prisma.$transaction(async (tx) => {
      let existingUser = existingApp.applicantUserId
        ? await tx.user.findFirst({
            where: { id: existingApp.applicantUserId, deletedAt: null },
          })
        : null;

      if (!existingUser) {
        existingUser = await tx.user.findFirst({
          where: {
            OR: [
              { mobile: cleanMobile },
              { mobile: `+91${cleanMobile}` },
              { mobile: { endsWith: cleanMobile } },
            ],
            deletedAt: null,
          },
        });
      }

      if (existingUser) {
        const activeRoles = getActiveRolesList(existingUser);
        assertRoleCombinationAllowed([...activeRoles, existingApp.requestedRole]);
      }

      // Check email conflict before applying
      let safeEmailToAssign: string | undefined;
      if (existingApp.email) {
        const emailOwner = await tx.user.findFirst({
          where: {
            email: existingApp.email.trim().toLowerCase(),
            ...(existingUser ? { id: { not: existingUser.id } } : {}),
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!emailOwner) {
          safeEmailToAssign = existingApp.email.trim().toLowerCase();
        }
      }

      const commonKycData = {
        ...(safeEmailToAssign ? { email: safeEmailToAssign } : {}),
        ...(existingApp.pincode ? { pincode: existingApp.pincode } : {}),
        ...(existingApp.postOffice ? { postOffice: existingApp.postOffice } : {}),
        ...(existingApp.village ? { village: existingApp.village } : {}),
        ...(existingApp.district ? { district: existingApp.district } : {}),
        ...(existingApp.state ? { state: existingApp.state } : {}),
        ...(existingApp.qualification ? { qualification: existingApp.qualification } : {}),
        ...(existingApp.specialization ? { specialization: existingApp.specialization } : {}),
        ...(typeof existingApp.yearsExperience === 'number' ? { yearsExperience: existingApp.yearsExperience } : {}),
        ...(existingApp.bio ? { bio: existingApp.bio } : {}),
        ...(existingApp.requestedRole === Role.ADVISOR && existingApp.advisorType
          ? { advisorType: existingApp.advisorType }
          : {}),
        ...(existingApp.panNumber ? { panNumber: existingApp.panNumber } : {}),
        ...(existingApp.panDocUrl ? { panDocUrl: existingApp.panDocUrl } : {}),
        ...(existingApp.aadhaarLast4 ? { aadhaarLast4: existingApp.aadhaarLast4 } : {}),
        ...(existingApp.aadhaarDocUrl ? { aadhaarDocUrl: existingApp.aadhaarDocUrl } : {}),
        ...(existingApp.aadhaarBackUrl ? { aadhaarBackUrl: existingApp.aadhaarBackUrl } : {}),
        ...(existingApp.gstin ? { gstin: existingApp.gstin } : {}),
        ...(existingApp.gstDocUrl ? { gstDocUrl: existingApp.gstDocUrl } : {}),
        ...(existingApp.bankAccountHolderName ? { bankAccountHolderName: existingApp.bankAccountHolderName } : {}),
        ...(existingApp.bankAccountNumber ? { bankAccountNumber: existingApp.bankAccountNumber } : {}),
        ...(existingApp.bankIfsc ? { bankIfsc: existingApp.bankIfsc } : {}),
        ...(existingApp.upiId ? { upiId: existingApp.upiId } : {}),
        ...(existingApp.chequeDocUrl ? { chequeDocUrl: existingApp.chequeDocUrl } : {}),
        ...(existingApp.photoUrl ? { photoUrl: existingApp.photoUrl } : {}),
        ...(existingApp.passwordHash ? { passwordHash: existingApp.passwordHash } : {}),
        kycVerified: true,
        kycVerifiedAt: new Date(),
        termsAcceptedAt: existingApp.termsAcceptedAt ?? new Date(),
        privacyPolicyVersion: '2026.11',
        isApproved: true,
        profileStatus: 'APPROVED',
        profileRejectionReason: null,
        isPhoneVerified: true,
      };

      let nurseryPlanUpdate: Record<string, any> = {};
      if (existingApp.requestedRole === Role.NURSERY_OWNER) {
        const appSetting = await tx.appSetting.findFirst({ select: { featureFlags: true } });
        const nurseryCfg = ((appSetting?.featureFlags as Record<string, any>) || {}).nurseryPlans || {};
        const selectedTier = String((existingApp as any).nurseryPlanTier || 'BASIC').toUpperCase() === 'PRO' ? 'PRO' : 'BASIC';
        const defaultDays = selectedTier === 'PRO' ? 365 : 30;
        const validityDays = Number(
          selectedTier === 'PRO'
            ? nurseryCfg.proValidityDays ?? defaultDays
            : nurseryCfg.basicValidityDays ?? defaultDays,
        ) || defaultDays;
        const activatedAt = new Date();
        const expiresAt = new Date(activatedAt.getTime() + validityDays * 86400000);
        nurseryPlanUpdate = {
          nurseryPlanTier: selectedTier,
          nurseryPlanActivatedAt: activatedAt,
          nurseryPlanExpiresAt: expiresAt,
          ...(!existingUser?.farmName && existingApp.storeName ? { farmName: existingApp.storeName } : {}),
          ...(!existingUser?.farmAddress && existingApp.pickupAddress ? { farmAddress: existingApp.pickupAddress } : {}),
        };
      }

      let targetUser: any;
      if (existingUser) {
        const autoRoles: Role[] =
          existingApp.requestedRole === Role.NURSERY_OWNER
            ? [existingApp.requestedRole, Role.FARMER]
            : [existingApp.requestedRole];
        const nextRoles = Array.from(
          new Set([existingUser.role, ...(existingUser.roles ?? []), Role.CUSTOMER, ...autoRoles]),
        );
        const nextDeactivated = (existingUser.deactivatedRoles ?? []).filter((r) => !autoRoles.includes(r));
        const nextPrimaryRole =
          existingUser.role === Role.CUSTOMER ? existingApp.requestedRole : pickBestPrimaryRole(nextRoles);
        const preservedKingId = existingUser.kingId || (await generateUniqueKingId(tx as any));

        targetUser = await tx.user.update({
          where: { id: existingUser.id },
          data: {
            kingId: preservedKingId,
            role: nextPrimaryRole,
            roles: nextRoles,
            deactivatedRoles: nextDeactivated,
            ...commonKycData,
            ...nurseryPlanUpdate,
          },
          select: SAFE_USER_SELECT,
        });
      } else {
        const newKingId = await generateUniqueKingId(tx as any);
        const fallbackHash = existingApp.passwordHash || (await argon2.hash(generateTempPassword()));
        const autoRoles =
          existingApp.requestedRole === Role.NURSERY_OWNER
            ? [Role.CUSTOMER, existingApp.requestedRole, Role.FARMER]
            : [Role.CUSTOMER, existingApp.requestedRole];
        targetUser = await tx.user.create({
          data: {
            kingId: newKingId,
            mobile: cleanMobile,
            name: existingApp.name,
            role: existingApp.requestedRole,
            roles: autoRoles,
            ...commonKycData,
            ...nurseryPlanUpdate,
            passwordHash: fallbackHash,
          },
          select: SAFE_USER_SELECT,
        });
      }

      if (existingApp.requestedRole === Role.SELLER) {
        const existingStore = await tx.sellerStore.findUnique({
          where: { sellerId: targetUser.id },
        });
        if (!existingStore) {
          const rawBase = (existingApp.storeName || existingApp.name || 'seller-store')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 32) || 'farmsking-store';
          const slug = `${rawBase}-${randomBytes(3).toString('hex')}`;

          await tx.sellerStore.create({
            data: {
              sellerId: targetUser.id,
              storeName: existingApp.storeName || `${existingApp.name} Store`,
              slug,
              sellerType: existingApp.sellerType || SellerType.FARMER,
              legalName: existingApp.legalName || existingApp.name,
              gstin: existingApp.gstin || null,
              panNumber: existingApp.panNumber || null,
              aadhaarLast4: existingApp.aadhaarLast4 || null,
              upiId: existingApp.upiId || null,
              kycStatus: SellerKycStatus.VERIFIED,
              kycVerifiedAt: new Date(),
              kycVerifiedById: caller.id,
              bankAccountNo: existingApp.bankAccountNumber || null,
              bankIfsc: existingApp.bankIfsc || null,
              bankBeneficiaryName: existingApp.bankAccountHolderName || null,
              pickupAddress: existingApp.pickupAddress || null,
              pickupCity: existingApp.district || null,
              pickupState: existingApp.state || null,
              pickupPincode: existingApp.pincode || null,
              panDocUrl: existingApp.panDocUrl || null,
              chequeDocUrl: existingApp.chequeDocUrl || null,
              aadhaarFrontUrl: existingApp.aadhaarDocUrl || null,
              aadhaarBackUrl: existingApp.aadhaarBackUrl || null,
              gstDocUrl: existingApp.gstDocUrl || null,
              sellerAgreementAcceptedAt: existingApp.termsAcceptedAt ?? new Date(),
              sellerAgreementVersion: '2026.11',
            },
          });
        } else {
          await tx.sellerStore.update({
            where: { id: existingStore.id },
            data: {
              ...(existingApp.panNumber ? { panNumber: existingApp.panNumber } : {}),
              ...(existingApp.panDocUrl ? { panDocUrl: existingApp.panDocUrl } : {}),
              ...(existingApp.aadhaarLast4 ? { aadhaarLast4: existingApp.aadhaarLast4 } : {}),
              ...(existingApp.aadhaarDocUrl ? { aadhaarFrontUrl: existingApp.aadhaarDocUrl } : {}),
              ...(existingApp.aadhaarBackUrl ? { aadhaarBackUrl: existingApp.aadhaarBackUrl } : {}),
              ...(existingApp.gstin ? { gstin: existingApp.gstin } : {}),
              ...(existingApp.gstDocUrl ? { gstDocUrl: existingApp.gstDocUrl } : {}),
              ...(existingApp.bankAccountNumber ? { bankAccountNo: existingApp.bankAccountNumber } : {}),
              ...(existingApp.bankIfsc ? { bankIfsc: existingApp.bankIfsc } : {}),
              ...(existingApp.bankAccountHolderName ? { bankBeneficiaryName: existingApp.bankAccountHolderName } : {}),
              ...(existingApp.chequeDocUrl ? { chequeDocUrl: existingApp.chequeDocUrl } : {}),
              kycStatus: SellerKycStatus.VERIFIED,
              kycVerifiedAt: new Date(),
              kycVerifiedById: caller.id,
            },
          });
        }
      }

      const updatedApplication = await tx.partnerApplication.update({
        where: { id: existingApp.id },
        data: {
          status: PartnerApplicationStatus.APPROVED,
          applicantUserId: targetUser.id,
          reviewedById: caller.id,
          reviewedAt: new Date(),
          rejectionReason: null,
        },
      });

      await tx.isoAuditLog.create({
        data: {
          action: 'PARTNER_APPLICATION_APPROVED',
          actorId: caller.id,
          actorName: caller.name,
          details: {
            applicationId: existingApp.id,
            targetUserId: targetUser.id,
            kingId: targetUser.kingId,
            requestedRole: existingApp.requestedRole,
            preservedExistingAccount: Boolean(existingUser),
          },
        },
      });

      return { targetUser, updatedApplication, isBrandNewUser: !existingUser };
    });

    // Post-transaction non-blocking provisioning & notifications
    try {
      await provisionInviteCoupon(this.prisma, txResult.targetUser.id);
      if (existingApp.requestedRole === Role.AGENT) {
        await provisionPartnerReferralCoupon(this.prisma, txResult.targetUser.id, caller.id);
      }
      if (txResult.isBrandNewUser) {
        await this.walletService.ensureWelcomeBonus(txResult.targetUser.id);
      }
      await this.prisma.verifiedSignupLead
        ?.updateMany?.({
          where: { mobile: cleanMobile },
          data: {
            status: VerifiedLeadStatus.COMPLETED_SELF,
            convertedUserId: txResult.targetUser.id,
            convertedAt: new Date(),
            intendedRole: existingApp.requestedRole,
            capturedName: txResult.targetUser.name,
          },
        })
        .catch(() => {});
    } catch (e: any) {
      console.warn('[ApprovePartnerApplication] Coupon/wallet provision notice:', e?.message);
    }

    // Assign sequential FK-Reg.<seq>/<year> Membership / Registration ID for awards, rewards & communication
    let membershipId: string | undefined;
    try {
      membershipId = await this.appSettingsService?.ensurePartnerMembershipId(
        txResult.targetUser.id,
        txResult.targetUser.name,
      );
    } catch {}

    const regLine = membershipId ? ` • Reg. No: ${membershipId}` : '';

    try {
      await this.notificationsService.create(
        txResult.targetUser.id,
        NotificationType.SYSTEM,
        `Partner Application Approved (${existingApp.requestedRole})`,
        `Congratulations ${txResult.targetUser.name}! Your ${existingApp.requestedRole} role is now active on King ID ${txResult.targetUser.kingId}${regLine}. Sign in via the Partner Login tab.`,
      );
    } catch {}

    this.whatsappBotService
      ?.sendDirectTextMessage(
        cleanMobile,
        `🎉 FarmsKing Partner Approved!\n\nHello ${txResult.targetUser.name}, your application for *${existingApp.requestedRole}* is *APPROVED*!\n🔑 King ID: ${txResult.targetUser.kingId}${membershipId ? `\n🪪 Reg. No: ${membershipId}` : ''}\n\nYou can now sign in via the Partner Login portal on FarmsKing.`,
      )
      .catch(() => {});

    const { passwordHash: _ph, ...safeApp } = txResult.updatedApplication;
    return {
      success: true,
      application: safeApp,
      user: txResult.targetUser,
      membershipId,
      message: `${txResult.targetUser.name} approved as ${existingApp.requestedRole} (King ID: ${txResult.targetUser.kingId}${regLine}).`,
    };
  }

  /** Admin: Reject a Partner application with reason so applicant can edit profile/docs and resubmit */
  async rejectPartnerApplication(caller: AuthUser, applicationId: string, reason: string) {
    const cleanReason = reason?.trim();
    if (!cleanReason || cleanReason.length < 5) {
      throw new BadRequestException('Please provide a clear rejection reason (at least 5 characters) so the applicant knows what to fix.');
    }

    const existingApp = await this.prisma.partnerApplication.findUnique({
      where: { id: applicationId },
    });
    if (!existingApp) {
      throw new NotFoundException('Partner application not found.');
    }
    if (existingApp.status === PartnerApplicationStatus.APPROVED) {
      throw new ConflictException('Approved applications cannot be rejected.');
    }

    const updatedApp = await this.prisma.partnerApplication.update({
      where: { id: applicationId },
      data: {
        status: PartnerApplicationStatus.REJECTED,
        rejectionReason: cleanReason,
        reviewedById: caller.id,
        reviewedAt: new Date(),
      },
    });

    await this.prisma.isoAuditLog.create({
      data: {
        action: 'PARTNER_APPLICATION_REJECTED',
        actorId: caller.id,
        actorName: caller.name,
        details: {
          applicationId,
          mobile: existingApp.mobile,
          requestedRole: existingApp.requestedRole,
          reason: cleanReason,
        },
      },
    });

    if (existingApp.applicantUserId) {
      this.notificationsService
        .create(
          existingApp.applicantUserId,
          NotificationType.SYSTEM,
          'Partner Application Requires Updates',
          `Your ${existingApp.requestedRole} application was not approved: "${cleanReason}". Open Partner Login to edit and resubmit.`,
        )
        .catch(() => {});
    }

    this.whatsappBotService
      ?.sendDirectTextMessage(
        existingApp.mobile,
        `⚠️ FarmsKing Partner Application Update\n\nHello ${existingApp.name}, your application for *${existingApp.requestedRole}* needs corrections before approval:\nReason: ${cleanReason}\n\nOpen Partner Login -> "Edit & Resubmit Application" to update your details.`,
      )
      .catch(() => {});

    const { passwordHash: _ph, ...safeApp } = updatedApp;
    return {
      success: true,
      application: safeApp,
      message: 'Partner application marked rejected with reason. Applicant can edit and resubmit.',
    };
  }

  /** Helper: resolve referrer by King ID, 10-digit mobile, or Coupon code */
  private async resolveReferrerByCode(rawCode?: string | null): Promise<{ id: string } | null> {
    const cleanCode = rawCode?.trim();
    if (!cleanCode) return null;

    const rawDigits = cleanCode.replace(/\D/g, '');
    const cleanReferrerMobile = rawDigits.slice(-10);

    let referrer = await this.prisma.user.findFirst({
      where: {
        OR: [
          { kingId: cleanCode },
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
      select: { id: true },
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
        select: { id: true },
      });
    }

    if (!referrer) {
      const coupon = await this.prisma.coupon?.findFirst?.({
        where: { code: cleanCode.toUpperCase() },
        select: { createdById: true, businessPartnerId: true },
      });
      const couponOwnerId = coupon?.createdById || coupon?.businessPartnerId;
      if (couponOwnerId) {
        referrer = { id: couponOwnerId };
      }
    }

    return referrer;
  }

  /** Admin/Audit: List first-time signup attempts whose OTP was actually confirmed */
  async listVerifiedSignupLeads(status?: string, search?: string) {
    const validStatuses = new Set<string>(Object.values(VerifiedLeadStatus));
    const normalizedStatus = status?.trim().toUpperCase();
    const where: Prisma.VerifiedSignupLeadWhereInput = {};

    if (normalizedStatus && normalizedStatus !== 'ALL' && validStatuses.has(normalizedStatus)) {
      where.status = normalizedStatus as VerifiedLeadStatus;
    }

    const q = search?.trim();
    if (q) {
      where.OR = [
        { mobile: { contains: q } },
        { capturedName: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { capturedEmail: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { pincode: { contains: q } },
        { district: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { state: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { village: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { referralCode: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { adminNotes: { contains: q, mode: Prisma.QueryMode.insensitive } },
        {
          convertedUser: {
            kingId: { contains: q, mode: Prisma.QueryMode.insensitive },
          },
        },
      ];
    }

    const [items, groupedCounts] = await Promise.all([
      this.prisma.verifiedSignupLead.findMany({
        where,
        orderBy: { lastAttemptAt: 'desc' },
        take: 250,
        include: {
          convertedUser: {
            select: {
              id: true,
              kingId: true,
              name: true,
              role: true,
              roles: true,
              mobile: true,
            },
          },
          convertedBy: {
            select: {
              id: true,
              name: true,
              kingId: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.verifiedSignupLead.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const countMap = new Map<string, number>();
    let total = 0;
    for (const row of groupedCounts) {
      const c = Number(row._count?._all || 0);
      countMap.set(row.status, c);
      total += c;
    }

    return {
      items,
      counts: {
        total,
        otpConfirmed: countMap.get(VerifiedLeadStatus.OTP_CONFIRMED) || 0,
        completedSelf: countMap.get(VerifiedLeadStatus.COMPLETED_SELF) || 0,
        convertedByAdmin: countMap.get(VerifiedLeadStatus.CONVERTED_BY_ADMIN) || 0,
        dismissed: countMap.get(VerifiedLeadStatus.DISMISSED) || 0,
      },
    };
  }

  /** Admin: Save follow-up notes, captured details, or dismiss/reopen an OTP-confirmed signup lead */
  async updateVerifiedSignupLeadNotes(
    caller: AuthUser,
    leadId: string,
    dto: UpdateVerifiedLeadNotesDto,
  ) {
    const existing = await this.prisma.verifiedSignupLead.findUnique({
      where: { id: leadId },
    });
    if (!existing) {
      throw new NotFoundException('Verified signup lead not found.');
    }

    let nextStatus: VerifiedLeadStatus | undefined;
    if (dto.status === VerifiedLeadStatus.DISMISSED || dto.status === VerifiedLeadStatus.OTP_CONFIRMED) {
      if (existing.convertedUserId && existing.portal !== 'PARTNER') {
        throw new BadRequestException('Cannot change status after an account has already been created for this lead.');
      }
      nextStatus = dto.status as VerifiedLeadStatus;
    }

    const updated = await this.prisma.verifiedSignupLead.update({
      where: { id: leadId },
      data: {
        ...(dto.adminNotes !== undefined ? { adminNotes: dto.adminNotes.trim() || null } : {}),
        ...(dto.capturedName !== undefined ? { capturedName: dto.capturedName.trim() || null } : {}),
        ...(dto.capturedEmail !== undefined
          ? { capturedEmail: dto.capturedEmail.trim() ? dto.capturedEmail.trim().toLowerCase() : null }
          : {}),
        ...(dto.pincode !== undefined ? { pincode: dto.pincode.trim() || null } : {}),
        ...(dto.district !== undefined ? { district: dto.district.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state.trim() || null } : {}),
        ...(dto.village !== undefined ? { village: dto.village.trim() || null } : {}),
        ...(dto.intendedRole !== undefined ? { intendedRole: dto.intendedRole as Role } : {}),
        ...(nextStatus ? { status: nextStatus } : {}),
      },
      include: {
        convertedUser: {
          select: { id: true, kingId: true, name: true, role: true, roles: true, mobile: true },
        },
        convertedBy: {
          select: { id: true, name: true, kingId: true, role: true },
        },
      },
    });

    await this.prisma.isoAuditLog
      ?.create({
        data: {
          action:
            nextStatus === VerifiedLeadStatus.DISMISSED
              ? 'VERIFIED_LEAD_DISMISSED'
              : 'VERIFIED_LEAD_NOTES_UPDATED',
          actorId: caller.id,
          actorName: caller.name,
          details: {
            leadId: updated.id,
            mobile: updated.mobile,
            status: updated.status,
          },
        },
      })
      .catch(() => {});

    return {
      success: true,
      lead: updated,
      message:
        nextStatus === VerifiedLeadStatus.DISMISSED
          ? 'Lead marked as Done / Read.'
          : nextStatus === VerifiedLeadStatus.OTP_CONFIRMED
            ? 'Lead marked as Unread (Follow-Up Pending).'
            : 'Follow-up details and notes saved.',
    };
  }

  /** Admin: Convert an OTP-confirmed first-time lead directly into an active FarmsKing account */
  async convertVerifiedLeadToUser(caller: AuthUser, leadId: string, dto: ConvertVerifiedLeadDto) {
    const lead = await this.prisma.verifiedSignupLead.findUnique({
      where: { id: leadId },
    });
    if (!lead) {
      throw new NotFoundException('Verified signup lead not found.');
    }

    const cleanMobile = lead.mobile.replace(/\D/g, '').slice(-10);
    const existingActiveUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { mobile: lead.mobile },
          { mobile: cleanMobile },
          { mobile: `+91${cleanMobile}` },
          { mobile: { endsWith: cleanMobile } },
        ],
        deletedAt: null,
      },
      select: { id: true, kingId: true, name: true, role: true },
    });

    if (existingActiveUser) {
      if (lead.status === VerifiedLeadStatus.OTP_CONFIRMED) {
        await this.prisma.verifiedSignupLead.update({
          where: { id: lead.id },
          data: {
            status: VerifiedLeadStatus.COMPLETED_SELF,
            convertedUserId: existingActiveUser.id,
            convertedAt: new Date(),
            intendedRole: existingActiveUser.role,
          },
        });
      }
      throw new ConflictException(
        `This mobile number already has an active account (King ID: ${existingActiveUser.kingId || existingActiveUser.id}).`,
      );
    }

    const cleanEmail = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
    if (cleanEmail) {
      const emailOwner = await this.prisma.user.findFirst({
        where: { email: cleanEmail, deletedAt: null },
        select: { id: true },
      });
      if (emailOwner) {
        throw new ConflictException('This email address is already registered with another FarmsKing account.');
      }
    }

    const chosenRole: Role =
      dto.role === 'FARMER'
        ? Role.FARMER
        : dto.role === 'GARDENER'
          ? Role.GARDENER
          : Role.CUSTOMER;
    const assignedRoles: Role[] =
      chosenRole === Role.CUSTOMER ? [Role.CUSTOMER] : [Role.CUSTOMER, chosenRole];

    const referrer = await this.resolveReferrerByCode(dto.referralCode || lead.referralCode);
    const kingId = await generateUniqueKingId(this.prisma);
    const passwordHash = await argon2.hash(randomBytes(24).toString('hex'));

    const txResult = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          kingId,
          mobile: cleanMobile,
          name: dto.name.trim(),
          email: cleanEmail,
          passwordHash,
          role: chosenRole,
          roles: assignedRoles,
          isPhoneVerified: true,
          pincode: dto.pincode?.trim() || lead.pincode || null,
          postOffice: dto.postOffice?.trim() || null,
          village: dto.village?.trim() || lead.village || null,
          district: dto.district?.trim() || lead.district || null,
          state: dto.state?.trim() || lead.state || null,
          sprayTankSizeL: chosenRole === Role.FARMER ? (dto.sprayTankSizeL ?? null) : null,
          soilType: chosenRole === Role.FARMER ? (dto.soilType ?? null) : null,
          waterType: chosenRole === Role.FARMER ? (dto.waterType ?? null) : null,
          referredById: referrer?.id || null,
          termsAcceptedAt: new Date(),
          privacyPolicyVersion: '2026.11',
        },
        select: SAFE_USER_SELECT,
      });

      if (chosenRole === Role.FARMER) {
        await tx.farmerPlan.upsert({
          where: { farmerId: createdUser.id },
          create: {
            farmerId: createdUser.id,
            plan: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? FarmerSubscriptionPlan.VIP : FarmerSubscriptionPlan.FREE,
            startDate: new Date(),
            endDate: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? new Date('2026-12-12T18:29:59.999Z') : null,
          },
          update: {},
        });
      } else if (chosenRole === Role.GARDENER) {
        await tx.gardenerPlan.upsert({
          where: { gardenerId: createdUser.id },
          create: { gardenerId: createdUser.id },
          update: {},
        });
      }

      const updatedLead = await tx.verifiedSignupLead.update({
        where: { id: lead.id },
        data: {
          status: VerifiedLeadStatus.CONVERTED_BY_ADMIN,
          convertedUserId: createdUser.id,
          convertedById: caller.id,
          convertedAt: new Date(),
          intendedRole: chosenRole,
          capturedName: createdUser.name,
          capturedEmail: createdUser.email,
          pincode: createdUser.pincode,
          district: createdUser.district,
          state: createdUser.state,
          village: createdUser.village,
          ...(dto.adminNotes?.trim() ? { adminNotes: dto.adminNotes.trim() } : {}),
        },
        include: {
          convertedUser: {
            select: { id: true, kingId: true, name: true, role: true, roles: true, mobile: true },
          },
          convertedBy: {
            select: { id: true, name: true, kingId: true, role: true },
          },
        },
      });

      await tx.isoAuditLog.create({
        data: {
          action: 'VERIFIED_LEAD_CONVERTED_BY_ADMIN',
          actorId: caller.id,
          actorName: caller.name,
          details: {
            leadId: lead.id,
            convertedUserId: createdUser.id,
            kingId: createdUser.kingId,
            mobile: cleanMobile,
            role: chosenRole,
          },
        },
      });

      return { createdUser, updatedLead };
    });

    // Post-transaction non-blocking provisioning & welcome outreach
    try {
      await provisionInviteCoupon(this.prisma, txResult.createdUser.id);
      if (referrer) {
        await provisionReferralWelcomeCoupon(this.prisma, txResult.createdUser.id, referrer.id);
      }
    } catch (e: any) {
      console.warn('[ConvertVerifiedLead] Coupon provision notice:', e?.message);
    }
    try {
      await this.walletService.ensureWelcomeBonus(txResult.createdUser.id);
    } catch (e: any) {
      console.warn('[ConvertVerifiedLead] Wallet bonus notice:', e?.message);
    }

    try {
      await this.notificationsService.create(
        txResult.createdUser.id,
        NotificationType.SYSTEM,
        'Welcome to FarmsKing!',
        `Hello ${txResult.createdUser.name}! Your FarmsKing ${chosenRole} account is now active. King ID: ${txResult.createdUser.kingId}.`,
      );
    } catch {}

    this.whatsappBotService
      ?.sendDirectTextMessage(
        cleanMobile,
        `🌾 *Welcome to FarmsKing!* 🙏✨\n\nHello *${txResult.createdUser.name}*,\nYour FarmsKing *${chosenRole}* account has been activated!\n\n🔑 *King ID:* ${txResult.createdUser.kingId}\n📱 *Registered Mobile:* ${cleanMobile}\n\nYou can sign in directly using Mobile OTP on https://farmsking.in.\n\n- FARMSKING TECHNOLOGIES PRIVATE LIMITED`,
      )
      .catch(() => {});

    this.whatsappGroupSyncService
      .autoAddNewUser(txResult.createdUser.id, cleanMobile, txResult.createdUser.name)
      .catch(() => {});

    return {
      success: true,
      user: txResult.createdUser,
      lead: txResult.updatedLead,
      message: `${txResult.createdUser.name} account created with King ID ${txResult.createdUser.kingId}.`,
    };
  }

  // ─── Unified 3-Step Admin User Onboarding with Mandatory Mobile OTP Verification ───

  private normalizeAdminCreateMobile(rawMobile: string): string {
    const cleanMobile = (rawMobile || '').replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      throw new BadRequestException('Please enter a valid 10-digit Indian mobile number.');
    }
    return cleanMobile;
  }

  private signAdminCreateOtpToken(adminId: string, mobile: string): string {
    const payload = { scope: 'ADMIN_CREATE_USER_OTP', adminId, mobile };
    if (this.jwtService?.sign) {
      return this.jwtService.sign(payload, { expiresIn: '30m' });
    }
    const secret = process.env.JWT_SECRET || 'farmsking-admin-create-fallback';
    const data = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 30 * 60 * 1000 })).toString('base64url');
    const sig = createHmac('sha256', secret).update(data).digest('base64url');
    return `${data}.${sig}`;
  }

  private verifyAdminCreateOtpToken(token: string, expectedAdminId: string, expectedMobile: string): void {
    let payload: any;
    if (this.jwtService?.verify) {
      try {
        payload = this.jwtService.verify(token);
      } catch {
        throw new UnauthorizedException('Mobile OTP verification session expired. Please verify mobile OTP again.');
      }
    } else {
      const [data, sig] = (token || '').split('.');
      if (!data || !sig) {
        throw new UnauthorizedException('Invalid mobile OTP verification token.');
      }
      const secret = process.env.JWT_SECRET || 'farmsking-admin-create-fallback';
      const expectedSig = createHmac('sha256', secret).update(data).digest('base64url');
      if (sig.length !== expectedSig.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
        throw new UnauthorizedException('Invalid mobile OTP verification token.');
      }
      payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
      if (payload?.exp && Date.now() > payload.exp) {
        throw new UnauthorizedException('Mobile OTP verification session expired. Please verify mobile OTP again.');
      }
    }

    if (
      payload?.scope !== 'ADMIN_CREATE_USER_OTP' ||
      payload?.adminId !== expectedAdminId ||
      payload?.mobile !== expectedMobile
    ) {
      throw new UnauthorizedException('Mobile OTP verification token does not match this mobile number or Admin session.');
    }
  }

  private mapAdminCreateRoleKeyToPrismaRole(roleKey: AdminCreateRoleKey): Role {
    if (roleKey === 'FARM_ADVISOR' || roleKey === 'GARDEN_ADVISOR') return Role.ADVISOR;
    return roleKey as Role;
  }

  private async checkAdminCreateMobileAvailability(
    cleanMobile: string,
    category?: AdminCreateCategory,
    targetRoleKey?: AdminCreateRoleKey,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { mobile: cleanMobile },
          { mobile: `+91${cleanMobile}` },
          { mobile: { endsWith: cleanMobile } },
        ],
        AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
      },
      select: {
        id: true,
        kingId: true,
        name: true,
        role: true,
        roles: true,
        deactivatedRoles: true,
        email: true,
        pincode: true,
        postOffice: true,
        village: true,
        district: true,
        state: true,
        farmName: true,
        photoUrl: true,
        isPermanentlyBlocked: true,
      },
    });

    if (existing?.isPermanentlyBlocked) {
      throw new ConflictException(
        `Mobile number ${cleanMobile} is permanently blocked by Admin (King ID: ${existing.kingId || existing.id}). Unblock it from Deleted / Blocked Archive first.`,
      );
    }

    if (existing) {
      const activeRoles = getActiveRolesList(existing);

      if (category === 'STAFF') {
        const existingStaff = activeRoles.find((r) => ADMIN_STAFF_ROLES.includes(r));
        if (existingStaff) {
          throw new ConflictException(
            `This mobile number already has a Staff role (${existing.name} · ${existingStaff} · King ID: ${existing.kingId || existing.id}). Staff accounts can hold only one Staff role.`,
          );
        }
      } else if (category === 'PARTNERS') {
        const existingPartnerRoles = activeRoles.filter((r) => PARTNER_PORTAL_ROLES.includes(r) || r === Role.TRADER);
        if (targetRoleKey) {
          const targetRole = this.mapAdminCreateRoleKeyToPrismaRole(targetRoleKey);
          if (activeRoles.includes(targetRole)) {
            throw new ConflictException(
              `This account already holds an active ${targetRole} role (${existing.name} · King ID: ${existing.kingId || existing.id}).`,
            );
          }
          assertRoleCombinationAllowed([...activeRoles, targetRole]);
        } else if (existingPartnerRoles.length > 0) {
          const canAddAgentOrAdvisor =
            existingPartnerRoles.length === 1 &&
            (existingPartnerRoles[0] === Role.ADVISOR || existingPartnerRoles[0] === Role.AGENT);
          if (!canAddAgentOrAdvisor) {
            throw new ConflictException(
              `This mobile number already holds a Partner role (${existingPartnerRoles.join(', ')} · King ID: ${existing.kingId || existing.id}).`,
            );
          }
        }
      } else if (category === 'CLIENTS') {
        if (targetRoleKey === 'CUSTOMER' && activeRoles.includes(Role.CUSTOMER)) {
          throw new ConflictException(
            `This mobile number already has a Customer account (${existing.name} · King ID: ${existing.kingId || existing.id}).`,
          );
        }
        const clientOpRoles: Role[] = [Role.FARMER, Role.GARDENER, Role.SUPERVISOR, Role.LABOUR];
        const existingClientOp = activeRoles.find((r) => clientOpRoles.includes(r));
        const isSupervisorAndLabourCombo =
          (existingClientOp === Role.SUPERVISOR && targetRoleKey === 'LABOUR') ||
          (existingClientOp === Role.LABOUR && targetRoleKey === 'SUPERVISOR');
        if (existingClientOp && targetRoleKey !== 'CUSTOMER' && !isSupervisorAndLabourCombo) {
          throw new ConflictException(
            `In the Client category, this mobile number already holds ${existingClientOp} (${existing.name} · King ID: ${existing.kingId || existing.id}).`,
          );
        }
        if (targetRoleKey) {
          const targetRole = this.mapAdminCreateRoleKeyToPrismaRole(targetRoleKey);
          assertRoleCombinationAllowed([...activeRoles, targetRole]);
        }
      } else {
        // Legacy default when no category specified
        throw new ConflictException(
          `An active FarmsKing account already exists on ${cleanMobile} (${existing.name} · King ID: ${existing.kingId || existing.id} · Role: ${existing.role}).`,
        );
      }

      return {
        isExistingUser: true,
        existingUser: {
          id: existing.id,
          kingId: existing.kingId ?? null,
          name: existing.name,
          email: existing.email ?? null,
          pincode: existing.pincode ?? null,
          postOffice: existing.postOffice ?? null,
          village: existing.village ?? null,
          district: existing.district ?? null,
          state: existing.state ?? null,
          farmName: existing.farmName ?? null,
          photoUrl: existing.photoUrl ?? null,
          activeRoles,
          roles: existing.roles ?? [existing.role],
          deactivatedRoles: existing.deactivatedRoles ?? [],
        },
      };
    }

    return { isExistingUser: false, existingUser: null };
  }

  private assertAdminCreateCategoryAndRole(
    caller: AuthUser,
    category: AdminCreateCategory,
    roleKey: AdminCreateRoleKey,
  ) {
    const allowedByCategory: Record<AdminCreateCategory, readonly AdminCreateRoleKey[]> = {
      STAFF: ['ADMIN', 'MANAGER', 'OPERATOR', 'TECHNICAL_TRAINER', 'ACCOUNTANT'],
      PARTNERS: ['AGENT', 'SELLER', 'FARM_ADVISOR', 'GARDEN_ADVISOR', 'TRADER', 'NURSERY_OWNER'],
      CLIENTS: ['FARMER', 'GARDENER', 'CUSTOMER', 'SUPERVISOR', 'LABOUR'],
    };
    if (!allowedByCategory[category]?.includes(roleKey)) {
      throw new BadRequestException(`Role ${roleKey} does not belong to category ${category}.`);
    }
    if ((roleKey === 'ADMIN' || roleKey === 'MANAGER') && caller.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException('Only the Super Admin can create Admin or Manager accounts.');
    }
  }

  async sendAdminCreateOtp(caller: AuthUser, mobile: string, category?: AdminCreateCategory) {
    const cleanMobile = this.normalizeAdminCreateMobile(mobile);
    const availability = await this.checkAdminCreateMobileAvailability(cleanMobile, category);

    const isTestEnv = process.env.NODE_ENV === 'test';
    const otpCode = isTestEnv ? '123456' : randomInt(100000, 1000000).toString();
    const key = `${caller.id}:${cleanMobile}`;
    this.adminCreateOtpStore.set(key, {
      otp: otpCode,
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    });

    let waSent = false;
    if (this.whatsappBotService) {
      try {
        const waRes = await this.whatsappBotService.sendOtpMessage(cleanMobile, otpCode);
        waSent = Boolean(waRes?.success);
      } catch {
        waSent = false;
      }
    }

    return {
      success: true,
      mobile: cleanMobile,
      waSent,
      isExistingUser: availability.isExistingUser,
      existingUser: availability.existingUser,
      message: waSent
        ? `6-digit verification OTP sent to ${cleanMobile} via WhatsApp.`
        : '6-digit verification OTP generated for onboarding.',
      devOtp: isTestEnv ? otpCode : undefined,
      expiresInSeconds: 600,
    };
  }

  async verifyAdminCreateOtp(caller: AuthUser, mobile: string, otp: string, category?: AdminCreateCategory) {
    const cleanMobile = this.normalizeAdminCreateMobile(mobile);
    const key = `${caller.id}:${cleanMobile}`;
    const stored = this.adminCreateOtpStore.get(key);
    const provided = (otp || '').trim();
    const isTestEnv = process.env.NODE_ENV === 'test';

    if (!stored) {
      throw new BadRequestException('OTP not requested or expired. Please click Send OTP first.');
    }
    if (Date.now() > stored.expiresAt) {
      this.adminCreateOtpStore.delete(key);
      throw new BadRequestException('OTP has expired. Please request a fresh OTP.');
    }
    if (stored.attempts >= 5) {
      this.adminCreateOtpStore.delete(key);
      throw new BadRequestException('Too many invalid OTP attempts. Please request a fresh OTP.');
    }

    const expectedBuf = Buffer.from(stored.otp, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    const isExactMatch = expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf);
    const isMatch = isExactMatch || (isTestEnv && provided === '123456');

    if (!isMatch) {
      stored.attempts += 1;
      if (stored.attempts >= 5) {
        this.adminCreateOtpStore.delete(key);
        throw new BadRequestException('Too many invalid OTP attempts. Code invalidated; please request a fresh OTP.');
      }
      throw new BadRequestException(`Invalid OTP. ${5 - stored.attempts} attempt(s) remaining.`);
    }

    this.adminCreateOtpStore.delete(key);
    const availability = await this.checkAdminCreateMobileAvailability(cleanMobile, category);

    const otpVerificationToken = this.signAdminCreateOtpToken(caller.id, cleanMobile);
    return {
      success: true,
      verified: true,
      mobile: cleanMobile,
      otpVerificationToken,
      isExistingUser: availability.isExistingUser,
      existingUser: availability.existingUser,
      message: availability.isExistingUser
        ? `Verified! Existing account (${availability.existingUser?.name} · King ID: ${availability.existingUser?.kingId}) found. Profile prefilled to assign ${category || 'new'} role.`
        : `Mobile number ${cleanMobile} verified successfully.`,
    };
  }

  async adminCreateUser(caller: AuthUser, dto: AdminCreateUserDto) {
    this.assertAdminCreateCategoryAndRole(caller, dto.category, dto.role);
    const cleanMobile = this.normalizeAdminCreateMobile(dto.mobile);
    this.verifyAdminCreateOtpToken(dto.otpVerificationToken, caller.id, cleanMobile);
    const availability = await this.checkAdminCreateMobileAvailability(cleanMobile, dto.category, dto.role);

    const cleanEmail = dto.email?.trim() ? dto.email.trim().toLowerCase() : null;
    if (cleanEmail) {
      const emailOwner = await this.prisma.user.findFirst({
        where: {
          email: cleanEmail,
          ...(availability.existingUser ? { id: { not: availability.existingUser.id } } : {}),
          AND: [{ OR: [{ deletedAt: null }, { isPermanentlyBlocked: true }] }],
        },
        select: { id: true, isPermanentlyBlocked: true },
      });
      if (emailOwner) {
        throw new ConflictException(
          emailOwner.isPermanentlyBlocked
            ? 'This email belongs to a permanently blocked account.'
            : 'This email address is already registered with another FarmsKing account.',
        );
      }
    }

    // Resolve employer farmer if creating a Supervisor
    let employerFarmerId: string | null = null;
    if (dto.role === 'SUPERVISOR') {
      const employerQuery = dto.employerFarmerKingIdOrMobile?.trim();
      if (!employerQuery) {
        throw new BadRequestException('Employer Farmer King ID or 10-digit Mobile Number is required for Supervisor.');
      }
      const empDigits = employerQuery.replace(/\D/g, '').slice(-10);
      const employer = await this.prisma.user.findFirst({
        where: {
          deletedAt: null,
          OR: [
            { kingId: employerQuery },
            ...(empDigits.length === 10
              ? [{ mobile: empDigits }, { mobile: `+91${empDigits}` }, { mobile: { endsWith: empDigits } }]
              : []),
          ],
        },
        select: { id: true, role: true, roles: true, deactivatedRoles: true, name: true, kingId: true },
      });
      if (!employer) {
        throw new NotFoundException('Employer Farmer account not found by that King ID or Mobile Number.');
      }
      const empRoles = getActiveRolesList(employer);
      if (!empRoles.includes(Role.FARMER)) {
        throw new BadRequestException(`User ${employer.name} (${employer.kingId}) does not hold an active Farmer role.`);
      }
      employerFarmerId = employer.id;
    }

    if (dto.role === 'SELLER' && !dto.storeName?.trim()) {
      throw new BadRequestException('Store Name is required when onboarding a Seller.');
    }

    let primaryRole: Role;
    let assignedRoles: Role[];
    let advisorType: 'FARM' | 'GARDEN' | null = null;

    switch (dto.role) {
      case 'ADMIN':
      case 'MANAGER':
      case 'OPERATOR':
      case 'TECHNICAL_TRAINER':
      case 'ACCOUNTANT':
        primaryRole = dto.role as Role;
        assignedRoles = [primaryRole];
        break;
      case 'FARM_ADVISOR':
        primaryRole = Role.ADVISOR;
        assignedRoles = [Role.ADVISOR, Role.CUSTOMER];
        advisorType = 'FARM';
        break;
      case 'GARDEN_ADVISOR':
        primaryRole = Role.ADVISOR;
        assignedRoles = [Role.ADVISOR, Role.CUSTOMER];
        advisorType = 'GARDEN';
        break;
      case 'AGENT':
      case 'SELLER':
      case 'TRADER':
      case 'NURSERY_OWNER':
        primaryRole = dto.role as Role;
        assignedRoles = [primaryRole, Role.CUSTOMER];
        break;
      case 'FARMER':
      case 'GARDENER':
        primaryRole = dto.role as Role;
        assignedRoles = [Role.CUSTOMER, primaryRole];
        break;
      case 'SUPERVISOR':
        primaryRole = Role.SUPERVISOR;
        assignedRoles = [Role.SUPERVISOR, Role.CUSTOMER];
        break;
      case 'LABOUR':
        primaryRole = Role.LABOUR;
        assignedRoles = [Role.LABOUR, Role.CUSTOMER];
        break;
      case 'CUSTOMER':
      default:
        primaryRole = Role.CUSTOMER;
        assignedRoles = [Role.CUSTOMER];
        break;
    }

    const customPassword = dto.password?.trim();
    const isPasswordRole = dto.category === 'STAFF' || dto.category === 'PARTNERS';
    const plainPassword = customPassword || (isPasswordRole ? generateTempPassword() : randomBytes(24).toString('hex'));
    const passwordHash = await argon2.hash(plainPassword);
    const kingId = availability.existingUser?.kingId || (await generateUniqueKingId(this.prisma));

    const createdUser = await this.prisma.$transaction(async (tx) => {
      let user: any;
      if (availability.isExistingUser && availability.existingUser) {
        const nextRoles = Array.from(new Set([...(availability.existingUser.roles ?? []), ...assignedRoles]));
        assertRoleCombinationAllowed(nextRoles);
        const nextDeactivated = (availability.existingUser.deactivatedRoles ?? []).filter((r) => !assignedRoles.includes(r));
        const nextPrimaryRole = pickBestPrimaryRole(nextRoles);

        user = await tx.user.update({
          where: { id: availability.existingUser.id },
          data: {
            kingId,
            name: dto.name.trim(),
            ...(cleanEmail ? { email: cleanEmail, isEmailVerified: true } : {}),
            ...(dto.pincode?.trim() ? { pincode: dto.pincode.trim() } : {}),
            ...(dto.postOffice?.trim() ? { postOffice: dto.postOffice.trim() } : {}),
            ...(dto.village?.trim() ? { village: dto.village.trim() } : {}),
            ...(dto.district?.trim() ? { district: dto.district.trim() } : {}),
            ...(dto.state?.trim() ? { state: dto.state.trim() } : {}),
            ...(dto.address?.trim() ? { billPrintingAddress: dto.address.trim() } : {}),
            ...(dto.role === 'FARMER' && dto.address?.trim() ? { farmAddress: dto.address.trim() } : {}),
            ...(dto.role === 'FARMER' && dto.farmName?.trim() ? { farmName: dto.farmName.trim() } : {}),
            ...(dto.role === 'FARMER' && dto.sprayTankSizeL ? { sprayTankSizeL: dto.sprayTankSizeL } : {}),
            ...(dto.role === 'FARMER' && dto.soilType ? { soilType: dto.soilType } : {}),
            ...(dto.role === 'FARMER' && dto.waterType ? { waterType: dto.waterType } : {}),
            role: nextPrimaryRole,
            roles: nextRoles,
            deactivatedRoles: nextDeactivated,
            ...(advisorType ? { advisorType } : {}),
            ...(primaryRole === Role.ADVISOR && dto.specialization?.trim() ? { specialization: dto.specialization.trim() } : {}),
            ...(primaryRole === Role.ADVISOR && dto.qualification?.trim() ? { qualification: dto.qualification.trim() } : {}),
            ...(primaryRole === Role.ADVISOR && dto.yearsExperience !== undefined ? { yearsExperience: dto.yearsExperience } : {}),
            ...(primaryRole === Role.ADVISOR && dto.doctorConsultationFee !== undefined ? { doctorConsultationFee: dto.doctorConsultationFee } : {}),
            ...(primaryRole === Role.ADVISOR && dto.bio?.trim() ? { bio: dto.bio.trim() } : {}),
            ...(dto.panNumber?.trim() ? { panNumber: dto.panNumber.trim().toUpperCase() } : {}),
            ...(dto.upiId?.trim() ? { upiId: dto.upiId.trim() } : {}),
            ...(dto.alternativeMobile?.trim() ? { alternativeMobile: dto.alternativeMobile.trim() } : {}),
            ...(dto.bankAccountHolderName?.trim() ? { bankAccountHolderName: dto.bankAccountHolderName.trim() } : {}),
            ...(dto.bankAccountNumber?.trim() ? { bankAccountNumber: dto.bankAccountNumber.trim() } : {}),
            ...(dto.bankIfsc?.trim() ? { bankIfsc: dto.bankIfsc.trim().toUpperCase() } : {}),
            ...(employerFarmerId ? { employerFarmerId } : {}),
            ...(primaryRole === Role.SUPERVISOR
              ? {
                  supervisorPermissions: [
                    SupervisorPermission.MANAGE_SPRAY_SCHEDULE,
                    SupervisorPermission.MANAGE_LABOUR_EXPENSES,
                    SupervisorPermission.CROP_DOCTOR_CHAT,
                    SupervisorPermission.MANAGE_HARVEST_SALES,
                  ],
                }
              : {}),
            ...(isPasswordRole || customPassword ? { passwordHash } : {}),
            isPhoneVerified: true,
          },
          select: SAFE_USER_SELECT,
        });
      } else {
        user = await tx.user.create({
          data: {
            kingId,
            mobile: cleanMobile,
            passwordHash,
            name: dto.name.trim(),
            email: cleanEmail,
            isPhoneVerified: true,
            isEmailVerified: Boolean(cleanEmail),
            pincode: dto.pincode?.trim() || null,
            postOffice: dto.postOffice?.trim() || null,
            village: dto.village?.trim() || null,
            district: dto.district?.trim() || null,
            state: dto.state?.trim() || null,
            billPrintingAddress: dto.address?.trim() || null,
            farmAddress: dto.role === 'FARMER' ? (dto.address?.trim() || null) : null,
            farmName: dto.role === 'FARMER' ? (dto.farmName?.trim() || null) : null,
            sprayTankSizeL: dto.role === 'FARMER' ? (dto.sprayTankSizeL ?? null) : null,
            soilType: dto.role === 'FARMER' ? (dto.soilType ?? null) : null,
            waterType: dto.role === 'FARMER' ? (dto.waterType ?? null) : null,
            role: primaryRole,
            roles: assignedRoles,
            advisorType,
            specialization: primaryRole === Role.ADVISOR ? (dto.specialization?.trim() || null) : null,
            qualification: primaryRole === Role.ADVISOR ? (dto.qualification?.trim() || null) : null,
            yearsExperience: primaryRole === Role.ADVISOR ? (dto.yearsExperience ?? null) : null,
            doctorConsultationFee: primaryRole === Role.ADVISOR ? (dto.doctorConsultationFee ?? null) : null,
            bio: primaryRole === Role.ADVISOR ? (dto.bio?.trim() || null) : null,
            panNumber: dto.panNumber?.trim().toUpperCase() || null,
            upiId: dto.upiId?.trim() || null,
            alternativeMobile: dto.alternativeMobile?.trim() || null,
            bankAccountHolderName: dto.bankAccountHolderName?.trim() || null,
            bankAccountNumber: dto.bankAccountNumber?.trim() || null,
            bankIfsc: dto.bankIfsc?.trim().toUpperCase() || null,
            employerFarmerId,
            supervisorPermissions:
              primaryRole === Role.SUPERVISOR
                ? [
                    SupervisorPermission.MANAGE_SPRAY_SCHEDULE,
                    SupervisorPermission.MANAGE_LABOUR_EXPENSES,
                    SupervisorPermission.CROP_DOCTOR_CHAT,
                    SupervisorPermission.MANAGE_HARVEST_SALES,
                  ]
                : [],
            termsAcceptedAt: new Date(),
            privacyPolicyVersion: '2026.11',
          },
          select: SAFE_USER_SELECT,
        });
      }

      if (primaryRole === Role.FARMER) {
        await tx.farmerPlan.upsert({
          where: { farmerId: user.id },
          create: {
            farmerId: user.id,
            plan: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? FarmerSubscriptionPlan.VIP : FarmerSubscriptionPlan.FREE,
            startDate: new Date(),
            endDate: new Date() <= new Date('2026-12-12T18:29:59.999Z') ? new Date('2026-12-12T18:29:59.999Z') : null,
          },
          update: {},
        });
      } else if (primaryRole === Role.GARDENER) {
        await tx.gardenerPlan.upsert({
          where: { gardenerId: user.id },
          create: { gardenerId: user.id },
          update: {},
        });
      } else if (primaryRole === Role.SELLER) {
        const rawBase =
          (dto.storeName || dto.name || 'seller-store')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 32) || 'farmsking-store';
        const slug = `${rawBase}-${randomBytes(3).toString('hex')}`;
        await tx.sellerStore.create({
          data: {
            sellerId: user.id,
            storeName: dto.storeName!.trim(),
            slug,
            sellerType: dto.sellerType || SellerType.COMMERCIAL,
            legalName: dto.name.trim(),
            gstin: dto.gstin?.trim().toUpperCase() || null,
            panNumber: dto.panNumber?.trim().toUpperCase() || null,
            upiId: dto.upiId?.trim() || null,
            kycStatus: SellerKycStatus.VERIFIED,
            kycVerifiedAt: new Date(),
            kycVerifiedById: caller.id,
            bankAccountNo: dto.bankAccountNumber?.trim() || null,
            bankIfsc: dto.bankIfsc?.trim().toUpperCase() || null,
            bankBeneficiaryName: dto.bankAccountHolderName?.trim() || null,
            pickupAddress: dto.address?.trim() || null,
            pickupCity: dto.district?.trim() || null,
            pickupState: dto.state?.trim() || null,
            pickupPincode: dto.pincode?.trim() || null,
            sellerAgreementAcceptedAt: new Date(),
            sellerAgreementVersion: '2026.11',
          },
        });
      }

      // Auto-convert matching VerifiedSignupLead if user had verified OTP earlier in OTP Follow-Ups
      if (tx.verifiedSignupLead?.findUnique && tx.verifiedSignupLead?.update) {
        const existingLead = await tx.verifiedSignupLead.findUnique({ where: { mobile: cleanMobile } });
        if (existingLead) {
          await tx.verifiedSignupLead.update({
            where: { id: existingLead.id },
            data: {
              status: VerifiedLeadStatus.CONVERTED_BY_ADMIN,
              convertedUserId: user.id,
              convertedById: caller.id,
              convertedAt: new Date(),
              intendedRole: primaryRole,
              capturedName: user.name,
              capturedEmail: user.email,
              pincode: user.pincode,
              district: user.district,
              state: user.state,
              village: user.village,
            },
          });
        }
      }

      await tx.isoAuditLog?.create({
        data: {
          action: 'ADMIN_CREATED_USER_WITH_OTP',
          actorId: caller.id,
          actorName: caller.name,
          details: {
            createdUserId: user.id,
            kingId: user.kingId,
            mobile: cleanMobile,
            category: dto.category,
            role: dto.role,
          },
        },
      });

      return user;
    });

    try {
      await provisionInviteCoupon(this.prisma, createdUser.id);
    } catch {}
    if (dto.category !== 'STAFF') {
      try {
        await this.walletService.ensureWelcomeBonus(createdUser.id);
      } catch {}
    }
    try {
      await this.notificationsService.create(
        createdUser.id,
        NotificationType.SYSTEM,
        'Welcome to FarmsKing!',
        `Hello ${createdUser.name}! Your FarmsKing (${dto.role.replace(/_/g, ' ')}) account is now active. King ID: ${createdUser.kingId}.`,
      );
    } catch {}

    this.whatsappBotService
      ?.sendDirectTextMessage(
        cleanMobile,
        `🌾 *Welcome to FarmsKing!* 🙏✨\n\nHello *${createdUser.name}*,\nYour FarmsKing *${dto.role.replace(/_/g, ' ')}* account has been activated by Admin!\n\n🔑 *King ID:* ${createdUser.kingId}\n📱 *Mobile:* ${cleanMobile}${isPasswordRole && !customPassword ? `\n🔐 *Temporary Password:* ${plainPassword}` : ''}\n\nVisit https://farmsking.in to get started.\n\n- FARMSKING TECHNOLOGIES PRIVATE LIMITED`,
      )
      .catch(() => {});

    this.whatsappGroupSyncService
      ?.autoAddNewUser(createdUser.id, cleanMobile, createdUser.name)
      .catch(() => {});

    return {
      success: true,
      user: createdUser,
      tempPassword: isPasswordRole && !customPassword ? plainPassword : null,
      message: `${createdUser.name} created successfully with King ID ${createdUser.kingId}.`,
    };
  }
}

