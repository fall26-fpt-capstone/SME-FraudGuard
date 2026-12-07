import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspacePersonnelUnlockBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> },
): Promise<NextResponse> {
  const { id, memberId } = await context.params;
  const result = await handleWorkspacePersonnelUnlockBridgeRequest({
    method: "POST",
    workspaceId: id,
    memberId,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) {
    response.headers.set("Set-Cookie", result.setCookie);
  }
  return response;
}
