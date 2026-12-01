import type { BridgeResult } from "@/services/auth";
import {
  executeAuthenticatedWorkspaceUpstreamGet,
  fetchWorkspaceBridgeJson,
  WorkspaceServiceError,
  type HandleWorkspaceBridgeOptions,
  validateWorkspaceId,
} from "@/services/workspaces";

export interface PlanOffer {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly planType: "FREE" | "SUBSCRIPTION";
  readonly monthlyPrice: number | null;
  readonly annualPrice: number | null;
  readonly currency: string | null;
  readonly taxTreatment: string | null;
  readonly available: boolean;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PlanOfferPage {
  readonly items: readonly PlanOffer[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface PlanOfferQuery {
  readonly search: string;
  readonly planType: "" | "FREE" | "SUBSCRIPTION";
  readonly available: "" | "true" | "false";
  readonly page: number;
}

const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function parseOffer(value: unknown): PlanOffer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || !uuidPattern.test(item.id) ||
      typeof item.name !== "string" || !item.name.trim() ||
      (item.planType !== "FREE" && item.planType !== "SUBSCRIPTION") ||
      typeof item.available !== "boolean" ||
      typeof item.version !== "number" || !Number.isSafeInteger(item.version) ||
      typeof item.createdAt !== "string" || typeof item.updatedAt !== "string" ||
      (item.description !== null && typeof item.description !== "string") ||
      (item.monthlyPrice !== null && typeof item.monthlyPrice !== "number") ||
      (item.annualPrice !== null && typeof item.annualPrice !== "number") ||
      (item.currency !== null && typeof item.currency !== "string") ||
      (item.taxTreatment !== null && typeof item.taxTreatment !== "string")) return null;
  return {
    id: item.id, name: item.name, description: item.description,
    planType: item.planType, monthlyPrice: item.monthlyPrice,
    annualPrice: item.annualPrice, currency: item.currency,
    taxTreatment: item.taxTreatment, available: item.available,
    version: item.version, createdAt: item.createdAt, updatedAt: item.updatedAt,
  } as PlanOffer;
}

function parsePage(value: unknown): PlanOfferPage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const payload = value as Record<string, unknown>;
  if (!Array.isArray(payload.items) ||
      ![payload.page, payload.size, payload.totalElements, payload.totalPages]
        .every((number) => typeof number === "number" && Number.isSafeInteger(number) && number >= 0) ||
      payload.size === 0) return null;
  const items = payload.items.map(parseOffer);
  if (items.some((item) => item === null)) return null;
  return { items: items as PlanOffer[], page: payload.page as number,
    size: payload.size as number, totalElements: payload.totalElements as number,
    totalPages: payload.totalPages as number };
}

function queryString(query: PlanOfferQuery): string | null {
  if (query.search.length > 100 || !["", "FREE", "SUBSCRIPTION"].includes(query.planType) ||
      !["", "true", "false"].includes(query.available) ||
      !Number.isSafeInteger(query.page) || query.page < 0 || query.page * 20 > 2147483647) return null;
  const params = new URLSearchParams({ search: query.search.trim(), page: String(query.page), size: "20" });
  if (query.planType) params.set("planType", query.planType);
  if (query.available) params.set("available", query.available);
  return params.toString();
}

export function handlePlanOfferListBridgeRequest(options: HandleWorkspaceBridgeOptions): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(options, (url) => {
    const query = queryString({
      search: url.searchParams.get("search") ?? "",
      planType: (url.searchParams.get("planType") ?? "") as PlanOfferQuery["planType"],
      available: (url.searchParams.get("available") ?? "") as PlanOfferQuery["available"],
      page: Number(url.searchParams.get("page") ?? "0"),
    });
    if (!query || (url.searchParams.has("size") && url.searchParams.get("size") !== "20") ||
        !/^(0|[1-9]\d*)$/.test(url.searchParams.get("page") ?? "0")) {
      return { ok: false, detail: "Invalid plan offer query." };
    }
    return { ok: true, path: `/api/v1/plan-offers?${query}` };
  }, (json) => parsePage(json) as unknown as Record<string, unknown> | null,
  "Invalid plan offer list response format.");
}

export function handlePlanOfferDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly offerId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const id = validateWorkspaceId(options.offerId);
      return id
        ? { ok: true, path: `/api/v1/plan-offers/${id}` }
        : { ok: false, detail: "Invalid plan offer ID." };
    },
    (json) => parseOffer(json) as unknown as Record<string, unknown> | null,
    "Invalid plan offer detail response format.",
  );
}

export async function fetchPlanOfferPage(query: PlanOfferQuery, signal?: AbortSignal): Promise<PlanOfferPage> {
  const params = queryString(query);
  if (!params) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  const response = await fetchWorkspaceBridgeJson(`/api/plan-offers?${params}`, { signal });
  const page = parsePage(response);
  if (!page) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return page;
}

export async function fetchPlanOfferDetail(id: string, signal?: AbortSignal): Promise<PlanOffer> {
  const offerId = validateWorkspaceId(id);
  if (!offerId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  const response = await fetchWorkspaceBridgeJson(`/api/plan-offers/${offerId}`, { signal });
  const offer = parseOffer(response);
  if (!offer) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return offer;
}
