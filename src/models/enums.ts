export const ROLES = ['patient', 'doctor', 'admin'] as const;
export const USER_STATUSES = ['active', 'suspended', 'pending'] as const;
export const LICENSE_STATUSES = ['pending', 'verified', 'rejected'] as const;
export const APPOINTMENT_TYPES = ['in_person', 'video_scheduled', 'video_on_demand'] as const;
export const APPOINTMENT_STATUSES = ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'refunded', 'failed'] as const;
export const CONSULTATION_STATES = ['scheduled', 'waiting', 'admitted', 'in_progress', 'ended', 'missed'] as const;
export const RECORD_TYPES = ['visit', 'lab', 'imaging', 'diagnosis'] as const;
export const NOTIFICATION_TYPES = ['appointment', 'consultation', 'payment', 'system'] as const;

export type Role = (typeof ROLES)[number];
export type ConsultationState = (typeof CONSULTATION_STATES)[number];
