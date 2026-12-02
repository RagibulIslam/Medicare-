import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '../../../../lib/db';
import { webhookReceiver } from '../../../../lib/livekit';
import { Consultation } from '../../../../models';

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
      await connectDB();
      await Consultation.updateOne({ roomName }, { $push: { callLog: { event: kind, actorId: identity, at: new Date() } } });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[livekit webhook]', e);
    return NextResponse.json({ error: 'invalid webhook' }, { status: 400 });
  }
}
