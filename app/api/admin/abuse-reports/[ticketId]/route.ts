import { NextRequest, NextResponse } from 'next/server';
import { deleteAbuseReportRecord, isValidAbuseTicketId } from '@/lib/abuseStore';
import { verifyOwnerAuth0Request } from '@/lib/auth0ServerAuth';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ ticketId: string }> }
) {
  const auth = await verifyOwnerAuth0Request(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { ticketId: rawTicketId } = await context.params;
  const ticketId = decodeURIComponent(rawTicketId ?? '').trim();

  if (!isValidAbuseTicketId(ticketId)) {
    return NextResponse.json(
      { error: 'Format nomor tiket tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const result = await deleteAbuseReportRecord(ticketId);
  if (!result.deleted) {
    return NextResponse.json(
      { error: 'Tiket laporan tidak ditemukan.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { ok: true, deletedTicketId: ticketId },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
