export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row extends object> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type BaseRow = { _id: string; createdAt: string; updatedAt: string };

export type UserRow = BaseRow & {
  email: string;
  passwordHash: string | null;
  name: string;
  phone: string | null;
  role: 'patient' | 'doctor' | 'admin';
  status: 'active' | 'suspended' | 'pending';
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  failedLogins: number;
  lockedUntil: string | null;
};

export type DepartmentRow = BaseRow & { name: string; description: string | null };

export type License = {
  number: string;
  issuingBody?: string | null;
  documentKey?: string | null;
  status: 'pending' | 'verified' | 'rejected';
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
};

export type Availability = {
  dayOfWeek: number;
  start: string;
  end: string;
  mode: 'in_person' | 'video';
  slotMinutes?: number;
};

export type DoctorProfileRow = BaseRow & {
  userId: string;
  departmentId: string | null;
  specialization: string;
  qualifications: string[];
  experienceYears: number;
  consultationFee: number;
  bio: string | null;
  photoUrl: string | null;
  telemedicineEnabled: boolean;
  isOnline: boolean;
  timezone: string;
  licenseStatus: License['status'];
  license: License;
  availability: Availability[];
};

export type PatientProfileRow = BaseRow & {
  userId: string;
  dob: string | null;
  gender: 'male' | 'female' | 'other' | null;
  bloodGroup: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | null;
  address: string | null;
  emergencyContact: { name?: string; phone?: string; relation?: string } | null;
  allergies: string[];
  chronicConditions: string[];
};

export type AppointmentRow = BaseRow & {
  patientId: string;
  doctorId: string;
  type: 'in_person' | 'video_scheduled' | 'video_on_demand';
  startAt: string;
  endAt: string;
  reason: string | null;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';
  triage: { acknowledgedAt?: string | null; redFlagsSelected: string[]; passed: boolean };
  fee: number | null;
  paymentStatus: 'unpaid' | 'paid' | 'refunded' | 'failed';
  cancelledBy: string | null;
  cancelReason: string | null;
};

export type ConsultationRow = BaseRow & {
  appointmentId: string;
  patientId: string;
  doctorId: string;
  roomName: string;
  state: 'scheduled' | 'waiting' | 'admitted' | 'in_progress' | 'ended' | 'missed';
  intake: {
    symptoms?: string[];
    severity?: number;
    durationText?: string;
    vitals?: Record<string, number>;
    notes?: string | null;
    submittedAt?: string | null;
  };
  deviceCheck: { camera?: boolean; mic?: boolean; passedAt?: string | null };
  session: {
    patientJoinedAt?: string | null;
    doctorJoinedAt?: string | null;
    admittedAt?: string | null;
    startedAt?: string | null;
    endedAt?: string | null;
    durationSec?: number;
    endedBy?: string | null;
  };
  callLog: { event: string; actorId?: string; at: string }[];
  chat: { senderId: string; text: string; at: string }[];
  clinicalNotes: {
    subjective?: string | null;
    objective?: string | null;
    assessment?: string | null;
    plan?: string | null;
    followUpDate?: string | null;
  };
  prescription: {
    items: { drug: string; dose: string; frequency: string; duration: string; instructions?: string }[];
    issuedAt?: string | null;
    signedBy?: string | null;
    pdfKey?: string | null;
  };
  summary: { text?: string | null; finalisedAt?: string | null };
};

export type MedicalRecordRow = BaseRow & {
  patientId: string;
  doctorId: string | null;
  appointmentId: string | null;
  consultationId: string | null;
  type: 'visit' | 'lab' | 'imaging' | 'diagnosis';
  title: string | null;
  diagnosis: string | null;
  notes: string | null;
  attachments: { fileKey: string; mime: string; size?: number; label?: string }[];
  recordedAt: string;
  version: number;
  deletedAt: string | null;
};

export type NotificationRow = BaseRow & {
  userId: string;
  type: 'appointment' | 'consultation' | 'payment' | 'system';
  message: string;
  link: string | null;
  readAt: string | null;
};

export type AssistantConversationRow = {
  userId: string;
  messages: string;
  createdAt: string;
  updatedAt: string;
};

export type AuditLogRow = {
  _id: string;
  actorId: string | null;
  role: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  ip: string | null;
  userAgent: string | null;
  at: string;
};

export type Database = {
  public: {
    Tables: {
      users: Table<UserRow>;
      departments: Table<DepartmentRow>;
      doctor_profiles: Table<DoctorProfileRow>;
      patient_profiles: Table<PatientProfileRow>;
      appointments: Table<AppointmentRow>;
      consultations: Table<ConsultationRow>;
      medical_records: Table<MedicalRecordRow>;
      notifications: Table<NotificationRow>;
      assistant_conversations: Table<AssistantConversationRow>;
      audit_logs: Table<AuditLogRow>;
    };
    Views: Record<string, never>;
    Functions: {
      reset_demo_data: { Args: Record<string, never>; Returns: undefined };
      record_login_failure: {
        Args: { p_user_id: string; p_max_fails: number; p_lock_until: string };
        Returns: boolean;
      };
      append_consultation_chat: {
        Args: { p_consultation_id: string; p_sender_id: string; p_text: string; p_at: string };
        Returns: boolean;
      };
      append_consultation_call_event: {
        Args: { p_consultation_id: string; p_event: string; p_actor_id: string | null; p_at: string };
        Returns: boolean;
      };
      admit_consultation: {
        Args: { p_consultation_id: string; p_doctor_id: string; p_at: string };
        Returns: boolean;
      };
      mark_consultation_joined: {
        Args: { p_consultation_id: string; p_side: 'doctor' | 'patient'; p_at: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
