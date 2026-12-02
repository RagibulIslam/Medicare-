import { Notification } from '../models';

/** Keep messages free of clinical detail. Never throws. */
export async function notify(userId: unknown, type: 'appointment' | 'consultation' | 'payment' | 'system', message: string, link?: string) {
  try { await Notification.create({ userId, type, message, link }); } catch (e) { console.error('[notify failed]', e); }
}
