import { route, body, requireUser, oid, HttpError } from '../../../lib/api';
import { createAppointmentSchema } from '../../../validators/schemas';
import { verifyTriageToken } from '../../../lib/triage';
import { getFreeSlots, localDate } from '../../../lib/slots';
import { notify } from '../../../lib/notify';
import { dbResult, dbRows, getSupabase } from '../../../lib/db';
import { randomBytes } from 'crypto';
import { APPOINTMENT_STATUSES } from '../../../models/enums';
import type { AppointmentRow } from '../../../lib/database.types';

function isAppointmentStatus(value: string): value is AppointmentRow['status'] {
  return APPOINTMENT_STATUSES.some((status) => status === value);
}

export const GET = route(async (req) => {
  const user = await requireUser();
  const status = req.nextUrl.searchParams.get('status');
  let itemsQuery = getSupabase().from('appointments').select('*').order('startAt', { ascending: false }).limit(100);
  if (user.role === 'patient') itemsQuery = itemsQuery.eq('patientId', user.id);
  if (user.role === 'doctor') itemsQuery = itemsQuery.eq('doctorId', user.id);
  if (status) {
    if (!isAppointmentStatus(status)) throw new HttpError(400, 'Invalid appointment status');
    itemsQuery = itemsQuery.eq('status', status);
  }
  const items = await dbRows(itemsQuery);
  if (!items.length) return { appointments: [] };
  const [cons, users] = await Promise.all([
    dbRows(getSupabase().from('consultations').select('_id,appointmentId,state')
      .in('appointmentId', items.map((item) => item._id))),
    dbRows(getSupabase().from('users').select('_id,name')
      .in('_id', [...new Set(items.flatMap((item) => [item.doctorId, item.patientId]))])),
  ]);
  const byAppt = new Map(cons.map((c) => [String(c.appointmentId), { id: String(c._id), state: c.state }]));
  const byUser = new Map(users.map((row) => [row._id, { _id: row._id, name: row.name }]));
  return {
    appointments: items.map((item) => ({
      ...item,
      doctorId: byUser.get(item.doctorId) ?? item.doctorId,
      patientId: byUser.get(item.patientId) ?? item.patientId,
      consultation: byAppt.get(item._id) ?? null,
    })),
  };
});

export const POST = route(async (req) => {
  const user = await requireUser(['patient']);
  const input = await body(req, createAppointmentSchema);
  const doctorOid = oid(input.doctorId);

  const profile = await dbResult(getSupabase().from('doctor_profiles').select('*')
    .eq('userId', doctorOid).eq('licenseStatus', 'verified').maybeSingle());
  if (!profile) throw new HttpError(404, 'Doctor not available');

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
  const appt = await dbResult(getSupabase().from('appointments').insert({
    patientId: user.id, doctorId: doctorOid, type: input.type,
    startAt: slot.startAt.toISOString(), endAt: slot.endAt.toISOString(), reason: input.reason,
    status: isVideo ? 'confirmed' : 'pending',
    triage: isVideo
      ? { acknowledgedAt: new Date().toISOString(), redFlagsSelected: [], passed: true }
      : { redFlagsSelected: [], passed: false },
    fee: profile.consultationFee, paymentStatus: 'unpaid',
  }).select('*').single());
  if (!appt) throw new HttpError(500, 'Appointment could not be created');

  let consultationId: string | undefined;
  if (isVideo) {
    try {
      const c = await dbResult(getSupabase().from('consultations').insert({
        appointmentId: appt._id, patientId: user.id, doctorId: doctorOid,
        roomName: `consult_${randomBytes(12).toString('hex')}`,
      }).select('_id').single());
      if (!c) throw new HttpError(500, 'Consultation could not be created');
      consultationId = c._id;
    } catch (e) {
      await dbResult(getSupabase().from('appointments').delete().eq('_id', appt._id));
      throw e;
    }
  }

  await notify(doctorOid, 'appointment', 'You have a new appointment booking.', '/doctor');
  await notify(user.id, 'appointment', 'Your appointment has been booked.', '/patient/appointments');
  return new Response(JSON.stringify({ appointment: appt, consultationId }), { status: 201, headers: { 'content-type': 'application/json' } });
});
