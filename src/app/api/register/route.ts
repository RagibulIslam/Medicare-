import { route, body, rateLimit, HttpError } from '../../../lib/api';
import { hashPassword } from '../../../lib/password';
import { registerSchema } from '../../../validators/schemas';
import { dbResult, getSupabase } from '../../../lib/db';

// Public sign-up creates PATIENT accounts only. Doctors and admins are created by the hospital (seed / admin).
export const POST = route(async (req) => {
  rateLimit(`register:${req.headers.get('x-forwarded-for') ?? 'local'}`, 10, 60 * 60 * 1000);
  const input = await body(req, registerSchema);
  const existing = await dbResult(getSupabase().from('users').select('_id').eq('email', input.email).maybeSingle());
  if (existing) throw new HttpError(409, 'An account with this email already exists');

  // TODO (later): email verification. For now accounts are active immediately.
  const user = await dbResult(getSupabase().from('users').insert({
    name: input.name, email: input.email, phone: input.phone ?? null,
    passwordHash: await hashPassword(input.password), role: 'patient', status: 'active',
  }).select('_id,email').single());
  if (!user) throw new HttpError(500, 'Account could not be created');
  try {
    await dbResult(getSupabase().from('patient_profiles').insert({ userId: user._id }));
  } catch (error) {
    await dbResult(getSupabase().from('users').delete().eq('_id', user._id));
    throw error;
  }
  return new Response(JSON.stringify({ id: user._id, email: user.email }), {
    status: 201, headers: { 'content-type': 'application/json' },
  });
});
