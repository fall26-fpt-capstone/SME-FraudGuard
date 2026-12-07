import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceIngestionKeyRevokeBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; keyId: string }> },
): Promise<NextResponse> {
  const { id, keyId } = await context.params;
  const result = await handleWorkspaceIngestionKeyRevokeBridgeRequest({
    method: "POST",
    workspaceId: id,
    keyId,
    requestUrl: request.url,
    headers: request.headers,
  });
  if (result.status === 204) {
    const response = new NextResponse(null, {
      status: 204,
      headers: NO_STORE_HEADERS,
    });
    if (result.setCookie) {
      response.headers.set("Set-Cookie", result.setCookie);
    }
    return response;
  }
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) {
    response.headers.set("Set-Cookie", result.setCookie);
  }
  return response;
}
