'use client';
import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: any) { super(message); }
}

export async function api<T = any>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined ? 'POST' : 'GET'),
    headers: init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new ApiError(res.status, json?.error ?? 'Request failed', json?.details);
  return json as T;
}

/** Loads a URL, with loading/error state. Pass interval (ms) to poll. Pass null to skip. */
export function useApi<T = any>(path: string | null, opts?: { interval?: number }) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!path);

  const load = useCallback(async () => {
    if (!path) return;
    try { setData(await api<T>(path)); setError(null); }
    catch (e) { setError(e as ApiError); }
    finally { setLoading(false); }
  }, [path]);

  useEffect(() => {
    setLoading(!!path);
    load();
    if (!path || !opts?.interval) return;
    const t = setInterval(load, opts.interval);
    return () => clearInterval(t);
  }, [load, path, opts?.interval]);

  return { data, error, loading, reload: load };
}

// All times shown in Bangladesh time (matches the doctors' schedules).
export const fmt = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) : '';

export const homeFor = (role?: string) => (role === 'doctor' ? '/doctor' : role === 'admin' ? '/admin' : '/patient');
