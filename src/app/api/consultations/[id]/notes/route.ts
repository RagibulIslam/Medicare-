import { route, body, requireUser, HttpError, track } from '../../../../../lib/api';
import { notesSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';

// Doctor-only SOAP notes. The side panel autosaves by calling this repeatedly (PUT is idempotent).
export const PUT = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const input = await body(req, notesSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  if (!['in_progress', 'ended'].includes(c.state)) throw new HttpError(409, 'Notes can be written once the call has started');

  for (const k of ['subjective', 'objective', 'assessment', 'plan'] as const) {
    if (input[k] !== undefined) c.set(`clinicalNotes.${k}`, input[k]);
  }
  if (input.followUpDate) c.set('clinicalNotes.followUpDate', new Date(input.followUpDate));
  await c.save();
  track(req, user, 'consultation.notes.write', 'Consultation', c._id);
  return { savedAt: new Date() };
});

export const GET = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  track(req, user, 'consultation.notes.read', 'Consultation', c._id);
  return { clinicalNotes: c.toObject().clinicalNotes ?? {} };
});
