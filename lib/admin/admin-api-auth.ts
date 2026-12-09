import { prisma } from '@/lib/db';

type VerifiedUser = { $id: string; email: string };
type DatabaseRole = 'SUBSCRIBER' | 'AUTHOR' | 'EDITOR' | 'ADMIN' | null;

export type AdminIdentity = { id: string; email: string; role: 'ADMIN' };
export type AdminAuthDependencies = {
  verifySession: (request: Request) => Promise<VerifiedUser | null>;
  findRoleByEmail: (email: string) => Promise<DatabaseRole>;
};

export class AdminAuthError extends Error {
  constructor(message: string, public readonly status: 401 | 403) {
    super(message);
    this.name = 'AdminAuthError';
  }
}

const defaults: AdminAuthDependencies = {
  async verifySession(request) {
    const { getVerifiedSession } = await import('@/lib/neon/auth-server');
    const session = await getVerifiedSession(request);
    return session?.user.emailVerified
      ? { $id: session.user.id, email: session.user.email.toLowerCase() }
      : null;
  },
  async findRoleByEmail(email) {
    const user = await prisma.user.findUnique({ where: { email }, select: { role: true } });
    return user?.role ?? null;
  },
};

export async function requireAdminRequest(
  request: Request,
  dependencies: AdminAuthDependencies = defaults,
): Promise<AdminIdentity> {
  let user: VerifiedUser | null;
  try {
    user = await dependencies.verifySession(request);
  } catch {
    throw new AdminAuthError('Authentication required', 401);
  }
  if (!user) throw new AdminAuthError('Authentication required', 401);
  const role = await dependencies.findRoleByEmail(user.email);
  if (role !== 'ADMIN') throw new AdminAuthError('Administrator access required', 403);
  return { id: user.$id, email: user.email, role: 'ADMIN' };
}
