import { dbRows, getSupabase } from './db';

export type Slot = { startAt: Date; endAt: Date; mode: 'in_person' | 'video' };
type ProfileLike = {
  userId: string;
  timezone?: string | null;
  availability: { dayOfWeek: number; start: string; end: string; mode: 'in_person' | 'video'; slotMinutes?: number | null }[];
};

function tzOffsetMs(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const v: Record<string, string> = {};
  for (const p of parts) v[p.type] = p.value;
  return Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour, +v.minute, +v.second) - date.getTime();
}

/** "2026-11-20" + "10:00" in a timezone -> UTC Date. (Ignores DST edge cases; fine for Asia/Dhaka.) */
export function zonedTimeToUtc(date: string, time: string, tz: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  return new Date(guess - tzOffsetMs(new Date(guess), tz));
}

/** The calendar date (YYYY-MM-DD) of an instant, as seen in the doctor's timezone. */
export function localDate(d: Date, tz: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d);
}

export async function getFreeSlots(profile: ProfileLike, date: string, mode: 'in_person' | 'video'): Promise<Slot[]> {
  const tz = profile.timezone || 'Asia/Dhaka';
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

  const dayStart = zonedTimeToUtc(date, '00:00', tz);
  const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);

  const candidates: Slot[] = [];
  for (const a of profile.availability.filter((x) => x.dayOfWeek === dow && x.mode === mode)) {
    const step = (a.slotMinutes || 20) * 60 * 1000;
    const end = zonedTimeToUtc(date, a.end, tz).getTime();
    for (let t = zonedTimeToUtc(date, a.start, tz).getTime(); t + step <= end; t += step) {
      candidates.push({ startAt: new Date(t), endAt: new Date(t + step), mode });
    }
  }

  const booked = await dbRows(getSupabase().from('appointments').select('startAt,endAt')
    .eq('doctorId', profile.userId).in('status', ['pending', 'confirmed'])
    .lt('startAt', dayEnd.toISOString()).gt('endAt', dayStart.toISOString()));

  const now = Date.now();
  return candidates.filter(
    (s) => s.startAt.getTime() > now && !booked.some((b) => new Date(b.startAt) < s.endAt && new Date(b.endAt) > s.startAt),
  );
}
