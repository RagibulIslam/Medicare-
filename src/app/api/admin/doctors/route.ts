import { route, requireUser } from '../../../../lib/api';
export const dynamic = 'force-dynamic';
import { DoctorProfile } from '../../../../models';

export const GET = route(async () => {
  await requireUser(['admin']);
  const items = await DoctorProfile.find().select('specialization license.number license.issuingBody license.status userId')
    .populate('userId', 'name email').sort({ 'license.status': 1 }).lean();
  return {
    doctors: items.map((p) => ({
      userId: String((p.userId as unknown as { _id: unknown })._id),
      name: (p.userId as unknown as { name: string }).name,
      email: (p.userId as unknown as { email: string }).email,
      specialization: p.specialization, licenseNumber: p.license?.number, issuingBody: p.license?.issuingBody, status: p.license?.status,
    })),
  };
});