import { route, body, requireUser, oid, HttpError, track } from '../../../../../lib/api';
import { prescriptionSchema } from '../../../../../validators/schemas';
import { loadConsultation } from '../../../../../lib/consult';
import { notify } from '../../../../../lib/notify';

// Issues (or re-issues) the e-prescription. PDF generation is added in Phase 3.
export const POST = route(async (req, { params }) => {
  const user = await requireUser(['doctor']);
  const { items } = await body(req, prescriptionSchema);
  const { c } = await loadConsultation(user, params.id, 'doctor');
  if (!['in_progress', 'ended'].includes(c.state)) throw new HttpError(409, 'Prescriptions can be issued during or right after the call');

  c.set('prescription.items', items);
  c.set('prescription.issuedAt', new Date());
  c.set('prescription.signedBy', oid(user.id));
  await c.save();

  await notify(c.patientId, 'consultation', 'Your doctor issued a prescription.', `/consultation/${String(c._id)}/summary`);
  track(req, user, 'prescription.issue', 'Consultation', c._id);
  return { issuedAt: c.prescription?.issuedAt, itemCount: items.length };
});
