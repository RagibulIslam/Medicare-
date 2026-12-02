import { route } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { DoctorProfile, User } from '../../../models';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Public: guests can search. Only verified doctors appear; license details are never exposed.
export const GET = route(async (req) => {
  const sp = req.nextUrl.searchParams;
  const q = sp.get('q')?.trim().slice(0, 60);
  const specialty = sp.get('specialty')?.trim().slice(0, 60);
  const telemedicine = sp.get('telemedicine') === 'true';

  const filter: Record<string, unknown> = { 'license.status': 'verified' };
  if (specialty) filter.specialization = new RegExp(escapeRegex(specialty), 'i');
  if (telemedicine) filter.telemedicineEnabled = true;
  if (q) {
    const users = await User.find({ role: 'doctor', status: 'active', name: new RegExp(escapeRegex(q), 'i') }).select('_id').lean();
    filter.userId = { $in: users.map((u) => u._id) };
  }

  const profiles = await DoctorProfile.find(filter).select('-license').populate('userId', 'name').limit(50).lean();
  return {
    doctors: profiles.map((p) => ({
      doctorId: String((p.userId as unknown as { _id: unknown })._id),
      name: (p.userId as unknown as { name: string }).name,
      specialization: p.specialization, qualifications: p.qualifications, experienceYears: p.experienceYears,
      consultationFee: p.consultationFee, bio: p.bio, photoUrl: p.photoUrl,
      telemedicineEnabled: p.telemedicineEnabled, isOnline: p.isOnline,
    })),
  };
});
