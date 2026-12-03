import type { ConsultationState } from './enums';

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
