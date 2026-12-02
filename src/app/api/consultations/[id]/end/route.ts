import { route, body, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { endSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { Appointment, MedicalRecord } from '../../../../../models';

// Doctor ends the call. Saves the summary, completes the appointment and files a medical record.
// (Sequential writes, each safe to retry. Use a replica set + transactions in production for all-or-nothing.)
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const input = await body(req, endSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  const now = new Date();

  // Patient never joined -> mark as missed / no-show.
  if (['waiting', 'admitted', 'scheduled'].includes(c.state)) {
    c.state = 'missed';
    c.callLog.push({ event: 'end', actorId: oid(user.id), at: now });
    await c.save();
    await Appointment.updateOne({ _id: c.appointmentId }, { $set: { status: 'no_show' } });
    track(req, user, 'consultation.missed', 'Consultation', c._id);
    return { state: 'missed' };
  }
  if (c.state !== 'in_progress') throw new HttpError(409, `Consultation is already ${c.state}`);
  if (!input.summary) throw new HttpError(400, 'Please write a short summary for the patient');

  const started = c.session?.startedAt ?? now;
  c.state = 'ended';
  c.set('session.endedAt', now);
  c.set('session.endedBy', oid(user.id));
  c.set('session.durationSec', Math.max(0, Math.round((now.getTime() - started.getTime()) / 1000)));
  c.set('summary.text', input.summary);
  c.set('summary.finalisedAt', now);
  c.callLog.push({ event: 'end', actorId: oid(user.id), at: now });
  await c.save();

  await Appointment.updateOne({ _id: c.appointmentId }, { $set: { status: 'completed' } });

  if (!(await MedicalRecord.exists({ consultationId: c._id }))) {
    const notes = c.toObject().clinicalNotes;
    await MedicalRecord.create({
      patientId: c.patientId, doctorId: c.doctorId, appointmentId: c.appointmentId, consultationId: c._id,
      type: 'visit', title: 'Video consultation', diagnosis: notes?.assessment, notes: notes?.plan ?? input.summary, recordedAt: now,
    });
  }
  await notify(c.patientId, 'consultation', 'Your consultation summary is ready.', `/consultation/${String(c._id)}/summary`);
  track(req, user, 'consultation.end', 'Consultation', c._id);
  return { state: 'ended', durationSec: c.session?.durationSec };
});
