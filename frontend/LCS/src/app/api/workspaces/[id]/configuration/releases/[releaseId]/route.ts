import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceConfigurationReleaseDetailBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; releaseId: string }> },
): Promise<NextResponse> {
  const { id, releaseId } = await context.params;
  const result = await handleWorkspaceConfigurationReleaseDetailBridgeRequest({
    method: "GET",
    workspaceId: id,
    releaseId,
    requestUrl: request.url,
    headers: request.headers,
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Vary: "Cookie",
    },
  });
  if (result.setCookie) {
    response.headers.set("Set-Cookie", result.setCookie);
  }
  return response;
}
