import { NextResponse, type NextRequest } from "next/server";
import {
  handlePlatformAiConnectionGetBridgeRequest,
  handlePlatformAiConnectionUpdateBridgeRequest,
} from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const result = await handlePlatformAiConnectionGetBridgeRequest({
    method: "GET",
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

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const result = await handlePlatformAiConnectionUpdateBridgeRequest({
    method: "PUT",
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
