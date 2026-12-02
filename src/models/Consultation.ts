import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { CONSULTATION_STATES, type ConsultationState } from './enums';
import { encryptedString } from '../lib/crypto';
import { baseOptions } from './shared';

/** Allowed lifecycle transitions. Use assertTransition() before changing `state` in API routes. */
export const TRANSITIONS: Record<ConsultationState, ConsultationState[]> = {
  scheduled: ['waiting', 'missed'],
  waiting: ['admitted', 'missed'],
  admitted: ['in_progress', 'waiting', 'missed'],
  in_progress: ['ended'],
  ended: [],
  missed: [],
};
export function canTransition(from: ConsultationState, to: ConsultationState) {
  return TRANSITIONS[from].includes(to);
}
export function assertTransition(from: ConsultationState, to: ConsultationState) {
  if (!canTransition(from, to)) throw new Error(`Invalid consultation transition: ${from} -> ${to}`);
}

const CallEventSchema = new Schema(
  {
    event: {
      type: String, required: true,
      enum: ['join', 'leave', 'reconnect', 'admit', 'screenshare_start', 'screenshare_stop', 'end'],
    },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const ChatMessageSchema = new Schema(
  {
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: encryptedString, // validate length (<= 2000) in the API layer (zod); setter runs before validators
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const PrescriptionItemSchema = new Schema(
  {
    drug: { type: String, required: true, trim: true },
    dose: { type: String, required: true, trim: true },
    frequency: { type: String, required: true, trim: true },
    duration: { type: String, required: true, trim: true },
    instructions: { type: String, trim: true },
  },
  { _id: false },
);

const ConsultationSchema = new Schema(
  {
    appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // denormalised for fast ownership checks
    doctorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    roomName: { type: String, required: true, unique: true }, // LiveKit room; unguessable (random)
    state: { type: String, enum: CONSULTATION_STATES, required: true, default: 'scheduled' },

    intake: {
      symptoms: { type: [String], default: [] },
      severity: { type: Number, min: 1, max: 10 },
      durationText: String,
      vitals: {
        temperatureC: { type: Number, min: 30, max: 45 },
        systolic: { type: Number, min: 50, max: 260 },
        diastolic: { type: Number, min: 30, max: 160 },
        pulse: { type: Number, min: 20, max: 250 },
        spo2: { type: Number, min: 50, max: 100 },
      },
      notes: encryptedString,
      submittedAt: Date,
    },
    deviceCheck: { camera: Boolean, mic: Boolean, passedAt: Date },

    session: {
      patientJoinedAt: Date,
      doctorJoinedAt: Date,
      admittedAt: Date,
      startedAt: Date,
      endedAt: Date,
      durationSec: { type: Number, min: 0 },
      endedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    },
    callLog: { type: [CallEventSchema], default: [] },
    chat: { type: [ChatMessageSchema], default: [] },

    // Doctor-only SOAP notes (encrypted)
    clinicalNotes: {
      subjective: encryptedString,
      objective: encryptedString,
      assessment: encryptedString,
      plan: encryptedString,
      followUpDate: Date,
    },
    prescription: {
      items: { type: [PrescriptionItemSchema], default: [] },
      issuedAt: Date,
      signedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      pdfKey: String, // private storage key
    },
    // Patient-visible summary written by the doctor at the end of the call
    summary: { text: encryptedString, finalisedAt: Date },
  },
  baseOptions,
);

ConsultationSchema.index({ doctorId: 1, state: 1, createdAt: -1 }); // doctor's waiting list
ConsultationSchema.index({ patientId: 1, createdAt: -1 });

export type ConsultationDoc = InferSchemaType<typeof ConsultationSchema>;
export const Consultation =
  (models.Consultation as Model<ConsultationDoc>) || model<ConsultationDoc>('Consultation', ConsultationSchema);
