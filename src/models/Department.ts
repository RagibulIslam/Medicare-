import { Schema, model, models, type Model, type InferSchemaType } from 'mongoose';
import { baseOptions } from './shared';

const DepartmentSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500 },
  },
  baseOptions,
);

export type DepartmentDoc = InferSchemaType<typeof DepartmentSchema>;
export const Department =
  (models.Department as Model<DepartmentDoc>) || model<DepartmentDoc>('Department', DepartmentSchema);
