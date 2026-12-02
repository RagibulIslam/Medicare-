import { AccessToken, WebhookReceiver } from 'livekit-server-sdk';

function creds() {
  const key = process.env.LIVEKIT_API_KEY, secret = process.env.LIVEKIT_API_SECRET;
  if (!key || !secret) throw new Error('LIVEKIT_API_KEY / LIVEKIT_API_SECRET are not set');
  return { key, secret };
}

/** Short-lived token scoped to ONE room and ONE person. Created only on the server. */
export async function createRoomToken(opts: { identity: string; name: string; room: string; role: 'doctor' | 'patient' }) {
  const { key, secret } = creds();
  const at = new AccessToken(key, secret, {
    identity: opts.identity, name: opts.name, ttl: '10m', metadata: JSON.stringify({ role: opts.role }),
  });
  at.addGrant({
    roomJoin: true, room: opts.room,
    canPublish: true, canSubscribe: true, canPublishData: true, // data channel = chat
  });
  return at.toJwt();
}

export function webhookReceiver() {
  const { key, secret } = creds();
  return new WebhookReceiver(key, secret);
}
