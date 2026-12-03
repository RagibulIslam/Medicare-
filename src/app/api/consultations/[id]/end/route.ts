import { route, body, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { endSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../lib/db';
import { encryptField } from '../../../../../lib/crypto';
import { decryptConsultation } from '../../../../../lib/medical-data';

// Doctor ends the call. Saves the summary, completes the appointment and files a medical record.
// (Sequential writes, each safe to retry. Use a replica set + transactions in production for all-or-nothing.)
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const input = await body(req, endSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  const now = new Date();

  // Patient never joined -> mark as missed / no-show.
  if (['waiting', 'admitted', 'scheduled'].includes(c.state)) {
    const updated = await dbResult(getSupabase().from('consultations').update({ state: 'missed' })
      .eq('_id', c._id).eq('state', c.state).select('_id').maybeSingle());
    if (!updated) throw new HttpError(409, 'Consultation changed while it was being ended. Please retry.');
    await dbResult(getSupabase().rpc('append_consultation_call_event', {
      p_consultation_id: c._id, p_event: 'end', p_actor_id: oid(user.id), p_at: now.toISOString(),
    }));
    await dbResult(getSupabase().from('appointments').update({ status: 'no_show' }).eq('_id', c.appointmentId));
    track(req, user, 'consultation.missed', 'Consultation', c._id);
    return { state: 'missed' };
  }
  if (c.state !== 'in_progress') throw new HttpError(409, `Consultation is already ${c.state}`);
  if (!input.summary) throw new HttpError(400, 'Please write a short summary for the patient');

  const started = c.session.startedAt ? new Date(c.session.startedAt) : now;
  const durationSec = Math.max(0, Math.round((now.getTime() - started.getTime()) / 1000));
  const updated = await dbResult(getSupabase().from('consultations').update({
    state: 'ended',
    session: { ...c.session, endedAt: now.toISOString(), endedBy: oid(user.id), durationSec },
    summary: { ...c.summary, text: encryptField(input.summary), finalisedAt: now.toISOString() },
  }).eq('_id', c._id).eq('state', 'in_progress').select('_id').maybeSingle());
  if (!updated) throw new HttpError(409, 'Consultation changed while it was being ended. Please retry.');
  await dbResult(getSupabase().rpc('append_consultation_call_event', {
    p_consultation_id: c._id, p_event: 'end', p_actor_id: oid(user.id), p_at: now.toISOString(),
  }));

  await dbResult(getSupabase().from('appointments').update({ status: 'completed' }).eq('_id', c.appointmentId));

  const record = await dbResult(getSupabase().from('medical_records').select('_id')
    .eq('consultationId', c._id).maybeSingle());
  if (!record) {
    const notes = decryptConsultation(c).clinicalNotes;
    await dbResult(getSupabase().from('medical_records').insert({
      patientId: c.patientId, doctorId: c.doctorId, appointmentId: c.appointmentId, consultationId: c._id,
      type: 'visit', title: 'Video consultation',
      diagnosis: encryptField(notes.assessment) ?? null,
      notes: encryptField(notes.plan ?? input.summary) ?? null,
      recordedAt: now.toISOString(),
    }));
  }
  await notify(c.patientId, 'consultation', 'Your consultation summary is ready.', `/consultation/${c._id}/summary`);
  track(req, user, 'consultation.end', 'Consultation', c._id);
  return { state: 'ended', durationSec };
});
