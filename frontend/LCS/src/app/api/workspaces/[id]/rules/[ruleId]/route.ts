import { NextResponse, type NextRequest } from "next/server";
import {
  handleWorkspaceRuleLibraryDeleteBridgeRequest,
  handleWorkspaceRuleLibraryGetBridgeRequest,
  handleWorkspaceRuleLibraryUpdateBridgeRequest,
} from "@/services/workspaces";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
  Vary: "Cookie",
} as const;

function toNextResponse(result: {
  readonly status: number;
  readonly body: Record<string, unknown>;
  readonly setCookie?: string;
}): NextResponse {
  if (result.status === 204) {
    const response = new NextResponse(null, {
      status: 204,
      headers: NO_STORE_HEADERS,
    });
    if (result.setCookie) {
      response.headers.set("Set-Cookie", result.setCookie);
    }
    return response;
  }

  const response = NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_HEADERS,
  });
  if (result.setCookie) {
    response.headers.set("Set-Cookie", result.setCookie);
  }
  return response;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string; ruleId: string }> },
): Promise<NextResponse> {
  const { id, ruleId } = await context.params;
  const result = await handleWorkspaceRuleLibraryGetBridgeRequest({
    method: "GET",
    workspaceId: id,
    ruleId,
    requestUrl: request.url,
    headers: request.headers,
  });
  return toNextResponse(result);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string; ruleId: string }> },
): Promise<NextResponse> {
  const { id, ruleId } = await context.params;
  const result = await handleWorkspaceRuleLibraryUpdateBridgeRequest({
    method: "PUT",
    workspaceId: id,
    ruleId,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  return toNextResponse(result);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; ruleId: string }> },
): Promise<NextResponse> {
  const { id, ruleId } = await context.params;
  const result = await handleWorkspaceRuleLibraryDeleteBridgeRequest({
    method: "DELETE",
    workspaceId: id,
    ruleId,
    requestUrl: request.url,
    headers: request.headers,
  });
  return toNextResponse(result);
}
