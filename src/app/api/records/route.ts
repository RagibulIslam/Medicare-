import { route, requireUser, track } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { dbRows, getSupabase } from '../../../lib/db';
import { decryptMedicalRecord } from '../../../lib/medical-data';

// Patients read their own records. Doctors read records they authored. Admins cannot read clinical data.
export const GET = route(async (req) => {
  const user = await requireUser(['patient', 'doctor']);
  let query = getSupabase().from('medical_records').select('*').is('deletedAt', null)
    .order('recordedAt', { ascending: false }).limit(100);
  if (user.role === 'patient') query = query.eq('patientId', user.id);
  else query = query.eq('doctorId', user.id);
  const patientId = req.nextUrl.searchParams.get('patientId');
  if (user.role === 'doctor' && patientId) query = query.eq('patientId', patientId);

  const rows = await dbRows(query);
  const userIds = [...new Set(rows.flatMap((record) => [record.patientId, record.doctorId].filter((id): id is string => !!id)))];
  const users = userIds.length
    ? await dbRows(getSupabase().from('users').select('_id,name').in('_id', userIds))
    : [];
  const byId = new Map(users.map((row) => [row._id, row]));
  track(req, user, 'record.list', 'MedicalRecord');
  return {
    records: rows.map((row) => {
      const record = decryptMedicalRecord(row);
      return {
        ...record,
        patientId: byId.get(row.patientId) ?? row.patientId,
        doctorId: row.doctorId ? byId.get(row.doctorId) ?? row.doctorId : null,
      };
    }),
  };
});
