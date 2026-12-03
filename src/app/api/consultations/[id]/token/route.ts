import { route, requireUser, rateLimit, HttpError, track } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { createRoomToken } from '../../../../../lib/livekit';
import { dbResult, getSupabase } from '../../../../../lib/db';

// The ONLY way to get into a video room. Doctors may enter once the patient is waiting;
// patients only after the doctor has admitted them. Tokens last 10 minutes and fit one room.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  rateLimit(`token:${user.id}`, 15, 60 * 1000);
  const { c, isDoctor } = await loadConsultation(user, params.id, 'either');

  const appt = await dbResult(getSupabase().from('appointments').select('status')
    .eq('_id', c.appointmentId).maybeSingle());
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'Appointment is not active');

  const now = new Date();
  if (isDoctor) {
    if (!['waiting', 'admitted', 'in_progress'].includes(c.state)) throw new HttpError(409, `Consultation is ${c.state}`);
    await dbResult(getSupabase().rpc('mark_consultation_joined', {
      p_consultation_id: c._id, p_side: 'doctor', p_at: now.toISOString(),
    }));
  } else {
    if (!['admitted', 'in_progress'].includes(c.state)) {
      throw new HttpError(403, 'Please wait until the doctor admits you', { state: c.state });
    }
    await dbResult(getSupabase().rpc('mark_consultation_joined', {
      p_consultation_id: c._id, p_side: 'patient', p_at: now.toISOString(),
    }));
  }

  const token = await createRoomToken({
    identity: user.id, name: user.name || (isDoctor ? 'Doctor' : 'Patient'), room: c.roomName, role: isDoctor ? 'doctor' : 'patient',
  });
  track(req, user, 'consultation.token', 'Consultation', c._id);
  return { token, url: process.env.NEXT_PUBLIC_LIVEKIT_URL, roomName: c.roomName };
});
