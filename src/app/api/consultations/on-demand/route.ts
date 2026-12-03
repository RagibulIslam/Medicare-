import { randomBytes } from 'crypto';
import { route, body, requireUser, oid, HttpError } from '../../../../lib/api';
import { onDemandSchema } from '../../../../validators/schemas';
import { verifyTriageToken } from '../../../../lib/triage';
import { notify } from '../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../lib/db';

const DURATION_MIN = 20;

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  const input = await body(req, onDemandSchema);
  if (!verifyTriageToken(input.triageToken, user.id)) {
    throw new HttpError(403, 'Please complete the non-emergency check first', { code: 'TRIAGE_REQUIRED' });
  }
  const doctorOid = oid(input.doctorId);
  const profile = await dbResult(getSupabase().from('doctor_profiles').select('*')
    .eq('userId', doctorOid).eq('licenseStatus', 'verified')
    .eq('telemedicineEnabled', true).eq('isOnline', true).maybeSingle());
  if (!profile) throw new HttpError(409, 'This doctor is not available for on-demand consultations right now');

  const startAt = new Date();
  const endAt = new Date(startAt.getTime() + DURATION_MIN * 60 * 1000);
  const clash = await dbResult(getSupabase().from('appointments').select('_id')
    .eq('doctorId', doctorOid).in('status', ['pending', 'confirmed'])
    .lt('startAt', endAt.toISOString()).gt('endAt', startAt.toISOString()).limit(1).maybeSingle());
  if (clash) throw new HttpError(409, 'The doctor is busy at the moment. Please try again shortly or book a slot.');

  const appt = await dbResult(getSupabase().from('appointments').insert({
    patientId: user.id, doctorId: doctorOid, type: 'video_on_demand',
    startAt: startAt.toISOString(), endAt: endAt.toISOString(), reason: input.reason,
    status: 'confirmed', triage: { acknowledgedAt: new Date().toISOString(), redFlagsSelected: [], passed: true },
    fee: profile.consultationFee, paymentStatus: 'unpaid',
  }).select('_id,fee').single());
  if (!appt) throw new HttpError(500, 'Appointment could not be created');
  let consultation;
  try {
    consultation = await dbResult(getSupabase().from('consultations').insert({
      appointmentId: appt._id, patientId: user.id, doctorId: doctorOid,
      roomName: `consult_${randomBytes(12).toString('hex')}`,
    }).select('_id').single());
    if (!consultation) throw new HttpError(500, 'Consultation could not be created');
  } catch (e) {
    await dbResult(getSupabase().from('appointments').delete().eq('_id', appt._id));
    throw e;
  }
  await notify(doctorOid, 'consultation', 'A patient requested an on-demand video consultation.', '/doctor');
  return new Response(JSON.stringify({ appointmentId: appt._id, consultationId: consultation._id, paymentRequired: !!appt.fee }), {
    status: 201, headers: { 'content-type': 'application/json' },
  });
});
