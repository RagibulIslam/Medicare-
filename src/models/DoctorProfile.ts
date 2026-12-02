import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { LICENSE_STATUSES } from './enums';
import { baseOptions } from './shared';

const AvailabilitySchema = new Schema(
  {
    dayOfWeek: { type: Number, required: true, min: 0, max: 6 }, // 0 = Sunday
    start: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ }, // "HH:mm" in doctor's timezone
    end: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    mode: { type: String, enum: ['in_person', 'video'], required: true },
    slotMinutes: { type: Number, default: 20, min: 5, max: 120 },
  },
  { _id: false },
);

const DoctorProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    specialization: { type: String, required: true, trim: true, maxlength: 100 },
    qualifications: { type: [String], default: [] },
    experienceYears: { type: Number, min: 0, max: 70, default: 0 },
    consultationFee: { type: Number, required: true, min: 0 },
    bio: { type: String, maxlength: 2000 },
    photoUrl: String,
    telemedicineEnabled: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: false }, // for on-demand consults
    timezone: { type: String, default: 'Asia/Dhaka' },
    license: {
      number: { type: String, required: true, trim: true },
      issuingBody: { type: String, trim: true }, // e.g. BMDC
      documentKey: String, // key in private file storage, never a public URL
      status: { type: String, enum: LICENSE_STATUSES, default: 'pending' },
      verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      verifiedAt: Date,
      rejectionReason: String,
    },
    availability: { type: [AvailabilitySchema], default: [] },
  },
  baseOptions,
);

DoctorProfileSchema.index({ specialization: 1, 'license.status': 1 });
DoctorProfileSchema.index({ telemedicineEnabled: 1, isOnline: 1 });
DoctorProfileSchema.index({ departmentId: 1 });

export type DoctorProfileDoc = InferSchemaType<typeof DoctorProfileSchema>;
export const DoctorProfile =
  (models.DoctorProfile as Model<DoctorProfileDoc>) ||
  model<DoctorProfileDoc>('DoctorProfile', DoctorProfileSchema);
