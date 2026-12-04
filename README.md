# MediCare+ — online hospital + non-emergency video consultations

Stack: Next.js 14 (App Router) · TypeScript · Supabase Postgres · NextAuth · LiveKit

## Local setup

1. Create a Supabase project and run [`supabase/schema.sql`](./supabase/schema.sql) in its SQL editor.
2. Copy `.env.example` to `.env` and set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `FIELD_ENCRYPTION_KEY`, `NEXTAUTH_SECRET`, and the required `LIVEKIT_*` values.
3. Keep the Supabase service-role key and encryption key server-side and out of source control.
4. Install and start the app:

   ```bash
   npm install
   npm run seed
   npm run dev
   ```

For an existing Supabase project, run [`supabase/migrations/20261204_assistant_conversations.sql`](./supabase/migrations/20261204_assistant_conversations.sql) to enable encrypted assistant chat history. Set `GEMINI_API_KEY` to enable Gemini responses.

The assistant sends each question and up to 20 recent conversation messages to Google Gemini. Saved chat history is encrypted with `FIELD_ENCRYPTION_KEY`.

`npm run seed` inserts fake development accounts only when the database has no users. Set `SEED_PASSWORD` to choose their password. `npm run seed:reset` truncates the database and reseeds it; use it only on a development project.

## Migrating an existing MongoDB database

Make a backup of MongoDB and apply `supabase/schema.sql` to the destination Supabase project first. Set `MONGODB_MIGRATION_URI` in the local `.env`, along with the Supabase service-role variables. Do not paste credentials into chat or commit `.env`.

Do not run the fake-data seed on the migration destination. Stop application writes during the one-time import, then run:

```bash
npm run migrate:mongodb -- --confirm
```

The importer maps the existing Mongoose collections, preserves document IDs and references, converts BSON dates/ObjectIds, and copies encrypted field values without decrypting them. It upserts by `_id`, so rerunning is safe; it does not delete Supabase rows that are absent from MongoDB. Review the printed collection totals and verify the migrated app before switching traffic.

Keep the exact existing `FIELD_ENCRYPTION_KEY` in the deployed app. Changing or losing it makes already-encrypted medical fields unreadable. Keep the MongoDB backup until the migration is verified.

## Development accounts

Seed logins use the configured `SEED_PASSWORD` (default: `ChangeMe!123`):
`admin@`, `dr.rahman@`, `dr.chowdhury@`, `patient.a@`, and `patient.b@` (all `@medicare.test`).

Try the video flow with two different browsers (or one normal + one private window):
patient.b logs in -> `/doctors` -> Dr. Tanvir Rahman -> "Request instant video consult" -> safety check ->
waiting room -> Pay (test mode) -> dr.rahman logs in -> `/doctor` -> Open and admit.

## Vercel deployment

1. Import `RagibulIslam/Medicare-` in Vercel and set **Root Directory** to `medicare-plus`.
2. Keep **Framework Preset** as `Next.js`.
3. Apply `supabase/schema.sql` to the Supabase project before deploying.
   - On an existing project, run [`supabase/migrations/20261204_assistant_conversations.sql`](./supabase/migrations/20261204_assistant_conversations.sql) as well.
4. Add these values in Vercel **Project Settings -> Environment Variables**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `FIELD_ENCRYPTION_KEY`
   - `NEXTAUTH_SECRET`
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
   - `NEXT_PUBLIC_LIVEKIT_URL`
   - Optional: `GEMINI_API_KEY`, `GEMINI_MODEL`
   - Set `PAYMENT_MODE=mock` only for testing, not for production payments
   - Set `TELE_DEV_BYPASS_TIME_WINDOW=false`
5. Set `NEXTAUTH_URL` to the final production URL if NextAuth does not infer it correctly.
6. Configure the LiveKit webhook URL as `https://<your-vercel-domain>/api/livekit/webhook`.
7. Do not set or expose `SUPABASE_SERVICE_ROLE_KEY`, `FIELD_ENCRYPTION_KEY`, or LiveKit secrets as `NEXT_PUBLIC_*` variables.

The GitHub Actions workflow at [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) installs the app and runs `npm run build` on pushes to `main` and pull requests. Configure Vercel's Git integration to create previews and deploy `main` to production.
