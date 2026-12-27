import { test, expect, describe } from 'vitest';
import { canRestoreBooking, restoreBookingData } from '../src/routes/bookings';

describe('Ripristino prenotazione annullata', () => {
  test('solo le annullate sono ripristinabili', () => {
    expect(canRestoreBooking('CANCELLED')).toBe(true);
    for (const s of ['CONFIRMED','ASSIGNED','COMPLETED','DRAFT']) expect(canRestoreBooking(s)).toBe(false);
  });
  test('torna Da assegnare senza autista, senza toccare altri dati', () => {
    expect(restoreBookingData()).toEqual({ status: 'CONFIRMED', driverId: null, driverNotified: false });
  });
});
