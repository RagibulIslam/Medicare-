import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { ROLES, USER_STATUSES } from './enums';
import { baseOptions } from './shared';

const UserSchema = new Schema(
  {
    email: {
      type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address'],
    },
    passwordHash: { type: String, select: false }, // never returned unless .select('+passwordHash')
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    phone: { type: String, trim: true, match: [/^\+?[0-9\s-]{7,20}$/, 'Invalid phone number'] },
    role: { type: String, enum: ROLES, required: true, default: 'patient' },
    status: { type: String, enum: USER_STATUSES, required: true, default: 'pending' },
    emailVerifiedAt: Date,
    lastLoginAt: Date,
    failedLogins: { type: Number, default: 0, min: 0 },
    lockedUntil: Date,
  },
  baseOptions,
);

UserSchema.index({ role: 1, status: 1 });

export type UserDoc = InferSchemaType<typeof UserSchema>;
export const User = (models.User as Model<UserDoc>) || model<UserDoc>('User', UserSchema);
