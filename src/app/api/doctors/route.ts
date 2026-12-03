import { route } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { dbRows, getSupabase } from '../../../lib/db';

// Public: guests can search. Only verified doctors appear; license details are never exposed.
export const GET = route(async (req) => {
  const sp = req.nextUrl.searchParams;
  const q = sp.get('q')?.trim().slice(0, 60);
  const specialty = sp.get('specialty')?.trim().slice(0, 60);
  const telemedicine = sp.get('telemedicine') === 'true';

  const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');
  let usersQuery = getSupabase().from('users').select('_id,name')
    .eq('role', 'doctor').eq('status', 'active').order('name').limit(100);
  if (q) usersQuery = usersQuery.ilike('name', `%${escapeLike(q)}%`);
  const users = await dbRows(usersQuery);
  if (!users.length) return { doctors: [] };

  let profilesQuery = getSupabase().from('doctor_profiles')
    .select('_id,userId,specialization,qualifications,experienceYears,consultationFee,bio,photoUrl,telemedicineEnabled,isOnline')
    .eq('licenseStatus', 'verified').in('userId', users.map((u) => u._id)).limit(50);
  if (specialty) profilesQuery = profilesQuery.ilike('specialization', `%${escapeLike(specialty)}%`);
  if (telemedicine) profilesQuery = profilesQuery.eq('telemedicineEnabled', true);
  const profiles = await dbRows(profilesQuery);
  const names = new Map(users.map((u) => [u._id, u.name]));
  return {
    doctors: profiles.map((p) => ({
      doctorId: p.userId,
      name: names.get(p.userId) ?? '',
      specialization: p.specialization, qualifications: p.qualifications, experienceYears: p.experienceYears,
      consultationFee: p.consultationFee, bio: p.bio, photoUrl: p.photoUrl,
      telemedicineEnabled: p.telemedicineEnabled, isOnline: p.isOnline,
    })),
  };
});
