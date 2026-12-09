import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getVerifiedSession } from '@/lib/neon/auth-server';

export async function getAuthenticatedEmail(request: Request): Promise<string | null> {
  const session = await getVerifiedSession(request);
  return session?.user.emailVerified ? session.user.email.toLowerCase() : null;
}

export async function getAuthenticatedUser(request: Request) {
  const session = await getVerifiedSession(request);
  if (!session?.user.emailVerified) return null;
  const email = session.user.email.toLowerCase();
  return prisma.user.upsert({
    where: { email },
    create: {
      email,
      name: session.user.name,
      passwordHash: '',
      emailVerified: new Date(),
    },
    update: {},
  });
}

export async function requireAuth(request: Request, requiredRoles?: string[]) {
  const user = await getAuthenticatedUser(request);
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }), user: undefined };
  if (requiredRoles && !requiredRoles.includes(user.role)) {
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }), user: undefined };
  }
  return { user, error: undefined };
}
