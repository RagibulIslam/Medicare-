import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { RECORD_TYPES } from './enums';
import { encryptedString } from '../lib/crypto';
import { baseOptions } from './shared';

const MedicalRecordSchema = new Schema(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'User' },
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    consultationId: { type: Schema.Types.ObjectId, ref: 'Consultation' },
    type: { type: String, enum: RECORD_TYPES, required: true, default: 'visit' },
    title: { type: String, trim: true, maxlength: 150 },
    diagnosis: encryptedString,
    notes: encryptedString,
    attachments: [
      {
        _id: false,
        fileKey: { type: String, required: true }, // private storage key; serve via short-lived signed URLs
        mime: { type: String, required: true },
        size: { type: Number, min: 0 },
        label: String,
      },
    ],
    recordedAt: { type: Date, default: Date.now },
    version: { type: Number, default: 1 }, // bump on every authorised edit; keep history in AuditLog
    deletedAt: Date, // soft delete only
  },
  baseOptions,
);

MedicalRecordSchema.index({ patientId: 1, recordedAt: -1 });
MedicalRecordSchema.index({ doctorId: 1, recordedAt: -1 });

export type MedicalRecordDoc = InferSchemaType<typeof MedicalRecordSchema>;
export const MedicalRecord =
  (models.MedicalRecord as Model<MedicalRecordDoc>) ||
  model<MedicalRecordDoc>('MedicalRecord', MedicalRecordSchema);
