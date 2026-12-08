import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceWooCommerceConnectionDetailBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; connectionId: string }> },
): Promise<NextResponse> {
  const { id, connectionId } = await context.params;
  const result = await handleWorkspaceWooCommerceConnectionDetailBridgeRequest({
    method: "GET",
    workspaceId: id,
    connectionId,
    requestUrl: request.url,
    headers: request.headers,
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
