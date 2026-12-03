import { NextRequest, NextResponse } from 'next/server';
import { dbResult, getSupabase } from '../../../../lib/db';
import { webhookReceiver } from '../../../../lib/livekit';

// LiveKit calls this server-to-server (no user session). The signature is verified before anything is trusted.
// In the LiveKit dashboard set the webhook URL to https://<your-domain>/api/livekit/webhook
export async function POST(req: NextRequest) {
  try {
    const event = await webhookReceiver().receive(await req.text(), req.headers.get('authorization') ?? undefined);
    const roomName = event.room?.name;
    const identity = event.participant?.identity;
    const map: Record<string, string> = { participant_joined: 'join', participant_left: 'leave' };
    const kind = map[event.event];
    if (roomName && identity && kind) {
      const consultation = await dbResult(getSupabase().from('consultations').select('_id').eq('roomName', roomName).maybeSingle());
      if (consultation) {
        await dbResult(getSupabase().rpc('append_consultation_call_event', {
          p_consultation_id: consultation._id, p_event: kind, p_actor_id: identity, p_at: new Date().toISOString(),
        }));
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[livekit webhook]', e);
    return NextResponse.json({ error: 'invalid webhook' }, { status: 400 });
  }
}
