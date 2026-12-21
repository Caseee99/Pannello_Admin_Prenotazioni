import "dotenv/config";
import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import authRoutes from './routes/auth';
import locationRoutes from './routes/locations';
import driverRoutes from './routes/drivers';
import fareRoutes from './routes/fares';
import bookingRoutes from './routes/bookings';
import reportRoutes from './routes/reports';
import agencyRoutes from './routes/agencies';
import { pushRoutes } from './routes/pushRoutes';
import { z } from 'zod';
import rateLimit from '@fastify/rate-limit';
import { getSessionToken, hasValidCsrf, isMutating } from './utils/session';
import prisma from './utils/prisma';
import { listAudit, recordAudit, systemRuntime } from './services/auditService';


const buildServer = async (): Promise<FastifyInstance> => {
    const server = Fastify({
        logger: true, bodyLimit: 10*1024*1024, // PDF Gogò in base64
    });

    const allowedOrigins = (process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || 'https://pannello-admin-prenotazioni.vercel.app,http://localhost:5173').split(',').map((o) => o.trim()).filter(Boolean);
    await server.register(cors, { origin: allowedOrigins, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'], credentials: true });
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) throw new Error('JWT_SECRET non configurato');
    await server.register(jwt, { secret: jwtSecret });
    server.addHook('onSend', async (_request, reply) => {
        reply.header('X-Content-Type-Options', 'nosniff');
        reply.header('X-Frame-Options', 'DENY');
        reply.header('Referrer-Policy', 'no-referrer');
        reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
        reply.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
        if (process.env.NODE_ENV === 'production') reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    });



    await server.register(rateLimit, {
        global: false
    });

    // Health check
    server.get('/health', async (request, reply) => {
        return { status: 'OK', message: 'Backend is running', version: '1.0.1-' + new Date().toISOString() };
    });
    // Audit delle mutazioni autenticate: solo metodo/path/stato/ruolo, mai body o query.
    server.addHook('onResponse', async (request, reply) => {
        const user:any=(request as any).user;
        const path=(request.raw.url||'').split('?')[0];
        if(user && ['POST','PUT','PATCH','DELETE'].includes(request.method) && path.startsWith('/api/') && !path.startsWith('/api/push/cron-')){
            recordAudit({actorRole:user.role||'unknown',agencyId:user.agencyId||null,action:request.method,path,statusCode:reply.statusCode});
        }
    });



    // Public Routes
    server.register(authRoutes, { prefix: '/api/auth' });

    // Applica JWT middleware per le route protette
    server.register(async (protectedRoutes) => {
        protectedRoutes.addHook('preValidation', async (request, reply) => {
            // Permetti chiamate pubbliche agli endpoint cron esterni (autenticati tramite CRON_SECRET)
            // e alla chiave pubblica VAPID necessaria per la sottoscrizione push
            const rawUrl = request.raw.url || request.url || '';
            const path = rawUrl.split('?')[0];
            if (path.startsWith('/api/push/cron-') || path === '/api/push/vapid-public-key') {
                return;
            }

            try {
                const cookieToken = getSessionToken(request);
                if (cookieToken) {
                    (request as any).user = protectedRoutes.jwt.verify(cookieToken);
                    if (isMutating(request.method) && !hasValidCsrf(request)) {
                        return reply.code(403).send({ error: 'CSRF token mancante o non valido' });
                    }
                } else {
                    // Fallback Bearer temporaneo per client API esistenti; il frontend usa solo cookie.
                    await request.jwtVerify();
                }
            } catch (err: any) {
                return reply.code(401).send({ error: 'Unauthorized' });
            }
        });

        protectedRoutes.register(locationRoutes, { prefix: '/api/locations' });
        protectedRoutes.register(driverRoutes, { prefix: '/api/drivers' });
        protectedRoutes.register(fareRoutes, { prefix: '/api/fares' });
        protectedRoutes.register(bookingRoutes, { prefix: '/api/bookings' });
        protectedRoutes.register(reportRoutes, { prefix: '/api/reports' });
        protectedRoutes.register(agencyRoutes, { prefix: '/api/agencies' });
        protectedRoutes.register(pushRoutes, { prefix: '/api/push' });
        // Salute operativa (solo admin): DB, cron ultimi run noti, push, audit recente.
        protectedRoutes.get('/api/system/health', async (request:any, reply:any) => {
            if(request.user?.role!=='admin') return reply.code(403).send({error:'Solo admin'});
            let db='OK'; const t0=Date.now();
            try{ await prisma.$queryRaw`SELECT 1`; }catch{ db='ERROR'; }
            let pushSubscriptions:number|null=null;
            try{ pushSubscriptions=await prisma.pushSubscription.count(); }catch{ pushSubscriptions=null; }
            return { backend:'OK', database:db, databaseMs:Date.now()-t0, pushSubscriptions,
              cronSecretConfigured: !!process.env.CRON_SECRET, vapidConfigured: !!(process.env.VAPID_PUBLIC_KEY&&process.env.VAPID_PRIVATE_KEY),
              ...systemRuntime(), audit:listAudit(30) };
        });
    });

    server.setErrorHandler((error, request, reply) => {
        server.log.error(error, '[GLOBAL ERROR]');
        const status = (error as any).statusCode && (error as any).statusCode < 500 ? (error as any).statusCode : 500;
        reply.status(status).send({ error: status === 500 ? 'Internal Server Error' : error.message });
    });

    return server;
};

export default buildServer;
