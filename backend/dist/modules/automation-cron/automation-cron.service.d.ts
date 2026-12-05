import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { KingConnectService } from '../king-connect/king-connect.service';
import { MediaStoreService } from '../media-store/media-store.service';
import { WalletService } from '../wallet/wallet.service';
export declare class AutomationCronService {
    private readonly prisma;
    private readonly notificationsService;
    private readonly kingConnectService?;
    private readonly mediaStoreService?;
    private readonly walletService?;
    private readonly logger;
    constructor(prisma: PrismaService, notificationsService: NotificationsService, kingConnectService?: KingConnectService | undefined, mediaStoreService?: MediaStoreService | undefined, walletService?: WalletService | undefined);
    handlePlanExpiryAndWarnings(): Promise<void>;
    handleDoctorSlaOverdue(): Promise<void>;
    handlePayoutHoldRelease(): Promise<void>;
    handleKingConnectExpiry(): Promise<void>;
    handleMediaStoreCleanup(): Promise<void>;
}
