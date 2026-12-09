import { betterAuth } from 'better-auth';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { verify as verifyArgon2 } from '@node-rs/argon2';
import bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { sendMagicLinkEmail, sendPasswordResetEmail, sendVerificationEmail } from '@/lib/mail';
import { magicLink } from 'better-auth/plugins';

function createAuth() {
  const googleId = process.env.GOOGLE_CLIENT_ID;
  const googleSecret = process.env.GOOGLE_CLIENT_SECRET;
  const googleRedirectURI = process.env.GOOGLE_OAUTH_REDIRECT_URI;
  return betterAuth({
    basePath: '/api/session',
    baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL,
    secret: process.env.BETTER_AUTH_SECRET || process.env.NEXTAUTH_SECRET,
    database: new Pool({ connectionString: process.env.DATABASE_URL, max: 3 }),
    user: { modelName: 'tod_auth_user' },
    session: { modelName: 'tod_auth_session' },
    account: { modelName: 'tod_auth_account' },
    verification: { modelName: 'tod_auth_verification' },
    emailAndPassword: {
      enabled: true,
      sendResetPassword: ({ user, url }) => sendPasswordResetEmail(user.email, url).then(() => undefined),
      revokeSessionsOnPasswordReset: true,
      password: {
        hash: hashPassword,
        async verify({ hash, password }) {
          if (hash.startsWith('$argon2')) return verifyArgon2(hash, password);
          if (/^\$2[aby]\$/.test(hash)) return bcrypt.compare(password, hash);
          return verifyPassword({ hash, password });
        },
      },
    },
    emailVerification: {
      sendVerificationEmail: ({ user, url }) => sendVerificationEmail(user.email, url).then(() => undefined),
    },
    socialProviders: googleId && googleSecret ? {
      google: {
        clientId: googleId,
        clientSecret: googleSecret,
        redirectURI: googleRedirectURI,
      },
    } : {},
    plugins: [magicLink({
      disableSignUp: true,
      sendMagicLink: ({ email, url }) => sendMagicLinkEmail(email, url).then(() => undefined),
    })],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;
export const getAuth = () => auth ??= createAuth();

export async function getVerifiedSession(request: Request) {
  const origin = request.headers.get('origin');
  if (request.method !== 'GET' && request.method !== 'HEAD' && origin && origin !== new URL(request.url).origin) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  return session?.user ? session : null;
}
