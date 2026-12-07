import { NextResponse, type NextRequest } from "next/server";
import { handleTransactionsListBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const result = await handleTransactionsListBridgeRequest({
    method: "GET",
    requestUrl: request.url,
    headers: request.headers,
  });
  return NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
}
