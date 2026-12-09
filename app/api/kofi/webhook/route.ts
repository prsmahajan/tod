import { NextResponse } from 'next/server';
import { KofiAuthenticationError, parseKofiPayment } from '@/lib/donations/kofi';
import { COLLECTIONS } from '@/lib/neon/record-query';
import { createRecord, RecordStoreError } from '@/lib/neon/records';

export async function POST(request: Request) {
  const token = process.env.KOFI_WEBHOOK_TOKEN;
  if (!token) return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });

  let payment: ReturnType<typeof parseKofiPayment>;
  try {
    const form = new URLSearchParams(await request.text());
    payment = parseKofiPayment(JSON.parse(form.get('data') ?? 'null'), token);
  } catch (error) {
    if (error instanceof KofiAuthenticationError) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  if (payment) {
    try {
      await createRecord(COLLECTIONS.TRANSACTIONS, payment.id, payment.data, payment.createdAt);
    } catch (error) {
      if (!(error instanceof RecordStoreError && error.code === 409)) {
        console.error('Ko-fi payment could not be recorded');
        return NextResponse.json({ error: 'Could not record payment' }, { status: 503 });
      }
    }
  }
  return NextResponse.json({ received: true });
}
