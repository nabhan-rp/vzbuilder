import { NextRequest, NextResponse } from 'next/server';
import { listAbuseReportRecords } from '@/lib/abuseStore';
import { verifyOwnerAuth0Request } from '@/lib/auth0ServerAuth';

export async function GET(req: NextRequest) {
  const mode = req.nextUrl.searchParams.get('mode');
  const auth = await verifyOwnerAuth0Request(req);

  // Silent owner capability probe for signed-in users (prevents 403 console noise for non-owners while never leaking ticket data)
  if (mode === 'probe') {
    if (!auth.ok) {
      return NextResponse.json(
        { isOwner: false, count: 0 },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const { reports } = await listAbuseReportRecords();
    return NextResponse.json(
      { isOwner: true, count: reports.length },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { reports } = await listAbuseReportRecords();
  return NextResponse.json(
    {
      ok: true,
      ownerEmail: auth.email,
      total: reports.length,
      reports,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
