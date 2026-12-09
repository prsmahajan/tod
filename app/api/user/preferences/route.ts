import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';

export async function PATCH(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { avatar } = await request.json().catch(() => ({}));
  const match = typeof avatar === 'string' && avatar.match(/^\/api\/neon\/files\/([a-zA-Z0-9_-]{1,80})$/);
  if (!match) return NextResponse.json({ error: 'Invalid avatar' }, { status: 400 });
  const [owned] = await prisma.$queryRaw<{ ok: boolean }[]>`
    SELECT EXISTS(SELECT FROM tod_media WHERE id = ${match[1]} AND owner_id = ${user.id} AND public_image) AS ok
  `;
  if (!owned.ok) return NextResponse.json({ error: 'Invalid avatar' }, { status: 400 });
  await prisma.user.update({ where: { id: user.id }, data: { avatar } });
  return NextResponse.json({ success: true });
}
