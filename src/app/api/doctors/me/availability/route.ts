import { route, body, requireUser, HttpError } from '../../../../../lib/api';
import { availabilitySchema } from '../../../../../validators/schemas';
import { DoctorProfile } from '../../../../../models';

export const GET = route(async () => {
  const user = await requireUser(['doctor']);
  const p = await DoctorProfile.findOne({ userId: user.id }).select('availability timezone isOnline telemedicineEnabled').lean();
  if (!p) throw new HttpError(404, 'Doctor profile not found');
  return p;
});

export const PUT = route(async (req) => {
  const user = await requireUser(['doctor']);
  const { availability } = await body(req, availabilitySchema);
  const p = await DoctorProfile.findOneAndUpdate({ userId: user.id }, { $set: { availability } }, { new: true });
  if (!p) throw new HttpError(404, 'Doctor profile not found');
  return { availability: p.availability };
});

// PATCH { isOnline: boolean } -> toggles "available for on-demand consults"
export const PATCH = route(async (req) => {
  const user = await requireUser(['doctor']);
  const { isOnline } = (await req.json()) as { isOnline?: unknown };
  if (typeof isOnline !== 'boolean') throw new HttpError(400, 'isOnline must be true or false');
  const p = await DoctorProfile.findOneAndUpdate({ userId: user.id, 'license.status': 'verified' }, { $set: { isOnline } }, { new: true });
  if (!p) throw new HttpError(403, 'Only verified doctors can go online');
  return { isOnline: p.isOnline };
});
