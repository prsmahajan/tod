import { NextResponse } from 'next/server';
import { AdminAuthError, requireAdminRequest } from '@/lib/admin/admin-api-auth';
import { syncAllSubscriptions } from '@/lib/subscription-sync';

export async function POST(request: Request) {
  try {
    await requireAdminRequest(request);
    const results = await syncAllSubscriptions();
    return NextResponse.json({ success: true, results });
  } catch (error) {
    if (error instanceof AdminAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('Subscription sync failed', error);
    return NextResponse.json({ error: 'Failed to sync subscriptions' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    await requireAdminRequest(request);
    return NextResponse.json({ message: 'Send a POST request to sync Neon support records into user profiles' });
  } catch (error) {
    if (error instanceof AdminAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: 'Could not check sync access' }, { status: 500 });
  }
}
