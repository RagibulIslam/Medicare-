"use client";

import Link from 'next/link';
import { signOut, useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';

export default function Nav() {
  const { data: session, status } = useSession();
  const role = session?.user?.role;
  const pathname = usePathname();

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(path);

  return (
    <nav className="nav" aria-label="Main">
      <Link href="/" className="logo">MediCare+</Link>

      {/* Role‑based navigation */}
      {status === 'authenticated' && (
        <>  {/* The following blocks cover patient, doctor, and admin */}
          {role === 'patient' && (
            <>  {/* Patient menu */}
              <Link href="/patient" className={isActive('/patient') ? 'active' : ''} aria-current={isActive('/patient') ? 'page' : undefined}>Dashboard</Link>
              <Link href="/doctors" className={isActive('/doctors') ? 'active' : ''} aria-current={isActive('/doctors') ? 'page' : undefined}>Find a doctor</Link>
              <Link href="/patient/appointments" className={isActive('/patient/appointments') ? 'active' : ''} aria-current={isActive('/patient/appointments') ? 'page' : undefined}>Appointments</Link>
              <Link href="/patient/records" className={isActive('/patient/records') ? 'active' : ''} aria-current={isActive('/patient/records') ? 'page' : undefined}>Medical Records</Link>
              {/* AI Assistant and Profile – placeholder links when routes exist */}
              <Link href="/assistant" className={isActive('/assistant') ? 'active' : ''} aria-current={isActive('/assistant') ? 'page' : undefined}>AI Assistant</Link>
              <Link href="/profile" className={isActive('/profile') ? 'active' : ''} aria-current={isActive('/profile') ? 'page' : undefined}>Profile</Link>
            </>
          )}

          {role === 'doctor' && (
            <>  {/* Doctor menu */}
              <Link href="/doctor" className={isActive('/doctor') ? 'active' : ''} aria-current={isActive('/doctor') ? 'page' : undefined}>Dashboard</Link>
              <Link href="/doctor/availability" className={isActive('/doctor/availability') ? 'active' : ''} aria-current={isActive('/doctor/availability') ? 'page' : undefined}>Availability</Link>
              {/* Patient Queue and Consultations are shown on the dashboard itself */}
              <Link href="/profile" className={isActive('/profile') ? 'active' : ''} aria-current={isActive('/profile') ? 'page' : undefined}>Profile</Link>
            </>
          )}

          {role === 'admin' && (
            <>  {/* Admin menu */}
              <Link href="/admin" className={isActive('/admin') ? 'active' : ''} aria-current={isActive('/admin') ? 'page' : undefined}>Dashboard</Link>
            </>
          )}
        </>
      )}

      {status === 'authenticated' ? (
        <button className="secondary" onClick={() => signOut({ callbackUrl: '/login' })}>Log out ({session?.user?.name})</button>
      ) : status === 'unauthenticated' ? (
        <>  {/* Unauthenticated nav */}
          <Link href="/login">Log in</Link>
          <Link href="/register" className="btn">Sign up</Link>
        </>
      ) : null}
    </nav>
  );
}
