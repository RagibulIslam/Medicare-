import { route, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { Appointment, Consultation, DoctorProfile } from '../../../../../models';

export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { c } = await loadConsultation(user, params.id, 'doctor');

  const profile = await DoctorProfile.findOne({ userId: user.id }).select('license.status').lean();
  if (profile?.license?.status !== 'verified') throw new HttpError(403, 'Your license is not verified');

  const appt = await Appointment.findById(c.appointmentId);
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'Appointment is not confirmed');
  if (appt.fee && appt.paymentStatus !== 'paid') {
    throw new HttpError(409, 'Payment has not been completed yet', { code: 'PAYMENT_REQUIRED' });
  }

  // Atomic: only one admit can succeed, and only from the waiting state.
  const now = new Date();
  const updated = await Consultation.findOneAndUpdate(
    { _id: c._id, state: 'waiting' },
    { $set: { state: 'admitted', 'session.admittedAt': now }, $push: { callLog: { event: 'admit', actorId: oid(user.id), at: now } } },
    { new: true },
  );
  if (!updated) throw new HttpError(409, 'The patient is not in the waiting room');

  await notify(c.patientId, 'consultation', 'The doctor is ready. Please join your consultation.', `/consultation/${String(c._id)}`);
  track(req, user, 'consultation.admit', 'Consultation', c._id);
  return { state: 'admitted' };
});
