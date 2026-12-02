'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { api } from '../../lib/client';

export default function RegisterPage() {
  const router = useRouter();
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('/api/register', { body: { name: f.name, email: f.email, phone: f.phone || undefined, password: f.password } });
      const res = await signIn('credentials', { email: f.email, password: f.password, redirect: false });
      if (res?.error) throw new Error('Account created. Please log in.');
      router.push('/patient'); router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign up');
      setBusy(false);
    }
  }

  return (
    <div className="narrow stack">
      <h1>Create your account</h1>
      <form onSubmit={submit} className="stack">
        <div className="field"><label htmlFor="name">Full name</label><input id="name" required minLength={2} value={f.name} onChange={set('name')} /></div>
        <div className="field"><label htmlFor="email">Email</label><input id="email" type="email" required value={f.email} onChange={set('email')} /></div>
        <div className="field"><label htmlFor="phone">Phone (optional)</label><input id="phone" type="tel" placeholder="+8801XXXXXXXXX" value={f.phone} onChange={set('phone')} /></div>
        <div className="field"><label htmlFor="pw">Password</label>
          <input id="pw" type="password" required minLength={10} autoComplete="new-password" value={f.password} onChange={set('password')} aria-describedby="pwhelp" />
          <span id="pwhelp" className="small muted">At least 10 characters, with a letter and a number.</span></div>
        <label className="check"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I agree to the Terms of Service and Privacy Policy. My health information will be used only for hospital services.</span></label>
        {error && <div role="alert" className="alert error">{error}</div>}
        <button disabled={busy || !agree}>{busy ? 'Creating…' : 'Sign up'}</button>
      </form>
      <p className="small muted">Already registered? <Link href="/login">Log in</Link></p>
    </div>
  );
}
