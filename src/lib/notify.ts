import { dbResult, getSupabase } from './db';

/** Keep messages free of clinical detail. Never throws. */
export async function notify(userId: unknown, type: 'appointment' | 'consultation' | 'payment' | 'system', message: string, link?: string) {
  try {
    await dbResult(getSupabase().from('notifications').insert({
      userId: String(userId), type, message, link: link ?? null,
    }));
  } catch (e) {
    console.error('[notify failed]', e);
  }
}
