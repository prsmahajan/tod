import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getVerifiedSession } from '@/lib/neon/auth-server';

export async function GET(request: Request) {
  const session = await getVerifiedSession(request);
  if (!session) return NextResponse.json(null, { status: 401 });

  const { user } = session;
  const profile = await prisma.user.findUnique({
    where: { email: user.email.toLowerCase() },
    select: { name: true, avatar: true },
  });
  return NextResponse.json({
    $id: user.id,
    email: user.email,
    name: profile?.name || user.name,
    emailVerification: user.emailVerified,
    phone: '',
    phoneVerification: false,
    prefs: { avatar: profile?.avatar || user.image },
  }, { headers: { 'Cache-Control': 'no-store' } });
}
