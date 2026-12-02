import type { SchemaOptions } from 'mongoose';

/** Shared options: timestamps + run getters (needed to decrypt fields) when serialising. */
export const baseOptions = {
  timestamps: true,
  optimisticConcurrency: true,
  toJSON: {
    getters: true,
    virtuals: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.__v;
      delete ret.passwordHash;
      return ret;
    },
  },
  toObject: { getters: true },
} satisfies SchemaOptions;
