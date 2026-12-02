/**
 * Dev seed: npm run seed          -> only seeds if the DB has no users
 *           npm run seed:reset    -> WIPES all app collections, then seeds
 * All data below is fake. Never run against production.
 */
import { randomBytes } from 'crypto';
import { connectDB, disconnectDB } from '../src/lib/db';
import { hashPassword } from '../src/lib/password';
import {
  User, Department, DoctorProfile, PatientProfile, Appointment, Consultation,
  MedicalRecord, Notification, AuditLog,
} from '../src/models';

const MODELS = [User, Department, DoctorProfile, PatientProfile, Appointment, Consultation, MedicalRecord, Notification, AuditLog];

function at(daysFromNow: number, hour: number, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d;
}
const room = () => `consult_${randomBytes(12).toString('hex')}`;

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed in production.');
  await connectDB();

  const reset = process.argv.includes('--reset');
  if (reset) {
    // Use the native driver: AuditLog's Mongoose hooks block deleteMany by design.
    for (const M of MODELS) await M.collection.deleteMany({});
    console.log('Collections wiped.');
  } else if ((await User.countDocuments()) > 0) {
    console.log('Users already exist. Use `npm run seed:reset` to wipe and reseed.');
    return disconnectDB();
  }
  for (const M of MODELS) await M.syncIndexes(); // make sure indexes (incl. double-booking guard) exist

  const password = process.env.SEED_PASSWORD || 'ChangeMe!123';
  const passwordHash = await hashPassword(password);
  const common = { passwordHash, status: 'active' as const, emailVerifiedAt: new Date() };

  // Departments
  const [cardio, derm, gp] = await Department.create([
    { name: 'Cardiology', description: 'Heart and blood vessels' },
    { name: 'Dermatology', description: 'Skin, hair and nails' },
    { name: 'General Medicine', description: 'Primary care and general consultations' },
  ]);

  // Users
  const [admin, drRahman, drChowdhury, patientA, patientB] = await User.create([
    { ...common, email: 'admin@medicare.test', name: 'Hospital Admin', role: 'admin', phone: '+8801700000001' },
    { ...common, email: 'dr.rahman@medicare.test', name: 'Dr. Tanvir Rahman', role: 'doctor', phone: '+8801700000002' },
    { ...common, email: 'dr.chowdhury@medicare.test', name: 'Dr. Nusrat Chowdhury', role: 'doctor', phone: '+8801700000003' },
    { ...common, email: 'patient.a@medicare.test', name: 'Arif Hasan', role: 'patient', phone: '+8801700000004' },
    { ...common, email: 'patient.b@medicare.test', name: 'Sadia Islam', role: 'patient', phone: '+8801700000005' },
  ]);

  const weekday = (mode: 'in_person' | 'video', start: string, end: string) =>
    [0, 1, 2, 3, 4].map((dayOfWeek) => ({ dayOfWeek, start, end, mode, slotMinutes: 20 }));

  await DoctorProfile.create([
    {
      userId: drRahman._id, departmentId: cardio._id, specialization: 'Cardiology',
      qualifications: ['MBBS', 'MD (Cardiology)'], experienceYears: 12, consultationFee: 1200,
      bio: 'Fake seed doctor for development.', telemedicineEnabled: true, isOnline: true,
      license: { number: 'SEED-0001', issuingBody: 'BMDC', status: 'verified', verifiedBy: admin._id, verifiedAt: new Date() },
      availability: [...weekday('video', '10:00', '13:00'), ...weekday('in_person', '16:00', '19:00')],
    },
    {
      userId: drChowdhury._id, departmentId: derm._id, specialization: 'Dermatology',
      qualifications: ['MBBS', 'DDV'], experienceYears: 8, consultationFee: 900,
      bio: 'Fake seed doctor for development.', telemedicineEnabled: true, isOnline: false,
      license: { number: 'SEED-0002', issuingBody: 'BMDC', status: 'verified', verifiedBy: admin._id, verifiedAt: new Date() },
      availability: weekday('video', '14:00', '18:00'),
    },
  ]);

  await PatientProfile.create([
    {
      userId: patientA._id, dob: new Date('1990-05-14'), gender: 'male', bloodGroup: 'B+', address: 'Dhaka',
      emergencyContact: { name: 'Rima Hasan', phone: '+8801700000010', relation: 'Spouse' },
      allergies: ['Penicillin'], chronicConditions: ['Hypertension'],
    },
    { userId: patientB._id, dob: new Date('1998-11-02'), gender: 'female', bloodGroup: 'O+', address: 'Dhaka' },
  ]);

  // 1) Upcoming scheduled video consult (patient A with Dr. Rahman)
  const upcoming = await Appointment.create({
    patientId: patientA._id, doctorId: drRahman._id, type: 'video_scheduled', status: 'confirmed',
    startAt: at(1, 10, 0), endAt: at(1, 10, 20), reason: 'Follow-up on blood pressure readings',
    triage: { acknowledgedAt: new Date(), redFlagsSelected: [], passed: true },
    fee: 1200, paymentStatus: 'paid',
  });
  await Consultation.create({
    appointmentId: upcoming._id, patientId: patientA._id, doctorId: drRahman._id, roomName: room(), state: 'scheduled',
  });

  // 2) Completed video consult with notes + prescription + record (patient B with Dr. Chowdhury)
  const past = await Appointment.create({
    patientId: patientB._id, doctorId: drChowdhury._id, type: 'video_scheduled', status: 'completed',
    startAt: at(-3, 15, 0), endAt: at(-3, 15, 20), reason: 'Skin rash on forearm',
    triage: { acknowledgedAt: at(-3, 14, 40), redFlagsSelected: [], passed: true },
    fee: 900, paymentStatus: 'paid',
  });
  const done = await Consultation.create({
    appointmentId: past._id, patientId: patientB._id, doctorId: drChowdhury._id, roomName: room(), state: 'ended',
    intake: { symptoms: ['Itchy rash', 'Redness'], severity: 3, durationText: '5 days', vitals: { temperatureC: 36.8, pulse: 78 }, submittedAt: at(-3, 14, 45) },
    deviceCheck: { camera: true, mic: true, passedAt: at(-3, 14, 50) },
    session: { patientJoinedAt: at(-3, 14, 55), doctorJoinedAt: at(-3, 15, 0), admittedAt: at(-3, 15, 1), startedAt: at(-3, 15, 1), endedAt: at(-3, 15, 14), durationSec: 780, endedBy: drChowdhury._id },
    callLog: [{ event: 'join', actorId: patientB._id }, { event: 'admit', actorId: drChowdhury._id }, { event: 'end', actorId: drChowdhury._id }],
    chat: [{ senderId: patientB._id, text: 'Hello doctor, can you see the photo of my arm?' }],
    clinicalNotes: {
      subjective: 'Itchy rash on left forearm for 5 days, no fever.',
      objective: 'Erythematous patches visible on video, no vesicles.',
      assessment: 'Contact dermatitis (likely).',
      plan: 'Topical steroid, avoid irritants, review in 1 week.',
      followUpDate: at(4, 0),
    },
    prescription: {
      items: [{ drug: 'Hydrocortisone 1% cream', dose: 'Thin layer', frequency: 'Twice daily', duration: '7 days', instructions: 'Apply to affected area only' }],
      issuedAt: at(-3, 15, 13), signedBy: drChowdhury._id,
    },
    summary: { text: 'Likely contact dermatitis. Use the prescribed cream for 7 days and avoid known irritants.', finalisedAt: at(-3, 15, 14) },
  });
  await MedicalRecord.create({
    patientId: patientB._id, doctorId: drChowdhury._id, appointmentId: past._id, consultationId: done._id,
    type: 'visit', title: 'Video consultation: skin rash', diagnosis: 'Contact dermatitis (likely)',
    notes: 'Topical steroid prescribed; review in 1 week.', recordedAt: at(-3, 15, 14),
  });

  await Notification.create([
    { userId: patientA._id, type: 'consultation', message: 'Your video consultation is confirmed for tomorrow at 10:00.' },
    { userId: drRahman._id, type: 'appointment', message: 'New video appointment booked for tomorrow at 10:00.' },
  ]);

  console.log(`Seed complete. Login password for all seed users: ${password}`);
  console.log('Accounts: admin@ / dr.rahman@ / dr.chowdhury@ / patient.a@ / patient.b@  (@medicare.test)');
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
