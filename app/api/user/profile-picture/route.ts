import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth-server';
import { prisma } from '@/lib/db';
import { putImage } from '@/lib/neon/storage';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Verify your email before updating your profile' }, { status: 401 });
  try {
    const body = await request.formData();
    const file = body.get('file') ?? body.get('avatar');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Image is required' }, { status: 400 });
    const id = await putImage(file, user.id, true);
    const url = '/api/neon/files/' + encodeURIComponent(id);
    await prisma.user.update({ where: { id: user.id }, data: { avatar: url } });
    return NextResponse.json({ success: true, url, avatarUrl: url });
  } catch (error) {
    console.error('Profile photo upload failed', error);
    return NextResponse.json({ error: 'Could not upload the image. Use a supported file up to 4 MB.' }, { status: 400 });
  }
}
