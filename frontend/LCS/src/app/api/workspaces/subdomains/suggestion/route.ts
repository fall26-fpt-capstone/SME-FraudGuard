import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceSubdomainSuggestionBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const result = await handleWorkspaceSubdomainSuggestionBridgeRequest({
    method: "GET",
    requestUrl: request.url,
    headers: request.headers,
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: {
      "Cache-Control": "no-store",
      Vary: "Cookie",
    },
  });
  if (result.setCookie) {
    response.headers.set("Set-Cookie", result.setCookie);
  }
  return response;
}
