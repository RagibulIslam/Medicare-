import { route, requireUser, HttpError } from '../../../lib/api';
export const dynamic = 'force-dynamic';
import { dbRows, getSupabase } from '../../../lib/db';
import { CONSULTATION_STATES } from '../../../models/enums';
import type { ConsultationRow } from '../../../lib/database.types';

function isConsultationState(value: string): value is ConsultationRow['state'] {
  return CONSULTATION_STATES.some((candidate) => candidate === value);
}

// Doctor's queue (waiting / upcoming) or the patient's own consultations.
export const GET = route(async (req) => {
  const user = await requireUser(['patient', 'doctor']);
  const state = req.nextUrl.searchParams.get('state');
  let itemsQuery = getSupabase().from('consultations').select('*')
    .order('createdAt', { ascending: false }).limit(50);
  itemsQuery = user.role === 'doctor' ? itemsQuery.eq('doctorId', user.id) : itemsQuery.eq('patientId', user.id);
  if (state) {
    const states = state.split(',');
    if (!states.every(isConsultationState)) throw new HttpError(400, 'Invalid consultation state');
    itemsQuery = itemsQuery.in('state', states);
  }
  const items = await dbRows(itemsQuery);
  if (!items.length) return { consultations: [] };
  const appointmentIds = items.map((item) => item.appointmentId);
  const userIds = [...new Set(items.map((item) => user.role === 'doctor' ? item.patientId : item.doctorId))];
  const [appointments, users] = await Promise.all([
    dbRows(getSupabase().from('appointments')
      .select('_id,startAt,endAt,type,reason,status,paymentStatus').in('_id', appointmentIds)),
    dbRows(getSupabase().from('users').select('_id,name').in('_id', userIds)),
  ]);
  const appointmentById = new Map(appointments.map((row) => [row._id, row]));
  const userById = new Map(users.map((row) => [row._id, row]));
  return {
    consultations: items.map((item) => ({
      _id: item._id,
      state: item.state,
      createdAt: item.createdAt,
      session: { admittedAt: item.session.admittedAt, endedAt: item.session.endedAt },
      appointmentId: appointmentById.get(item.appointmentId) ?? null,
      ...(user.role === 'doctor'
        ? { patientId: userById.get(item.patientId) ?? null }
        : { doctorId: userById.get(item.doctorId) ?? null }),
    })),
  };
});