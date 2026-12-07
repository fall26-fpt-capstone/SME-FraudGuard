import { NextResponse, type NextRequest } from "next/server";
import {
  handleSubscriptionPurchaseCreateBridgeRequest,
  handleSubscriptionPurchaseListBridgeRequest,
} from "@/services/workspaces";

export const dynamic = "force-dynamic";

function toNextResponse(result: {
  readonly status: number;
  readonly body: Record<string, unknown>;
  readonly setCookie?: string;
}): NextResponse {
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

export async function GET(request: NextRequest): Promise<NextResponse> {
  const result = await handleSubscriptionPurchaseListBridgeRequest({
    method: "GET",
    requestUrl: request.url,
    headers: request.headers,
  });
  return toNextResponse(result);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const result = await handleSubscriptionPurchaseCreateBridgeRequest({
    method: "POST",
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  return toNextResponse(result);
}
