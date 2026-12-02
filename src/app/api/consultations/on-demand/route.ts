import { randomBytes } from 'crypto';
import { route, body, requireUser, oid, HttpError } from '../../../../lib/api';
import { onDemandSchema } from '../../../../validators/schemas';
import { verifyTriageToken } from '../../../../lib/triage';
import { notify } from '../../../../lib/notify';
import { Appointment, Consultation, DoctorProfile } from '../../../../models';

const DURATION_MIN = 20;

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  const input = await body(req, onDemandSchema);
  if (!verifyTriageToken(input.triageToken, user.id)) {
    throw new HttpError(403, 'Please complete the non-emergency check first', { code: 'TRIAGE_REQUIRED' });
  }
  const doctorOid = oid(input.doctorId);
  const profile = await DoctorProfile.findOne({
    userId: doctorOid, 'license.status': 'verified', telemedicineEnabled: true, isOnline: true,
  });
  if (!profile) throw new HttpError(409, 'This doctor is not available for on-demand consultations right now');

  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + DURATION_MIN * 60 * 1000);
  const clash = await Appointment.exists({
    doctorId: doctorOid, status: { $in: ['pending', 'confirmed'] }, startAt: { $lt: endAt }, endAt: { $gt: startAt },
  });
  if (clash) throw new HttpError(409, 'The doctor is busy at the moment. Please try again shortly or book a slot.');

  const appt = await Appointment.create({
    patientId: user.id, doctorId: doctorOid, type: 'video_on_demand', startAt, endAt, reason: input.reason,
    status: 'confirmed', triage: { acknowledgedAt: new Date(), redFlagsSelected: [], passed: true },
    fee: profile.consultationFee, paymentStatus: 'unpaid',
  });
  let consultation;
  try {
    consultation = await Consultation.create({
      appointmentId: appt._id, patientId: user.id, doctorId: doctorOid, roomName: `consult_${randomBytes(12).toString('hex')}`,
    });
  } catch (e) {
    await Appointment.deleteOne({ _id: appt._id });
    throw e;
  }
  await notify(doctorOid, 'consultation', 'A patient requested an on-demand video consultation.', '/doctor');
  return new Response(JSON.stringify({ appointmentId: String(appt._id), consultationId: String(consultation._id), paymentRequired: !!appt.fee }), {
    status: 201, headers: { 'content-type': 'application/json' },
  });
});
