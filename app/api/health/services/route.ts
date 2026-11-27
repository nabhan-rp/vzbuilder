import { NextResponse } from 'next/server';
import { collectServiceHealthSnapshot } from '@/lib/serviceHealth';

export async function GET() {
  const snapshot = await collectServiceHealthSnapshot();
  return NextResponse.json(snapshot, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
