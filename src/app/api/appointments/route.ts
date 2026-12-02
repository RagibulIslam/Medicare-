import { route, body, requireUser, oid, HttpError } from '../../../lib/api';
import { createAppointmentSchema } from '../../../validators/schemas';
import { verifyTriageToken } from '../../../lib/triage';
import { getFreeSlots, localDate } from '../../../lib/slots';
import { notify } from '../../../lib/notify';
import { Appointment, Consultation, DoctorProfile } from '../../../models';
import { randomBytes } from 'crypto';

export const GET = route(async (req) => {
  const user = await requireUser();
  const status = req.nextUrl.searchParams.get('status');
  const filter: Record<string, unknown> =
    user.role === 'patient' ? { patientId: user.id } : user.role === 'doctor' ? { doctorId: user.id } : {};
  if (status) filter.status = status;
  const items = await Appointment.find(filter).sort({ startAt: -1 }).limit(100)
    .populate('doctorId', 'name').populate('patientId', 'name').lean();
  const cons = await Consultation.find({ appointmentId: { $in: items.map((i) => i._id) } }).select('_id appointmentId state').lean();
  const byAppt = new Map(cons.map((c) => [String(c.appointmentId), { id: String(c._id), state: c.state }]));
  return { appointments: items.map((i) => ({ ...i, consultation: byAppt.get(String(i._id)) ?? null })) };
});

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  const input = await body(req, createAppointmentSchema);
  const doctorOid = oid(input.doctorId);

  const profile = await DoctorProfile.findOne({ userId: doctorOid });
  if (!profile || profile.license?.status !== 'verified') throw new HttpError(404, 'Doctor not available');

  const isVideo = input.type === 'video_scheduled';
  if (isVideo) {
    if (!profile.telemedicineEnabled) throw new HttpError(409, 'This doctor does not offer video consultations');
    if (!verifyTriageToken(input.triageToken, user.id)) {
      throw new HttpError(403, 'Please complete the non-emergency check first', { code: 'TRIAGE_REQUIRED' });
    }
  }

  // The slot must be one the server itself would offer (stops tampered times / double booking).
  const startAt = new Date(input.startAt);
  const free = await getFreeSlots(profile, localDate(startAt, profile.timezone || 'Asia/Dhaka'), isVideo ? 'video' : 'in_person');
  const slot = free.find((s) => s.startAt.getTime() === startAt.getTime());
  if (!slot) throw new HttpError(409, 'That time slot is no longer available');

  // The unique index on (doctorId, startAt) is the final guard against two patients booking at once.
  const appt = await Appointment.create({
    patientId: user.id, doctorId: doctorOid, type: input.type,
    startAt: slot.startAt, endAt: slot.endAt, reason: input.reason,
    status: isVideo ? 'confirmed' : 'pending',
    triage: isVideo ? { acknowledgedAt: new Date(), redFlagsSelected: [], passed: true } : undefined,
    fee: profile.consultationFee, paymentStatus: 'unpaid',
  });

  let consultationId: string | undefined;
  if (isVideo) {
    try {
      const c = await Consultation.create({
        appointmentId: appt._id, patientId: user.id, doctorId: doctorOid, roomName: `consult_${randomBytes(12).toString('hex')}`,
      });
      consultationId = String(c._id);
    } catch (e) {
      await Appointment.deleteOne({ _id: appt._id }); // no half-finished booking (NFR-SAF-4)
      throw e;
    }
  }

  await notify(doctorOid, 'appointment', 'You have a new appointment booking.', '/doctor');
  await notify(user.id, 'appointment', 'Your appointment has been booked.', '/patient/appointments');
  return new Response(JSON.stringify({ appointment: appt, consultationId }), { status: 201, headers: { 'content-type': 'application/json' } });
});
