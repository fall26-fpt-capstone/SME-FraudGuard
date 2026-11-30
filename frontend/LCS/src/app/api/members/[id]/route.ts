import { NextResponse, type NextRequest } from "next/server";
import { handleMemberDetailBridgeRequest } from "@/services/members";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleMemberDetailBridgeRequest({ method: "GET", requestUrl: request.url, headers: request.headers, memberId: id });
  const response = NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
