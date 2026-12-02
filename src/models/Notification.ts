import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { NOTIFICATION_TYPES } from './enums';
import { baseOptions } from './shared';

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    message: { type: String, required: true, maxlength: 300 }, // keep free of clinical detail
    link: String,
    readAt: Date,
  },
  baseOptions,
);

NotificationSchema.index({ userId: 1, readAt: 1, createdAt: -1 });
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 }); // auto-delete after 180 days

export type NotificationDoc = InferSchemaType<typeof NotificationSchema>;
export const Notification =
  (models.Notification as Model<NotificationDoc>) || model<NotificationDoc>('Notification', NotificationSchema);
