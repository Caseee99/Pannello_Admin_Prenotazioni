// Conflitti assegnazione autista (409 DRIVER_CONFLICT): mai silenziosi.
// La UI mostra i motivi e, solo dopo conferma esplicita dell'admin,
// ripete la richiesta con forceConflict:true.
export const isDriverConflict = (e: any) =>
  e?.response?.status === 409 && (e?.response?.data?.code === 'DRIVER_CONFLICT' || Array.isArray(e?.response?.data?.conflicts));

export const conflictReasons = (e: any): string[] => {
  const conflicts = e?.response?.data?.conflicts;
  if (Array.isArray(conflicts) && conflicts.length) {
    return conflicts.map((c: any) => c?.message || 'Conflitto autista/capacità');
  }
  return [e?.response?.data?.error || 'Conflitto autista/capacità'];
};

export const errorMessage = (e: any, fallback: string) =>
  e?.response?.data?.error || e?.response?.data?.message || e?.message || fallback;

export const skippedLabel = (x: any) => {
  const when = x?.pickupAt
    ? new Date(x.pickupAt).toLocaleString('it-IT', { timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '';
  return `${x?.passengerName || 'Corsa'}${when ? ' ' + when : ''}: ${x?.reason || 'saltata'}`;
};
