import { test, expect, describe } from 'vitest';
import { recordAudit, listAudit, recordCronRun, systemRuntime, __resetAuditForTests } from '../src/services/auditService';
import { reportSummaries } from '../src/services/reportSummary';

describe('Fase3 audit/health', () => {
  test('audit buffer senza body, cron runtime', () => {
    __resetAuditForTests();
    recordAudit({ actorRole: 'admin', action: 'PATCH', path: '/api/bookings/1', statusCode: 200 });
    recordCronRun('cron-upcoming', true, '0 alert');
    expect(listAudit(10)).toHaveLength(1);
    expect(listAudit(10)[0].path).toBe('/api/bookings/1');
    expect(systemRuntime().cron['cron-upcoming'].ok).toBe(true);
    expect(systemRuntime().auditPersistence).toContain('migrazione');
  });
});
describe('Fase3 report summary', () => {
  test('aggrega agenzia/autista/totali', () => {
    const s = reportSummaries([
      { agency: 'GOGO VIAGGI', driver: { name: 'Enzo' }, passengers: 2, price: 18 },
      { agency: 'GOGO VIAGGI', driver: { name: 'Gaetano' }, passengers: 7, price: 23 },
      { agency: null, driver: null, passengers: 1, price: 18 },
    ]);
    expect(s.total).toEqual({ count: 3, passengers: 10, revenue: 59 });
    expect(s.byAgency[0]).toMatchObject({ name: 'GOGO VIAGGI', count: 2, revenue: 41 });
    expect(s.byDriver.map(r => r.name)).toContain('Non assegnato');
  });
});
