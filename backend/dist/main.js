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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const path_1 = require("path");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const config_1 = require("@nestjs/config");
const swagger_1 = require("@nestjs/swagger");
const helmet_1 = __importDefault(require("helmet"));
const compression_1 = __importDefault(require("compression"));
const app_module_1 = require("./app.module");
const Sentry = __importStar(require("@sentry/node"));
const profiling_node_1 = require("@sentry/profiling-node");
const sentry_filter_1 = require("./common/filters/sentry.filter");
const core_2 = require("@nestjs/core");
process.on('uncaughtException', (err) => {
    if (err.code === 'ECONNRESET' || err.code === 'EPIPE') {
        console.warn(`[uncaughtException] Ignored transient connection error: ${err.code}`);
        return;
    }
    console.error('[uncaughtException] Unexpected error:', err);
    process.exit(1);
});
const express_1 = require("express");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    const configService = app.get(config_1.ConfigService);
    const sentryDsn = configService.get('SENTRY_DSN');
    if (sentryDsn) {
        Sentry.init({
            dsn: sentryDsn,
            integrations: [(0, profiling_node_1.nodeProfilingIntegration)()],
            tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
        });
        common_1.Logger.log('Sentry initialized for error tracking', 'Bootstrap');
    }
    else {
        common_1.Logger.warn('SENTRY_DSN not provided, Sentry error tracking is disabled.', 'Bootstrap');
    }
    const apiPrefix = configService.get('API_PREFIX', '/api/v1');
    const port = parseInt(configService.get('PORT', '3000'), 10);
    const host = configService.get('HOST', '0.0.0.0');
    const corsOrigins = configService.get('CORS_ORIGINS', '');
    app.use((0, express_1.json)({
        limit: '50mb',
        verify: (req, _res, buf) => {
            req.rawBody = buf;
        },
    }));
    app.use((0, express_1.urlencoded)({ limit: '50mb', extended: true }));
    app.setGlobalPrefix(apiPrefix);
    const staticUploadsOptions = {
        maxAge: '30d',
        immutable: true,
        etag: true,
        setHeaders: (res) => {
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            res.setHeader('Accept-Ranges', 'bytes');
        },
    };
    app.useStaticAssets((0, path_1.join)(process.cwd(), 'uploads'), {
        prefix: '/uploads/',
        ...staticUploadsOptions,
    });
    app.useStaticAssets((0, path_1.join)(process.cwd(), 'uploads'), {
        prefix: '/api/uploads/',
        ...staticUploadsOptions,
    });
    app.useStaticAssets((0, path_1.join)(process.cwd(), 'uploads'), {
        prefix: '/api/v1/uploads/',
        ...staticUploadsOptions,
    });
    app.useStaticAssets((0, path_1.join)(process.cwd(), 'public'), {
        prefix: '/',
    });
    app.use((0, helmet_1.default)({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
    app.use((0, compression_1.default)({ level: 6, threshold: 256 }));
    const isProd = process.env.NODE_ENV === 'production';
    const defaultOrigins = isProd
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
    const allowedOrigins = corsOrigins === '*'
        ? true
        : corsOrigins
            ? Array.from(new Set([
                ...corsOrigins.split(',').map((o) => o.trim()).filter(Boolean),
                'https://admin.farmsking.in',
                ...(isProd ? [] : ['http://localhost:8082']),
            ]))
            : defaultOrigins;
    app.enableCors({
        origin: allowedOrigins,
        credentials: true,
    });
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        forbidUnknownValues: false,
        skipMissingProperties: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
    }));
    const { httpAdapter } = app.get(core_2.HttpAdapterHost);
    app.useGlobalFilters(new sentry_filter_1.SentryFilter(httpAdapter));
    if (process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true') {
        const swaggerConfig = new swagger_1.DocumentBuilder()
            .setTitle('FarmsKing API')
            .setDescription('FarmsKing Backend API Documentation')
            .setVersion('2.0')
            .addBearerAuth()
            .build();
        const document = swagger_1.SwaggerModule.createDocument(app, swaggerConfig);
        swagger_1.SwaggerModule.setup('api/docs', app, document);
    }
    common_1.Logger.log(`Attempting to start server on ${host}:${port}`, 'Bootstrap');
    try {
        await app.listen(port, host);
        common_1.Logger.log(`==========================================================`, 'Bootstrap');
        common_1.Logger.log(`🚀 FarmsKing API Server is running on: http://${host}:${port}`, 'Bootstrap');
    }
    catch (error) {
        common_1.Logger.error(`Error starting server: ${error}`, 'Bootstrap');
    }
}
bootstrap();
//# sourceMappingURL=main.js.map