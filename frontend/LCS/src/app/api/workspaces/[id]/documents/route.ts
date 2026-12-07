import { NextResponse, type NextRequest } from "next/server";
import {
  handleWorkspaceDocumentsListBridgeRequest,
  handleWorkspaceDocumentUploadBridgeRequest,
} from "@/services/workspaces";

export const dynamic = "force-dynamic";

function toErrorResponse(result: {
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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleWorkspaceDocumentsListBridgeRequest({
    method: "GET",
    workspaceId: id,
    requestUrl: request.url,
    headers: request.headers,
  });
  if (!result.ok) {
    return toErrorResponse(result);
  }
  return NextResponse.json(result.items, {
    status: result.status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Vary: "Cookie",
    },
  });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const result = await handleWorkspaceDocumentUploadBridgeRequest({
    method: "POST",
    workspaceId: id,
    requestUrl: request.url,
    headers: request.headers,
    readFormData: () => request.formData(),
  });
  return toErrorResponse(result);
}
