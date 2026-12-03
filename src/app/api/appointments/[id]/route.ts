import { route, body, requireUser, oid, HttpError, track } from '../../../../lib/api';
import { patchAppointmentSchema } from '../../../../validators/schemas';
import { getFreeSlots, localDate } from '../../../../lib/slots';
import { notify } from '../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../lib/db';
import { canTransition } from '../../../../models/Consultation';
import type { AppointmentRow } from '../../../../lib/database.types';

export const PATCH = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor', 'admin']);
  const input = await body(req, patchAppointmentSchema);
  const appointmentId = oid(params.id);
  const appt = await dbResult(getSupabase().from('appointments').select('*')
    .eq('_id', appointmentId).maybeSingle());
  const isPatient = !!appt && appt.patientId === user.id;
  const isDoctor = !!appt && appt.doctorId === user.id;
  if (!appt || (!isPatient && !isDoctor && user.role !== 'admin')) throw new HttpError(404, 'Appointment not found');
  if (!['pending', 'confirmed'].includes(appt.status)) throw new HttpError(409, `Appointment is already ${appt.status}`);

  const consultation = await dbResult(getSupabase().from('consultations').select('*')
    .eq('appointmentId', appt._id).maybeSingle());
  if (consultation && ['admitted', 'in_progress', 'ended'].includes(consultation.state)) {
    throw new HttpError(409, 'This consultation has already started');
  }
  const other = isPatient ? appt.doctorId : appt.patientId;
  const update: Partial<AppointmentRow> = {};

  switch (input.action) {
    case 'accept':
    case 'reject': {
      if (!isDoctor) throw new HttpError(403, 'Only the doctor can do this');
      if (input.action === 'accept') {
        if (appt.status !== 'pending') throw new HttpError(409, 'Appointment is not pending');
        update.status = 'confirmed';
      } else {
        Object.assign(update, { status: 'cancelled', cancelledBy: oid(user.id), cancelReason: input.reason ?? null });
      }
      break;
    }
    case 'cancel': {
      if (isPatient) {
        const limitH = Number(process.env.CANCEL_LIMIT_HOURS || 24);
        if (new Date(appt.startAt).getTime() - Date.now() < limitH * 3600 * 1000) {
          throw new HttpError(409, `Appointments can only be cancelled at least ${limitH} hours before the visit. Please contact the hospital.`);
        }
      }
      Object.assign(update, { status: 'cancelled', cancelledBy: oid(user.id), cancelReason: input.reason ?? null });
      break;
    }
    case 'reschedule': {
      if (!isPatient) throw new HttpError(403, 'Only the patient can reschedule');
      const limitH = Number(process.env.CANCEL_LIMIT_HOURS || 24);
      if (new Date(appt.startAt).getTime() - Date.now() < limitH * 3600 * 1000) {
        throw new HttpError(409, `Appointments can only be changed at least ${limitH} hours before the visit.`);
      }
      if (appt.type === 'video_on_demand') throw new HttpError(409, 'On-demand consultations cannot be rescheduled');
      const profile = await dbResult(getSupabase().from('doctor_profiles').select('*')
        .eq('userId', appt.doctorId).maybeSingle());
      if (!profile) throw new HttpError(404, 'Doctor not found');
      const mode = appt.type === 'video_scheduled' ? 'video' : 'in_person';
      const startAt = new Date(input.startAt);
      const free = await getFreeSlots(profile, localDate(startAt, profile.timezone || 'Asia/Dhaka'), mode);
      const slot = free.find((s) => s.startAt.getTime() === startAt.getTime());
      if (!slot) throw new HttpError(409, 'That time slot is not available');
      update.startAt = slot.startAt.toISOString();
      update.endAt = slot.endAt.toISOString();
      break;
    }
  }
  const updatedAppt = await dbResult(getSupabase().from('appointments').update(update)
    .eq('_id', appt._id).select('*').maybeSingle());
  if (!updatedAppt) throw new HttpError(409, 'Appointment changed while you were updating it. Please retry.');

  if ((input.action === 'cancel' || input.action === 'reject') && consultation && canTransition(consultation.state, 'missed')) {
    await dbResult(getSupabase().from('consultations').update({ state: 'missed' })
      .eq('_id', consultation._id).eq('state', consultation.state));
  }
  await notify(other, 'appointment', `An appointment was updated (${input.action}).`, '/');
  track(req, user, `appointment.${input.action}`, 'Appointment', updatedAppt._id);
  return { appointment: updatedAppt };
});
