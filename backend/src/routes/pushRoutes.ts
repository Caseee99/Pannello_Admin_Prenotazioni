import { FastifyInstance } from 'fastify';
import {
  getVapidPublicKey,
  saveSubscription,
  removeSubscription,
  broadcastNotification,
  sendDailyMorningDigest,
  sendUpcomingBookingAlerts,
} from '../services/pushNotificationService';
import { z } from 'zod';
import { timingSafeEqual } from 'crypto';
import { recordCronRun } from '../services/auditService';
const requireAdmin=(request:any,reply:any)=>{const u=request.user as any; if(!u||u.role!=='admin'){reply.code(403).send({error:'Forbidden'});return false;} return true;};
const validCronSecret=(provided:string)=>{const expected=(process.env.CRON_SECRET||'').trim(); if(!expected||!provided) return false; const a=Buffer.from(provided),b=Buffer.from(expected); return a.length===b.length && timingSafeEqual(a,b);};

const SubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string(),
    auth: z.string(),
  }),
});

export async function pushRoutes(fastify: FastifyInstance) {
  // Ottieni la chiave pubblica VAPID per la sottoscrizione nel browser
  fastify.get('/vapid-public-key', async (_request, reply) => {
    return reply.send({ publicKey: getVapidPublicKey() });
  });

  // Salva sottoscrizione dispositivo
  fastify.post('/subscribe', async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    try {
      const parseResult = SubscribeSchema.safeParse(request.body);
      if (!parseResult.success) {
        return reply.status(400).send({ error: 'Payload sottoscrizione non valido', details: 'Payload non valido' });
      }

      const userAgent = request.headers['user-agent'] as string | undefined;

      await saveSubscription({
        endpoint: parseResult.data.endpoint,
        keys: parseResult.data.keys,
        userAgent,
      });

      return reply.send({ success: true, message: 'Dispositivo iscritto con successo alle notifiche push.' });
    } catch (err: any) {
      console.error('[PushRoutes] Errore salvataggio sottoscrizione:', err.message);
      return reply.status(500).send({
        success: false,
        error: 'Errore interno',
      });
    }
  });

  // Rimuovi sottoscrizione dispositivo
  fastify.post('/unsubscribe', async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    try {
      const { endpoint } = request.body as { endpoint?: string };
      if (!endpoint) {
        return reply.status(400).send({ error: 'Endpoint mancante' });
      }

      await removeSubscription(endpoint);
      return reply.send({ success: true, message: 'Dispositivo rimosso dalle notifiche push.' });
    } catch (err: any) {
      console.error('[PushRoutes] Errore rimozione sottoscrizione:', err.message);
      return reply.status(500).send({
        success: false,
        error: 'Errore interno',
      });
    }
  });

  // Invia notifica di prova immediata
  fastify.post('/test', async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    try {
      const result = await broadcastNotification({
        title: '🔔 Test Notifica Push Admin',
        body: 'Le notifiche su questo dispositivo funzionano alla perfezione!',
        url: '/',
      });

      if (result.successCount === 0 && result.failureCount === 0) {
        return reply.status(400).send({
          success: false,
          error: 'Nessun dispositivo registrato. Clicca prima su "Attiva Notifiche su questo iPhone/Dispositivo".',
          details: result,
        });
      }

      if (result.successCount === 0 && result.failureCount > 0) {
        return reply.status(400).send({
          success: false,
          error: 'Invio fallito. Le credenziali del dispositivo sono scadute o cambiate. Prova a cliccare su "Disattiva Notifiche" e poi "Attiva Notifiche".',
          details: result,
        });
      }

      return reply.send({
        success: true,
        message: `Notifica di prova inviata con successo (${result.successCount} dispositivo/i).`,
        details: result,
      });
    } catch (err: any) {
      console.error('[PushRoutes] Errore invio notifica di prova:', err.message);
      return reply.status(500).send({
        success: false,
        error: 'Errore interno',
      });
    }
  });

  // Invia manualmente il riepilogo del mattino per test immediato
  fastify.post('/test-daily', async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    try {
      const result = await sendDailyMorningDigest();

      if (result.successCount === 0 && result.failureCount === 0) {
        return reply.status(400).send({
          success: false,
          error: 'Nessun dispositivo registrato. Clicca prima su "Attiva Notifiche su questo iPhone/Dispositivo".',
          details: result,
        });
      }

      if (result.successCount === 0 && result.failureCount > 0) {
        return reply.status(400).send({
          success: false,
          error: 'Invio fallito. Le credenziali del dispositivo sono scadute o cambiate. Prova a cliccare su "Disattiva Notifiche" e poi "Attiva Notifiche".',
          details: result,
        });
      }

      return reply.send({
        success: true,
        message: `Riepilogo del mattino inviato con successo (${result.successCount} dispositivo/i).`,
        details: result,
      });
    } catch (err: any) {
      console.error('[PushRoutes] Errore invio riepilogo del mattino:', err.message);
      return reply.status(500).send({
        success: false,
        error: 'Errore interno',
      });
    }
  });

  // ─── CRON ESTERNO: Notifica del Mattino ────────────────────────────────────
  // Configurare su cron-job.org:
  //   URL:    GET https://<backend-url>/api/push/cron-morning?secret=<CRON_SECRET>
  //   Orario: Ogni giorno alle 08:00 (Europe/Rome = UTC+2 in estate → 06:00 UTC)
  fastify.route({
    method: ['GET', 'POST'],
    url: '/cron-morning',
    handler: async (request, reply) => {
      const secretParam = (request.query as any)?.secret;
      const secretHeader = request.headers['x-cron-secret'];
      const secretProvided = String(secretHeader || secretParam || '').trim();
      if (!validCronSecret(secretProvided)) {
        console.warn('[PushRoutes] Tentativo cron-morning non autorizzato (secret errato o assente)');
        return reply.status(401).send({ error: 'Unauthorized: Secret Cron non valido' });
      }

      try {
        console.log('[PushRoutes] Esecuzione cron-morning avviata da cron esterno...');
        const result = await sendDailyMorningDigest(); recordCronRun('cron-morning',true,`${result.successCount} inviate`);
        return reply.send({
          success: true,
          message: `Cron notifica mattino eseguito (${result.successCount} notifiche inviate)`,
          details: result,
        });
      } catch (err: any) {
        console.error('[PushRoutes] Errore esecuzione cron-morning:', err.message);
        return reply.status(500).send({ error: 'Errore interno' });
      }
    },
  });

  // ─── CRON ESTERNO: Alert Prenotazioni Imminenti ─────────────────────────────
  // Configurare su cron-job.org:
  //   URL:    GET https://<backend-url>/api/push/cron-upcoming?secret=<CRON_SECRET>
  //   Orario: Ogni 30 minuti (es. */30 * * * *)
  // Notifica se c'è una corsa nella prossima ora (finestra 50-70 min per evitare duplicati).
  fastify.route({
    method: ['GET', 'POST'],
    url: '/cron-upcoming',
    handler: async (request, reply) => {
      const secretParam = (request.query as any)?.secret;
      const secretHeader = request.headers['x-cron-secret'];
      const secretProvided = String(secretHeader || secretParam || '').trim();
      if (!validCronSecret(secretProvided)) {
        console.warn('[PushRoutes] Tentativo cron-upcoming non autorizzato (secret errato o assente)');
        return reply.status(401).send({ error: 'Unauthorized: Secret Cron non valido' });
      }

      try {
        console.log('[PushRoutes] Esecuzione cron-upcoming avviata da cron esterno...');
        const result = await sendUpcomingBookingAlerts(); recordCronRun('cron-upcoming',true,`${result.notified} alert`);
        return reply.send({
          success: true,
          message: result.notified > 0
            ? `Alert imminenti inviati: ${result.notified} notifica/e.`
            : 'Nessuna corsa imminente nella prossima ora.',
          details: result,
        });
      } catch (err: any) {
        console.error('[PushRoutes] Errore esecuzione cron-upcoming:', err.message);
        return reply.status(500).send({ error: 'Errore interno' });
      }
    },
  });
}
