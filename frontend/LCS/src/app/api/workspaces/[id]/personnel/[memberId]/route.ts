import { NextResponse, type NextRequest } from "next/server";
import {
  handleWorkspacePersonnelChangeBridgeRequest,
  handleWorkspacePersonnelDeleteBridgeRequest,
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> },
): Promise<NextResponse> {
  const { id, memberId } = await context.params;
  const result = await handleWorkspacePersonnelChangeBridgeRequest({
    method: "PATCH",
    workspaceId: id,
    memberId,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  return toNextResponse(result);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; memberId: string }> },
): Promise<NextResponse> {
  const { id, memberId } = await context.params;
  const result = await handleWorkspacePersonnelDeleteBridgeRequest({
    method: "DELETE",
    workspaceId: id,
    memberId,
    requestUrl: request.url,
    headers: request.headers,
    readBodyText: () => request.text(),
  });
  return toNextResponse(result);
}
