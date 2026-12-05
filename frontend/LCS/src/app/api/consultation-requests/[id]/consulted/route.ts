import { NextResponse, type NextRequest } from "next/server";
import { handleConsultationMarkConsultedBridgeRequest } from "@/services/consultations";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleConsultationMarkConsultedBridgeRequest({
    method: "POST",
    requestUrl: request.url,
    headers: request.headers,
    consultationId: id,
    readBodyText: () => request.text(),
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
