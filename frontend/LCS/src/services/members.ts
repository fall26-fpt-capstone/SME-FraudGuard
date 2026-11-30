import type { BridgeResult } from "@/services/auth";
import {
  executeAuthenticatedWorkspaceUpstreamGet,
  fetchWorkspaceBridgeJson,
  validateWorkspaceId,
  WorkspaceServiceError,
  type HandleWorkspaceBridgeOptions,
} from "@/services/workspaces";

export interface EnterpriseMember {
  readonly id: string;
  readonly loginName: string;
  readonly role: "SME_ADMIN" | "OPERATOR" | "INVESTIGATOR";
  readonly enabled: boolean;
  readonly mustChangePassword: boolean;
}

export interface EnterpriseMemberPage {
  readonly items: readonly EnterpriseMember[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

const MAX_SEARCH = 100;
const PAGE_SIZE = 20;

function parseMember(value: unknown): EnterpriseMember | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const id = validateWorkspaceId(item.id);
  if (!id || typeof item.loginName !== "string" || !item.loginName.trim() ||
      !["SME_ADMIN", "OPERATOR", "INVESTIGATOR"].includes(String(item.role)) ||
      typeof item.enabled !== "boolean" || typeof item.mustChangePassword !== "boolean") return null;
  return {
    id,
    loginName: item.loginName,
    role: item.role as EnterpriseMember["role"],
    enabled: item.enabled,
    mustChangePassword: item.mustChangePassword,
  };
}

function parsePage(value: unknown): EnterpriseMemberPage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const page = value as Record<string, unknown>;
  if (!Array.isArray(page.items) || ![page.page, page.size, page.totalElements, page.totalPages]
      .every((number) => typeof number === "number" && Number.isSafeInteger(number) && number >= 0) ||
      page.size === 0) return null;
  const items = page.items.map(parseMember);
  if (items.some((item) => item === null)) return null;
  return { items: items as EnterpriseMember[], page: page.page as number, size: page.size as number,
    totalElements: page.totalElements as number, totalPages: page.totalPages as number };
}

function memberQuery(search: string, page: number): string | null {
  if (search.length > MAX_SEARCH || !Number.isSafeInteger(page) || page < 0 || page * PAGE_SIZE > 2147483647) return null;
  return new URLSearchParams({ search: search.trim(), page: String(page), size: String(PAGE_SIZE) }).toString();
}

export function handleMemberListBridgeRequest(options: HandleWorkspaceBridgeOptions): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(options, (url) => {
    const search = url.searchParams.get("search") ?? "";
    const page = Number(url.searchParams.get("page") ?? "0");
    const size = Number(url.searchParams.get("size") ?? "20");
    const query = memberQuery(search, page);
    if (!query || size !== PAGE_SIZE || !/^(0|[1-9]\d*)$/.test(url.searchParams.get("page") ?? "0"))
      return { ok: false, detail: "Invalid member search or pagination." };
    return { ok: true, path: `/api/v1/members?${query}` };
  }, (json) => parsePage(json) as unknown as Record<string, unknown> | null, "Invalid member list response format.");
}

export function handleMemberDetailBridgeRequest(options: HandleWorkspaceBridgeOptions & { readonly memberId: string }): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(options, () => {
    const id = validateWorkspaceId(options.memberId);
    return id ? { ok: true, path: `/api/v1/members/${id}` } : { ok: false, detail: "Invalid member ID." };
  }, (json) => parseMember(json) as unknown as Record<string, unknown> | null, "Invalid member response format.");
}

export async function fetchMemberPage(search: string, page: number, signal?: AbortSignal): Promise<EnterpriseMemberPage> {
  const query = memberQuery(search, page);
  if (!query) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  const payload = await fetchWorkspaceBridgeJson(`/api/members?${query}`, { signal });
  const result = parsePage(payload);
  if (!result) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return result;
}

export async function fetchMemberDetail(id: string, signal?: AbortSignal): Promise<EnterpriseMember> {
  const validId = validateWorkspaceId(id);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  const payload = await fetchWorkspaceBridgeJson(`/api/members/${validId}`, { signal });
  const result = parseMember(payload);
  if (!result) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return result;
}
