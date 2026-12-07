import { NextResponse, type NextRequest } from "next/server";
import { handleSubscriptionPurchaseDetailBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ purchaseId: string }> },
): Promise<NextResponse> {
  const { purchaseId } = await context.params;
  const result = await handleSubscriptionPurchaseDetailBridgeRequest({
    method: "GET",
    purchaseId,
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
