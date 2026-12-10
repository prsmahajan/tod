import sharp from 'sharp';
import { readApprovedFeedingImage } from '@/lib/neon/storage';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) return new Response(null, { status: 404 });

  const width = new URL(request.url).searchParams.get('w') === '960' ? 960 : 480;
  try {
    const original = await readApprovedFeedingImage(id);
    if (!original) return new Response(null, { status: 404 });
    const photo = await sharp(original, { limitInputPixels: 40_000_000 })
      .autoOrient()
      .resize({ width, height: width, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    return new Response(new Uint8Array(photo), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=60, s-maxage=900',
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'NoSuchKey') return new Response(null, { status: 404 });
    console.error('Feeding image unavailable', error);
    return new Response(null, { status: 503 });
  }
}
