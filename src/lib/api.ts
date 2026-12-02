import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { Types, Error as MongooseError } from 'mongoose';
import { ZodError, type ZodType } from 'zod';
import { authOptions } from './auth';
import { connectDB } from './db';
import { audit } from '../models';
import type { Role } from '../models/enums';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

export type Ctx = { params: Record<string, string> };
type Handler = (req: NextRequest, ctx: Ctx) => Promise<unknown>;

/** Wraps a route handler: connects to DB, converts thrown errors into clean JSON responses. */
export function route(handler: Handler) {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
      await connectDB();
      const result = await handler(req, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
      }
      if (e instanceof ZodError) {
        return NextResponse.json({ error: 'Invalid input', details: e.flatten().fieldErrors }, { status: 400 });
      }
      if (e instanceof MongooseError.ValidationError) {
        return NextResponse.json({ error: 'Validation failed', details: Object.keys(e.errors) }, { status: 400 });
      }
      if (e instanceof MongooseError.CastError) {
        return NextResponse.json({ error: 'Invalid value' }, { status: 400 });
      }
      if (e instanceof MongooseError.VersionError) {
        return NextResponse.json({ error: 'This record was changed by someone else. Please retry.' }, { status: 409 });
      }
      if ((e as { code?: number })?.code === 11000) {
        return NextResponse.json({ error: 'Already exists or time slot already taken' }, { status: 409 });
      }
      console.error('[api error]', e); // never leak internals to the client
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
  };
}

export type SessionUser = { id: string; role: Role; name?: string | null; email?: string | null };

export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new HttpError(401, 'Please log in');
  if (roles && !roles.includes(session.user.role)) throw new HttpError(403, 'You do not have access to this');
  return session.user;
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try { json = await req.json(); } catch { throw new HttpError(400, 'Request body must be valid JSON'); }
  return schema.parse(json);
}

export function oid(id: string) {
  if (!Types.ObjectId.isValid(id)) throw new HttpError(400, 'Invalid id');
  return new Types.ObjectId(id);
}

/** Records who touched sensitive data. Failures are logged but never block the request. */
export function track(req: NextRequest, user: SessionUser, action: string, resourceType: string, resourceId?: unknown) {
  audit({
    actorId: user.id, role: user.role, action, resourceType, resourceId,
    ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    userAgent: req.headers.get('user-agent') ?? undefined,
  }).catch((err) => console.error('[audit failed]', err));
}

// Simple in-memory rate limiter (per server instance). Use Redis/Upstash when you run several instances.
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++h.n > max) throw new HttpError(429, 'Too many requests. Please wait a moment.');
}
