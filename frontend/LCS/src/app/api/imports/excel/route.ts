import { NextResponse, type NextRequest } from "next/server";
import { handleWorkspaceImportExcelBridgeRequest } from "@/services/workspaces";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const result = await handleWorkspaceImportExcelBridgeRequest({
    method: "POST",
    requestUrl: request.url,
    headers: request.headers,
    readFormData: () => request.formData(),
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
