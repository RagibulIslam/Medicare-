import { route, requireUser, rateLimit, HttpError, track } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { createRoomToken } from '../../../../../lib/livekit';
import { Appointment, Consultation } from '../../../../../models';

// The ONLY way to get into a video room. Doctors may enter once the patient is waiting;
// patients only after the doctor has admitted them. Tokens last 10 minutes and fit one room.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  rateLimit(`token:${user.id}`, 15, 60 * 1000);
  const { c, isDoctor } = await loadConsultation(user, params.id, 'either');

  const appt = await Appointment.findById(c.appointmentId).select('status').lean();
  if (!appt || appt.status !== 'confirmed') throw new HttpError(409, 'Appointment is not active');

  const now = new Date();
  if (isDoctor) {
    if (!['waiting', 'admitted', 'in_progress'].includes(c.state)) throw new HttpError(409, `Consultation is ${c.state}`);
    await Consultation.updateOne({ _id: c._id, 'session.doctorJoinedAt': null }, { $set: { 'session.doctorJoinedAt': now } });
  } else {
    if (!['admitted', 'in_progress'].includes(c.state)) {
      throw new HttpError(403, 'Please wait until the doctor admits you', { state: c.state });
    }
    if (c.state === 'admitted') {
      // First time the patient enters: the call starts.
      await Consultation.updateOne(
        { _id: c._id, state: 'admitted' },
        { $set: { state: 'in_progress', 'session.startedAt': now, 'session.patientJoinedAt': now } },
      );
    } else {
      await Consultation.updateOne({ _id: c._id, 'session.patientJoinedAt': null }, { $set: { 'session.patientJoinedAt': now } });
    }
  }

  const token = await createRoomToken({
    identity: user.id, name: user.name || (isDoctor ? 'Doctor' : 'Patient'), room: c.roomName, role: isDoctor ? 'doctor' : 'patient',
  });
  track(req, user, 'consultation.token', 'Consultation', c._id);
  return { token, url: process.env.NEXT_PUBLIC_LIVEKIT_URL, roomName: c.roomName };
});
