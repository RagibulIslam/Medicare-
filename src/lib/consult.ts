import { Consultation } from '../models';
import { HttpError, oid, type SessionUser } from './api';

/** Loads a consultation only if the user is one of its two participants. Others get a 404 (no information leak). */
export async function loadConsultation(user: SessionUser, id: string, side: 'doctor' | 'patient' | 'either') {
  const c = await Consultation.findById(oid(id));
  const isDoctor = !!c && String(c.doctorId) === user.id;
  const isPatient = !!c && String(c.patientId) === user.id;
  const allowed = side === 'doctor' ? isDoctor : side === 'patient' ? isPatient : isDoctor || isPatient;
  if (!c || !allowed) throw new HttpError(404, 'Consultation not found');
  return { c, isDoctor, isPatient };
}

/** Can the patient enter the waiting room now? On-demand: always. Scheduled: shortly before start until shortly after end. */
export function withinJoinWindow(appt: { type: string; startAt: Date; endAt: Date }) {
  if (process.env.TELE_DEV_BYPASS_TIME_WINDOW === 'true' || appt.type === 'video_on_demand') return true;
  const early = Number(process.env.JOIN_WINDOW_MINUTES || 15) * 60 * 1000;
  const now = Date.now();
  return now >= appt.startAt.getTime() - early && now <= appt.endAt.getTime() + 30 * 60 * 1000;
}
