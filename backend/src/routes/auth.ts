import { FastifyInstance, FastifyPluginOptions } from 'fastify';
import prisma from '../utils/prisma';

import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { setSessionCookies, clearSessionCookies, getSessionToken, hasValidCsrf } from '../utils/session';



const loginSchema = z.object({
    username: z.string(),
    password: z.string(),
});

export default async function authRoutes(fastify: FastifyInstance, options: FastifyPluginOptions) {
    fastify.post('/login', {
        config: {
            rateLimit: {
                max: 10,
                timeWindow: '1 minute',
                errorResponseBuilder: () => ({
                    statusCode: 429,
                    error: 'Troppi tentativi di accesso. Riprova tra un minuto.'
                })
            }
        }
    }, async (request, reply) => {
        try {
            const { username, password } = loginSchema.parse(request.body);

            const providedUsername = username.toLowerCase().trim();

            // 1) Tentativo login ADMIN (solo se le variabili sono configurate)
            const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
            const adminPassword = process.env.ADMIN_PASSWORD || '';
            const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH || '';
            const adminPasswordOk = adminPasswordHash
                ? await bcrypt.compare(password, adminPasswordHash)
                : (!!adminPassword && password === adminPassword);

            if (adminEmail && (adminPassword || adminPasswordHash)) {
                if ((providedUsername === adminEmail || providedUsername === 'admin') && adminPasswordOk) {
                    const token = fastify.jwt.sign(
                        { role: 'admin', email: adminEmail },
                        { expiresIn: '8h' }
                    );
                    setSessionCookies(reply, token, 8*60*60);
                    return { user: { role: 'admin', email: adminEmail } };
                }
            } else {
                console.warn('[AUTH] Credenziali admin non configurate. Login admin disabilitato.');
            }

            // 2) Tentativo login AGENZIA
            const agency = await prisma.agency.findFirst({
                where: {
                    loginEmail: providedUsername,
                },
            });

            if (agency) {
                const ok = agency.active && await bcrypt.compare(password, agency.passwordHash);
                if (ok) {
                    const token = fastify.jwt.sign(
                        {
                            role: 'agency',
                            agencyId: agency.id,
                            email: agency.loginEmail,
                            name: agency.name,
                        },
                        { expiresIn: '12h' }
                    );
                    setSessionCookies(reply, token, 12*60*60);
                    return { user: { role: 'agency', agencyId: agency.id, email: agency.loginEmail, name: agency.name } };
                }
            }

            reply.code(401).send({ error: 'Credenziali non valide' });
        } catch (e) {
            reply.code(400).send({ error: 'Input non valido' });
        }
    });

    const authenticate = async (request:any, reply:any) => {
        try {
            const cookieToken = getSessionToken(request);
            if (cookieToken) request.user = fastify.jwt.verify(cookieToken);
            else await request.jwtVerify();
        } catch { reply.code(401).send({ error: 'Unauthorized' }); }
    };
    fastify.get('/me', { preValidation: [authenticate] }, async (request:any) => ({ user: request.user }));
    fastify.post('/logout', { preValidation: [authenticate] }, async (request:any, reply:any) => {
        if (getSessionToken(request) && !hasValidCsrf(request)) return reply.code(403).send({ error: 'CSRF token mancante o non valido' });
        clearSessionCookies(reply);
        return { ok: true };
    });
}
