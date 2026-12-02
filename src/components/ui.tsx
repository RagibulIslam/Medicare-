import type { ReactNode } from 'react';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <p role="status" className="muted">{label}</p>;
}
export function ErrorBox({ error }: { error?: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <div role="alert" className="alert error">{msg}</div>;
}
export function Badge({ children, solid }: { children: ReactNode; solid?: boolean }) {
  return <span className={`badge${solid ? ' solid' : ''}`}>{children}</span>;
}
