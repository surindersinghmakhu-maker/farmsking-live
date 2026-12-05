import { PrismaService } from '../prisma/prisma.service';
import { AppSettingsService } from '../app-settings/app-settings.service';
import { AuthUser } from '../../common/types/auth-user.type';
export declare class SatelliteService {
    private readonly prisma;
    private readonly appSettingsService;
    constructor(prisma: PrismaService, appSettingsService: AppSettingsService);
    getPlotSatelliteHealth(user: AuthUser, plotId: string): Promise<{
        id: string;
        createdAt: Date;
        plotId: string;
        healthStatus: string;
        scanDate: Date;
        meanNdvi: number;
        tileLayerUrl: string;
        redZoneAlerts: import("@prisma/client/runtime/library").JsonValue | null;
    }>;
}
