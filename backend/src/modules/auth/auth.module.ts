import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

import { WhatsappBotModule } from '../whatsapp/whatsapp.module';

import { AppSettingsModule } from '../app-settings/app-settings.module';
import { WalletModule } from '../wallet/wallet.module';
import { UploadsModule } from '../uploads/uploads.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReferralsModule } from '../referrals/referrals.module';

import { UserSessionService } from './user-session.service';

@Module({
  imports: [
    PassportModule,
    WhatsappBotModule,
    AppSettingsModule,
    WalletModule,
    UploadsModule,
    NotificationsModule,
    ReferralsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtModuleOptions => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: configService.get<string>('JWT_EXPIRATION', '7d') as NonNullable<
            JwtModuleOptions['signOptions']
          >['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, UserSessionService],
  exports: [JwtModule, UserSessionService],
})
export class AuthModule {}
