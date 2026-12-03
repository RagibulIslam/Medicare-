import { route, requireUser } from '../../../../lib/api';
export const dynamic = 'force-dynamic';
import { dbRows, getSupabase } from '../../../../lib/db';

export const GET = route(async () => {
  await requireUser(['admin']);
  const items = await dbRows(getSupabase().from('doctor_profiles')
    .select('userId,specialization,license,licenseStatus').order('licenseStatus'));
  const users = items.length
    ? await dbRows(getSupabase().from('users').select('_id,name,email')
      .in('_id', items.map((p) => p.userId)))
    : [];
  const byId = new Map(users.map((u) => [u._id, u]));
  return {
    doctors: items.flatMap((p) => {
      const user = byId.get(p.userId);
      return user ? [{
        userId: p.userId, name: user.name, email: user.email,
        specialization: p.specialization, licenseNumber: p.license?.number,
        issuingBody: p.license?.issuingBody, status: p.licenseStatus,
      }] : [];
    }),
  };
});