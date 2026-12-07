import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceConfigurationApplicationChangesBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; applicationId: string }> },
): Promise<NextResponse> {
  const { id, applicationId } = await context.params;
  const result = await handleWorkspaceConfigurationApplicationChangesBridgeRequest({
    method: "POST",
    workspaceId: id,
    applicationId,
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
