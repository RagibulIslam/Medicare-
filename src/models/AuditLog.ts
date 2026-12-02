import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';

/** Append-only log of who accessed or changed sensitive data. Updates/deletes are blocked at the model layer. */
const AuditLogSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    role: String,
    action: { type: String, required: true }, // e.g. 'record.read', 'consultation.admit', 'prescription.issue'
    resourceType: { type: String, required: true },
    resourceId: Schema.Types.ObjectId,
    ip: String,
    userAgent: String,
    at: { type: Date, default: Date.now, immutable: true },
  },
  { versionKey: false },
);

AuditLogSchema.index({ resourceType: 1, resourceId: 1, at: -1 });
AuditLogSchema.index({ actorId: 1, at: -1 });

const BLOCKED = [
  'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace', 'replaceOne',
  'deleteOne', 'deleteMany', 'findOneAndDelete',
] as const;
for (const op of BLOCKED) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  AuditLogSchema.pre(op as any, function () {
    throw new Error(`AuditLog is append-only (${op} is not allowed)`);
  });
}
AuditLogSchema.pre('save', function (next) {
  if (!this.isNew) return next(new Error('AuditLog entries cannot be modified'));
  next();
});

export type AuditLogDoc = InferSchemaType<typeof AuditLogSchema>;
export const AuditLog = (models.AuditLog as Model<AuditLogDoc>) || model<AuditLogDoc>('AuditLog', AuditLogSchema);

export function audit(entry: {
  actorId?: unknown; role?: string; action: string; resourceType: string; resourceId?: unknown; ip?: string; userAgent?: string;
}) {
  // fire-and-forget safe: callers may `await` it where auditing must succeed
  return AuditLog.create(entry);
}
