import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceCaseHistoryBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleWorkspaceCaseHistoryBridgeRequest({
    method: "GET",
    caseId: id,
    requestUrl: request.url,
    headers: request.headers,
  });
  if (!result.ok) {
    const errRes = NextResponse.json(result.body, {
      status: result.status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
        Vary: "Cookie",
      },
    });
    if (result.setCookie) errRes.headers.set("Set-Cookie", result.setCookie);
    return errRes;
  }
  const okRes = NextResponse.json(result.items, {
    status: result.status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Vary: "Cookie",
    },
  });
  if (result.setCookie) okRes.headers.set("Set-Cookie", result.setCookie);
  return okRes;
}
