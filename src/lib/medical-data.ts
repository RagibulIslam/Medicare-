import { decryptField } from './crypto';
import type { ConsultationRow, MedicalRecordRow } from './database.types';

function decryptString(value: string | null | undefined): string | null | undefined {
  const decrypted = decryptField(value);
  return typeof decrypted === 'string' ? decrypted : value;
}

export function decryptConsultation(row: ConsultationRow): ConsultationRow {
  return {
    ...row,
    intake: { ...row.intake, notes: decryptString(row.intake.notes) },
    chat: row.chat.map((message) => ({ ...message, text: decryptString(message.text) ?? '' })),
    clinicalNotes: {
      ...row.clinicalNotes,
      subjective: decryptString(row.clinicalNotes.subjective),
      objective: decryptString(row.clinicalNotes.objective),
      assessment: decryptString(row.clinicalNotes.assessment),
      plan: decryptString(row.clinicalNotes.plan),
    },
    summary: { ...row.summary, text: decryptString(row.summary.text) },
  };
}

export function decryptMedicalRecord(row: MedicalRecordRow): MedicalRecordRow {
  return {
    ...row,
    diagnosis: decryptString(row.diagnosis) ?? null,
    notes: decryptString(row.notes) ?? null,
  };
}
