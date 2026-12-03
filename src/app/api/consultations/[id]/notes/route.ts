import { route, body, requireUser, HttpError, track } from '../../../../../lib/api';
import { notesSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';
import { dbResult, getSupabase } from '../../../../../lib/db';
import { encryptField } from '../../../../../lib/crypto';
import { decryptConsultation } from '../../../../../lib/medical-data';

// Doctor-only SOAP notes. The side panel autosaves by calling this repeatedly (PUT is idempotent).
export const PUT = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const input = await body(req, notesSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  if (!['in_progress', 'ended'].includes(c.state)) throw new HttpError(409, 'Notes can be written once the call has started');

  const clinicalNotes = { ...c.clinicalNotes };
  for (const key of ['subjective', 'objective', 'assessment', 'plan'] as const) {
    if (input[key] !== undefined) clinicalNotes[key] = encryptField(input[key]) ?? null;
  }
  if (input.followUpDate !== undefined) clinicalNotes.followUpDate = input.followUpDate;
  const saved = await dbResult(getSupabase().from('consultations').update({ clinicalNotes })
    .eq('_id', c._id).eq('state', c.state).select('_id').maybeSingle());
  if (!saved) throw new HttpError(409, 'Consultation changed while the notes were being saved. Please retry.');
  track(req, user, 'consultation.notes.write', 'Consultation', c._id);
  return { savedAt: new Date() };
});

export const GET = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  track(req, user, 'consultation.notes.read', 'Consultation', c._id);
  return { clinicalNotes: decryptConsultation(c).clinicalNotes };
});
