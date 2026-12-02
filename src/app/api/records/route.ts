import { route, requireUser, track } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { MedicalRecord } from '../../../models';

// Patients read their own records. Doctors read records they authored. Admins cannot read clinical data.
export const GET = route(async (req) => {
  const user = await requireUser(['patient', 'doctor']);
  const filter: Record<string, unknown> = { deletedAt: null, ...(user.role === 'patient' ? { patientId: user.id } : { doctorId: user.id }) };
  const patientId = req.nextUrl.searchParams.get('patientId');
  if (user.role === 'doctor' && patientId) filter.patientId = patientId;

  const records = await MedicalRecord.find(filter).sort({ recordedAt: -1 }).limit(100)
    .populate('doctorId', 'name').populate('patientId', 'name');
  track(req, user, 'record.list', 'MedicalRecord');
  return { records: records.map((r) => r.toJSON()) }; // toJSON runs getters, so encrypted fields are decrypted
});
