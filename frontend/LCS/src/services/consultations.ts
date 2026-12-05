import type { BridgeResult } from "@/services/auth";
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  MAX_WORKSPACE_PAGE_SIZE,
  WorkspaceServiceError,
  executeAuthenticatedWorkspaceUpstreamGet,
  fetchWorkspaceBridgeJson,
  validateWorkspaceId,
  type HandleWorkspaceBridgeOptions,
} from "@/services/workspaces";
import {
  ConsultationServiceError,
  type ConsultationErrorCode,
  type ConsultationRequestItem,
  type ConsultationRequestListQuery,
  type ConsultationRequestMarkConsultedPayload,
  type ConsultationRequestPageResponse,
  type ConsultationStatus,
  type ConsultationStatusFilter,
} from "@/types/consultation";

export const CONSULTATIONS_UPSTREAM_PATH = "/api/v1/consultation-requests";
const MAX_SIGNED_32BIT_OFFSET = 2147483647;
const ALLOWED_STATUS_FILTERS = new Set<ConsultationStatusFilter>([
  "ALL",
  "PENDING",
  "CONSULTED",
]);
const ALLOWED_STATUSES = new Set<ConsultationStatus>(["PENDING", "CONSULTED"]);

function parseOptionalString(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  return value;
}

export function parseConsultationItem(
  value: unknown,
): ConsultationRequestItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const id = validateWorkspaceId(item.id);
  const contactEmail = parseOptionalString(item.contactEmail);
  const contactPhone = parseOptionalString(item.contactPhone);
  const website = parseOptionalString(item.website);
  const consultedAt = parseOptionalString(item.consultedAt);
  const consultedBy = parseOptionalString(item.consultedBy);

  if (
    !id ||
    typeof item.enterpriseName !== "string" ||
    !item.enterpriseName.trim() ||
    typeof item.contactName !== "string" ||
    !item.contactName.trim() ||
    typeof item.message !== "string" ||
    !item.message.trim() ||
    !ALLOWED_STATUSES.has(item.status as ConsultationStatus) ||
    typeof item.version !== "number" ||
    !Number.isSafeInteger(item.version) ||
    item.version < 0 ||
    typeof item.createdAt !== "string" ||
    !item.createdAt.trim() ||
    typeof item.updatedAt !== "string" ||
    !item.updatedAt.trim() ||
    contactEmail === undefined ||
    contactPhone === undefined ||
    website === undefined ||
    consultedAt === undefined ||
    consultedBy === undefined
  ) {
    return null;
  }

  return {
    id,
    enterpriseName: item.enterpriseName,
    contactName: item.contactName,
    contactEmail,
    contactPhone,
    website,
    message: item.message,
    status: item.status as ConsultationStatus,
    version: item.version,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    consultedAt,
    consultedBy,
  };
}

export function parseConsultationPage(
  value: unknown,
): ConsultationRequestPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const page = value as Record<string, unknown>;
  if (
    !Array.isArray(page.items) ||
    ![page.page, page.size, page.totalElements, page.totalPages].every(
      (num) => typeof num === "number" && Number.isSafeInteger(num) && num >= 0,
    ) ||
    (page.size as number) < 1
  ) {
    return null;
  }
  const items = page.items.map(parseConsultationItem);
  if (items.some((entry) => entry === null)) return null;
  return {
    items: items as ConsultationRequestItem[],
    page: page.page as number,
    size: page.size as number,
    totalElements: page.totalElements as number,
    totalPages: page.totalPages as number,
  };
}

function buildConsultationQueryString(
  query: ConsultationRequestListQuery,
): string | null {
  if (
    !ALLOWED_STATUS_FILTERS.has(query.status) ||
    !Number.isSafeInteger(query.page) ||
    query.page < 0 ||
    !Number.isSafeInteger(query.size) ||
    query.size < 1 ||
    query.size > MAX_WORKSPACE_PAGE_SIZE ||
    query.page * query.size > MAX_SIGNED_32BIT_OFFSET
  ) {
    return null;
  }
  return new URLSearchParams({
    status: query.status,
    page: String(query.page),
    size: String(query.size),
  }).toString();
}

function mapWorkspaceErrorCode(
  code: WorkspaceServiceError["code"],
): ConsultationErrorCode {
  switch (code) {
    case "UNAUTHENTICATED":
    case "SESSION_EXPIRED":
    case "FORBIDDEN":
    case "NOT_FOUND":
    case "CONFLICT":
    case "VALIDATION_ERROR":
    case "BACKEND_UNAVAILABLE":
    case "UPSTREAM_ERROR":
      return code;
    case "CSRF_REJECTED":
      return "FORBIDDEN";
    default:
      return "UPSTREAM_ERROR";
  }
}

function rethrowAsConsultationError(err: unknown): never {
  if (err instanceof ConsultationServiceError) {
    throw err;
  }
  if (err instanceof WorkspaceServiceError) {
    throw new ConsultationServiceError(
      mapWorkspaceErrorCode(err.code),
      err.status,
      err.detail,
    );
  }
  throw err;
}

export function handleConsultationListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const rawStatus = url.searchParams.get("status") ?? "ALL";
      const rawPage = url.searchParams.get("page") ?? "0";
      const rawSize =
        url.searchParams.get("size") ?? String(DEFAULT_WORKSPACE_PAGE_SIZE);

      if (
        !ALLOWED_STATUS_FILTERS.has(rawStatus as ConsultationStatusFilter) ||
        !/^(0|[1-9]\d*)$/.test(rawPage) ||
        !/^[1-9]\d*$/.test(rawSize)
      ) {
        return {
          ok: false,
          detail: "Invalid consultation request filter or pagination.",
        };
      }

      const qs = buildConsultationQueryString({
        status: rawStatus as ConsultationStatusFilter,
        page: Number(rawPage),
        size: Number(rawSize),
      });
      if (!qs) {
        return {
          ok: false,
          detail: "Invalid consultation request filter or pagination.",
        };
      }
      return { ok: true, path: `${CONSULTATIONS_UPSTREAM_PATH}?${qs}` };
    },
    (json) => parseConsultationPage(json) as unknown as Record<string, unknown> | null,
    "Invalid consultation request list response format.",
  );
}

export function handleConsultationDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly consultationId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const id = validateWorkspaceId(options.consultationId);
      return id
        ? { ok: true, path: `${CONSULTATIONS_UPSTREAM_PATH}/${id}` }
        : { ok: false, detail: "Invalid consultation request ID." };
    },
    (json) => parseConsultationItem(json) as unknown as Record<string, unknown> | null,
    "Invalid consultation request detail response format.",
  );
}

export function handleConsultationMarkConsultedBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly consultationId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const id = validateWorkspaceId(options.consultationId);
      return id
        ? { ok: true, path: `${CONSULTATIONS_UPSTREAM_PATH}/${id}/consulted` }
        : { ok: false, detail: "Invalid consultation request ID." };
    },
    (json) => parseConsultationItem(json) as unknown as Record<string, unknown> | null,
    "Invalid consultation request update response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = await options.readBodyText();
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("Invalid body");
        }
        const record = parsed as Record<string, unknown>;
        const keys = Object.keys(record);
        if (
          keys.length !== 1 ||
          keys[0] !== "version" ||
          typeof record.version !== "number" ||
          !Number.isSafeInteger(record.version) ||
          record.version < 0
        ) {
          throw new Error("Invalid version");
        }
        return JSON.stringify({ version: record.version });
      },
    },
  );
}

export async function fetchConsultationPage(
  query: ConsultationRequestListQuery,
  options?: { readonly signal?: AbortSignal },
): Promise<ConsultationRequestPageResponse> {
  const qs = buildConsultationQueryString(query);
  if (!qs) {
    throw new ConsultationServiceError("VALIDATION_ERROR", 400);
  }
  try {
    const payload = await fetchWorkspaceBridgeJson(
      `/api/consultation-requests?${qs}`,
      { signal: options?.signal },
    );
    const page = parseConsultationPage(payload);
    if (!page) {
      throw new ConsultationServiceError("UPSTREAM_ERROR", 502);
    }
    return page;
  } catch (err) {
    rethrowAsConsultationError(err);
  }
}

export async function fetchConsultationDetail(
  id: string,
  options?: { readonly signal?: AbortSignal },
): Promise<ConsultationRequestItem> {
  const validId = validateWorkspaceId(id);
  if (!validId) {
    throw new ConsultationServiceError("VALIDATION_ERROR", 400);
  }
  try {
    const payload = await fetchWorkspaceBridgeJson(
      `/api/consultation-requests/${validId}`,
      { signal: options?.signal },
    );
    const item = parseConsultationItem(payload);
    if (!item) {
      throw new ConsultationServiceError("UPSTREAM_ERROR", 502);
    }
    return item;
  } catch (err) {
    rethrowAsConsultationError(err);
  }
}

export async function markConsultationRequestConsulted(
  id: string,
  payload: ConsultationRequestMarkConsultedPayload,
  options?: { readonly signal?: AbortSignal },
): Promise<ConsultationRequestItem> {
  const validId = validateWorkspaceId(id);
  if (
    !validId ||
    typeof payload.version !== "number" ||
    !Number.isSafeInteger(payload.version) ||
    payload.version < 0
  ) {
    throw new ConsultationServiceError("VALIDATION_ERROR", 400);
  }
  try {
    const response = await fetchWorkspaceBridgeJson(
      `/api/consultation-requests/${validId}/consulted`,
      {
        method: "POST",
        csrf: true,
        body: JSON.stringify({ version: payload.version }),
        signal: options?.signal,
      },
    );
    const item = parseConsultationItem(response);
    if (!item) {
      throw new ConsultationServiceError("UPSTREAM_ERROR", 502);
    }
    return item;
  } catch (err) {
    rethrowAsConsultationError(err);
  }
}
