import { route, body, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { prescriptionSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../lib/db';

// Issues (or re-issues) the e-prescription. PDF generation is added in Phase 3.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { items } = await body(req, prescriptionSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  if (!['in_progress', 'ended'].includes(c.state)) throw new HttpError(409, 'Prescriptions can be issued during or right after the call');

  const issuedAt = new Date().toISOString();
  const prescription = { ...c.prescription, items, issuedAt, signedBy: oid(user.id) };
  const saved = await dbResult(getSupabase().from('consultations').update({ prescription })
    .eq('_id', c._id).in('state', ['in_progress', 'ended']).select('_id').maybeSingle());
  if (!saved) throw new HttpError(409, 'Consultation changed while the prescription was being saved. Please retry.');

  await notify(c.patientId, 'consultation', 'Your doctor issued a prescription.', `/consultation/${c._id}/summary`);
  track(req, user, 'prescription.issue', 'Consultation', c._id);
  return { issuedAt, itemCount: items.length };
});
