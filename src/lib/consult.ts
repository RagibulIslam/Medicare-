import { HttpError, type SessionUser } from './api';
import { dbResult, getSupabase } from './db';

/** Loads a consultation only if the user is one of its two participants. Others get a 404 (no information leak). */
export async function loadConsultation(user: SessionUser, id: string, side: 'doctor' | 'patient' | 'either') {
  const c = await dbResult(getSupabase().from('consultations').select('*').eq('_id', id).maybeSingle());
  const isDoctor = !!c && c.doctorId === user.id;
  const isPatient = !!c && c.patientId === user.id;
  const allowed = side === 'doctor' ? isDoctor : side === 'patient' ? isPatient : isDoctor || isPatient;
  if (!c || !allowed) throw new HttpError(404, 'Consultation not found');
  return { c, isDoctor, isPatient };
}

/** Can the patient enter the waiting room now? On-demand: always. Scheduled: shortly before start until shortly after end. */
export function withinJoinWindow(appt: { type: string; startAt: string | Date; endAt: string | Date }) {
  if (process.env.TELE_DEV_BYPASS_TIME_WINDOW === 'true' || appt.type === 'video_on_demand') return true;
  const early = Number(process.env.JOIN_WINDOW_MINUTES || 15) * 60 * 1000;
  const now = Date.now();
  return now >= new Date(appt.startAt).getTime() - early && now <= new Date(appt.endAt).getTime() + 30 * 60 * 1000;
}
