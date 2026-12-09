import { NextResponse } from 'next/server';
import { getVerifiedSession } from '@/lib/neon/auth-server';
import { MAX_UPLOAD_SIZE, putImage } from '@/lib/neon/storage';

export async function POST(request: Request) {
  const session = await getVerifiedSession(request);
  if (!session) return NextResponse.json({ error: 'Sign in to upload' }, { status: 401 });
  if (Number(request.headers.get('content-length')) > MAX_UPLOAD_SIZE + 65536) {
    return NextResponse.json({ error: 'Image is larger than 4 MB' }, { status: 413 });
  }
  try {
    const file = (await request.formData()).get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'Image is required' }, { status: 400 });
    return NextResponse.json({ $id: await putImage(file, session.user.id, false) });
  } catch (error) {
    console.error('Neon photo upload failed', error);
    return NextResponse.json({ error: 'Choose a supported image up to 4 MB and retry' }, { status: 400 });
  }
}
