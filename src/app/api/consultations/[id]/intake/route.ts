import { route, body, requireUser, HttpError, track } from '../../../../../lib/api';
import { intakeSchema } from '../../../../../validators/schemas';
import { loadConsultation, withinJoinWindow } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../lib/db';
import { encryptField } from '../../../../../lib/crypto';
import { canTransition } from '../../../../../models/Consultation';

// Patient enters the virtual waiting room: device check + symptoms/vitals form. State -> waiting.
export const PUT = route(async (req, { params }) => {
  const user = await requireUser(['patient']);
  const input = await body(req, intakeSchema);
  const { c } = await loadConsultation(user, params.id, 'patient');

  const appt = await dbResult(getSupabase().from('appointments').select('*')
    .eq('_id', c.appointmentId).maybeSingle());
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'This appointment is not confirmed');
  if (!['scheduled', 'waiting'].includes(c.state)) throw new HttpError(409, `Cannot update intake while consultation is ${c.state}`);
  if (!withinJoinWindow(appt)) {
    throw new HttpError(409, 'The waiting room opens shortly before your appointment time', { startAt: appt.startAt });
  }

  const wasScheduled = c.state === 'scheduled';
  const nextState = wasScheduled && canTransition(c.state, 'waiting') ? 'waiting' : c.state;
  const now = new Date().toISOString();
  const updated = await dbResult(getSupabase().from('consultations').update({
    state: nextState,
    intake: {
      ...c.intake,
      symptoms: input.symptoms,
      severity: input.severity ?? undefined,
      durationText: input.durationText ?? undefined,
      vitals: input.vitals ?? {},
      notes: encryptField(input.notes) ?? null,
      submittedAt: now,
    },
    deviceCheck: {
      ...input.deviceCheck,
      passedAt: input.deviceCheck.camera || input.deviceCheck.mic ? now : null,
    },
  }).eq('_id', c._id).in('state', ['scheduled', 'waiting']).select('state').maybeSingle());
  if (!updated) throw new HttpError(409, 'Consultation changed while the intake was being saved. Please retry.');

  if (wasScheduled) await notify(c.doctorId, 'consultation', 'A patient is in your waiting room.', '/doctor');
  track(req, user, 'consultation.intake', 'Consultation', c._id);
  return { state: updated.state };
});
