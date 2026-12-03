import { route, requireUser, HttpError, track } from '../../../../../lib/api';
import { loadConsultation } from '../../../../../lib/consult';
import { dbResult, getSupabase } from '../../../../../lib/db';
import { decryptConsultation } from '../../../../../lib/medical-data';

// Post-call summary. Patients see the summary, prescription and their own intake — never the doctor's private notes.
export const GET = route(async (req, { params }) => {
  const user = await requireUser(['patient', 'doctor']);
  const { c, isDoctor } = await loadConsultation(user, params.id, 'either');
  if (!isDoctor && c.state !== 'ended') throw new HttpError(409, 'The summary is available after the consultation ends');

  const o = decryptConsultation(c);
  const appt = await dbResult(getSupabase().from('appointments')
    .select('_id,startAt,endAt,type,reason').eq('_id', c.appointmentId).maybeSingle());
  track(req, user, 'consultation.summary.read', 'Consultation', c._id);

  const shared = {
    id: c._id, state: o.state, appointment: appt,
    session: { startedAt: o.session?.startedAt, endedAt: o.session?.endedAt, durationSec: o.session?.durationSec },
    summary: o.summary, prescription: o.prescription, followUpDate: o.clinicalNotes?.followUpDate,
    intake: o.intake, chat: o.chat,
  };
  return isDoctor ? { ...shared, clinicalNotes: o.clinicalNotes, callLog: o.callLog } : shared;
});
