import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { connectDB } from './db';
import { verifyPassword } from './password';
import { User } from '../models';
import type { Role } from '../models/enums';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export const authOptions: NextAuthOptions = {
  // 15-minute session that is refreshed while the user is active (NFR-SEC-4: auto logout after inactivity)
  session: { strategy: 'jwt', maxAge: 15 * 60, updateAge: 60 },
  pages: { signIn: '/login' },
  providers: [
    CredentialsProvider({
      name: 'Email and password',
      credentials: { email: { label: 'Email', type: 'email' }, password: { label: 'Password', type: 'password' } },
      async authorize(credentials) {
        const email = credentials?.email?.toLowerCase().trim();
        const password = credentials?.password;
        if (!email || !password) return null;

        await connectDB();
        const user = await User.findOne({ email }).select('+passwordHash');
        if (!user || !user.passwordHash) return null;

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          throw new Error('Account temporarily locked. Try again in a few minutes.');
        }
        if (user.status !== 'active') throw new Error('This account is not active.');

        const ok = await verifyPassword(password, user.passwordHash);
        if (!ok) {
          user.failedLogins = (user.failedLogins ?? 0) + 1;
          if (user.failedLogins >= MAX_FAILS) {
            user.lockedUntil = new Date(Date.now() + LOCK_MS);
            user.failedLogins = 0;
          }
          await user.save();
          return null;
        }
        user.failedLogins = 0;
        user.lockedUntil = undefined;
        user.lastLoginAt = new Date();
        await user.save();
        return { id: String(user._id), email: user.email, name: user.name, role: user.role as Role };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) { token.id = user.id; token.role = user.role; }
      return token;
    },
    session({ session, token }) {
      if (session.user) { session.user.id = token.id as string; session.user.role = token.role as Role; }
      return session;
    },
  },
};
