import { route, requireUser } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { Consultation } from '../../../models';

// Doctor's queue (waiting / upcoming) or the patient's own consultations.
export const GET = route(async (req) => {
  const user = await requireUser(['patient', 'doctor']);
  const state = req.nextUrl.searchParams.get('state');
  const filter: Record<string, unknown> = user.role === 'doctor' ? { doctorId: user.id } : { patientId: user.id };
  if (state) filter.state = { $in: state.split(',') };
  const items = await Consultation.find(filter).sort({ createdAt: -1 }).limit(50)
    .select('appointmentId state createdAt session.admittedAt session.endedAt')
    .populate('appointmentId', 'startAt endAt type reason status paymentStatus')
    .populate(user.role === 'doctor' ? 'patientId' : 'doctorId', 'name').lean();
  return { consultations: items };
});