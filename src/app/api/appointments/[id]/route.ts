import { route, body, requireUser, oid, HttpError, track } from '../../../../lib/api';
import { patchAppointmentSchema } from '../../../../validators/schemas';
import { getFreeSlots, localDate } from '../../../../lib/slots';
import { notify } from '../../../../lib/notify';
import { Appointment, Consultation, DoctorProfile, canTransition } from '../../../../models';

export const PATCH = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor', 'admin']);
  const input = await body(req, patchAppointmentSchema);
  const appt = await Appointment.findById(oid(params.id));
  const isPatient = !!appt && String(appt.patientId) === user.id;
  const isDoctor = !!appt && String(appt.doctorId) === user.id;
  if (!appt || (!isPatient && !isDoctor && user.role !== 'admin')) throw new HttpError(404, 'Appointment not found');
  if (!['pending', 'confirmed'].includes(appt.status)) throw new HttpError(409, `Appointment is already ${appt.status}`);

  const consultation = await Consultation.findOne({ appointmentId: appt._id });
  if (consultation && ['admitted', 'in_progress', 'ended'].includes(consultation.state)) {
    throw new HttpError(409, 'This consultation has already started');
  }
  const other = isPatient ? appt.doctorId : appt.patientId;

  switch (input.action) {
    case 'accept':
    case 'reject': {
      if (!isDoctor) throw new HttpError(403, 'Only the doctor can do this');
      if (input.action === 'accept') {
        if (appt.status !== 'pending') throw new HttpError(409, 'Appointment is not pending');
        appt.status = 'confirmed';
      } else {
        appt.status = 'cancelled'; appt.cancelledBy = oid(user.id); appt.cancelReason = input.reason;
      }
      break;
    }
    case 'cancel': {
      if (isPatient) {
        const limitH = Number(process.env.CANCEL_LIMIT_HOURS || 24);
        if (appt.startAt.getTime() - Date.now() < limitH * 3600 * 1000) {
          throw new HttpError(409, `Appointments can only be cancelled at least ${limitH} hours before the visit. Please contact the hospital.`);
        }
      }
      appt.status = 'cancelled'; appt.cancelledBy = oid(user.id); appt.cancelReason = input.reason;
      break;
    }
    case 'reschedule': {
      if (!isPatient) throw new HttpError(403, 'Only the patient can reschedule');
      const limitH = Number(process.env.CANCEL_LIMIT_HOURS || 24);
      if (appt.startAt.getTime() - Date.now() < limitH * 3600 * 1000) {
        throw new HttpError(409, `Appointments can only be changed at least ${limitH} hours before the visit.`);
      }
      if (appt.type === 'video_on_demand') throw new HttpError(409, 'On-demand consultations cannot be rescheduled');
      const profile = await DoctorProfile.findOne({ userId: appt.doctorId });
      if (!profile) throw new HttpError(404, 'Doctor not found');
      const mode = appt.type === 'video_scheduled' ? 'video' : 'in_person';
      const startAt = new Date(input.startAt);
      const free = await getFreeSlots(profile, localDate(startAt, profile.timezone || 'Asia/Dhaka'), mode);
      const slot = free.find((s) => s.startAt.getTime() === startAt.getTime());
      if (!slot) throw new HttpError(409, 'That time slot is not available');
      appt.startAt = slot.startAt; appt.endAt = slot.endAt;
      break;
    }
  }
  await appt.save(); // unique index rejects a clash with another booking

  if ((input.action === 'cancel' || input.action === 'reject') && consultation && canTransition(consultation.state, 'missed')) {
    consultation.state = 'missed';
    await consultation.save();
  }
  await notify(other, 'appointment', `An appointment was updated (${input.action}).`, '/');
  track(req, user, `appointment.${input.action}`, 'Appointment', appt._id);
  return { appointment: appt };
});
