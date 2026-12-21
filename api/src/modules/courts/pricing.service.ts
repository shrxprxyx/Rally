// Pure price lookup (OWN-5). No database: the caller passes in the court's price rules.

export type PriceRuleRow = { sport: string; weekday: number; startTime: string; endTime: string; pricePaise: number };

// Accepts "HH:MM" or the "HH:MM:SS" that Postgres returns for a time column.
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// The price of the slot that starts at `startMinutes` past local midnight (Asia/Kolkata) on `weekday` (0 = Sunday).
// A rule covers its start time up to, but not including, its end time, and the price of a slot is decided by
// the minute it starts. So with 06:00-12:00 and 12:00-22:00, the 11:00 slot gets the first price and the 12:00 slot the second.
// Returns undefined when no rule covers the slot, and then the slot cannot be booked.
// Owners cannot save overlapping rules, but if old data has some, the rule that starts latest wins, always.
export function priceForSlot(rules: PriceRuleRow[], slot: { sport: string; weekday: number; startMinutes: number }): number | undefined {
  const covering = rules.filter(
    (r) => r.sport === slot.sport && r.weekday === slot.weekday && toMinutes(r.startTime) <= slot.startMinutes && slot.startMinutes < toMinutes(r.endTime),
  );
  if (covering.length === 0) return undefined;
  return covering.reduce((latest, r) => (toMinutes(r.startTime) > toMinutes(latest.startTime) ? r : latest)).pricePaise;
}

// The cheapest and dearest price per sport, for the court detail screen. Exact slot prices come from the slots endpoint.
// Sports with no price rule are left out, and the list is sorted by sport so the response is stable.
export function summarizePrices(rules: Pick<PriceRuleRow, 'sport' | 'pricePaise'>[]): { sport: string; fromPaise: number; toPaise: number }[] {
  const bySport = new Map<string, { sport: string; fromPaise: number; toPaise: number }>();
  for (const { sport, pricePaise } of rules) {
    const entry = bySport.get(sport);
    if (!entry) bySport.set(sport, { sport, fromPaise: pricePaise, toPaise: pricePaise });
    else {
      entry.fromPaise = Math.min(entry.fromPaise, pricePaise);
      entry.toPaise = Math.max(entry.toPaise, pricePaise);
    }
  }
  return [...bySport.values()].sort((a, b) => a.sport.localeCompare(b.sport));
}
