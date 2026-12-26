import { join } from 'path';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';
import { PrismaService } from './modules/prisma/prisma.service';
import { Role } from '@prisma/client';
import * as argon2 from 'argon2';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import { SentryFilter } from './common/filters/sentry.filter';
import { HttpAdapterHost } from '@nestjs/core';

// A client disconnecting mid-request (common behind tunnels/proxies, or a mobile device losing
// signal) fires a raw socket 'error' event with no listener attached, which Node treats as an
// uncaught exception and crashes the whole process. Log and keep running instead of dying on it.
process.on('uncaughtException', (err: NodeJS.ErrnoException) => {
  if (err.code === 'ECONNRESET' || err.code === 'EPIPE') {
    // eslint-disable-next-line no-console
    console.warn(`[uncaughtException] Ignored transient connection error: ${err.code}`);
    return;
  }
  // eslint-disable-next-line no-console
  console.error('[uncaughtException] Unexpected error:', err);
  process.exit(1);
});

import { json, urlencoded } from 'express';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);

  const sentryDsn = configService.get<string>('SENTRY_DSN');
  if (sentryDsn) {
    Sentry.init({
      dsn: sentryDsn,
      integrations: [nodeProfilingIntegration()],
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    });
    Logger.log('Sentry initialized for error tracking', 'Bootstrap');
  } else {
    Logger.warn('SENTRY_DSN not provided, Sentry error tracking is disabled.', 'Bootstrap');
  }

  const apiPrefix = configService.get<string>('API_PREFIX', '/api/v1');
  const port = parseInt(configService.get<string>('PORT', '3000'), 10);
  const host = configService.get<string>('HOST', '0.0.0.0');
  const corsOrigins = configService.get<string>('CORS_ORIGINS', '');

  app.use(
    json({
      limit: '50mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(urlencoded({ limit: '50mb', extended: true }));
  app.setGlobalPrefix(apiPrefix);
  const staticUploadsOptions = {
    maxAge: '30d',
    immutable: true,
    etag: true,
    setHeaders: (res: any) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Accept-Ranges', 'bytes');
    },
  };
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads/',
    ...staticUploadsOptions,
  });
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/api/uploads/',
    ...staticUploadsOptions,
  });
  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/api/v1/uploads/',
    ...staticUploadsOptions,
  });
  
  // Serve public HTML landing page at root route
  app.useStaticAssets(join(process.cwd(), 'public'), {
    prefix: '/',
  });

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression({ level: 6, threshold: 256 }));
  const isProd = process.env.NODE_ENV === 'production';
  const defaultOrigins: Array<string | RegExp> = isProd
    ? ['https://farmsking.in', 'https://admin.farmsking.in']
    : [
        'https://farmsking.in',
        'https://admin.farmsking.in',
        'http://localhost:8081',
        'http://localhost:8082',
        'http://localhost:3000',
        /^http:\/\/localhost:\d+$/,
        /^http:\/\/127\.0\.0\.1:\d+$/,
        /^http:\/\/192\.168\.\d+\.\d+:\d+$/,
      ];
  const allowedOrigins =
    corsOrigins === '*'
      ? true
      : corsOrigins
      ? Array.from(
          new Set([
            ...corsOrigins.split(',').map((o) => o.trim()).filter(Boolean),
            'https://admin.farmsking.in',
            ...(isProd ? [] : ['http://localhost:8082']),
          ]),
        )
      : defaultOrigins;
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: false,
      skipMissingProperties: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new SentryFilter(httpAdapter));



  // Set up Swagger API Documentation (disabled in production unless explicitly opted in)
  if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('FarmsKing API')
      .setDescription('FarmsKing Backend API Documentation')
      .setVersion('2.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  Logger.log(`Attempting to start server on ${host}:${port}`, 'Bootstrap');
  
  // Start the server
  try {
    await app.listen(port, host);
    Logger.log(`==========================================================`, 'Bootstrap');
    Logger.log(`🚀 FarmsKing API Server is running on: http://${host}:${port}`, 'Bootstrap');
  } catch (error) {
    Logger.error(`Error starting server: ${error}`, 'Bootstrap');
  }
}
bootstrap();
