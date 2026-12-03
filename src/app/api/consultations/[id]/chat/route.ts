import { z } from 'zod';
import { route, body, requireUser, rateLimit, oid, HttpError } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { encryptField } from '../../../../../lib/crypto';
import { dbResult, getSupabase } from '../../../../../lib/db';

// Live chat travels over LiveKit's data channel. Each sender also saves their OWN messages here (encrypted)
// so the transcript is kept with the consultation record.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  rateLimit(`chat:${user.id}`, 60, 60 * 1000);
  const { text } = await body(req, z.object({ text: z.string().trim().min(1).max(1000) }));
  const { c } = await loadConsultation(user, params.id, 'either');
  if (c.state !== 'in_progress') throw new HttpError(409, 'Chat is only saved during the call');
  const saved = await dbResult(getSupabase().rpc('append_consultation_chat', {
    p_consultation_id: c._id, p_sender_id: oid(user.id), p_text: encryptField(text) ?? '',
    p_at: new Date().toISOString(),
  }));
  if (!saved) throw new HttpError(409, 'Consultation ended while saving the chat message');
  return { ok: true };
});
