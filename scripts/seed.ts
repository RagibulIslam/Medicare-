/**
 * Dev seed: npm run seed          -> only seeds if the database has no users
 *           npm run seed:reset    -> clears the Supabase tables, then seeds
 * All data below is fake. Never run against production.
 */
import { randomBytes } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/database.types';
import { encryptField } from '../src/lib/crypto';
import { hashPassword } from '../src/lib/password';

type Result<T> = PromiseLike<{ data: T; error: { message: string; code?: string } | null }>;

async function result<T>(request: Result<T>): Promise<T> {
  const { data, error } = await request;
  if (error) throw new Error(`Supabase request failed (${error.code ?? 'unknown'}): ${error.message}`);
  return data;
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.');
const supabase = createClient<Database>(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function at(daysFromNow: number, hour: number, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

const room = () => `consult_${randomBytes(12).toString('hex')}`;
const encrypt = (value: string) => encryptField(value) as string;

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production.');

  const reset = process.argv.includes('--reset');
  if (reset) {
    await result(supabase.rpc('reset_demo_data'));
    console.log('Supabase tables cleared.');
  } else {
    const { count, error } = await supabase.from('users').select('_id', { count: 'exact', head: true });
    if (error) throw new Error(`Could not check Supabase users (${error.code}): ${error.message}`);
    if ((count ?? 0) > 0) {
      console.log('Users already exist. Use `npm run seed:reset` to clear and reseed this development database.');
      return;
    }
  }

  const departments = await result(supabase.from('departments').insert([
    { name: 'Cardiology', description: 'Heart and blood vessels' },
    { name: 'Dermatology', description: 'Skin, hair and nails' },
    { name: 'General Medicine', description: 'Primary care and general consultations' },
  ]).select('_id,name'));
  if (!departments) throw new Error('Supabase did not return the seeded departments.');

  const password = process.env.SEED_PASSWORD || 'ChangeMe!123';
  const passwordHash = await hashPassword(password);
  const verifiedAt = new Date().toISOString();
  const users = await result(supabase.from('users').insert([
    { passwordHash, status: 'active', emailVerifiedAt: verifiedAt, email: 'admin@medicare.test', name: 'Hospital Admin', role: 'admin', phone: '+8801700000001' },
    { passwordHash, status: 'active', emailVerifiedAt: verifiedAt, email: 'dr.rahman@medicare.test', name: 'Dr. Tanvir Rahman', role: 'doctor', phone: '+8801700000002' },
    { passwordHash, status: 'active', emailVerifiedAt: verifiedAt, email: 'dr.chowdhury@medicare.test', name: 'Dr. Nusrat Chowdhury', role: 'doctor', phone: '+8801700000003' },
    { passwordHash, status: 'active', emailVerifiedAt: verifiedAt, email: 'patient.a@medicare.test', name: 'Arif Hasan', role: 'patient', phone: '+8801700000004' },
    { passwordHash, status: 'active', emailVerifiedAt: verifiedAt, email: 'patient.b@medicare.test', name: 'Sadia Islam', role: 'patient', phone: '+8801700000005' },
  ]).select('_id,email'));
  if (!users) throw new Error('Supabase did not return the seeded users.');
  const id = new Map(users.map((user) => [user.email, user._id]));
  const adminId = id.get('admin@medicare.test');
  const rahmanId = id.get('dr.rahman@medicare.test');
  const chowdhuryId = id.get('dr.chowdhury@medicare.test');
  const patientAId = id.get('patient.a@medicare.test');
  const patientBId = id.get('patient.b@medicare.test');
  if (!adminId || !rahmanId || !chowdhuryId || !patientAId || !patientBId) {
    throw new Error('Supabase did not return all seeded user IDs.');
  }
  const cardioId = departments.find((department) => department.name === 'Cardiology')?._id;
  const dermId = departments.find((department) => department.name === 'Dermatology')?._id;
  if (!cardioId || !dermId) throw new Error('Required seeded departments were not created.');

  const weekday = (mode: 'in_person' | 'video', start: string, end: string) =>
    [0, 1, 2, 3, 4].map((dayOfWeek) => ({ dayOfWeek, start, end, mode, slotMinutes: 20 }));
  await result(supabase.from('doctor_profiles').insert([
    {
      userId: rahmanId, departmentId: cardioId, specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD (Cardiology)'], experienceYears: 12, consultationFee: 1200,
      bio: 'Fake seed doctor for development.', telemedicineEnabled: true, isOnline: true,
      licenseStatus: 'verified',
      license: { number: 'SEED-0001', issuingBody: 'BMDC', status: 'verified', verifiedBy: adminId, verifiedAt },
      availability: [...weekday('video', '10:00', '13:00'), ...weekday('in_person', '16:00', '19:00')],
    },
    {
      userId: chowdhuryId, departmentId: dermId, specialization: 'Dermatology',
      qualifications: ['MBBS', 'DDV'], experienceYears: 8, consultationFee: 900,
      bio: 'Fake seed doctor for development.', telemedicineEnabled: true, isOnline: false,
      licenseStatus: 'verified',
      license: { number: 'SEED-0002', issuingBody: 'BMDC', status: 'verified', verifiedBy: adminId, verifiedAt },
      availability: weekday('video', '14:00', '18:00'),
    },
  ]));

  await result(supabase.from('patient_profiles').insert([
    {
      userId: patientAId, dob: '1990-05-14T00:00:00.000Z', gender: 'male', bloodGroup: 'B+', address: 'Dhaka',
      emergencyContact: { name: 'Rima Hasan', phone: '+8801700000010', relation: 'Spouse' },
      allergies: [encrypt('Penicillin')], chronicConditions: [encrypt('Hypertension')],
    },
    { userId: patientBId, dob: '1998-11-02T00:00:00.000Z', gender: 'female', bloodGroup: 'O+', address: 'Dhaka' },
  ]));

  const upcoming = await result(supabase.from('appointments').insert({
    patientId: patientAId, doctorId: rahmanId, type: 'video_scheduled', status: 'confirmed',
    startAt: at(1, 10), endAt: at(1, 10, 20), reason: 'Follow-up on blood pressure readings',
    triage: { acknowledgedAt: new Date().toISOString(), redFlagsSelected: [], passed: true },
    fee: 1200, paymentStatus: 'paid',
  }).select('_id').single());
  if (!upcoming) throw new Error('Supabase did not return the upcoming appointment.');
  await result(supabase.from('consultations').insert({
    appointmentId: upcoming._id, patientId: patientAId, doctorId: rahmanId, roomName: room(), state: 'scheduled',
  }));

  const past = await result(supabase.from('appointments').insert({
    patientId: patientBId, doctorId: chowdhuryId, type: 'video_scheduled', status: 'completed',
    startAt: at(-3, 15), endAt: at(-3, 15, 20), reason: 'Skin rash on forearm',
    triage: { acknowledgedAt: at(-3, 14, 40), redFlagsSelected: [], passed: true },
    fee: 900, paymentStatus: 'paid',
  }).select('_id').single());
  if (!past) throw new Error('Supabase did not return the completed appointment.');
  const done = await result(supabase.from('consultations').insert({
    appointmentId: past._id, patientId: patientBId, doctorId: chowdhuryId, roomName: room(), state: 'ended',
    intake: { symptoms: ['Itchy rash', 'Redness'], severity: 3, durationText: '5 days', vitals: { temperatureC: 36.8, pulse: 78 }, submittedAt: at(-3, 14, 45) },
    deviceCheck: { camera: true, mic: true, passedAt: at(-3, 14, 50) },
    session: { patientJoinedAt: at(-3, 14, 55), doctorJoinedAt: at(-3, 15), admittedAt: at(-3, 15, 1), startedAt: at(-3, 15, 1), endedAt: at(-3, 15, 14), durationSec: 780, endedBy: chowdhuryId },
    callLog: [{ event: 'join', actorId: patientBId, at: at(-3, 14, 55) }, { event: 'admit', actorId: chowdhuryId, at: at(-3, 15, 1) }, { event: 'end', actorId: chowdhuryId, at: at(-3, 15, 14) }],
    chat: [{ senderId: patientBId, text: encrypt('Hello doctor, can you see the photo of my arm?'), at: at(-3, 14, 58) }],
    clinicalNotes: {
      subjective: encrypt('Itchy rash on left forearm for 5 days, no fever.'),
      objective: encrypt('Erythematous patches visible on video, no vesicles.'),
      assessment: encrypt('Contact dermatitis (likely).'),
      plan: encrypt('Topical steroid, avoid irritants, review in 1 week.'),
      followUpDate: at(4, 0),
    },
    prescription: {
      items: [{ drug: 'Hydrocortisone 1% cream', dose: 'Thin layer', frequency: 'Twice daily', duration: '7 days', instructions: 'Apply to affected area only' }],
      issuedAt: at(-3, 15, 13), signedBy: chowdhuryId,
    },
    summary: { text: encrypt('Likely contact dermatitis. Use the prescribed cream for 7 days and avoid known irritants.'), finalisedAt: at(-3, 15, 14) },
  }).select('_id').single());
  if (!done) throw new Error('Supabase did not return the completed consultation.');
  await result(supabase.from('medical_records').insert({
    patientId: patientBId, doctorId: chowdhuryId, appointmentId: past._id, consultationId: done._id,
    type: 'visit', title: 'Video consultation: skin rash',
    diagnosis: encrypt('Contact dermatitis (likely)'),
    notes: encrypt('Topical steroid prescribed; review in 1 week.'),
    recordedAt: at(-3, 15, 14),
  }));

  await result(supabase.from('notifications').insert([
    { userId: patientAId, type: 'consultation', message: 'Your video consultation is confirmed for tomorrow at 10:00.' },
    { userId: rahmanId, type: 'appointment', message: 'New video appointment booked for tomorrow at 10:00.' },
  ]));

  console.log(`Seed complete. Login password for all seed users: ${password}`);
  console.log('Accounts: admin@ / dr.rahman@ / dr.chowdhury@ / patient.a@ / patient.b@ (@medicare.test)');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
