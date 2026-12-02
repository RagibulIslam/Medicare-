import { createHmac, timingSafeEqual } from 'crypto';

export const RED_FLAGS = [
  { id: 'chest_pain', label: 'Chest pain, pressure or tightness' },
  { id: 'breathing', label: 'Severe difficulty breathing' },
  { id: 'stroke', label: 'Sudden weakness, face drooping or slurred speech' },
  { id: 'bleeding', label: 'Severe or uncontrolled bleeding' },
  { id: 'unconscious', label: 'Fainting or loss of consciousness' },
  { id: 'seizure', label: 'Seizure or convulsions' },
  { id: 'allergic', label: 'Swelling of face or throat, or a severe allergic reaction' },
  { id: 'head_injury', label: 'Serious head injury or major accident' },
  { id: 'self_harm', label: 'Thoughts of harming yourself or someone else' },
  { id: 'pregnancy', label: 'Pregnancy with heavy bleeding or severe abdominal pain' },
  { id: 'infant_fever', label: 'High fever in a baby under 3 months' },
] as const;

export const RED_FLAG_IDS = RED_FLAGS.map((f) => f.id) as [string, ...string[]];

export function emergencyMessage() {
  const n = process.env.EMERGENCY_NUMBER || '999';
  return `This may be an emergency. Do not wait for an online consultation. Call ${n} or go to the nearest emergency department now.`;
}

// Short-lived signed proof that this user passed the non-emergency check. The server requires it
// to create a video appointment, so the gate cannot be skipped by calling the API directly.
const TTL_MS = 30 * 60 * 1000;
const secret = () => {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error('NEXTAUTH_SECRET is not set');
  return s;
};
const sign = (data: string) => createHmac('sha256', secret()).update(data).digest('base64url');

export function signTriageToken(userId: string) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + TTL_MS })).toString('base64url');
  return { token: `${payload}.${sign(payload)}`, expiresInSec: TTL_MS / 1000 };
}

export function verifyTriageToken(token: string | undefined, userId: string): boolean {
  if (!token) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expected = sign(payload);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return uid === userId && typeof exp === 'number' && exp > Date.now();
  } catch { return false; }
}
