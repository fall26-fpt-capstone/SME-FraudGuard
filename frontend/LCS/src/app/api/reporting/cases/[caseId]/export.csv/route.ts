import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceCaseCsvExportBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ caseId: string }> },
): Promise<NextResponse> {
  const { caseId } = await context.params;
  const result = await handleWorkspaceCaseCsvExportBridgeRequest({
    method: "GET",
    caseId,
    requestUrl: request.url,
    headers: request.headers,
  });

  if (!result.ok) {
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

  return new NextResponse(result.bytes, {
    status: 200,
    headers: {
      "Content-Type": result.contentType,
      "Content-Disposition": result.contentDisposition,
      "X-Content-Type-Options": result.contentTypeOptions,
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Vary: "Cookie",
    },
  });
}
