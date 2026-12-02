import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { encryptedString } from '../lib/crypto';
import { baseOptions } from './shared';

const PatientProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    dob: Date,
    gender: { type: String, enum: ['male', 'female', 'other'] },
    bloodGroup: { type: String, enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
    address: String,
    emergencyContact: { name: String, phone: String, relation: String },
    // Sensitive: encrypted at rest (application-level)
    allergies: { type: [encryptedString], default: [] },
    chronicConditions: { type: [encryptedString], default: [] },
  },
  baseOptions,
);

export type PatientProfileDoc = InferSchemaType<typeof PatientProfileSchema>;
export const PatientProfile =
  (models.PatientProfile as Model<PatientProfileDoc>) ||
  model<PatientProfileDoc>('PatientProfile', PatientProfileSchema);
