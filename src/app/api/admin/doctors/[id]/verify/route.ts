import { route, body, requireUser, oid, HttpError, track } from '../../../../../../lib/api';
import { verifyDoctorSchema } from '../../../../../../validators/schemas';
import { notify } from '../../../../../../lib/notify';
import { DoctorProfile } from '../../../../../../models';

// :id = the doctor's USER id
export const POST = route(async (req, { params }) => {
  const admin = await requireUser(['admin']);
  const input = await body(req, verifyDoctorSchema);
  const p = await DoctorProfile.findOne({ userId: oid(params.id) });
  if (!p) throw new HttpError(404, 'Doctor profile not found');

  p.set('license.status', input.status);
  p.set('license.verifiedBy', oid(admin.id));
  p.set('license.verifiedAt', new Date());
  p.set('license.rejectionReason', input.status === 'rejected' ? input.reason : undefined);
  if (input.status === 'rejected') {
  p.set('telemedicineEnabled', false);
  p.set('isOnline', false);
}
  await p.save();

  await notify(p.userId, 'system', input.status === 'verified' ? 'Your license was verified.' : 'Your license could not be verified.', '/doctor');
  track(req, admin, `doctor.license.${input.status}`, 'DoctorProfile', p._id);
  return { status: p.license?.status };
});
