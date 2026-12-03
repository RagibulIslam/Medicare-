import { route, oid, HttpError } from '../../../../lib/api';
import { dbResult, getSupabase } from '../../../../lib/db';

// Public doctor profile (no license details).
export const GET = route(async (_req, { params }) => {
  const userId = oid(params.id);
  const p = await dbResult(getSupabase().from('doctor_profiles')
    .select('_id,userId,specialization,qualifications,experienceYears,consultationFee,bio,telemedicineEnabled,isOnline')
    .eq('userId', userId).eq('licenseStatus', 'verified').maybeSingle());
  if (!p) throw new HttpError(404, 'Doctor not found');
  const user = await dbResult(getSupabase().from('users').select('name')
    .eq('_id', userId).eq('role', 'doctor').eq('status', 'active').maybeSingle());
  if (!user) throw new HttpError(404, 'Doctor not found');
  return {
    doctor: {
      doctorId: params.id, name: user.name,
      specialization: p.specialization, qualifications: p.qualifications, experienceYears: p.experienceYears,
      consultationFee: p.consultationFee, bio: p.bio, telemedicineEnabled: p.telemedicineEnabled, isOnline: p.isOnline,
    },
  };
});
