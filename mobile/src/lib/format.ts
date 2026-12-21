// Display helpers. Money arrives as whole paise and times as UTC instants, and these turn them into what a player reads.
// No Intl here: Asia/Kolkata is UTC+05:30 all year (no daylight saving), so a fixed offset is exact and behaves
// the same on every phone, whatever its language or Intl support.

const IST_OFFSET_MS = 330 * 60_000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

// Groups digits the Indian way: the last three, then pairs (12,34,567).
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${digits.slice(-3)}`;
}

// 40000 -> "₹400", 123456 -> "₹1,234.56", -5000 -> "-₹50". Whole rupees show no decimals.
export function formatRupees(paise: number): string {
  const total = Math.round(Math.abs(paise));
  const rupees = groupIndian(String(Math.floor(total / 100)));
  const rest = total % 100;
  return `${paise < 0 && total > 0 ? '-' : ''}₹${rupees}${rest === 0 ? '' : `.${pad(rest)}`}`;
}

// The wall clock in Asia/Kolkata for an instant. The UTC getters of the shifted date are the local parts.
function ist(instant: Date | string) {
  const shifted = new Date(new Date(instant).getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

// "2030-03-04", the calendar day in Asia/Kolkata, which is what the slots endpoint and analytics expect.
export function kolkataDate(instant: Date | string = new Date()): string {
  const t = ist(instant);
  return `${t.year}-${pad(t.month + 1)}-${pad(t.day)}`;
}

// "Mon, 4 Mar" and, with the year, "Mon, 4 Mar 2030".
export function formatDate(instant: Date | string, { year = false }: { year?: boolean } = {}): string {
  const t = ist(instant);
  return `${DAYS[t.weekday]}, ${t.day} ${MONTHS[t.month]}${year ? ` ${t.year}` : ''}`;
}

// "10:00 am", "12:30 pm", "12:00 am" (midnight).
export function formatTime(instant: Date | string): string {
  const t = ist(instant);
  return `${t.hours % 12 === 0 ? 12 : t.hours % 12}:${pad(t.minutes)} ${t.hours < 12 ? 'am' : 'pm'}`;
}

// "Mon, 4 Mar, 10:00 am"
export function formatDateTime(instant: Date | string): string {
  return `${formatDate(instant)}, ${formatTime(instant)}`;
}

// "10:00 am - 11:00 am"
export function formatTimeRange(start: Date | string, end: Date | string): string {
  return `${formatTime(start)} - ${formatTime(end)}`;
}

// The API sends kilometres rounded to 100 m (NFR-10). Under a kilometre reads better in metres.
// 0 means closer than the rounding can say, so it reads "Under 100 m" rather than "0 m".
export function formatDistanceKm(km: number): string {
  if (km < 0.1) return 'Under 100 m';
  if (km < 1) return `${Math.round(km * 10) * 100} m`;
  const rounded = Math.round(km * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} km`;
}
