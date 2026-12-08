import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceCaseTransactionRevealBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; transactionId: string }> },
): Promise<NextResponse> {
  const { id, transactionId } = await context.params;
  const result = await handleWorkspaceCaseTransactionRevealBridgeRequest({
    method: "POST",
    caseId: id,
    transactionId,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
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
