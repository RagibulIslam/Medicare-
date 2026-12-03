import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

let client: SupabaseClient<Database> | undefined;

const DATE_FIELDS = new Set([
  'createdAt', 'updatedAt', 'emailVerifiedAt', 'lastLoginAt', 'lockedUntil', 'verifiedAt',
  'dob', 'startAt', 'endAt', 'acknowledgedAt', 'submittedAt', 'passedAt', 'patientJoinedAt',
  'doctorJoinedAt', 'admittedAt', 'startedAt', 'endedAt', 'at', 'followUpDate', 'issuedAt',
  'finalisedAt', 'recordedAt', 'deletedAt', 'readAt',
]);

function hydrateDates<T>(value: T, key?: string): T {
  if (typeof value === 'string' && key && DATE_FIELDS.has(key)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date as T;
  }
  if (Array.isArray(value)) return value.map((item) => hydrateDates(item)) as T;
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([field, item]) => [field, hydrateDates(item, field)]),
    ) as T;
  }
  return value;
}

export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.');
  client = createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

type DbError = { message: string; code?: string };
type DbResult<T> = PromiseLike<{ data: T; error: DbError | null }>;

export class DatabaseError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export async function dbResult<T>(request: DbResult<T>): Promise<T> {
  const { data, error } = await request;
  if (error) throw new DatabaseError(error.message, error.code);
  return hydrateDates(data);
}

export async function dbRows<T>(request: DbResult<T[] | null>): Promise<T[]> {
  return (await dbResult(request)) ?? [];
}
