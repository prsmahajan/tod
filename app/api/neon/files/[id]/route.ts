import { NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/neon/auth-server';
import { prisma } from '@/lib/db';
import { visibleImageUrl } from '@/lib/neon/storage';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return new NextResponse(null, { status: 404 });
  const session = request.headers.get('cookie') ? await getVerifiedSession(request) : null;
  const profile = session?.user.emailVerified ? await prisma.user.findUnique({
    where: { email: session.user.email.toLowerCase() }, select: { role: true },
  }) : null;
  const url = await visibleImageUrl(id, session?.user.id ?? null, profile?.role === 'ADMIN');
  if (!url) return new NextResponse(null, { status: 404 });
  const response = NextResponse.redirect(url);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
