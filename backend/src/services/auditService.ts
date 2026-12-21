// Audit operativo senza migrazione: buffer in memoria (ultimi eventi del processo).
// La persistenza storica richiede una tabella AuditLog con migrazione separata approvata.
// Non registrare body, query con secret, telefoni/email o altri dati personali.
export type AuditEvent = {
  at: string;
  actorRole: string;
  agencyId?: string | null;
  action: string;
  path: string;
  statusCode: number;
};
const MAX = 200;
const events: AuditEvent[] = [];
const startedAt = new Date();
const cronRuns: Record<string, { at: string; ok: boolean; detail?: string }> = {};

export function recordAudit(e: Omit<AuditEvent, 'at'>) {
  events.unshift({ ...e, at: new Date().toISOString() });
  if (events.length > MAX) events.length = MAX;
}
export function listAudit(limit = 50): AuditEvent[] {
  return events.slice(0, Math.min(Math.max(limit, 1), MAX));
}
export function recordCronRun(name: string, ok: boolean, detail?: string) {
  cronRuns[name] = { at: new Date().toISOString(), ok, detail };
}
export function systemRuntime() {
  return {
    startedAt: startedAt.toISOString(),
    uptimeSeconds: Math.floor((Date.now() - startedAt.getTime()) / 1000),
    cron: { ...cronRuns },
    auditBuffered: events.length,
    auditPersistence: 'memory-only: tabella AuditLog richiede migrazione separata',
  };
}
// Solo per test
export function __resetAuditForTests() { events.length = 0; for (const k of Object.keys(cronRuns)) delete cronRuns[k]; }
