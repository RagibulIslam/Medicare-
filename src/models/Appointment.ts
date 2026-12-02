import { Schema, model, models, type Model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { APPOINTMENT_STATUSES, APPOINTMENT_TYPES, PAYMENT_STATUSES } from './enums';
import { baseOptions } from './shared';

// patientId and doctorId both reference User._id (simplifies ownership checks).
const AppointmentSchema = new Schema(
  {
    patientId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: APPOINTMENT_TYPES, required: true, default: 'in_person' },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    reason: { type: String, trim: true, maxlength: 500 },
    status: { type: String, enum: APPOINTMENT_STATUSES, required: true, default: 'pending' },
    triage: {
      acknowledgedAt: Date, // patient confirmed "this is not an emergency"
      redFlagsSelected: { type: [String], default: [] },
      passed: { type: Boolean, default: false },
    },
    fee: { type: Number, min: 0 },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid' },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelReason: { type: String, maxlength: 300 },
  },
  baseOptions,
);

// Server-side guarantee against double booking: one active appointment per doctor per start time. (MongoDB 6.0+)
AppointmentSchema.index(
  { doctorId: 1, startAt: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['pending', 'confirmed'] } } },
);
AppointmentSchema.index({ patientId: 1, startAt: -1 });
AppointmentSchema.index({ doctorId: 1, status: 1, startAt: 1 });

AppointmentSchema.pre('validate', function (this: HydratedDocument<AppointmentDoc>, next) {
  if (this.startAt && this.endAt && this.endAt <= this.startAt) {
    this.invalidate('endAt', 'endAt must be after startAt');
  }
  // Telemedicine can never be created without a passed non-emergency triage.
  if (this.type !== 'in_person' && !this.triage?.passed) {
    this.invalidate('triage.passed', 'Video appointments require a passed non-emergency triage check');
  }
  next();
});

export type AppointmentDoc = InferSchemaType<typeof AppointmentSchema>;
export const Appointment =
  (models.Appointment as Model<AppointmentDoc>) || model<AppointmentDoc>('Appointment', AppointmentSchema);
