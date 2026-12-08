import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceCaseTransactionDetailBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; transactionId: string }> },
): Promise<NextResponse> {
  const { id, transactionId } = await context.params;
  const result = await handleWorkspaceCaseTransactionDetailBridgeRequest({
    method: "GET",
    caseId: id,
    transactionId,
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
