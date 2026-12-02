import { route, oid, HttpError } from '../../../../lib/api';
import { DoctorProfile } from '../../../../models';

// Public doctor profile (no license details).
export const GET = route(async (_req, { params }) => {
  const p = await DoctorProfile.findOne({ userId: oid(params.id), 'license.status': 'verified' })
    .select('-license').populate('userId', 'name').lean();
  if (!p) throw new HttpError(404, 'Doctor not found');
  return {
    doctor: {
      doctorId: params.id, name: (p.userId as unknown as { name: string }).name,
      specialization: p.specialization, qualifications: p.qualifications, experienceYears: p.experienceYears,
      consultationFee: p.consultationFee, bio: p.bio, telemedicineEnabled: p.telemedicineEnabled, isOnline: p.isOnline,
    },
  };
});
