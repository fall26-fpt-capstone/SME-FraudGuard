import { NextResponse, type NextRequest } from 'next/server';
import { handlePublicConsultationPostBridgeRequest } from '../../../lib/consultation-api';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  const result = await handlePublicConsultationPostBridgeRequest({
    readBodyText: () => request.text(),
  });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': 'no-store' },
  });
}
