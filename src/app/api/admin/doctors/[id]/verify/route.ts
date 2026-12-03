import { route, body, requireUser, oid, HttpError, track } from '../../../../../../lib/api';
import { verifyDoctorSchema } from '../../../../../../validators/schemas';
import { notify } from '../../../../../../lib/notify';
import { dbResult, getSupabase } from '../../../../../../lib/db';

// :id = the doctor's USER id
export const POST = route(async (req, { params }) => {
  const admin = await requireUser(['admin']);
  const input = await body(req, verifyDoctorSchema);
  const userId = oid(params.id);
  const p = await dbResult(getSupabase().from('doctor_profiles').select('_id,userId,license')
    .eq('userId', userId).maybeSingle());
  if (!p) throw new HttpError(404, 'Doctor profile not found');

  const license = {
    ...p.license,
    status: input.status,
    verifiedBy: oid(admin.id),
    verifiedAt: new Date().toISOString(),
    rejectionReason: input.status === 'rejected' ? input.reason ?? null : null,
  };
  await dbResult(getSupabase().from('doctor_profiles').update({
    license, licenseStatus: input.status,
    ...(input.status === 'rejected' ? { telemedicineEnabled: false, isOnline: false } : {}),
  }).eq('_id', p._id));

  await notify(p.userId, 'system', input.status === 'verified' ? 'Your license was verified.' : 'Your license could not be verified.', '/doctor');
  track(req, admin, `doctor.license.${input.status}`, 'DoctorProfile', p._id);
  return { status: input.status };
});
