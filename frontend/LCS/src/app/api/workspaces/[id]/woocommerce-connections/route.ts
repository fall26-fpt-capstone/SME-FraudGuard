import { NextResponse, type NextRequest } from "next/server";
import {
  handleWorkspaceWooCommerceConnectionCreateBridgeRequest,
  handleWorkspaceWooCommerceConnectionsListBridgeRequest,
} from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleWorkspaceWooCommerceConnectionsListBridgeRequest({
    method: "GET",
    workspaceId: id,
    requestUrl: request.url,
    headers: request.headers,
  });
  if (!result.ok) {
    const errRes = NextResponse.json(result.body, {
      status: result.status,
      headers: NO_STORE_HEADERS,
    });
    if (result.setCookie) errRes.headers.set("Set-Cookie", result.setCookie);
    return errRes;
  }
  const okRes = NextResponse.json(result.items, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) okRes.headers.set("Set-Cookie", result.setCookie);
  return okRes;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleWorkspaceWooCommerceConnectionCreateBridgeRequest({
    method: "POST",
    workspaceId: id,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) response.headers.set("Set-Cookie", result.setCookie);
  return response;
}
