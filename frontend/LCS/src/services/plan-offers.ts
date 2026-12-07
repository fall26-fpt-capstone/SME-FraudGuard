import {
  AuthServiceError,
  type BridgeResult,
  callUpstream,
  extractAuthTokenFromCookieHeader,
  parseUpstreamJsonOrText,
  resolveBackendBaseUrl,
  resolveExpectedOrigin,
  verifySameOriginMutation,
} from "@/services/auth";
import {
  executeAuthenticatedWorkspaceUpstreamGet,
  fetchWorkspaceBridgeJson,
  mapUpstreamWorkspaceError,
  WorkspaceServiceError,
  workspaceErrorResult,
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

export interface PlanOfferInput {
  name: string;
  description: string;
  planType: "FREE" | "SUBSCRIPTION";
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  taxTreatment: string;
}

export interface PlanOfferHistoryPage {
  items: readonly { actorId: string; action: "CREATED" | "UPDATED" | "RETIRED"; changedAt: string; offer: PlanOffer }[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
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

function parseHistoryPage(value: unknown): PlanOfferHistoryPage | null {
  if (!value || typeof value !== "object") return null;
  const page = value as Record<string, unknown>;
  if (!Array.isArray(page.items) || ![page.page, page.size, page.totalElements, page.totalPages].every((n) => Number.isSafeInteger(n) && (n as number) >= 0)) return null;
  const items = page.items.map((raw: unknown) => {
    if (!raw || typeof raw !== "object") return null;
    const entry = raw as Record<string, unknown>;
    const offer = parseOffer(entry.offer);
    if (!offer || typeof entry.actorId !== "string" || !uuidPattern.test(entry.actorId) || typeof entry.changedAt !== "string" || !["CREATED", "UPDATED", "RETIRED"].includes(String(entry.action))) return null;
    return { actorId: entry.actorId, action: entry.action, changedAt: entry.changedAt, offer };
  });
  if (items.some((item) => !item)) return null;
  return { items, page: page.page, size: page.size, totalElements: page.totalElements, totalPages: page.totalPages } as PlanOfferHistoryPage;
}

function validateOffer(value: unknown): value is PlanOfferInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as PlanOfferInput;
  const validPrice = (n: number) => typeof n === "number" && /^\d{1,15}(?:\.\d{1,4})?$/.test(String(n));
  return typeof input.name === "string" && input.name.trim().length > 0 && input.name.length <= 120 && typeof input.description === "string" && input.description.trim().length > 0 && input.description.length <= 2000 &&
    ["FREE", "SUBSCRIPTION"].includes(input.planType) && validPrice(input.monthlyPrice) && validPrice(input.annualPrice) &&
    (input.planType !== "FREE" || (input.monthlyPrice === 0 && input.annualPrice === 0)) && typeof input.currency === "string" && /^[A-Z]{3}$/.test(input.currency) &&
    typeof input.taxTreatment === "string" && input.taxTreatment.trim().length > 0 && input.taxTreatment.length <= 500;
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

export function handlePlanOfferHistoryBridgeRequest(options: HandleWorkspaceBridgeOptions & { offerId: string }): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(options, (url) => {
    const id = validateWorkspaceId(options.offerId);
    const page = url.searchParams.get("page") ?? "0";
    if (!id || !/^(0|[1-9]\d*)$/.test(page) || Number(page) * 20 > 2147483647) return { ok: false, detail: "Invalid history query." };
    return { ok: true, path: `/api/v1/plan-offers/${id}/history?page=${page}&size=20` };
  }, (json) => parseHistoryPage(json) as unknown as Record<string, unknown> | null, "Invalid history response.");
}

export function handlePlanOfferMutationBridgeRequest(options: HandleWorkspaceBridgeOptions & {
  action: "create" | "update" | "retire";
  offerId?: string;
  readBodyText: () => Promise<string>;
}): Promise<BridgeResult> {
  const method = options.action === "update" ? "PUT" : "POST";
  return executeAuthenticatedWorkspaceUpstreamGet(options, () => {
    const id = options.action === "create" ? null : validateWorkspaceId(options.offerId);
    if (options.action !== "create" && !id) return { ok: false, detail: "Invalid plan offer ID." };
    return { ok: true, path: options.action === "create" ? "/api/v1/plan-offers" :
      options.action === "retire" ? `/api/v1/plan-offers/${id}/retire` : `/api/v1/plan-offers/${id}` };
  }, (json) => parseOffer(json) as unknown as Record<string, unknown> | null, "Invalid plan offer response.",
  { method, readBodyText: async () => {
    const raw = await options.readBodyText();
    const body: unknown = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("Invalid body");
    const item = body as Record<string, unknown>;
    if (options.action === "retire") {
      if (Object.keys(item).join() !== "version" || !Number.isSafeInteger(item.version) || (item.version as number) < 0) throw new Error("Invalid version");
    } else {
      const offer = options.action === "create" ? item : item.offer;
      if (!offer || typeof offer !== "object" || Array.isArray(offer) || !validateOffer(offer as PlanOfferInput)) throw new Error("Invalid offer");
      if (options.action === "update" && (!Number.isSafeInteger(item.version) || (item.version as number) < 0)) throw new Error("Invalid version");
    }
    return raw;
  } });
}

export async function createPlanOffer(input: PlanOfferInput & { available: boolean }): Promise<PlanOffer> {
  if (!validateOffer(input) || typeof input.available !== "boolean") throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  return parseMutationResponse(await fetchWorkspaceBridgeJson("/api/plan-offers", { method: "POST", csrf: true, body: JSON.stringify(input) }));
}

export async function updatePlanOffer(id: string, version: number, offer: PlanOfferInput): Promise<PlanOffer> {
  const validId = validateWorkspaceId(id);
  if (!validId || !Number.isSafeInteger(version) || version < 0 || !validateOffer(offer)) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  return parseMutationResponse(await fetchWorkspaceBridgeJson(`/api/plan-offers/${validId}`, { method: "PUT", csrf: true, body: JSON.stringify({ version, offer }) }));
}

export async function retirePlanOffer(id: string, version: number): Promise<PlanOffer> {
  const validId = validateWorkspaceId(id);
  if (!validId || !Number.isSafeInteger(version) || version < 0) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  return parseMutationResponse(await fetchWorkspaceBridgeJson(`/api/plan-offers/${validId}/retire`, { method: "POST", csrf: true, body: JSON.stringify({ version }) }));
}

function parseMutationResponse(json: unknown): PlanOffer {
  const offer = parseOffer(json);
  if (!offer) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return offer;
}

export async function fetchPlanOfferHistory(id: string, page = 0): Promise<PlanOfferHistoryPage> {
  const validId = validateWorkspaceId(id);
  if (!validId || !Number.isSafeInteger(page) || page < 0) throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  const result = parseHistoryPage(await fetchWorkspaceBridgeJson(`/api/plan-offers/${validId}/history?page=${page}`));
  if (!result) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
  return result;
}

export async function handlePlanOfferDeleteBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly offerId: string },
): Promise<BridgeResult> {
  const { method, offerId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "DELETE") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const { origin: expectedOrigin, secure } = resolveExpectedOrigin(
    headers,
    requestUrl,
  );
  const csrfCheck = verifySameOriginMutation(headers, expectedOrigin);
  if (!csrfCheck.ok) {
    return workspaceErrorResult(403, "CSRF_REJECTED", csrfCheck.detail);
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(offerId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid plan offer ID.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL.");
  }

  const versionRaw = parsedUrl.searchParams.get("version");
  if (!versionRaw || !/^(0|[1-9]\d*)$/.test(versionRaw)) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid version.");
  }
  const version = Number(versionRaw);
  if (!Number.isSafeInteger(version) || version < 0) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid version.");
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail);
    }
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `/api/v1/plan-offers/${encodeURIComponent(validId)}?version=${encodeURIComponent(String(version))}`,
      {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  return { status: 204, body: {} };
}

export async function deletePlanOffer(
  id: string,
  version: number,
  signal?: AbortSignal,
): Promise<void> {
  const validId = validateWorkspaceId(id);
  if (!validId || !Number.isSafeInteger(version) || version < 0) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400);
  }
  await fetchWorkspaceBridgeJson(
    `/api/plan-offers/${encodeURIComponent(validId)}?version=${encodeURIComponent(String(version))}`,
    {
      method: "DELETE",
      csrf: true,
      signal,
    },
  );
}
