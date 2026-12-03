import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { ZodError, type ZodType } from 'zod';
import { authOptions } from './auth';
import { DatabaseError, dbResult, getSupabase } from './db';
import type { Role } from '../models/enums';

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

export type Ctx = { params: Record<string, string> };
type Handler = (req: NextRequest, ctx: Ctx) => Promise<unknown>;

/** Wraps a route handler and converts thrown errors into clean JSON responses. */
export function route(handler: Handler) {
  return async (req: NextRequest, ctx: Ctx) => {
    try {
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
      if (e instanceof DatabaseError && e.code === '23505') {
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
  if (!/^(?:[a-f\d]{24}|[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/i.test(id)) {
    throw new HttpError(400, 'Invalid id');
  }
  return id;
}

/** Records who touched sensitive data. Failures are logged but never block the request. */
export function track(req: NextRequest, user: SessionUser, action: string, resourceType: string, resourceId?: unknown) {
  void dbResult(getSupabase().from('audit_logs').insert({
    actorId: user.id, role: user.role, action, resourceType,
    resourceId: resourceId == null ? null : String(resourceId),
    ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim(),
    userAgent: req.headers.get('user-agent') ?? undefined,
  })).catch((err) => console.error('[audit failed]', err));
}

// Simple in-memory rate limiter (per server instance). Use Redis/Upstash when you run several instances.
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++h.n > max) throw new HttpError(429, 'Too many requests. Please wait a moment.');
}
