import { route, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../lib/db';

export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { c } = await loadConsultation(user, params.id, 'doctor');

  const profile = await dbResult(getSupabase().from('doctor_profiles').select('licenseStatus')
    .eq('userId', user.id).maybeSingle());
  if (profile?.licenseStatus !== 'verified') throw new HttpError(403, 'Your license is not verified');

  const appt = await dbResult(getSupabase().from('appointments').select('*')
    .eq('_id', c.appointmentId).maybeSingle());
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'Appointment is not confirmed');
  if (appt.fee && appt.paymentStatus !== 'paid') {
    throw new HttpError(409, 'Payment has not been completed yet', { code: 'PAYMENT_REQUIRED' });
  }

  // Atomic: only one admit can succeed, and only from the waiting state.
  const now = new Date();
  const updated = await dbResult(getSupabase().rpc('admit_consultation', {
    p_consultation_id: c._id, p_doctor_id: oid(user.id), p_at: now.toISOString(),
  }));
  if (!updated) throw new HttpError(409, 'The patient is not in the waiting room');

  await notify(c.patientId, 'consultation', 'The doctor is ready. Please join your consultation.', `/consultation/${c._id}`);
  track(req, user, 'consultation.admit', 'Consultation', c._id);
  return { state: 'admitted' };
});
