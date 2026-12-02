# MediCare+ — online hospital + non-emergency video consultations

Stack: Next.js 14 (App Router) · TypeScript · MongoDB (Mongoose) · NextAuth · LiveKit

```bash
npm install
cp .env.example .env     # fill in MONGODB_URI, FIELD_ENCRYPTION_KEY, NEXTAUTH_SECRET, LIVEKIT_*
npm run seed:reset       # fake dev data
npm run dev              # http://localhost:3000
npm run smoke            # (second terminal) backend end-to-end check
```

Seed logins (password = SEED_PASSWORD, default ChangeMe!123):
admin@ · dr.rahman@ · dr.chowdhury@ · patient.a@ · patient.b@  (all @medicare.test)

Try the video flow with two different browsers (or one normal + one private window):
patient.b logs in -> /doctors -> Dr. Tanvir Rahman -> "Request instant video consult" -> safety check ->
waiting room -> Pay (test mode) -> dr.rahman logs in -> /doctor -> Open and admit.
