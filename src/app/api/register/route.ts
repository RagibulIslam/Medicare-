import { route, body, rateLimit, HttpError } from '../../../lib/api';
import { hashPassword } from '../../../lib/password';
import { registerSchema } from '../../../validators/schemas';
import { User, PatientProfile } from '../../../models';

// Public sign-up creates PATIENT accounts only. Doctors and admins are created by the hospital (seed / admin).
export const POST = route(async (req) => {
  rateLimit(`register:${req.headers.get('x-forwarded-for') ?? 'local'}`, 10, 60 * 60 * 1000);
  const input = await body(req, registerSchema);
  if (await User.exists({ email: input.email })) throw new HttpError(409, 'An account with this email already exists');

  // TODO (later): email verification. For now accounts are active immediately.
  const user = await User.create({
    name: input.name, email: input.email, phone: input.phone,
    passwordHash: await hashPassword(input.password), role: 'patient', status: 'active',
  });
  await PatientProfile.create({ userId: user._id });
  return new Response(JSON.stringify({ id: String(user._id), email: user.email }), {
    status: 201, headers: { 'content-type': 'application/json' },
  });
});
