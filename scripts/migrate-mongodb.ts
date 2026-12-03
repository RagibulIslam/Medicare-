import { MongoClient, ObjectId, type Document } from 'mongodb';
import { createClient } from '@supabase/supabase-js';

const BATCH_SIZE = 200;
const TABLES = [
  { source: 'users', target: 'users' },
  { source: 'departments', target: 'departments' },
  { source: 'doctorprofiles', target: 'doctor_profiles' },
  { source: 'patientprofiles', target: 'patient_profiles' },
  { source: 'appointments', target: 'appointments' },
  { source: 'consultations', target: 'consultations' },
  { source: 'medicalrecords', target: 'medical_records' },
  { source: 'notifications', target: 'notifications' },
  { source: 'auditlogs', target: 'audit_logs' },
] as const;

function normalize(value: unknown): unknown {
  if (value instanceof ObjectId) return value.toHexString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).filter(([key, item]) => key !== '__v' && item !== undefined)
        .map(([key, item]) => [key, normalize(item)]),
    );
  }
  return value;
}

async function main() {
  if (!process.argv.includes('--confirm')) {
    throw new Error('This imports MongoDB records into Supabase. Rerun with --confirm after reviewing the README migration instructions.');
  }

  const mongoUri = process.env.MONGODB_MIGRATION_URI;
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!mongoUri || !supabaseUrl || !serviceRoleKey) {
    throw new Error('Set MONGODB_MIGRATION_URI, SUPABASE_URL, and SUPABASE_SERVICE_ROLE_KEY in .env.');
  }

  const mongo = new MongoClient(mongoUri);
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    await mongo.connect();
    const database = mongo.db();
    let imported = 0;

    for (const { source, target } of TABLES) {
      const collection = database.collection<Document>(source);
      let batch: Record<string, unknown>[] = [];
      let tableImported = 0;
      const flush = async () => {
        if (batch.length === 0) return;
        const { error } = await supabase.from(target).upsert(batch, { onConflict: '_id' });
        if (error) {
          throw new Error(`Failed importing ${target} from MongoDB collection ${source} (${error.code ?? 'unknown'}): ${error.message}`);
        }
        imported += batch.length;
        tableImported += batch.length;
        batch = [];
      };

      for await (const document of collection.find({}).batchSize(BATCH_SIZE)) {
        const row = normalize(document) as Record<string, unknown>;
        if (target === 'doctor_profiles') {
          const license = row.license as Record<string, unknown> | undefined;
          row.licenseStatus = row.licenseStatus ?? license?.status ?? 'pending';
        }
        batch.push(row);
        if (batch.length === BATCH_SIZE) await flush();
      }
      await flush();
      console.log(`Imported ${tableImported} documents: ${source} -> ${target}.`);
    }

    console.log(`Migration complete. Upserted ${imported} records. Existing destination records not present in MongoDB were left unchanged.`);
  } finally {
    await mongo.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
