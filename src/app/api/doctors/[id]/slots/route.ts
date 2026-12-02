import { route, oid, HttpError } from '../../../../../lib/api';
import { getFreeSlots } from '../../../../../lib/slots';
import { DoctorProfile } from '../../../../../models';

// GET /api/doctors/:doctorUserId/slots?date=YYYY-MM-DD&mode=video|in_person
export const GET = route(async (req, { params }) => {
  const date = req.nextUrl.searchParams.get('date') ?? '';
  const mode = req.nextUrl.searchParams.get('mode') === 'in_person' ? 'in_person' : 'video';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'date must be YYYY-MM-DD');

  const profile = await DoctorProfile.findOne({ userId: oid(params.id), 'license.status': 'verified' });
  if (!profile) throw new HttpError(404, 'Doctor not found');
  if (mode === 'video' && !profile.telemedicineEnabled) return { slots: [] };

  const slots = await getFreeSlots(profile, date, mode);
  return { timezone: profile.timezone, slots: slots.map((s) => ({ startAt: s.startAt, endAt: s.endAt, mode: s.mode })) };
});
