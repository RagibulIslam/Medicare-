import { z } from 'zod';
import { route, body, requireUser, rateLimit, oid, HttpError } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { encryptField } from '../../../../../lib/crypto';
import { Consultation } from '../../../../../models';

// Live chat travels over LiveKit's data channel. Each sender also saves their OWN messages here (encrypted)
// so the transcript is kept with the consultation record.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  rateLimit(`chat:${user.id}`, 60, 60 * 1000);
  const { text } = await body(req, z.object({ text: z.string().trim().min(1).max(1000) }));
  const { c } = await loadConsultation(user, params.id, 'either');
  if (c.state !== 'in_progress') throw new HttpError(409, 'Chat is only saved during the call');
  await Consultation.updateOne({ _id: c._id }, { $push: { chat: { senderId: oid(user.id), text: encryptField(text), at: new Date() } } });
  return { ok: true };
});
