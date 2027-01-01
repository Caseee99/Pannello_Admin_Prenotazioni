import { test, expect, describe } from 'vitest';
import { canForceConflict, conflictMessages, driverConflictBody, conflictSkippedEntry } from '../src/routes/bookings';

const conflicts = [
  { type: 'CAPACITY', message: '12 passeggeri oltre i 8 posti dell\'autista' },
  { type: 'DRIVER_OVERLAP', bookingId: 'x', passengerName: 'BEGNIS ALBERTINO', message: 'Autista già impegnato entro 60 minuti: BEGNIS ALBERTINO alle 27/12, 13:53' },
];

describe('Override conflitto assegnazione', () => {
  test('solo admin con forceConflict esplicito può forzare', () => {
    expect(canForceConflict('admin', true)).toBe(true);
    expect(canForceConflict('admin', false)).toBe(false);
    expect(canForceConflict('admin', undefined)).toBe(false);
    expect(canForceConflict('agency', true)).toBe(false);
    expect(canForceConflict(undefined, true)).toBe(false);
  });
  test('409 porta motivi leggibili e canForce solo admin', () => {
    const body = driverConflictBody(conflicts, 'admin');
    expect(body.code).toBe('DRIVER_CONFLICT');
    expect(body.canForce).toBe(true);
    expect(body.error).toContain('12 passeggeri oltre i 8 posti');
    expect(body.error).toContain('BEGNIS ALBERTINO');
    expect(driverConflictBody(conflicts, 'agency').canForce).toBe(false);
    expect(conflictMessages(conflicts)).toHaveLength(2);
  });
  test('bulk saltata per conflitto riporta corsa e motivo, non è silenziosa', () => {
    const entry = conflictSkippedEntry(
      { id: 'b1', passengerName: 'MAGNI STEFANO', pickupAt: new Date('2026-12-30T13:43:00Z'), passengers: 12 },
      conflicts,
    );
    expect(entry.id).toBe('b1');
    expect(entry.passengerName).toBe('MAGNI STEFANO');
    expect(entry.reason).toContain('Conflitto autista/capacità');
    expect(entry.conflicts).toHaveLength(2);
  });
});
