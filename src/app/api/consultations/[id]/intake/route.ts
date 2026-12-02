import { route, body, requireUser, HttpError, track } from '../../../../../lib/api';
import { intakeSchema } from '../../../../../validators/schemas';
import { loadConsultation, withinJoinWindow } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { Appointment, canTransition } from '../../../../../models';

// Patient enters the virtual waiting room: device check + symptoms/vitals form. State -> waiting.
export const PUT = route(async (req, { params }) => {
  const user = await requireUser(['patient']);
  const input = await body(req, intakeSchema);
  const { c } = await loadConsultation(user, params.id, 'patient');

  const appt = await Appointment.findById(c.appointmentId);
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'This appointment is not confirmed');
  if (!['scheduled', 'waiting'].includes(c.state)) throw new HttpError(409, `Cannot update intake while consultation is ${c.state}`);
  if (!withinJoinWindow(appt)) {
    throw new HttpError(409, 'The waiting room opens shortly before your appointment time', { startAt: appt.startAt });
  }

  c.set('intake.symptoms', input.symptoms);
  c.set('intake.severity', input.severity);
  c.set('intake.durationText', input.durationText);
  c.set('intake.vitals', input.vitals ?? {});
  c.set('intake.notes', input.notes); // encrypted by the schema setter
  c.set('intake.submittedAt', new Date());
  c.set('deviceCheck', { ...input.deviceCheck, passedAt: input.deviceCheck.camera || input.deviceCheck.mic ? new Date() : undefined });

  const wasScheduled = c.state === 'scheduled';
  if (wasScheduled && canTransition(c.state, 'waiting')) c.state = 'waiting';
  await c.save();

  if (wasScheduled) await notify(c.doctorId, 'consultation', 'A patient is in your waiting room.', '/doctor');
  track(req, user, 'consultation.intake', 'Consultation', c._id);
  return { state: c.state };
});
