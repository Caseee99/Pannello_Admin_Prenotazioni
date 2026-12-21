export type SummaryRow = { name: string; count: number; passengers: number; revenue: number };
export function summarizeBy(bookings: any[], key: (b: any) => string): SummaryRow[] {
  const map = new Map<string, SummaryRow>();
  for (const b of bookings) {
    const name = key(b) || 'Nessuna';
    const row = map.get(name) || { name, count: 0, passengers: 0, revenue: 0 };
    row.count += 1;
    row.passengers += Number(b.passengers || 0);
    row.revenue = Math.round((row.revenue + Number(b.price || 0)) * 100) / 100;
    map.set(name, row);
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name));
}
export function reportSummaries(bookings: any[]) {
  return {
    byAgency: summarizeBy(bookings, (b) => b.agency || 'Nessuna Agenzia'),
    byDriver: summarizeBy(bookings, (b) => b.driver?.name || 'Non assegnato'),
    total: {
      count: bookings.length,
      passengers: bookings.reduce((s, b) => s + Number(b.passengers || 0), 0),
      revenue: Math.round(bookings.reduce((s, b) => s + Number(b.price || 0), 0) * 100) / 100,
    },
  };
}
