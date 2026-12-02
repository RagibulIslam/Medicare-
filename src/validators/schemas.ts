import { z } from 'zod';
import { RED_FLAG_IDS } from '../lib/triage';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().regex(/^\+?[0-9\s-]{7,20}$/, 'Invalid phone number').optional(),
  password: z.string().min(10).max(128)
    .regex(/[A-Za-z]/, 'Password needs a letter').regex(/[0-9]/, 'Password needs a number'),
});

export const triageSchema = z.object({
  acknowledged: z.boolean(),
  redFlags: z.array(z.enum(RED_FLAG_IDS)).max(20).default([]),
});

export const availabilitySchema = z.object({
  availability: z.array(z.object({
    dayOfWeek: z.number().int().min(0).max(6),
    start: hhmm, end: hhmm,
    mode: z.enum(['in_person', 'video']),
    slotMinutes: z.number().int().min(5).max(120).default(20),
  }).refine((a) => a.end > a.start, { message: 'end must be after start' })).max(50),
});

export const createAppointmentSchema = z.object({
  doctorId: z.string(),
  type: z.enum(['in_person', 'video_scheduled']),
  startAt: z.string().datetime(),
  reason: z.string().trim().min(3).max(500),
  triageToken: z.string().optional(),
});

export const onDemandSchema = z.object({
  doctorId: z.string(),
  reason: z.string().trim().min(3).max(500),
  triageToken: z.string(),
});

export const patchAppointmentSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel'), reason: z.string().max(300).optional() }),
  z.object({ action: z.literal('reschedule'), startAt: z.string().datetime() }),
  z.object({ action: z.literal('accept') }),
  z.object({ action: z.literal('reject'), reason: z.string().max(300).optional() }),
]);

export const intakeSchema = z.object({
  symptoms: z.array(z.string().trim().min(1).max(100)).min(1).max(20),
  severity: z.number().int().min(1).max(10).optional(),
  durationText: z.string().trim().max(100).optional(),
  vitals: z.object({
    temperatureC: z.number().min(30).max(45).optional(),
    systolic: z.number().min(50).max(260).optional(),
    diastolic: z.number().min(30).max(160).optional(),
    pulse: z.number().min(20).max(250).optional(),
    spo2: z.number().min(50).max(100).optional(),
  }).optional(),
  notes: z.string().trim().max(2000).optional(),
  deviceCheck: z.object({ camera: z.boolean(), mic: z.boolean() }),
});

export const notesSchema = z.object({
  subjective: z.string().max(5000).optional(),
  objective: z.string().max(5000).optional(),
  assessment: z.string().max(5000).optional(),
  plan: z.string().max(5000).optional(),
  followUpDate: z.string().datetime().optional(),
});

export const prescriptionSchema = z.object({
  items: z.array(z.object({
    drug: z.string().trim().min(2).max(150),
    dose: z.string().trim().min(1).max(100),
    frequency: z.string().trim().min(1).max(100),
    duration: z.string().trim().min(1).max(100),
    instructions: z.string().trim().max(300).optional(),
  })).min(1).max(20),
});

export const endSchema = z.object({
  summary: z.string().trim().min(5).max(3000).optional(), // required unless the patient never joined (checked in route)
});

export const verifyDoctorSchema = z.object({
  status: z.enum(['verified', 'rejected']),
  reason: z.string().max(300).optional(),
});
