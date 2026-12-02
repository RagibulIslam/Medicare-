import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

// Page-level guards. API routes are protected separately inside each handler (requireUser).
export default withAuth(
  function middleware(req) {
    const role = req.nextauth.token?.role;
    const path = req.nextUrl.pathname;
    const deny = () => NextResponse.redirect(new URL('/unauthorized', req.url));
    if (path.startsWith('/admin') && role !== 'admin') return deny();
    if (path.startsWith('/doctor') && role !== 'doctor') return deny();
    if (path.startsWith('/patient') && role !== 'patient') return deny();
    if (path.startsWith('/consultation') && role !== 'doctor' && role !== 'patient') return deny();
    return NextResponse.next();
  },
  { callbacks: { authorized: ({ token }) => !!token }, pages: { signIn: '/login' } },
);

export const config = { matcher: ['/patient/:path*', '/doctor/:path*', '/admin/:path*', '/consultation/:path*'] };
