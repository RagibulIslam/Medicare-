import { route, requireUser, HttpError } from '../../../../lib/api';
import { loadConsultation } from '../../../../lib/consult';
import { dbResult, getSupabase } from '../../../../lib/db';
import { decryptConsultation } from '../../../../lib/medical-data';

// Lightweight status endpoint: the waiting room polls this every few seconds.
// roomName is never returned here; the token endpoint is the only way into the room.
export const GET = route(async (_req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  const { c, isDoctor } = await loadConsultation(user, params.id, 'either');
  const appt = await dbResult(getSupabase().from('appointments').select('*')
    .eq('_id', c.appointmentId).maybeSingle());
  if (!appt) throw new HttpError(404, 'Appointment not found');
  const counterpart = await dbResult(getSupabase().from('users').select('name')
    .eq('_id', isDoctor ? c.patientId : c.doctorId).maybeSingle());
  return {
    id: c._id, state: c.state, role: isDoctor ? 'doctor' : 'patient',
    counterpartName: counterpart?.name,
    appointment: { id: appt._id, startAt: appt.startAt, endAt: appt.endAt, type: appt.type, reason: appt.reason, status: appt.status, paymentStatus: appt.paymentStatus, fee: appt.fee },
    intakeSubmitted: !!c.intake.submittedAt,
    intake: isDoctor ? decryptConsultation(c).intake : undefined, // doctor sees what the patient entered in the waiting room
  };
});
