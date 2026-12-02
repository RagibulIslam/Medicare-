"use client";
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { getSession, signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { homeFor } from '../../lib/client';
const loginBackground = "/images/login-bg.png";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await signIn('credentials', { email, password, redirect: false });
      if (res?.error) {
        setError(res.error === 'CredentialsSignin' ? 'Email or password is incorrect.' : res.error);
        return;
      }
      const session = await getSession();
      const cb = new URLSearchParams(window.location.search).get('callbackUrl');
      router.push(cb && cb.startsWith('/') ? cb : homeFor(session?.user.role));
      router.refresh();
    } catch {
      setError('We could not sign you in. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="login-hero">
      <Image
        className="hero-bg"
        src={loginBackground}
        alt=""
        aria-hidden="true"
        fill
        priority
        sizes="100vw"
      />
      <div className="login-container">
        <h1 className="headline">Welcome back</h1>
        <p className="subtext">Sign in to book an appointment or continue your care with MediCare+.</p>
        <form onSubmit={submit} className="login-form">
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </div>
          <div className="field">
            <label htmlFor="pw">Password</label>
            <input
              id="pw"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              aria-describedby="pwhelp"
              aria-invalid={Boolean(error)}
            />
            <small id="pwhelp" className="small">Enter the password for your account.</small>
          </div>
          {error && <div role="alert" className="alert error">{error}</div>}
          <button type="submit" disabled={busy} className="primary">
            {busy ? 'Signing you in…' : 'Log in'}
          </button>
        </form>
        <p className="small login-signup">
          New to MediCare+? <Link href="/register">Create an account</Link>
        </p>
      </div>
    </section>
  );
}
