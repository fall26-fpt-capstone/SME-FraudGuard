import { NextResponse, type NextRequest } from "next/server";
import {
  handlePlanOfferDeleteBridgeRequest,
  handlePlanOfferDetailBridgeRequest,
  handlePlanOfferMutationBridgeRequest,
} from "@/services/plan-offers";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handlePlanOfferDetailBridgeRequest({
    method: "GET", requestUrl: request.url, headers: request.headers, offerId: id,
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handlePlanOfferMutationBridgeRequest({ action: "update", offerId: id, method: "PUT", requestUrl: request.url, headers: request.headers, readBodyText: () => request.text() });
  const response = NextResponse.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store", Vary: "Cookie" } });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handlePlanOfferDeleteBridgeRequest({
    method: "DELETE",
    offerId: id,
    requestUrl: request.url,
    headers: request.headers,
  });
  if (result.status === 204) {
    const response = new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store", Vary: "Cookie" },
    });
    if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
    return response;
  }
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
