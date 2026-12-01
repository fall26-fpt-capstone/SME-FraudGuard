import { NextResponse, type NextRequest } from "next/server";
import { handlePlanOfferListBridgeRequest, handlePlanOfferMutationBridgeRequest } from "@/services/plan-offers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const result = await handlePlanOfferListBridgeRequest({
    method: "GET", requestUrl: request.url, headers: request.headers,
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const result = await handlePlanOfferMutationBridgeRequest({
    action: "create", method: "POST", requestUrl: request.url, headers: request.headers, readBodyText: () => request.text(),
  });
  const response = NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
