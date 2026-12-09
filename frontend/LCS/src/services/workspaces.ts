import type { PlanOffer, PlanOfferPage } from "@/services/plan-offers";
import type {
  PlatformDashboardQuery,
  PlatformDashboardSnapshot,
} from "@/types/platform-dashboard";
import {
  parsePlatformDashboardSnapshot,
  validatePlatformDashboardQueryParams,
} from "@/services/platform-dashboard";
import type {
  NormalizedWorkspaceEligibleStaffQuery,
  NormalizedWorkspaceHistoryQuery,
  NormalizedWorkspaceListQuery,
  NormalizedWorkspaceStaffAssignmentsQuery,
  ProvisionedAdministratorItem,
  WorkspaceApiErrorBody,
  WorkspaceAssignStaffPayload,
  WorkspaceConfigurationBinding,
  WorkspaceConfigurationChannel,
  WorkspaceConfigurationCondition,
  WorkspaceConfigurationConditionResult,
  WorkspaceConfigurationDraft,
  WorkspaceConfigurationDraftNotFoundReason,
  WorkspaceConfigurationDraftSavePayload,
  WorkspaceConfigurationEvalRow,
  WorkspaceConfigurationExpectedOutcome,
  WorkspaceConfigurationField,
  WorkspaceConfigurationFieldType,
  WorkspaceConfigurationLogic,
  WorkspaceConfigurationOperator,
  WorkspaceConfigurationPreviewResponse,
  WorkspaceConfigurationPublishPayload,
  WorkspaceConfigurationReadinessPayload,
  WorkspaceConfigurationReceiptPageResponse,
  WorkspaceConfigurationRelease,
  WorkspaceConfigurationReleasePageResponse,
  WorkspaceConfigurationRowOutcome,
  WorkspaceConfigurationRule,
  WorkspaceConfigurationRuleResult,
  WorkspaceRuleLibraryCreatePayload,
  WorkspaceRuleLibraryItem,
  WorkspaceRuleLibraryUpdatePayload,
  WorkspaceConfigurationSamplesPayload,
  WorkspaceConfigurationTestReceipt,
  WorkspaceConfigurationTestResponse,
  WorkspaceConfigurationTransform,
  WorkspaceConflictReason,
  WorkspaceCreateConflictReason,
  WorkspaceCreatePayload,
  WorkspaceDirectoryItem,
  WorkspaceDocumentItem,
  WorkspaceDocumentsQuery,
  WorkspaceEligibleStaffItem,
  WorkspaceActivationPayload,
  WorkspaceActivationState,
  WorkspaceAlertConditionEvidence,
  WorkspaceAlertReviewEvent,
  WorkspaceAlertReviewHistoryPageResponse,
  WorkspaceAlertReviewPayload,
  WorkspaceCaseAssignPayload,
  WorkspaceCaseConclusion,
  WorkspaceCaseCreatePayload,
  WorkspaceCaseHistoryEvent,
  WorkspaceCaseInvestigator,
  WorkspaceCaseNotePayload,
  WorkspaceCaseReport,
  WorkspaceCaseReportAttachment,
  WorkspaceCaseReportPayload,
  WorkspaceCaseReviewPayload,
  WorkspaceCaseStartPayload,
  WorkspaceInvestigationCase,
  WorkspaceInvestigationCasePageResponse,
  WorkspaceAlertRuleEvidence,
  WorkspaceBillingPeriod,
  WorkspaceDetectionAlert,
  WorkspaceDetectionAlertPageResponse,
  WorkspaceDetectionAttempt,
  WorkspaceTransactionDetail,
  WorkspaceNotification,
  WorkspaceNotificationPageResponse,
  WorkspaceEmailDelivery,
  WorkspaceEmailRetryPayload,
  WorkspaceReportCategory,
  WorkspaceReportingOverview,
  WorkspaceEnterpriseReport,
  WorkspaceGenerateReportPayload,
  WorkspaceOperationalFailure,
  PlatformOperationsSnapshot,
  PlatformAiConnection,
  PlatformAiConnectionUpdatePayload,
  EnterpriseAuditEvent,
  EnterpriseAuditEventPageResponse,
  WorkspaceConfigurationApplication,
  WorkspaceConfigurationApplicationApplyPayload,
  WorkspaceConfigurationApplicationChangesPayload,
  WorkspaceConfigurationApplicationEvent,
  WorkspaceConfigurationApplicationHistoryPageResponse,
  WorkspaceConfigurationApplicationReviewPayload,
  WorkspaceConfigurationApplicationStatus,
  WorkspaceConfigurationApplicationSubmitPayload,
  WorkspaceConfigurationApplicationsPageResponse,
  WorkspaceConfigurationBlockingReason,
  WorkspaceConfigurationOperation,
  WorkspaceHandoverChangePayload,
  WorkspaceHandoverReviewPayload,
  WorkspaceHandoverStage,
  WorkspaceHandoverStatus,
  WorkspaceCsvImportPayload,
  WorkspaceImportResponse,
  WorkspaceImportRow,
  WorkspaceInitialPlanAllocatePayload,
  WorkspaceInitialPlanAllocation,
  WorkspacePlanPurchase,
  WorkspacePlanPurchaseCreatePayload,
  WorkspacePlanPurchasePageResponse,
  WorkspacePlanType,
  WorkspaceSubscriptionCurrent,
  WorkspaceEligibleStaffPageResponse,
  WorkspaceEligibleStaffQuery,
  WorkspaceErrorCode,
  WorkspaceHistoryItem,
  WorkspaceHistoryPageResponse,
  WorkspaceHistoryQuery,
  WorkspaceWooCommerceConnection,
  WorkspaceWooCommerceConnectionState,
  WorkspaceWooCommerceCreatePayload,
  WorkspaceWooCommerceIssuedSecret,
  WorkspaceWooCommerceRotatePayload,
  WorkspaceWooCommerceStatusPayload,
  WorkspaceListQuery,
  WorkspaceMetadataUpdatePayload,
  WorkspacePageResponse,
  WorkspacePersonnelChangePayload,
  WorkspacePersonnelCreatePayload,
  WorkspacePersonnelHistoryItem,
  WorkspacePersonnelItem,
  WorkspacePersonnelLifecyclePayload,
  WorkspacePersonnelListResponse,
  WorkspacePersonnelRole,
  WorkspaceProvisionablePersonnelRole,
  WorkspaceProvisionedResponse,
  WorkspaceReplaceAdministratorPayload,
  WorkspaceFieldPermissionsPayload,
  WorkspaceRemoveStaffPayload,
  WorkspaceRuleConfiguration,
  WorkspaceSetupDeliveryPayload,
  WorkspaceSpecificationCreatePayload,
  WorkspaceSpecificationItem,
  WorkspaceSpecificationNotFoundReason,
  WorkspaceSpecificationUpdatePayload,
  WorkspaceStaffAssignmentItem,
  WorkspaceStaffAssignmentPageResponse,
  WorkspaceStaffAssignmentResult,
  WorkspaceStaffAssignmentsQuery,
  WorkspaceSubdomainCheckResult,
  WorkspaceSubdomainStatus,
  WorkspaceIngestionIssuedKey,
  WorkspaceIngestionKeyCreatePayload,
  WorkspaceIngestionKeyMetadata,
  WorkspaceTransactionRecoveryReceipt,
  WorkspaceTransactionRevealPayload,
  WorkspaceTransactionsPageResponse,
} from "@/types/workspace";
import {
  AuthServiceError,
  type BridgeResult,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  buildClearSessionCookieHeader,
  callUpstream,
  extractAuthTokenFromCookieHeader,
  parseUpstreamJsonOrText,
  resolveBackendBaseUrl,
  resolveExpectedOrigin,
  verifySameOriginMutation,
} from "@/services/auth";

export const WORKSPACES_UPSTREAM_PATH = "/api/v1/workspaces";
export const DEFAULT_WORKSPACE_PAGE_SIZE = 20;
export const MAX_WORKSPACE_PAGE_SIZE = 100;
export const MAX_WORKSPACE_SEARCH_LENGTH = 100;
export const MAX_ENTERPRISE_NAME_LENGTH = 255;
export const MAX_CONTACT_NAME_LENGTH = 120;
export const MAX_CONTACT_EMAIL_LENGTH = 254;
export const MAX_CONTACT_PHONE_LENGTH = 40;
export const MIN_CONTACT_PHONE_LENGTH = 6;
export const MAX_WORKSPACE_KEY_LENGTH = 63;
export const MAX_ADMIN_USERNAME_LENGTH = 40;
export const MAX_ADMIN_NAME_LENGTH = 120;
export const MAX_ADMIN_DELIVERY_EMAIL_LENGTH = 254;
export const MAX_CONFIRMATION_REFERENCE_LENGTH = 2000;
export const MAX_REQUESTER_LENGTH = 254;
export const MAX_SPECIFICATION_FIELD_LENGTH = 10000;
const MAX_SIGNED_32BIT_OFFSET = 2147483647;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WORKSPACE_KEY_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const CREATE_CONTACT_PHONE_PATTERN = /^[+0-9() .-]{6,40}$/;
const ADMIN_USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,39}$/;

const ALLOWED_WORKSPACE_CREATE_KEYS = new Set([
  "enterpriseName",
  "workspaceKey",
  "contactName",
  "contactEmail",
  "contactPhone",
  "adminUsername",
  "adminName",
  "adminDeliveryEmail",
]);

const ALLOWED_METADATA_KEYS = new Set([
  "version",
  "enterpriseName",
  "contactName",
  "contactEmail",
  "contactPhone",
]);

const ALLOWED_STAFF_ASSIGNMENT_KEYS = new Set(["staffId", "version"]);

const ALLOWED_SPECIFICATION_CREATE_KEYS = new Set([
  "businessSpecification",
  "fieldDescriptions",
  "knownAnomalyConditions",
]);

const ALLOWED_SPECIFICATION_UPDATE_KEYS = new Set([
  "version",
  "specification",
]);

export class WorkspaceServiceError extends Error {
  readonly code: WorkspaceErrorCode;
  readonly status: number;
  readonly detail?: string;

  constructor(code: WorkspaceErrorCode, status: number, detail?: string) {
    super(detail || code);
    this.name = "WorkspaceServiceError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

export function classifyWorkspaceConflict(
  detail?: string,
): WorkspaceConflictReason {
  if (!detail) {
    return "UNKNOWN";
  }
  const normalized = detail.trim().toLowerCase();
  if (
    normalized.includes("record changed") ||
    normalized.includes("reload before saving") ||
    normalized.includes("concurrent change")
  ) {
    return "STALE_VERSION";
  }
  if (
    normalized.includes("enterprise name already exists") ||
    normalized.includes("data conflicts with an existing record")
  ) {
    return "DUPLICATE_NAME";
  }
  return "UNKNOWN";
}

export function classifyWorkspaceSpecificationNotFound(
  detail?: string,
): WorkspaceSpecificationNotFoundReason {
  if (!detail) {
    return "AMBIGUOUS";
  }
  const normalized = detail.trim().toLowerCase();
  if (normalized.includes("specification not submitted")) {
    return "NOT_SUBMITTED";
  }
  if (normalized.includes("workspace not found")) {
    return "WORKSPACE_NOT_FOUND";
  }
  return "AMBIGUOUS";
}

export function classifyWorkspaceConfigurationDraftNotFound(
  detail?: string,
): WorkspaceConfigurationDraftNotFoundReason {
  if (!detail) {
    return "AMBIGUOUS";
  }
  const normalized = detail.trim().toLowerCase();
  if (normalized.includes("configuration draft not found")) {
    return "DRAFT_NOT_FOUND";
  }
  if (normalized.includes("workspace not found")) {
    return "WORKSPACE_NOT_FOUND";
  }
  return "AMBIGUOUS";
}

export function validateWorkspaceId(rawId: unknown): string | null {
  if (typeof rawId !== "string") {
    return null;
  }
  const trimmed = rawId.trim();
  return UUID_PATTERN.test(trimmed) ? trimmed : null;
}

export type WorkspaceMetadataField =
  | "version"
  | "enterpriseName"
  | "contactName"
  | "contactEmail"
  | "contactPhone";

export type WorkspaceMetadataValidationCode =
  | "INVALID_VERSION"
  | "ENTERPRISE_NAME_REQUIRED"
  | "ENTERPRISE_NAME_TOO_LONG"
  | "CONTACT_NAME_REQUIRED"
  | "CONTACT_NAME_TOO_LONG"
  | "CONTACT_EMAIL_REQUIRED"
  | "CONTACT_EMAIL_TOO_LONG"
  | "CONTACT_EMAIL_INVALID"
  | "CONTACT_PHONE_TOO_LONG";

export type WorkspaceMetadataValidationResult =
  | { readonly ok: true; readonly payload: WorkspaceMetadataUpdatePayload }
  | {
      readonly ok: false;
      readonly field: WorkspaceMetadataField;
      readonly code: WorkspaceMetadataValidationCode;
      readonly fieldErrors: Partial<
        Record<WorkspaceMetadataField, WorkspaceMetadataValidationCode>
      >;
    };

export function validateWorkspaceMetadataInput(input: {
  readonly version: unknown;
  readonly enterpriseName: unknown;
  readonly contactName: unknown;
  readonly contactEmail: unknown;
  readonly contactPhone?: unknown;
}): WorkspaceMetadataValidationResult {
  const fieldErrors: Partial<
    Record<WorkspaceMetadataField, WorkspaceMetadataValidationCode>
  > = {};

  const version = input.version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    fieldErrors.version = "INVALID_VERSION";
  }

  const enterpriseName =
    typeof input.enterpriseName === "string" ? input.enterpriseName.trim() : "";
  if (!enterpriseName) {
    fieldErrors.enterpriseName = "ENTERPRISE_NAME_REQUIRED";
  } else if (enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH) {
    fieldErrors.enterpriseName = "ENTERPRISE_NAME_TOO_LONG";
  }

  const contactName =
    typeof input.contactName === "string" ? input.contactName.trim() : "";
  if (!contactName) {
    fieldErrors.contactName = "CONTACT_NAME_REQUIRED";
  } else if (contactName.length > MAX_CONTACT_NAME_LENGTH) {
    fieldErrors.contactName = "CONTACT_NAME_TOO_LONG";
  }

  const contactEmail =
    typeof input.contactEmail === "string" ? input.contactEmail.trim() : "";
  if (!contactEmail) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_REQUIRED";
  } else if (contactEmail.length > MAX_CONTACT_EMAIL_LENGTH) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_TOO_LONG";
  } else if (
    !EMAIL_PATTERN.test(contactEmail) ||
    contactEmail.includes("..") ||
    contactEmail.endsWith(".")
  ) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_INVALID";
  }

  let contactPhone: string | null = null;
  if (input.contactPhone !== null && input.contactPhone !== undefined) {
    if (typeof input.contactPhone !== "string") {
      fieldErrors.contactPhone = "CONTACT_PHONE_TOO_LONG";
    } else {
      const trimmedPhone = input.contactPhone.trim();
      if (trimmedPhone.length > MAX_CONTACT_PHONE_LENGTH) {
        fieldErrors.contactPhone = "CONTACT_PHONE_TOO_LONG";
      } else {
        contactPhone = trimmedPhone.length > 0 ? trimmedPhone : null;
      }
    }
  }

  const firstFailedField = (
    [
      "version",
      "enterpriseName",
      "contactName",
      "contactEmail",
      "contactPhone",
    ] as const
  ).find((key) => fieldErrors[key] !== undefined);

  if (firstFailedField) {
    return {
      ok: false,
      field: firstFailedField,
      code: fieldErrors[firstFailedField]!,
      fieldErrors,
    };
  }

  return {
    ok: true,
    payload: {
      version: version as number,
      enterpriseName,
      contactName,
      contactEmail,
      contactPhone,
    },
  };
}

export type WorkspaceSpecificationField =
  | "businessSpecification"
  | "fieldDescriptions"
  | "knownAnomalyConditions";

export type WorkspaceSpecificationValidationCode =
  | "BUSINESS_SPECIFICATION_REQUIRED"
  | "BUSINESS_SPECIFICATION_TOO_LONG"
  | "FIELD_DESCRIPTIONS_TOO_LONG"
  | "KNOWN_ANOMALY_CONDITIONS_TOO_LONG";

export type WorkspaceSpecificationValidationResult =
  | { readonly ok: true; readonly payload: WorkspaceSpecificationCreatePayload }
  | {
      readonly ok: false;
      readonly field: WorkspaceSpecificationField;
      readonly code: WorkspaceSpecificationValidationCode;
      readonly fieldErrors: Partial<
        Record<WorkspaceSpecificationField, WorkspaceSpecificationValidationCode>
      >;
    };

export function validateWorkspaceSpecificationCreateInput(input: {
  readonly businessSpecification: unknown;
  readonly fieldDescriptions?: unknown;
  readonly knownAnomalyConditions?: unknown;
}): WorkspaceSpecificationValidationResult {
  const fieldErrors: Partial<
    Record<WorkspaceSpecificationField, WorkspaceSpecificationValidationCode>
  > = {};

  let businessSpecification = "";
  if (typeof input.businessSpecification !== "string") {
    fieldErrors.businessSpecification = "BUSINESS_SPECIFICATION_REQUIRED";
  } else {
    const rawBiz = input.businessSpecification;
    const trimmedBiz = rawBiz.trim();
    if (!trimmedBiz) {
      fieldErrors.businessSpecification = "BUSINESS_SPECIFICATION_REQUIRED";
    } else if (rawBiz.length > MAX_SPECIFICATION_FIELD_LENGTH) {
      fieldErrors.businessSpecification = "BUSINESS_SPECIFICATION_TOO_LONG";
    } else {
      businessSpecification = trimmedBiz;
    }
  }

  let fieldDescriptions: string | null = null;
  if (input.fieldDescriptions !== null && input.fieldDescriptions !== undefined) {
    if (typeof input.fieldDescriptions !== "string") {
      fieldErrors.fieldDescriptions = "FIELD_DESCRIPTIONS_TOO_LONG";
    } else if (input.fieldDescriptions.length > MAX_SPECIFICATION_FIELD_LENGTH) {
      fieldErrors.fieldDescriptions = "FIELD_DESCRIPTIONS_TOO_LONG";
    } else {
      const trimmedDesc = input.fieldDescriptions.trim();
      fieldDescriptions = trimmedDesc.length > 0 ? trimmedDesc : null;
    }
  }

  let knownAnomalyConditions: string | null = null;
  if (
    input.knownAnomalyConditions !== null &&
    input.knownAnomalyConditions !== undefined
  ) {
    if (typeof input.knownAnomalyConditions !== "string") {
      fieldErrors.knownAnomalyConditions = "KNOWN_ANOMALY_CONDITIONS_TOO_LONG";
    } else if (
      input.knownAnomalyConditions.length > MAX_SPECIFICATION_FIELD_LENGTH
    ) {
      fieldErrors.knownAnomalyConditions = "KNOWN_ANOMALY_CONDITIONS_TOO_LONG";
    } else {
      const trimmedAnomaly = input.knownAnomalyConditions.trim();
      knownAnomalyConditions =
        trimmedAnomaly.length > 0 ? trimmedAnomaly : null;
    }
  }

  const firstFailedField = (
    [
      "businessSpecification",
      "fieldDescriptions",
      "knownAnomalyConditions",
    ] as const
  ).find((key) => fieldErrors[key] !== undefined);

  if (firstFailedField) {
    return {
      ok: false,
      field: firstFailedField,
      code: fieldErrors[firstFailedField]!,
      fieldErrors,
    };
  }

  return {
    ok: true,
    payload: {
      businessSpecification,
      fieldDescriptions,
      knownAnomalyConditions,
    },
  };
}

export type WorkspaceSpecificationUpdateField =
  | "version"
  | "specification"
  | WorkspaceSpecificationField;

export type WorkspaceSpecificationUpdateValidationCode =
  | "INVALID_VERSION"
  | "INVALID_SPECIFICATION_OBJECT"
  | "UNKNOWN_SPECIFICATION_PROPERTY"
  | WorkspaceSpecificationValidationCode;

export type WorkspaceSpecificationUpdateValidationResult =
  | { readonly ok: true; readonly payload: WorkspaceSpecificationUpdatePayload }
  | {
      readonly ok: false;
      readonly field: WorkspaceSpecificationUpdateField;
      readonly code: WorkspaceSpecificationUpdateValidationCode;
      readonly fieldErrors: Partial<
        Record<
          WorkspaceSpecificationUpdateField,
          WorkspaceSpecificationUpdateValidationCode
        >
      >;
    };

export function validateWorkspaceSpecificationUpdateInput(input: {
  readonly version: unknown;
  readonly specification: unknown;
}): WorkspaceSpecificationUpdateValidationResult {
  const version = input.version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    return {
      ok: false,
      field: "version",
      code: "INVALID_VERSION",
      fieldErrors: { version: "INVALID_VERSION" },
    };
  }

  if (
    !input.specification ||
    typeof input.specification !== "object" ||
    Array.isArray(input.specification)
  ) {
    return {
      ok: false,
      field: "specification",
      code: "INVALID_SPECIFICATION_OBJECT",
      fieldErrors: { specification: "INVALID_SPECIFICATION_OBJECT" },
    };
  }

  const rawSpec = input.specification as Record<string, unknown>;
  for (const key of Object.keys(rawSpec)) {
    if (!ALLOWED_SPECIFICATION_CREATE_KEYS.has(key)) {
      return {
        ok: false,
        field: "specification",
        code: "UNKNOWN_SPECIFICATION_PROPERTY",
        fieldErrors: { specification: "UNKNOWN_SPECIFICATION_PROPERTY" },
      };
    }
  }

  const innerValidated = validateWorkspaceSpecificationCreateInput({
    businessSpecification: rawSpec.businessSpecification,
    fieldDescriptions: rawSpec.fieldDescriptions,
    knownAnomalyConditions: rawSpec.knownAnomalyConditions,
  });
  if (!innerValidated.ok) {
    return innerValidated;
  }

  return {
    ok: true,
    payload: {
      version,
      specification: innerValidated.payload,
    },
  };
}

export type WorkspaceQueryValidationResult =
  | { readonly ok: true; readonly query: NormalizedWorkspaceListQuery }
  | { readonly ok: false; readonly detail: string };

export type WorkspaceHistoryQueryValidationResult =
  | { readonly ok: true; readonly query: NormalizedWorkspaceHistoryQuery }
  | { readonly ok: false; readonly detail: string };

function validateWorkspacePaginationBounds(input: {
  readonly page?: string | number | null;
  readonly size?: string | number | null;
}): WorkspaceHistoryQueryValidationResult {
  let page = 0;
  if (input.page !== undefined && input.page !== null && input.page !== "") {
    if (typeof input.page === "number") {
      if (!Number.isInteger(input.page)) {
        return { ok: false, detail: "INVALID_PAGE" };
      }
      page = input.page;
    } else if (/^\d+$/.test(input.page)) {
      page = Number(input.page);
    } else {
      return { ok: false, detail: "INVALID_PAGE" };
    }
  }

  let size = DEFAULT_WORKSPACE_PAGE_SIZE;
  if (input.size !== undefined && input.size !== null && input.size !== "") {
    if (typeof input.size === "number") {
      if (!Number.isInteger(input.size)) {
        return { ok: false, detail: "INVALID_SIZE" };
      }
      size = input.size;
    } else if (/^\d+$/.test(input.size)) {
      size = Number(input.size);
    } else {
      return { ok: false, detail: "INVALID_SIZE" };
    }
  }

  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > MAX_SIGNED_32BIT_OFFSET ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > MAX_WORKSPACE_PAGE_SIZE ||
    page * size > MAX_SIGNED_32BIT_OFFSET
  ) {
    return { ok: false, detail: "INVALID_PAGINATION" };
  }

  return {
    ok: true,
    query: {
      page,
      size,
    },
  };
}

export function validateWorkspaceHistoryQuery(input: {
  readonly page?: string | number | null;
  readonly size?: string | number | null;
}): WorkspaceHistoryQueryValidationResult {
  return validateWorkspacePaginationBounds(input);
}

export function validateWorkspaceStaffAssignmentsQuery(input: {
  readonly page?: string | number | null;
  readonly size?: string | number | null;
}): WorkspaceHistoryQueryValidationResult {
  return validateWorkspacePaginationBounds(input);
}

export function validateWorkspaceEligibleStaffQuery(input: {
  readonly search?: string | null;
  readonly page?: string | number | null;
  readonly size?: string | number | null;
}): WorkspaceQueryValidationResult {
  return validateWorkspaceListQuery(input);
}

export type WorkspaceAssignStaffValidationCode =
  | "INVALID_STAFF_ID"
  | "INVALID_VERSION";

export type WorkspaceAssignStaffValidationResult =
  | { readonly ok: true; readonly payload: WorkspaceAssignStaffPayload }
  | { readonly ok: false; readonly code: WorkspaceAssignStaffValidationCode };

export function validateWorkspaceAssignStaffInput(input: {
  readonly staffId: unknown;
  readonly version: unknown;
}): WorkspaceAssignStaffValidationResult {
  const validStaffId = validateWorkspaceId(input.staffId);
  if (!validStaffId) {
    return { ok: false, code: "INVALID_STAFF_ID" };
  }
  const version = input.version;
  if (
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    return { ok: false, code: "INVALID_VERSION" };
  }
  return {
    ok: true,
    payload: {
      staffId: validStaffId,
      version,
    },
  };
}

export function validateWorkspaceListQuery(input: {
  readonly search?: string | null;
  readonly page?: string | number | null;
  readonly size?: string | number | null;
}): WorkspaceQueryValidationResult {
  const rawSearch = input.search == null ? "" : String(input.search);
  if (rawSearch.length > MAX_WORKSPACE_SEARCH_LENGTH) {
    return { ok: false, detail: "SEARCH_TOO_LONG" };
  }
  const search = rawSearch.trim();
  if (search.length > MAX_WORKSPACE_SEARCH_LENGTH) {
    return { ok: false, detail: "SEARCH_TOO_LONG" };
  }

  const pagination = validateWorkspacePaginationBounds({
    page: input.page,
    size: input.size,
  });
  if (!pagination.ok) {
    return pagination;
  }

  return {
    ok: true,
    query: {
      search,
      page: pagination.query.page,
      size: pagination.query.size,
    },
  };
}

export function buildWorkspaceQueryParams(
  query: NormalizedWorkspaceListQuery,
): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search.length > 0) {
    params.set("search", query.search);
  }
  params.set("page", String(query.page));
  params.set("size", String(query.size));
  return params;
}

export function buildWorkspaceHistoryQueryParams(
  query: NormalizedWorkspaceHistoryQuery,
): URLSearchParams {
  const params = new URLSearchParams();
  params.set("page", String(query.page));
  params.set("size", String(query.size));
  return params;
}

export function buildWorkspaceUpstreamPath(
  query: NormalizedWorkspaceListQuery,
): string {
  const qs = buildWorkspaceQueryParams(query).toString();
  return `${WORKSPACES_UPSTREAM_PATH}?${qs}`;
}

export function buildWorkspaceDetailUpstreamPath(workspaceId: string): string {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  return `${WORKSPACES_UPSTREAM_PATH}/${encodeURIComponent(validId)}`;
}

export function buildWorkspaceHistoryUpstreamPath(
  workspaceId: string,
  query: NormalizedWorkspaceHistoryQuery,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  const qs = buildWorkspaceHistoryQueryParams(query).toString();
  return `${basePath}/history?${qs}`;
}

export function buildWorkspaceStaffAssignmentsUpstreamPath(
  workspaceId: string,
  query: NormalizedWorkspaceStaffAssignmentsQuery,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  const qs = buildWorkspaceHistoryQueryParams(query).toString();
  return `${basePath}/staff-assignments?${qs}`;
}

export function buildWorkspaceStaffAssignmentsMutationUpstreamPath(
  workspaceId: string,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  return `${basePath}/staff-assignments`;
}

export function validateWorkspaceVersionParam(
  rawVersion: unknown,
): { readonly ok: true; readonly version: number } | { readonly ok: false } {
  if (typeof rawVersion === "number") {
    if (Number.isSafeInteger(rawVersion) && rawVersion >= 0) {
      return { ok: true, version: rawVersion };
    }
    return { ok: false };
  }
  if (typeof rawVersion === "string" && /^\d+$/.test(rawVersion)) {
    const parsed = Number(rawVersion);
    if (Number.isSafeInteger(parsed) && parsed >= 0) {
      return { ok: true, version: parsed };
    }
  }
  return { ok: false };
}

export function buildWorkspaceStaffRemoveUpstreamPath(
  workspaceId: string,
  staffId: string,
  version: number,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  const validStaffId = validateWorkspaceId(staffId);
  if (!validStaffId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_STAFF_ID",
    );
  }
  const validVersion = validateWorkspaceVersionParam(version);
  if (!validVersion.ok) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_VERSION",
    );
  }
  const params = new URLSearchParams();
  params.set("version", String(validVersion.version));
  return `${basePath}/staff-assignments/${encodeURIComponent(validStaffId)}?${params.toString()}`;
}

export function buildWorkspaceEligibleStaffUpstreamPath(
  workspaceId: string,
  query: NormalizedWorkspaceEligibleStaffQuery,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  const qs = buildWorkspaceQueryParams(query).toString();
  return `${basePath}/eligible-staff?${qs}`;
}

export function buildWorkspaceSpecificationUpstreamPath(
  workspaceId: string,
): string {
  const basePath = buildWorkspaceDetailUpstreamPath(workspaceId);
  return `${basePath}/specification`;
}

export function buildWorkspaceSpecificationHistoryUpstreamPath(
  workspaceId: string,
  query: NormalizedWorkspaceHistoryQuery,
): string {
  const specPath = buildWorkspaceSpecificationUpstreamPath(workspaceId);
  const qs = buildWorkspaceHistoryQueryParams(query).toString();
  return `${specPath}/history?${qs}`;
}

export function parseWorkspaceDirectoryItem(
  value: unknown,
): WorkspaceDirectoryItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const workspaceKey =
    typeof record.workspaceKey === "string" ? record.workspaceKey.trim() : "";
  const enterpriseName =
    typeof record.enterpriseName === "string" ? record.enterpriseName.trim() : "";
  const contactName =
    typeof record.contactName === "string" ? record.contactName.trim() : "";
  const contactEmail =
    typeof record.contactEmail === "string" ? record.contactEmail.trim() : "";
  const rawPhone = record.contactPhone;
  const contactPhone =
    typeof rawPhone === "string" && rawPhone.trim().length > 0
      ? rawPhone.trim()
      : rawPhone === null || rawPhone === undefined || rawPhone === ""
        ? null
        : null;
  const version = record.version;
  const createdAt =
    typeof record.createdAt === "string" ? record.createdAt.trim() : "";
  const updatedAt =
    typeof record.updatedAt === "string" ? record.updatedAt.trim() : "";

  if (
    !UUID_PATTERN.test(id) ||
    !workspaceKey ||
    workspaceKey.length > 64 ||
    !enterpriseName ||
    (rawPhone !== null &&
      rawPhone !== undefined &&
      typeof rawPhone !== "string") ||
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 0 ||
    !createdAt ||
    !Number.isFinite(Date.parse(createdAt)) ||
    !updatedAt ||
    !Number.isFinite(Date.parse(updatedAt))
  ) {
    return null;
  }

  return {
    id,
    workspaceKey,
    enterpriseName,
    contactName,
    contactEmail,
    contactPhone,
    version,
    createdAt,
    updatedAt,
  };
}

export function parseWorkspacePagePayload(
  value: unknown,
): WorkspacePageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.items)) {
    return null;
  }

  const page = record.page;
  const size = record.size;
  const totalElements = record.totalElements;
  const totalPages = record.totalPages;

  if (
    typeof page !== "number" ||
    !Number.isInteger(page) ||
    page < 0 ||
    typeof size !== "number" ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > MAX_WORKSPACE_PAGE_SIZE ||
    typeof totalElements !== "number" ||
    !Number.isInteger(totalElements) ||
    totalElements < 0 ||
    typeof totalPages !== "number" ||
    !Number.isInteger(totalPages) ||
    totalPages < 0
  ) {
    return null;
  }

  const items: WorkspaceDirectoryItem[] = [];
  for (const rawItem of record.items) {
    const parsedItem = parseWorkspaceDirectoryItem(rawItem);
    if (!parsedItem) {
      return null;
    }
    items.push(parsedItem);
  }

  return {
    items,
    page,
    size,
    totalElements,
    totalPages,
  };
}

export function parseWorkspaceHistoryItem(
  value: unknown,
): WorkspaceHistoryItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const actorId =
    typeof record.actorId === "string" ? record.actorId.trim() : "";
  const action = typeof record.action === "string" ? record.action.trim() : "";
  const workspaceVersion = record.workspaceVersion;
  const occurredAt =
    typeof record.occurredAt === "string" ? record.occurredAt.trim() : "";
  const rawDetails = record.details;
  const details =
    rawDetails && typeof rawDetails === "object" && !Array.isArray(rawDetails)
      ? (rawDetails as Record<string, unknown>)
      : null;

  if (
    !UUID_PATTERN.test(id) ||
    !UUID_PATTERN.test(actorId) ||
    !action ||
    typeof workspaceVersion !== "number" ||
    !Number.isInteger(workspaceVersion) ||
    workspaceVersion < 0 ||
    !occurredAt ||
    !Number.isFinite(Date.parse(occurredAt))
  ) {
    return null;
  }

  return {
    id,
    actorId,
    actorName: typeof record.actorName === "string" ? record.actorName.trim() || null : null,
    action,
    workspaceVersion,
    occurredAt,
    details,
  };
}

export function parseWorkspaceHistoryPagePayload(
  value: unknown,
): WorkspaceHistoryPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.items)) {
    return null;
  }

  const page = record.page;
  const size = record.size;
  const totalElements = record.totalElements;
  const totalPages = record.totalPages;

  if (
    typeof page !== "number" ||
    !Number.isInteger(page) ||
    page < 0 ||
    typeof size !== "number" ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > MAX_WORKSPACE_PAGE_SIZE ||
    typeof totalElements !== "number" ||
    !Number.isInteger(totalElements) ||
    totalElements < 0 ||
    typeof totalPages !== "number" ||
    !Number.isInteger(totalPages) ||
    totalPages < 0
  ) {
    return null;
  }

  const items: WorkspaceHistoryItem[] = [];
  for (const rawItem of record.items) {
    const parsedItem = parseWorkspaceHistoryItem(rawItem);
    if (!parsedItem) {
      return null;
    }
    items.push(parsedItem);
  }

  return {
    items,
    page,
    size,
    totalElements,
    totalPages,
  };
}

export function parseWorkspaceStaffAssignmentItem(
  value: unknown,
): WorkspaceStaffAssignmentItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const staffId =
    typeof record.staffId === "string" ? record.staffId.trim() : "";
  const assignedAt =
    typeof record.assignedAt === "string" ? record.assignedAt.trim() : "";

  if (
    !UUID_PATTERN.test(staffId) ||
    !assignedAt ||
    !Number.isFinite(Date.parse(assignedAt))
  ) {
    return null;
  }

  return {
    staffId,
    assignedAt,
  };
}

export function parseWorkspaceStaffAssignmentPagePayload(
  value: unknown,
): WorkspaceStaffAssignmentPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.items)) {
    return null;
  }

  const workspaceVersion = record.workspaceVersion;
  const page = record.page;
  const size = record.size;
  const totalElements = record.totalElements;
  const totalPages = record.totalPages;

  if (
    typeof workspaceVersion !== "number" ||
    !Number.isSafeInteger(workspaceVersion) ||
    workspaceVersion < 0 ||
    typeof page !== "number" ||
    !Number.isInteger(page) ||
    page < 0 ||
    typeof size !== "number" ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > MAX_WORKSPACE_PAGE_SIZE ||
    typeof totalElements !== "number" ||
    !Number.isInteger(totalElements) ||
    totalElements < 0 ||
    typeof totalPages !== "number" ||
    !Number.isInteger(totalPages) ||
    totalPages < 0
  ) {
    return null;
  }

  const items: WorkspaceStaffAssignmentItem[] = [];
  for (const rawItem of record.items) {
    const parsedItem = parseWorkspaceStaffAssignmentItem(rawItem);
    if (!parsedItem) {
      return null;
    }
    items.push(parsedItem);
  }

  return {
    items,
    workspaceVersion,
    page,
    size,
    totalElements,
    totalPages,
  };
}

export function parseWorkspaceEligibleStaffItem(
  value: unknown,
): WorkspaceEligibleStaffItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const loginName =
    typeof record.loginName === "string" ? record.loginName.trim() : "";

  if (!UUID_PATTERN.test(id) || !loginName || loginName.length > 128) {
    return null;
  }

  return {
    id,
    loginName,
  };
}

export function parseWorkspaceEligibleStaffPagePayload(
  value: unknown,
): WorkspaceEligibleStaffPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.items)) {
    return null;
  }

  const page = record.page;
  const size = record.size;
  const totalElements = record.totalElements;
  const totalPages = record.totalPages;

  if (
    typeof page !== "number" ||
    !Number.isInteger(page) ||
    page < 0 ||
    typeof size !== "number" ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > MAX_WORKSPACE_PAGE_SIZE ||
    typeof totalElements !== "number" ||
    !Number.isInteger(totalElements) ||
    totalElements < 0 ||
    typeof totalPages !== "number" ||
    !Number.isInteger(totalPages) ||
    totalPages < 0
  ) {
    return null;
  }

  const items: WorkspaceEligibleStaffItem[] = [];
  for (const rawItem of record.items) {
    const parsedItem = parseWorkspaceEligibleStaffItem(rawItem);
    if (!parsedItem) {
      return null;
    }
    items.push(parsedItem);
  }

  return {
    items,
    page,
    size,
    totalElements,
    totalPages,
  };
}

export function parseWorkspaceStaffAssignmentResult(
  value: unknown,
): WorkspaceStaffAssignmentResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const workspaceId =
    typeof record.workspaceId === "string" ? record.workspaceId.trim() : "";
  const staffId =
    typeof record.staffId === "string" ? record.staffId.trim() : "";
  const assigned = record.assigned;
  const workspaceVersion = record.workspaceVersion;

  if (
    !UUID_PATTERN.test(workspaceId) ||
    !UUID_PATTERN.test(staffId) ||
    typeof assigned !== "boolean" ||
    typeof workspaceVersion !== "number" ||
    !Number.isSafeInteger(workspaceVersion) ||
    workspaceVersion < 0
  ) {
    return null;
  }

  return {
    workspaceId,
    staffId,
    assigned,
    workspaceVersion,
  };
}

export function parseWorkspaceSpecificationPayload(
  value: unknown,
  expectedWorkspaceId?: string,
): WorkspaceSpecificationItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const workspaceId =
    typeof record.workspaceId === "string" ? record.workspaceId.trim() : "";
  const rawBusinessSpec = record.businessSpecification;
  const rawFieldDescriptions = record.fieldDescriptions;
  const rawAnomalyConditions = record.knownAnomalyConditions;
  const version = record.version;
  const updatedAt =
    typeof record.updatedAt === "string" ? record.updatedAt.trim() : "";

  if (
    !UUID_PATTERN.test(workspaceId) ||
    (expectedWorkspaceId !== undefined &&
      workspaceId.toLowerCase() !== expectedWorkspaceId.trim().toLowerCase()) ||
    typeof rawBusinessSpec !== "string" ||
    rawBusinessSpec.trim().length === 0 ||
    (rawFieldDescriptions !== null &&
      rawFieldDescriptions !== undefined &&
      typeof rawFieldDescriptions !== "string") ||
    (rawAnomalyConditions !== null &&
      rawAnomalyConditions !== undefined &&
      typeof rawAnomalyConditions !== "string") ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0 ||
    !updatedAt ||
    !Number.isFinite(Date.parse(updatedAt))
  ) {
    return null;
  }

  return {
    workspaceId,
    businessSpecification: rawBusinessSpec,
    fieldDescriptions:
      typeof rawFieldDescriptions === "string" &&
      rawFieldDescriptions.trim().length > 0
        ? rawFieldDescriptions
        : null,
    knownAnomalyConditions:
      typeof rawAnomalyConditions === "string" &&
      rawAnomalyConditions.trim().length > 0
        ? rawAnomalyConditions
        : null,
    version,
    updatedAt,
  };
}

export function workspaceErrorResult(
  status: number,
  errorCode: WorkspaceErrorCode,
  detail?: string,
  setCookie?: string,
): BridgeResult {
  const body: WorkspaceApiErrorBody = {
    errorCode,
    status,
    ...(detail ? { detail } : {}),
  };
  return {
    status,
    body: body as unknown as Record<string, unknown>,
    ...(setCookie ? { setCookie } : {}),
  };
}

export function mapUpstreamWorkspaceError(
  status: number,
  detail: string | undefined,
  secure: boolean,
): BridgeResult {
  if (status === 401) {
    return workspaceErrorResult(
      401,
      "SESSION_EXPIRED",
      undefined,
      buildClearSessionCookieHeader(secure),
    );
  }
  if (status === 403) {
    return workspaceErrorResult(403, "FORBIDDEN", detail);
  }
  if (status === 404) {
    return workspaceErrorResult(404, "NOT_FOUND", detail);
  }
  if (status === 409) {
    return workspaceErrorResult(409, "CONFLICT", detail);
  }
  if (status === 400) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", detail);
  }
  if (status === 413) {
    return workspaceErrorResult(413, "PAYLOAD_TOO_LARGE", detail);
  }
  if (status === 503) {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE", detail);
  }
  return workspaceErrorResult(
    status >= 500 ? 502 : status,
    status >= 500 ? "BACKEND_UNAVAILABLE" : "UPSTREAM_ERROR",
  );
}

export interface HandleWorkspaceBridgeOptions {
  readonly method: string;
  readonly requestUrl: string;
  readonly headers: Headers;
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
}

export interface HandleWorkspaceCreateBridgeOptions
  extends HandleWorkspaceBridgeOptions {
  readonly readBodyText: () => Promise<string>;
}

export interface HandleWorkspaceSetupDeliveryBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly memberId: string;
  readonly readBodyText: () => Promise<string>;
}

export interface HandleWorkspacePersonnelCreateBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly readBodyText: () => Promise<string>;
}

export interface HandleWorkspaceDetailBridgeOptions
  extends HandleWorkspaceBridgeOptions {
  readonly workspaceId: string;
}

export interface HandleWorkspaceUpdateBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly readBodyText: () => Promise<string>;
}

export interface HandleWorkspaceStaffRemoveBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly staffId: string;
}

export async function executeAuthenticatedWorkspaceUpstreamGet(
  options: HandleWorkspaceBridgeOptions,
  resolveUpstreamPath: (parsedUrl: URL) =>
    | { readonly ok: true; readonly path: string }
    | { readonly ok: false; readonly detail: string },
  parseSuccessBody: (
    json: Record<string, unknown> | null,
  ) => Record<string, unknown> | null,
  invalidFormatMessage: string,
  mutation?: { readonly method: "POST" | "PUT"; readonly readBodyText: () => Promise<string> },
): Promise<BridgeResult> {
  const { method, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== (mutation?.method ?? "GET")) {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected.");
  }

  const { secure, origin } = resolveExpectedOrigin(headers, requestUrl);
  if (mutation) {
    const check = verifySameOriginMutation(headers, origin);
    if (!check.ok) return workspaceErrorResult(403, "CSRF_REJECTED", check.detail);
    if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return workspaceErrorResult(400, "VALIDATION_ERROR");
    }
  }
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL.");
  }

  const target = resolveUpstreamPath(parsedUrl);
  if (!target.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", target.detail);
  }

  let body: string | undefined;
  if (mutation) {
    try {
      body = await mutation.readBodyText();
      const parsed: unknown = JSON.parse(body);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return workspaceErrorResult(400, "VALIDATION_ERROR");
      }
    } catch {
      return workspaceErrorResult(400, "VALIDATION_ERROR");
    }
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
      target.path,
      {
        method,
        headers: {
          Accept: "application/json",
          ...(mutation ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${token}`,
        },
        body,
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedBody = parseSuccessBody(parsedUpstream.json);
  if (!sanitizedBody) {
    return workspaceErrorResult(502, "UPSTREAM_ERROR", invalidFormatMessage);
  }

  return {
    status: upstreamRes.status,
    body: sanitizedBody,
  };
}

export async function handleWorkspaceListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validated = validateWorkspaceListQuery({
        search: parsedUrl.searchParams.get("search"),
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      return {
        ok: true,
        path: buildWorkspaceUpstreamPath(validated.query),
      };
    },
    (json) => {
      const page = parseWorkspacePagePayload(json);
      return page ? (page as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace list response format.",
  );
}

export async function handleWorkspaceDetailBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: buildWorkspaceDetailUpstreamPath(validId),
      };
    },
    (json) => {
      const item = parseWorkspaceDirectoryItem(json);
      return item ? (item as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace detail response format.",
  );
}

export async function handleWorkspaceSpecificationBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  const validId = validateWorkspaceId(options.workspaceId);
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: buildWorkspaceSpecificationUpstreamPath(validId),
      };
    },
    (json) => {
      if (!validId) {
        return null;
      }
      const item = parseWorkspaceSpecificationPayload(json, validId);
      return item ? (item as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace specification response format.",
  );
}

export async function handleWorkspaceSpecificationCreateBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_SPECIFICATION_CREATE_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_SPECIFICATION_PROPERTY",
      );
    }
  }

  const validated = validateWorkspaceSpecificationCreateInput({
    businessSpecification: parsedBody.businessSpecification,
    fieldDescriptions: parsedBody.fieldDescriptions,
    knownAnomalyConditions: parsedBody.knownAnomalyConditions,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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

  const upstreamPath = buildWorkspaceSpecificationUpstreamPath(validId);
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          businessSpecification: validated.payload.businessSpecification,
          fieldDescriptions: validated.payload.fieldDescriptions,
          knownAnomalyConditions: validated.payload.knownAnomalyConditions,
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedItem = parseWorkspaceSpecificationPayload(
    parsedUpstream.json,
    validId,
  );
  if (!sanitizedItem) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace specification create response format.",
    );
  }

  return {
    status: 201,
    body: sanitizedItem as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceSpecificationUpdateBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "PUT") {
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_SPECIFICATION_UPDATE_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_SPECIFICATION_UPDATE_PROPERTY",
      );
    }
  }

  const validated = validateWorkspaceSpecificationUpdateInput({
    version: parsedBody.version,
    specification: parsedBody.specification,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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

  const upstreamPath = buildWorkspaceSpecificationUpstreamPath(validId);
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
      {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          version: validated.payload.version,
          specification: {
            businessSpecification:
              validated.payload.specification.businessSpecification,
            fieldDescriptions:
              validated.payload.specification.fieldDescriptions,
            knownAnomalyConditions:
              validated.payload.specification.knownAnomalyConditions,
          },
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedItem = parseWorkspaceSpecificationPayload(
    parsedUpstream.json,
    validId,
  );
  if (!sanitizedItem) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace specification update response format.",
    );
  }

  return {
    status: 200,
    body: sanitizedItem as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceHistoryBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      return {
        ok: true,
        path: buildWorkspaceHistoryUpstreamPath(validId, validated.query),
      };
    },
    (json) => {
      const page = parseWorkspaceHistoryPagePayload(json);
      return page ? (page as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace history response format.",
  );
}

export async function handleWorkspaceSpecificationHistoryBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      return {
        ok: true,
        path: buildWorkspaceSpecificationHistoryUpstreamPath(
          validId,
          validated.query,
        ),
      };
    },
    (json) => {
      const page = parseWorkspaceHistoryPagePayload(json);
      return page ? (page as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace specification history response format.",
  );
}

export async function handleWorkspaceStaffAssignmentsBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceStaffAssignmentsQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      return {
        ok: true,
        path: buildWorkspaceStaffAssignmentsUpstreamPath(
          validId,
          validated.query,
        ),
      };
    },
    (json) => {
      const page = parseWorkspaceStaffAssignmentPagePayload(json);
      return page ? (page as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace staff assignments response format.",
  );
}

export async function handleWorkspaceEligibleStaffBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceEligibleStaffQuery({
        search: parsedUrl.searchParams.get("search"),
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      return {
        ok: true,
        path: buildWorkspaceEligibleStaffUpstreamPath(validId, validated.query),
      };
    },
    (json) => {
      const page = parseWorkspaceEligibleStaffPagePayload(json);
      return page ? (page as unknown as Record<string, unknown>) : null;
    },
    "Invalid eligible staff response format.",
  );
}

export async function handleWorkspaceStaffAssignBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_STAFF_ASSIGNMENT_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_ASSIGNMENT_PROPERTY",
      );
    }
  }

  const validated = validateWorkspaceAssignStaffInput({
    staffId: parsedBody.staffId,
    version: parsedBody.version,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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

  const upstreamPath =
    buildWorkspaceStaffAssignmentsMutationUpstreamPath(validId);
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          staffId: validated.payload.staffId,
          version: validated.payload.version,
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedResult = parseWorkspaceStaffAssignmentResult(
    parsedUpstream.json,
  );
  if (!sanitizedResult) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace staff assignment response format.",
    );
  }

  return {
    status: 200,
    body: sanitizedResult as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceStaffRemoveBridgeRequest(
  options: HandleWorkspaceStaffRemoveBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, staffId, requestUrl, headers } = options;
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

  const validWorkspaceId = validateWorkspaceId(workspaceId);
  if (!validWorkspaceId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const validStaffId = validateWorkspaceId(staffId);
  if (!validStaffId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_STAFF_ID");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL.");
  }

  const versionCheck = validateWorkspaceVersionParam(
    parsedUrl.searchParams.get("version"),
  );
  if (!versionCheck.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_VERSION");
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

  const upstreamPath = buildWorkspaceStaffRemoveUpstreamPath(
    validWorkspaceId,
    validStaffId,
    versionCheck.version,
  );
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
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

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedResult = parseWorkspaceStaffAssignmentResult(
    parsedUpstream.json,
  );
  if (!sanitizedResult) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace staff removal response format.",
    );
  }

  return {
    status: 200,
    body: sanitizedResult as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceUpdateBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "PUT") {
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_METADATA_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_METADATA_PROPERTY",
      );
    }
  }

  const validated = validateWorkspaceMetadataInput({
    version: parsedBody.version,
    enterpriseName: parsedBody.enterpriseName,
    contactName: parsedBody.contactName,
    contactEmail: parsedBody.contactEmail,
    contactPhone: parsedBody.contactPhone,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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

  const upstreamPath = buildWorkspaceDetailUpstreamPath(validId);
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
      {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          version: validated.payload.version,
          enterpriseName: validated.payload.enterpriseName,
          contactName: validated.payload.contactName,
          contactEmail: validated.payload.contactEmail,
          contactPhone: validated.payload.contactPhone,
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitizedItem = parseWorkspaceDirectoryItem(parsedUpstream.json);
  if (!sanitizedItem) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace update response format.",
    );
  }

  return {
    status: 200,
    body: sanitizedItem as unknown as Record<string, unknown>,
  };
}

function isAbortError(err: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

async function fetchWorkspaceBridgeJsonValue(
  url: string,
  options?: {
    readonly method?: "GET" | "PUT" | "POST" | "PATCH" | "DELETE";
    readonly body?: string | FormData;
    readonly csrf?: boolean;
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<unknown> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const method = options?.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (typeof options?.body === "string") {
    headers["Content-Type"] = "application/json";
  }
  if (options?.csrf) {
    headers[CSRF_HEADER_NAME] = CSRF_HEADER_VALUE;
  }

  let response: Response;
  try {
    response = await fetchFn(url, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers,
      ...(options?.body !== undefined ? { body: options.body } : {}),
      signal: options?.signal,
    });
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }

  let parsedValue: unknown = null;
  try {
    const raw = await response.text();
    if (raw.trim()) {
      parsedValue = JSON.parse(raw);
    }
  } catch {
    parsedValue = null;
  }

  const errorObject =
    parsedValue && typeof parsedValue === "object" && !Array.isArray(parsedValue)
      ? (parsedValue as Record<string, unknown>)
      : null;

  if (!response.ok) {
    const code =
      typeof errorObject?.errorCode === "string"
        ? (errorObject.errorCode as WorkspaceErrorCode)
        : response.status === 401
          ? "UNAUTHENTICATED"
          : response.status === 403
            ? "FORBIDDEN"
            : response.status === 404
              ? "NOT_FOUND"
              : response.status === 409
                ? "CONFLICT"
                : response.status === 400
                  ? "VALIDATION_ERROR"
                  : response.status === 503 || response.status === 502
                    ? "BACKEND_UNAVAILABLE"
                    : "UPSTREAM_ERROR";
    const detail = typeof errorObject?.detail === "string" ? errorObject.detail : undefined;
    throw new WorkspaceServiceError(code, response.status, detail);
  }

  return parsedValue;
}

export async function fetchWorkspaceBridgeJson(
  url: string,
  options?: {
    readonly method?: "GET" | "PUT" | "POST" | "PATCH" | "DELETE";
    readonly body?: string | FormData;
    readonly csrf?: boolean;
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<Record<string, unknown> | null> {
  const parsed = await fetchWorkspaceBridgeJsonValue(url, options);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
}

export async function fetchWorkspacePage(
  query: WorkspaceListQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePageResponse> {
  const validated = validateWorkspaceListQuery({
    search: query.search,
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }

  const qs = buildWorkspaceQueryParams(validated.query).toString();
  const data = await fetchWorkspaceBridgeJson(`/api/workspaces?${qs}`, options);

  const pageResponse = parseWorkspacePagePayload(data);
  if (!pageResponse) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace list payload.",
    );
  }

  return pageResponse;
}

export async function fetchWorkspaceDetail(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDirectoryItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}`,
    options,
  );

  const item = parseWorkspaceDirectoryItem(data);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace detail payload.",
    );
  }

  return item;
}

export async function fetchWorkspaceHistory(
  workspaceId: string,
  query: WorkspaceHistoryQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHistoryPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceHistoryQuery({
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }

  const qs = buildWorkspaceHistoryQueryParams(validated.query).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/history?${qs}`,
    options,
  );

  const pageResponse = parseWorkspaceHistoryPagePayload(data);
  if (!pageResponse) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace history payload.",
    );
  }

  return pageResponse;
}

export async function fetchWorkspaceSpecificationHistory(
  workspaceId: string,
  query: WorkspaceHistoryQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHistoryPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceHistoryQuery({
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }

  const qs = buildWorkspaceHistoryQueryParams(validated.query).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/specification/history?${qs}`,
    options,
  );

  const pageResponse = parseWorkspaceHistoryPagePayload(data);
  if (!pageResponse) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace specification history payload.",
    );
  }

  return pageResponse;
}

export async function updateWorkspaceMetadata(
  workspaceId: string,
  payload: WorkspaceMetadataUpdatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDirectoryItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceMetadataInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify({
        version: validated.payload.version,
        enterpriseName: validated.payload.enterpriseName,
        contactName: validated.payload.contactName,
        contactEmail: validated.payload.contactEmail,
        contactPhone: validated.payload.contactPhone,
      }),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const item = parseWorkspaceDirectoryItem(data);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace update payload.",
    );
  }

  return item;
}

export async function fetchWorkspaceStaffAssignments(
  workspaceId: string,
  query: WorkspaceStaffAssignmentsQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceStaffAssignmentPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceStaffAssignmentsQuery({
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }

  const qs = buildWorkspaceHistoryQueryParams(validated.query).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/staff-assignments?${qs}`,
    options,
  );

  const pageResponse = parseWorkspaceStaffAssignmentPagePayload(data);
  if (!pageResponse) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace staff assignments payload.",
    );
  }

  return pageResponse;
}

export async function fetchWorkspaceEligibleStaff(
  workspaceId: string,
  query: WorkspaceEligibleStaffQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceEligibleStaffPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceEligibleStaffQuery({
    search: query.search,
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }

  const qs = buildWorkspaceQueryParams(validated.query).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/eligible-staff?${qs}`,
    options,
  );

  const pageResponse = parseWorkspaceEligibleStaffPagePayload(data);
  if (!pageResponse) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid eligible staff payload.",
    );
  }

  return pageResponse;
}

export async function assignWorkspaceStaff(
  workspaceId: string,
  payload: WorkspaceAssignStaffPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceStaffAssignmentResult> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceAssignStaffInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/staff-assignments`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify({
        staffId: validated.payload.staffId,
        version: validated.payload.version,
      }),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const result = parseWorkspaceStaffAssignmentResult(data);
  if (!result) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace staff assignment result payload.",
    );
  }

  return result;
}

export async function removeWorkspaceStaff(
  workspaceId: string,
  payload: WorkspaceRemoveStaffPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceStaffAssignmentResult> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceAssignStaffInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const params = new URLSearchParams();
  params.set("version", String(validated.payload.version));

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/staff-assignments/${encodeURIComponent(validated.payload.staffId)}?${params.toString()}`,
    {
      method: "DELETE",
      csrf: true,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const result = parseWorkspaceStaffAssignmentResult(data);
  if (!result) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace staff removal result payload.",
    );
  }

  return result;
}

export async function fetchWorkspaceSpecification(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceSpecificationItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/specification`,
    options,
  );

  const item = parseWorkspaceSpecificationPayload(data, validId);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace specification payload.",
    );
  }

  return item;
}

export async function createWorkspaceSpecification(
  workspaceId: string,
  payload: WorkspaceSpecificationCreatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceSpecificationItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceSpecificationCreateInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/specification`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify({
        businessSpecification: validated.payload.businessSpecification,
        fieldDescriptions: validated.payload.fieldDescriptions,
        knownAnomalyConditions: validated.payload.knownAnomalyConditions,
      }),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const item = parseWorkspaceSpecificationPayload(data, validId);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace specification create payload.",
    );
  }

  return item;
}

export async function updateWorkspaceSpecification(
  workspaceId: string,
  payload: WorkspaceSpecificationUpdatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceSpecificationItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const validated = validateWorkspaceSpecificationUpdateInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/specification`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify({
        version: validated.payload.version,
        specification: {
          businessSpecification:
            validated.payload.specification.businessSpecification,
          fieldDescriptions: validated.payload.specification.fieldDescriptions,
          knownAnomalyConditions:
            validated.payload.specification.knownAnomalyConditions,
        },
      }),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const item = parseWorkspaceSpecificationPayload(data, validId);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace specification update payload.",
    );
  }

  return item;
}

const ALLOWED_SUBDOMAIN_STATUSES = new Set<WorkspaceSubdomainStatus>([
  "AVAILABLE",
  "TAKEN",
  "RESERVED",
  "INVALID_FORMAT",
]);

export function parseWorkspaceSubdomainResponse(
  value: unknown,
): WorkspaceSubdomainCheckResult | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const workspaceKey = record.workspaceKey;
  const hostname = record.hostname;
  const available = record.available;
  const status = record.status;

  if (
    typeof workspaceKey !== "string" ||
    (hostname !== null && typeof hostname !== "string") ||
    typeof available !== "boolean" ||
    typeof status !== "string" ||
    !ALLOWED_SUBDOMAIN_STATUSES.has(status as WorkspaceSubdomainStatus) ||
    available !== (status === "AVAILABLE")
  ) {
    return null;
  }

  return {
    workspaceKey,
    hostname,
    available,
    status: status as WorkspaceSubdomainStatus,
  };
}

export function handleWorkspaceSubdomainSuggestionBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const enterpriseName = url.searchParams.get("enterpriseName");
      if (
        enterpriseName === null ||
        !enterpriseName.trim() ||
        enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH
      ) {
        return {
          ok: false,
          detail: "Enterprise name must contain 1 to 255 characters.",
        };
      }
      const qs = new URLSearchParams({ enterpriseName }).toString();
      return {
        ok: true,
        path: `${WORKSPACES_UPSTREAM_PATH}/subdomains/suggestion?${qs}`,
      };
    },
    (json) =>
      parseWorkspaceSubdomainResponse(json) as unknown as Record<
        string,
        unknown
      > | null,
    "Invalid workspace subdomain suggestion response format.",
  );
}

export function handleWorkspaceSubdomainAvailabilityBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const workspaceKey = url.searchParams.get("workspaceKey");
      if (
        workspaceKey === null ||
        workspaceKey.length > MAX_ENTERPRISE_NAME_LENGTH
      ) {
        return {
          ok: false,
          detail: "Workspace key input must not exceed 255 characters.",
        };
      }
      const qs = new URLSearchParams({ workspaceKey }).toString();
      return {
        ok: true,
        path: `${WORKSPACES_UPSTREAM_PATH}/subdomains/availability?${qs}`,
      };
    },
    (json) =>
      parseWorkspaceSubdomainResponse(json) as unknown as Record<
        string,
        unknown
      > | null,
    "Invalid workspace subdomain availability response format.",
  );
}

export async function fetchWorkspaceSubdomainSuggestion(
  enterpriseName: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceSubdomainCheckResult> {
  if (
    typeof enterpriseName !== "string" ||
    !enterpriseName.trim() ||
    enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH
  ) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Enterprise name must contain 1 to 255 characters.",
    );
  }
  const qs = new URLSearchParams({ enterpriseName }).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/subdomains/suggestion?${qs}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceSubdomainResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace subdomain suggestion payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceSubdomainAvailability(
  workspaceKey: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceSubdomainCheckResult> {
  if (
    typeof workspaceKey !== "string" ||
    workspaceKey.length > MAX_ENTERPRISE_NAME_LENGTH
  ) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Workspace key input must not exceed 255 characters.",
    );
  }
  const qs = new URLSearchParams({ workspaceKey }).toString();
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/subdomains/availability?${qs}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceSubdomainResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace subdomain availability payload.",
    );
  }
  return parsed;
}

export type WorkspaceCreateField =
  | "enterpriseName"
  | "workspaceKey"
  | "contactName"
  | "contactEmail"
  | "contactPhone"
  | "adminUsername"
  | "adminName"
  | "adminDeliveryEmail";

export type WorkspaceCreateValidationCode =
  | "ENTERPRISE_NAME_REQUIRED"
  | "ENTERPRISE_NAME_TOO_LONG"
  | "WORKSPACE_KEY_REQUIRED"
  | "WORKSPACE_KEY_INVALID"
  | "CONTACT_NAME_REQUIRED"
  | "CONTACT_NAME_TOO_LONG"
  | "CONTACT_EMAIL_REQUIRED"
  | "CONTACT_EMAIL_TOO_LONG"
  | "CONTACT_EMAIL_INVALID"
  | "CONTACT_PHONE_REQUIRED"
  | "CONTACT_PHONE_TOO_LONG"
  | "CONTACT_PHONE_INVALID"
  | "ADMIN_USERNAME_REQUIRED"
  | "ADMIN_USERNAME_INVALID"
  | "ADMIN_NAME_REQUIRED"
  | "ADMIN_NAME_TOO_LONG"
  | "ADMIN_DELIVERY_EMAIL_REQUIRED"
  | "ADMIN_DELIVERY_EMAIL_TOO_LONG"
  | "ADMIN_DELIVERY_EMAIL_INVALID";

export type WorkspaceCreateValidationResult =
  | { readonly ok: true; readonly payload: WorkspaceCreatePayload }
  | {
      readonly ok: false;
      readonly field: WorkspaceCreateField;
      readonly code: WorkspaceCreateValidationCode;
      readonly fieldErrors: Partial<
        Record<WorkspaceCreateField, WorkspaceCreateValidationCode>
      >;
    };

function isValidEmailAddress(value: string): boolean {
  return (
    EMAIL_PATTERN.test(value) && !value.includes("..") && !value.endsWith(".")
  );
}

export function validateWorkspaceCreateInput(input: {
  readonly enterpriseName: unknown;
  readonly workspaceKey: unknown;
  readonly contactName: unknown;
  readonly contactEmail: unknown;
  readonly contactPhone: unknown;
  readonly adminUsername: unknown;
  readonly adminName: unknown;
  readonly adminDeliveryEmail: unknown;
}): WorkspaceCreateValidationResult {
  const fieldErrors: Partial<
    Record<WorkspaceCreateField, WorkspaceCreateValidationCode>
  > = {};

  const enterpriseName =
    typeof input.enterpriseName === "string" ? input.enterpriseName.trim() : "";
  if (!enterpriseName) {
    fieldErrors.enterpriseName = "ENTERPRISE_NAME_REQUIRED";
  } else if (enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH) {
    fieldErrors.enterpriseName = "ENTERPRISE_NAME_TOO_LONG";
  }

  const workspaceKey =
    typeof input.workspaceKey === "string" ? input.workspaceKey.trim() : "";
  if (!workspaceKey) {
    fieldErrors.workspaceKey = "WORKSPACE_KEY_REQUIRED";
  } else if (!WORKSPACE_KEY_PATTERN.test(workspaceKey)) {
    fieldErrors.workspaceKey = "WORKSPACE_KEY_INVALID";
  }

  const contactName =
    typeof input.contactName === "string" ? input.contactName.trim() : "";
  if (!contactName) {
    fieldErrors.contactName = "CONTACT_NAME_REQUIRED";
  } else if (contactName.length > MAX_CONTACT_NAME_LENGTH) {
    fieldErrors.contactName = "CONTACT_NAME_TOO_LONG";
  }

  const contactEmail =
    typeof input.contactEmail === "string" ? input.contactEmail.trim() : "";
  if (!contactEmail) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_REQUIRED";
  } else if (contactEmail.length > MAX_CONTACT_EMAIL_LENGTH) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_TOO_LONG";
  } else if (!isValidEmailAddress(contactEmail)) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_INVALID";
  }

  const contactPhone =
    typeof input.contactPhone === "string" ? input.contactPhone.trim() : "";
  if (!contactPhone) {
    fieldErrors.contactPhone = "CONTACT_PHONE_REQUIRED";
  } else if (contactPhone.length > MAX_CONTACT_PHONE_LENGTH) {
    fieldErrors.contactPhone = "CONTACT_PHONE_TOO_LONG";
  } else if (!CREATE_CONTACT_PHONE_PATTERN.test(contactPhone)) {
    fieldErrors.contactPhone = "CONTACT_PHONE_INVALID";
  }

  const adminUsername =
    typeof input.adminUsername === "string" ? input.adminUsername.trim() : "";
  if (!adminUsername) {
    fieldErrors.adminUsername = "ADMIN_USERNAME_REQUIRED";
  } else if (!ADMIN_USERNAME_PATTERN.test(adminUsername)) {
    fieldErrors.adminUsername = "ADMIN_USERNAME_INVALID";
  }

  const adminName =
    typeof input.adminName === "string" ? input.adminName.trim() : "";
  if (!adminName) {
    fieldErrors.adminName = "ADMIN_NAME_REQUIRED";
  } else if (adminName.length > MAX_ADMIN_NAME_LENGTH) {
    fieldErrors.adminName = "ADMIN_NAME_TOO_LONG";
  }

  const adminDeliveryEmail =
    typeof input.adminDeliveryEmail === "string"
      ? input.adminDeliveryEmail.trim()
      : "";
  if (!adminDeliveryEmail) {
    fieldErrors.adminDeliveryEmail = "ADMIN_DELIVERY_EMAIL_REQUIRED";
  } else if (adminDeliveryEmail.length > MAX_ADMIN_DELIVERY_EMAIL_LENGTH) {
    fieldErrors.adminDeliveryEmail = "ADMIN_DELIVERY_EMAIL_TOO_LONG";
  } else if (!isValidEmailAddress(adminDeliveryEmail)) {
    fieldErrors.adminDeliveryEmail = "ADMIN_DELIVERY_EMAIL_INVALID";
  }

  const orderedFields: readonly WorkspaceCreateField[] = [
    "enterpriseName",
    "workspaceKey",
    "contactName",
    "contactEmail",
    "contactPhone",
    "adminUsername",
    "adminName",
    "adminDeliveryEmail",
  ];
  const firstFailedField = orderedFields.find(
    (key) => fieldErrors[key] !== undefined,
  );
  if (firstFailedField) {
    return {
      ok: false,
      field: firstFailedField,
      code: fieldErrors[firstFailedField]!,
      fieldErrors,
    };
  }

  return {
    ok: true,
    payload: {
      enterpriseName,
      workspaceKey,
      contactName,
      contactEmail,
      contactPhone,
      adminUsername,
      adminName,
      adminDeliveryEmail,
    },
  };
}

export function classifyWorkspaceCreateConflict(
  detail?: string,
): WorkspaceCreateConflictReason {
  if (!detail) {
    return "GENERIC_CONFLICT";
  }
  const normalized = detail.trim().toLowerCase();
  if (normalized.includes("workspace key is unavailable")) {
    return "WORKSPACE_KEY_UNAVAILABLE";
  }
  if (normalized.includes("login identifier already exists")) {
    return "ADMIN_LOGIN_CONFLICT";
  }
  if (normalized.includes("enterprise name already exists")) {
    return "ENTERPRISE_NAME_CONFLICT";
  }
  return "GENERIC_CONFLICT";
}

export function parseProvisionedAdministratorItem(
  value: unknown,
): ProvisionedAdministratorItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const workspaceId =
    typeof record.workspaceId === "string" ? record.workspaceId.trim() : "";
  const loginName =
    typeof record.loginName === "string" ? record.loginName.trim() : "";
  const displayName =
    typeof record.displayName === "string" ? record.displayName.trim() : "";
  const contactEmail =
    typeof record.contactEmail === "string" ? record.contactEmail.trim() : "";
  const role = record.role;
  const enabled = record.enabled;
  const setupPending = record.setupPending;
  const deliveryStatus =
    typeof record.deliveryStatus === "string"
      ? record.deliveryStatus.trim()
      : "";
  const rawExpires = record.setupExpiresAt;
  let setupExpiresAt: string | null = null;
  if (rawExpires !== null && rawExpires !== undefined && rawExpires !== "") {
    if (
      typeof rawExpires !== "string" ||
      !Number.isFinite(Date.parse(rawExpires.trim()))
    ) {
      return null;
    }
    setupExpiresAt = rawExpires.trim();
  }
  const rawDeletedAt = record.deletedAt;
  let deletedAt: string | null = null;
  if (rawDeletedAt !== null && rawDeletedAt !== undefined && rawDeletedAt !== "") {
    if (
      typeof rawDeletedAt !== "string" ||
      !Number.isFinite(Date.parse(rawDeletedAt.trim()))
    ) {
      return null;
    }
    deletedAt = rawDeletedAt.trim();
  }
  const version = record.version;

  if (
    !UUID_PATTERN.test(id) ||
    !UUID_PATTERN.test(workspaceId) ||
    !loginName ||
    loginName.length > 255 ||
    !displayName ||
    displayName.length > MAX_ADMIN_NAME_LENGTH ||
    !contactEmail ||
    contactEmail.length > MAX_ADMIN_DELIVERY_EMAIL_LENGTH ||
    role !== "SME_ADMIN" ||
    typeof enabled !== "boolean" ||
    typeof setupPending !== "boolean" ||
    !deliveryStatus ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    return null;
  }

  return {
    id,
    workspaceId,
    loginName,
    displayName,
    contactEmail,
    role: "SME_ADMIN",
    enabled,
    setupPending,
    deliveryStatus,
    setupExpiresAt,
    version,
  };
}

export function parseWorkspaceProvisionedPayload(
  value: unknown,
): WorkspaceProvisionedResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const enterprise = parseWorkspaceDirectoryItem(record.enterprise);
  const administrator = parseProvisionedAdministratorItem(record.administrator);
  if (
    !enterprise ||
    !administrator ||
    administrator.workspaceId.toLowerCase() !== enterprise.id.toLowerCase()
  ) {
    return null;
  }
  return {
    enterprise,
    administrator,
  };
}

export async function handleWorkspaceCreateBridgeRequest(
  options: HandleWorkspaceCreateBridgeOptions,
): Promise<BridgeResult> {
  const { method, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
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

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_WORKSPACE_CREATE_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_WORKSPACE_PROPERTY",
      );
    }
  }

  const validated = validateWorkspaceCreateInput({
    enterpriseName: parsedBody.enterpriseName,
    workspaceKey: parsedBody.workspaceKey,
    contactName: parsedBody.contactName,
    contactEmail: parsedBody.contactEmail,
    contactPhone: parsedBody.contactPhone,
    adminUsername: parsedBody.adminUsername,
    adminName: parsedBody.adminName,
    adminDeliveryEmail: parsedBody.adminDeliveryEmail,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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
      WORKSPACES_UPSTREAM_PATH,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          enterpriseName: validated.payload.enterpriseName,
          workspaceKey: validated.payload.workspaceKey,
          contactName: validated.payload.contactName,
          contactEmail: validated.payload.contactEmail,
          contactPhone: validated.payload.contactPhone,
          adminUsername: validated.payload.adminUsername,
          adminName: validated.payload.adminName,
          adminDeliveryEmail: validated.payload.adminDeliveryEmail,
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitized = parseWorkspaceProvisionedPayload(parsedUpstream.json);
  if (!sanitized) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace creation response format.",
    );
  }

  return {
    status: 201,
    body: sanitized as unknown as Record<string, unknown>,
  };
}

export async function createWorkspace(
  payload: WorkspaceCreatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceProvisionedResponse> {
  const validated = validateWorkspaceCreateInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson("/api/workspaces", {
    method: "POST",
    csrf: true,
    body: JSON.stringify({
      enterpriseName: validated.payload.enterpriseName,
      workspaceKey: validated.payload.workspaceKey,
      contactName: validated.payload.contactName,
      contactEmail: validated.payload.contactEmail,
      contactPhone: validated.payload.contactPhone,
      adminUsername: validated.payload.adminUsername,
      adminName: validated.payload.adminName,
      adminDeliveryEmail: validated.payload.adminDeliveryEmail,
    }),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });

  const provisioned = parseWorkspaceProvisionedPayload(data);
  if (!provisioned) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace creation payload.",
    );
  }

  return provisioned;
}

const ALLOWED_PERSONNEL_ROLES = new Set<WorkspacePersonnelRole>([
  "SME_ADMIN",
  "OPERATOR",
  "INVESTIGATOR",
]);

export function parseWorkspacePersonnelItem(
  value: unknown,
): WorkspacePersonnelItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.trim() : "";
  const workspaceId =
    typeof record.workspaceId === "string" ? record.workspaceId.trim() : "";
  const loginName =
    typeof record.loginName === "string" ? record.loginName.trim() : "";
  const displayName =
    typeof record.displayName === "string" ? record.displayName.trim() : "";
  const contactEmail =
    typeof record.contactEmail === "string" ? record.contactEmail.trim() : "";
  const role = record.role;
  const enabled = record.enabled;
  const setupPending = record.setupPending;
  const deliveryStatus =
    typeof record.deliveryStatus === "string"
      ? record.deliveryStatus.trim()
      : "";
  const rawExpires = record.setupExpiresAt;
  let setupExpiresAt: string | null = null;
  if (rawExpires !== null && rawExpires !== undefined && rawExpires !== "") {
    if (
      typeof rawExpires !== "string" ||
      !Number.isFinite(Date.parse(rawExpires.trim()))
    ) {
      return null;
    }
    setupExpiresAt = rawExpires.trim();
  }
  const rawDeletedAt = record.deletedAt;
  let deletedAt: string | null = null;
  if (rawDeletedAt !== null && rawDeletedAt !== undefined && rawDeletedAt !== "") {
    if (
      typeof rawDeletedAt !== "string" ||
      !Number.isFinite(Date.parse(rawDeletedAt.trim()))
    ) {
      return null;
    }
    deletedAt = rawDeletedAt.trim();
  }
  const version = record.version;

  if (
    !UUID_PATTERN.test(id) ||
    !UUID_PATTERN.test(workspaceId) ||
    !loginName ||
    loginName.length > 255 ||
    !displayName ||
    displayName.length > MAX_ADMIN_NAME_LENGTH ||
    !contactEmail ||
    contactEmail.length > MAX_ADMIN_DELIVERY_EMAIL_LENGTH ||
    typeof role !== "string" ||
    !ALLOWED_PERSONNEL_ROLES.has(role as WorkspacePersonnelRole) ||
    typeof enabled !== "boolean" ||
    typeof setupPending !== "boolean" ||
    !deliveryStatus ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 0
  ) {
    return null;
  }

  return {
    id,
    workspaceId,
    loginName,
    displayName,
    contactEmail,
    role: role as WorkspacePersonnelRole,
    enabled,
    setupPending,
    deliveryStatus,
    setupExpiresAt,
    version,
    deletedAt,
  };
}

export function parseWorkspacePersonnelListPayload(
  value: unknown,
): WorkspacePersonnelListResponse | null {
  const rawItems = Array.isArray(value)
    ? value
    : value &&
        typeof value === "object" &&
        Array.isArray((value as { items?: unknown }).items)
      ? (value as { items: unknown[] }).items
      : null;
  if (!rawItems) {
    return null;
  }
  const items: WorkspacePersonnelItem[] = [];
  for (const entry of rawItems) {
    const parsed = parseWorkspacePersonnelItem(entry);
    if (!parsed) {
      return null;
    }
    items.push(parsed);
  }
  return { items };
}

export async function handleWorkspacePersonnelListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/personnel`,
      {
        method: "GET",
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

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel list response format.",
    );
  }

  const parsed = parseWorkspacePersonnelListPayload(rawJson);
  if (!parsed) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel list response format.",
    );
  }

  return {
    status: 200,
    body: parsed as unknown as Record<string, unknown>,
  };
}

async function handleWorkspaceSetupActionBridgeRequest(
  options: HandleWorkspaceSetupDeliveryBridgeOptions,
  actionSegment: "setup-delivery" | "setup-request",
): Promise<BridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers, readBodyText } =
    options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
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

  const validWorkspaceId = validateWorkspaceId(workspaceId);
  if (!validWorkspaceId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const validMemberId = validateWorkspaceId(memberId);
  if (!validMemberId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_MEMBER_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (key !== "version") {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_PERSONNEL_PROPERTY",
      );
    }
  }

  const versionCheck = validateWorkspaceVersionParam(parsedBody.version);
  if (!versionCheck.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_VERSION");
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

  const upstreamPath = `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}/${actionSegment}`;
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      upstreamPath,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ version: versionCheck.version }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    if (upstreamRes.status === 503) {
      return workspaceErrorResult(
        503,
        "BACKEND_UNAVAILABLE",
        parsedUpstream.detail,
      );
    }
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitized = parseWorkspacePersonnelItem(parsedUpstream.json);
  if (!sanitized) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid setup delivery response format.",
    );
  }

  return {
    status: 200,
    body: sanitized as unknown as Record<string, unknown>,
  };
}

export function handleWorkspaceSetupDeliveryBridgeRequest(
  options: HandleWorkspaceSetupDeliveryBridgeOptions,
): Promise<BridgeResult> {
  return handleWorkspaceSetupActionBridgeRequest(options, "setup-delivery");
}

export function handleWorkspaceSetupRequestBridgeRequest(
  options: HandleWorkspaceSetupDeliveryBridgeOptions,
): Promise<BridgeResult> {
  return handleWorkspaceSetupActionBridgeRequest(options, "setup-request");
}

export async function fetchWorkspacePersonnel(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<readonly WorkspacePersonnelItem[]> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/personnel`,
    options,
  );

  const parsed = parseWorkspacePersonnelListPayload(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace personnel payload.",
    );
  }

  return parsed.items;
}

async function executeWorkspaceSetupAction(
  workspaceId: string,
  memberId: string,
  payload: WorkspaceSetupDeliveryPayload,
  actionSegment: "setup-delivery" | "setup-request",
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePersonnelItem> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  if (!validWorkspaceId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validMemberId = validateWorkspaceId(memberId);
  if (!validMemberId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_MEMBER_ID",
    );
  }
  const versionCheck = validateWorkspaceVersionParam(payload.version);
  if (!versionCheck.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_VERSION");
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}/${actionSegment}`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify({ version: versionCheck.version }),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid setup action payload.",
    );
  }

  return parsed;
}

export function deliverWorkspacePersonnelSetup(
  workspaceId: string,
  memberId: string,
  payload: WorkspaceSetupDeliveryPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePersonnelItem> {
  return executeWorkspaceSetupAction(
    workspaceId,
    memberId,
    payload,
    "setup-delivery",
    options,
  );
}

export function requestWorkspacePersonnelSetup(
  workspaceId: string,
  memberId: string,
  payload: WorkspaceSetupDeliveryPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePersonnelItem> {
  return executeWorkspaceSetupAction(
    workspaceId,
    memberId,
    payload,
    "setup-request",
    options,
  );
}

const ALLOWED_PERSONNEL_CREATE_KEYS = new Set([
  "username",
  "displayName",
  "contactEmail",
  "role",
  "confirmationReference",
  "requester",
]);

export type WorkspacePersonnelCreateField =
  | "username"
  | "displayName"
  | "contactEmail"
  | "role"
  | "confirmationReference"
  | "requester";

export type WorkspacePersonnelCreateValidationCode =
  | "USERNAME_REQUIRED"
  | "USERNAME_INVALID"
  | "DISPLAY_NAME_REQUIRED"
  | "DISPLAY_NAME_TOO_LONG"
  | "CONTACT_EMAIL_REQUIRED"
  | "CONTACT_EMAIL_TOO_LONG"
  | "CONTACT_EMAIL_INVALID"
  | "ROLE_INVALID"
  | "CONFIRMATION_REFERENCE_REQUIRED"
  | "CONFIRMATION_REFERENCE_TOO_LONG"
  | "REQUESTER_REQUIRED"
  | "REQUESTER_TOO_LONG";

export type WorkspacePersonnelCreateValidationResult =
  | { readonly ok: true; readonly payload: WorkspacePersonnelCreatePayload }
  | {
      readonly ok: false;
      readonly field: WorkspacePersonnelCreateField;
      readonly code: WorkspacePersonnelCreateValidationCode;
      readonly fieldErrors: Partial<
        Record<
          WorkspacePersonnelCreateField,
          WorkspacePersonnelCreateValidationCode
        >
      >;
    };

export function validateWorkspacePersonnelCreateInput(input: {
  readonly username: unknown;
  readonly displayName: unknown;
  readonly contactEmail: unknown;
  readonly role: unknown;
  readonly confirmationReference: unknown;
  readonly requester: unknown;
}): WorkspacePersonnelCreateValidationResult {
  const fieldErrors: Partial<
    Record<WorkspacePersonnelCreateField, WorkspacePersonnelCreateValidationCode>
  > = {};

  const username =
    typeof input.username === "string" ? input.username.trim() : "";
  if (!username) {
    fieldErrors.username = "USERNAME_REQUIRED";
  } else if (!ADMIN_USERNAME_PATTERN.test(username)) {
    fieldErrors.username = "USERNAME_INVALID";
  }

  const displayName =
    typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (!displayName) {
    fieldErrors.displayName = "DISPLAY_NAME_REQUIRED";
  } else if (displayName.length > MAX_ADMIN_NAME_LENGTH) {
    fieldErrors.displayName = "DISPLAY_NAME_TOO_LONG";
  }

  const contactEmail =
    typeof input.contactEmail === "string" ? input.contactEmail.trim() : "";
  if (!contactEmail) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_REQUIRED";
  } else if (contactEmail.length > MAX_ADMIN_DELIVERY_EMAIL_LENGTH) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_TOO_LONG";
  } else if (!isValidEmailAddress(contactEmail)) {
    fieldErrors.contactEmail = "CONTACT_EMAIL_INVALID";
  }

  const role = input.role;
  if (role !== "OPERATOR" && role !== "INVESTIGATOR") {
    fieldErrors.role = "ROLE_INVALID";
  }

  const confirmationReference =
    typeof input.confirmationReference === "string"
      ? input.confirmationReference.trim()
      : "";
  if (!confirmationReference) {
    fieldErrors.confirmationReference = "CONFIRMATION_REFERENCE_REQUIRED";
  } else if (confirmationReference.length > MAX_CONFIRMATION_REFERENCE_LENGTH) {
    fieldErrors.confirmationReference = "CONFIRMATION_REFERENCE_TOO_LONG";
  }

  const requester =
    typeof input.requester === "string" ? input.requester.trim() : "";
  if (!requester) {
    fieldErrors.requester = "REQUESTER_REQUIRED";
  } else if (requester.length > MAX_REQUESTER_LENGTH) {
    fieldErrors.requester = "REQUESTER_TOO_LONG";
  }

  const ordered: readonly WorkspacePersonnelCreateField[] = [
    "username",
    "displayName",
    "contactEmail",
    "role",
    "requester",
    "confirmationReference",
  ];
  const firstFailed = ordered.find((f) => fieldErrors[f] !== undefined);
  if (firstFailed) {
    return {
      ok: false,
      field: firstFailed,
      code: fieldErrors[firstFailed]!,
      fieldErrors,
    };
  }

  return {
    ok: true,
    payload: {
      username,
      displayName,
      contactEmail,
      role: role as WorkspaceProvisionablePersonnelRole,
      confirmationReference,
      requester,
    },
  };
}

export async function handleWorkspacePersonnelCreateBridgeRequest(
  options: HandleWorkspacePersonnelCreateBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const candidate: unknown = rawText ? JSON.parse(rawText) : null;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Invalid JSON payload.",
      );
    }
    parsedBody = candidate as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Malformed JSON payload.",
    );
  }

  for (const key of Object.keys(parsedBody)) {
    if (!ALLOWED_PERSONNEL_CREATE_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "UNKNOWN_PERSONNEL_PROPERTY",
      );
    }
  }

  const validated = validateWorkspacePersonnelCreateInput({
    username: parsedBody.username,
    displayName: parsedBody.displayName,
    contactEmail: parsedBody.contactEmail,
    role: parsedBody.role,
    confirmationReference: parsedBody.confirmationReference,
    requester: parsedBody.requester,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/personnel`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(validated.payload),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitized = parseWorkspacePersonnelItem(parsedUpstream.json);
  if (!sanitized) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel create response format.",
    );
  }

  return {
    status: 201,
    body: sanitized as unknown as Record<string, unknown>,
  };
}

export async function createWorkspacePersonnel(
  workspaceId: string,
  payload: WorkspacePersonnelCreatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePersonnelItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validated = validateWorkspacePersonnelCreateInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/personnel`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated.payload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace personnel create payload.",
    );
  }

  return parsed;
}

export type WorkspacePersonnelChangeValidationCode =
  | "INVALID_VERSION"
  | "ROLE_OR_LOCK_REQUIRED"
  | "ROLE_INVALID"
  | "CONFIRMATION_REFERENCE_REQUIRED"
  | "CONFIRMATION_REFERENCE_TOO_LONG";

export function validateWorkspacePersonnelChangeInput(input: {
  readonly version: unknown;
  readonly role: unknown;
  readonly lock: unknown;
  readonly confirmationReference: unknown;
}):
  | { readonly ok: true; readonly payload: WorkspacePersonnelChangePayload }
  | { readonly ok: false; readonly code: WorkspacePersonnelChangeValidationCode } {
  if (
    typeof input.version !== "number" ||
    !Number.isSafeInteger(input.version) ||
    input.version < 0
  ) {
    return { ok: false, code: "INVALID_VERSION" };
  }
  if (typeof input.lock !== "boolean") {
    return { ok: false, code: "ROLE_OR_LOCK_REQUIRED" };
  }
  const roleVal = input.role ?? null;
  if (
    roleVal !== null &&
    roleVal !== "OPERATOR" &&
    roleVal !== "INVESTIGATOR"
  ) {
    return { ok: false, code: "ROLE_INVALID" };
  }
  if (roleVal === null && !input.lock) {
    return { ok: false, code: "ROLE_OR_LOCK_REQUIRED" };
  }
  const confirmationReference =
    typeof input.confirmationReference === "string"
      ? input.confirmationReference.trim()
      : "";
  if (!confirmationReference) {
    return { ok: false, code: "CONFIRMATION_REFERENCE_REQUIRED" };
  }
  if (confirmationReference.length > MAX_CONFIRMATION_REFERENCE_LENGTH) {
    return { ok: false, code: "CONFIRMATION_REFERENCE_TOO_LONG" };
  }
  return {
    ok: true,
    payload: {
      version: input.version,
      role: roleVal,
      lock: input.lock,
      confirmationReference,
    },
  };
}

export function parseWorkspacePersonnelHistoryItem(
  value: unknown,
): WorkspacePersonnelHistoryItem | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const item = value as Record<string, unknown>;
  const id = validateWorkspaceId(item.id);
  const isRole =
    item.role === "SME_ADMIN" ||
    item.role === "OPERATOR" ||
    item.role === "INVESTIGATOR";
  if (
    !id ||
    typeof item.action !== "string" ||
    !item.action.trim() ||
    !isRole ||
    typeof item.enabled !== "boolean" ||
    typeof item.accountVersion !== "number" ||
    !Number.isSafeInteger(item.accountVersion) ||
    item.accountVersion < 0
  ) {
    return null;
  }
  const actorId =
    item.actorId === null || item.actorId === undefined
      ? null
      : validateWorkspaceId(item.actorId);
  if (item.actorId !== null && item.actorId !== undefined && !actorId) {
    return null;
  }
  const confirmationReference =
    typeof item.confirmationReference === "string" &&
    item.confirmationReference.trim()
      ? item.confirmationReference.trim()
      : null;
  const requester =
    typeof item.requester === "string" && item.requester.trim()
      ? item.requester.trim()
      : null;
  const occurredAt =
    typeof item.occurredAt === "string" && item.occurredAt.trim()
      ? item.occurredAt.trim()
      : null;
  return {
    id,
    actorId,
    action: item.action.trim(),
    confirmationReference,
    requester,
    role: item.role as WorkspacePersonnelRole,
    enabled: item.enabled,
    accountVersion: item.accountVersion,
    occurredAt,
  };
}

export function parseWorkspacePersonnelHistoryList(
  value: unknown,
): readonly WorkspacePersonnelHistoryItem[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const items: WorkspacePersonnelHistoryItem[] = [];
  for (const entry of value) {
    const parsed = parseWorkspacePersonnelHistoryItem(entry);
    if (!parsed) {
      return null;
    }
    items.push(parsed);
  }
  return items;
}

const PERSONNEL_CHANGE_ALLOWED_KEYS = new Set([
  "version",
  "role",
  "lock",
  "confirmationReference",
]);

export async function handleWorkspacePersonnelChangeBridgeRequest(
  options: HandleWorkspaceSetupDeliveryBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers, readBodyText } =
    options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "PATCH") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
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

  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validWorkspaceId || !validMemberId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_PERSONNEL_ID");
  }

  const contentType = headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "JSON request body is required.",
    );
  }

  let parsedBody: Record<string, unknown>;
  try {
    const rawText = await readBodyText();
    const raw = JSON.parse(rawText) as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "Request body must be a JSON object.",
      );
    }
    parsedBody = raw as Record<string, unknown>;
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid JSON body.");
  }

  for (const key of Object.keys(parsedBody)) {
    if (!PERSONNEL_CHANGE_ALLOWED_KEYS.has(key)) {
      return workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        `Unknown personnel property: ${key}`,
      );
    }
  }

  const validated = validateWorkspacePersonnelChangeInput({
    version: parsedBody.version,
    role: parsedBody.role ?? null,
    lock: parsedBody.lock,
    confirmationReference: parsedBody.confirmationReference,
  });
  if (!validated.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", validated.code);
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
      `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}`,
      {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(validated.payload),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const sanitized = parseWorkspacePersonnelItem(parsedUpstream.json);
  if (!sanitized) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel update response format.",
    );
  }

  return {
    status: 200,
    body: sanitized as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspacePersonnelHistoryBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & { readonly memberId: string },
): Promise<BridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return workspaceErrorResult(
      403,
      "FORBIDDEN",
      "Cross-site request rejected.",
    );
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validWorkspaceId || !validMemberId) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "INVALID_PERSONNEL_ID",
    );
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
      `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}/history`,
      {
        method: "GET",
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

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel history response format.",
    );
  }

  const items = parseWorkspacePersonnelHistoryList(rawJson);
  if (!items) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace personnel history response format.",
    );
  }

  return {
    status: 200,
    body: { items } as unknown as Record<string, unknown>,
  };
}

export async function changeWorkspacePersonnel(
  workspaceId: string,
  memberId: string,
  payload: WorkspacePersonnelChangePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePersonnelItem> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validWorkspaceId || !validMemberId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_PERSONNEL_ID",
    );
  }
  const validated = validateWorkspacePersonnelChangeInput(payload);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.code);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}`,
    {
      method: "PATCH",
      csrf: true,
      body: JSON.stringify(validated.payload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );

  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace personnel update payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspacePersonnelHistory(
  workspaceId: string,
  memberId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<readonly WorkspacePersonnelHistoryItem[]> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validWorkspaceId || !validMemberId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_PERSONNEL_ID",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/personnel/${encodeURIComponent(validMemberId)}/history`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace personnel history payload.",
    );
  }
  const items = parseWorkspacePersonnelHistoryList(
    (data as Record<string, unknown>).items,
  );
  if (!items) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace personnel history payload.",
    );
  }
  return items;
}

export function isWorkspaceServiceError(
  cause: unknown,
): cause is WorkspaceServiceError {
  return (
    cause instanceof WorkspaceServiceError ||
    (Boolean(cause) &&
      typeof cause === "object" &&
      (cause as { name?: unknown }).name === "WorkspaceServiceError" &&
      typeof (cause as { status?: unknown }).status === "number")
  );
}

export const MAX_WORKSPACE_DOCUMENT_BYTES = 2_097_152;
export const MAX_WORKSPACE_DOCUMENT_NAME_LENGTH = 200;
export const DEFAULT_WORKSPACE_DOCUMENTS_PAGE_SIZE = 20;

export type WorkspaceDocumentValidationCode =
  | "INVALID_NAME"
  | "UNSUPPORTED_TYPE"
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE";

export function validateWorkspaceDocumentFile(file: {
  readonly name: string;
  readonly size: number;
}): WorkspaceDocumentValidationCode | null {
  const name = file.name;
  if (
    !name ||
    name.length > MAX_WORKSPACE_DOCUMENT_NAME_LENGTH ||
    name.includes("/") ||
    name.includes("\\") ||
    [...name].some((ch) => ch.charCodeAt(0) < 32)
  ) {
    return "INVALID_NAME";
  }
  if (!/^.+\.(pdf|docx|txt|png|jpe?g)$/i.test(name)) {
    return "UNSUPPORTED_TYPE";
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return "EMPTY_FILE";
  }
  if (file.size > MAX_WORKSPACE_DOCUMENT_BYTES) {
    return "FILE_TOO_LARGE";
  }
  return null;
}

function parseWorkspaceDocumentItem(raw: unknown): WorkspaceDocumentItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== "string" ||
    !obj.id.trim() ||
    typeof obj.fileName !== "string" ||
    !obj.fileName.trim() ||
    typeof obj.byteSize !== "number" ||
    !Number.isFinite(obj.byteSize) ||
    obj.byteSize < 0 ||
    typeof obj.uploadedBy !== "string" ||
    !obj.uploadedBy.trim() ||
    typeof obj.uploadedAt !== "string" ||
    !obj.uploadedAt.trim()
  ) {
    return null;
  }
  return {
    id: obj.id,
    fileName: obj.fileName,
    byteSize: obj.byteSize,
    uploadedBy: obj.uploadedBy,
    uploadedAt: obj.uploadedAt,
  };
}

function parseWorkspaceDocumentList(
  raw: unknown,
): readonly WorkspaceDocumentItem[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const items: WorkspaceDocumentItem[] = [];
  for (const entry of raw) {
    const parsed = parseWorkspaceDocumentItem(entry);
    if (!parsed) {
      return null;
    }
    items.push(parsed);
  }
  return items;
}

export type WorkspaceDocumentsListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly items: readonly WorkspaceDocumentItem[];
      readonly setCookie?: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export type WorkspaceDocumentDownloadBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly bytes: ArrayBuffer;
      readonly contentType: string;
      readonly contentDisposition: string;
      readonly contentTypeOptions: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export interface HandleWorkspaceDocumentUploadBridgeOptions {
  readonly method: string;
  readonly workspaceId: string;
  readonly requestUrl: string;
  readonly headers: Headers;
  readonly readFormData: () => Promise<FormData>;
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
}

export interface HandleWorkspaceDocumentDownloadBridgeOptions {
  readonly method: string;
  readonly workspaceId: string;
  readonly documentId: string;
  readonly requestUrl: string;
  readonly headers: Headers;
  readonly env?: Record<string, string | undefined>;
  readonly fetchImpl?: typeof fetch;
}

export async function handleWorkspaceDocumentsListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<WorkspaceDocumentsListBridgeResult> {
  const { method, workspaceId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID"),
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL."),
    };
  }

  const validated = validateWorkspaceHistoryQuery({
    page: parsedUrl.searchParams.get("page"),
    size: parsedUrl.searchParams.get("size"),
  });
  if (!validated.ok) {
    return {
      ok: false,
      ...workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        validated.detail,
      ),
    };
  }
  const normalized = validated.query;

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return {
      ok: false,
      ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE"),
    };
  }

  const upstreamParams = new URLSearchParams({
    page: String(normalized.page),
    size: String(normalized.size),
  });
  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/documents?${upstreamParams.toString()}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid workspace documents response format.",
      ),
    };
  }

  const items = parseWorkspaceDocumentList(rawJson);
  if (!items) {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid workspace documents response format.",
      ),
    };
  }

  return {
    ok: true,
    status: 200,
    items,
  };
}

export async function handleWorkspaceDocumentUploadBridgeRequest(
  options: HandleWorkspaceDocumentUploadBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readFormData } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const { origin, secure } = resolveExpectedOrigin(headers, requestUrl);
  const csrfCheck = verifySameOriginMutation(headers, origin);
  if (!csrfCheck.ok) {
    return workspaceErrorResult(403, "CSRF_REJECTED", csrfCheck.detail);
  }
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  let incomingForm: FormData;
  try {
    incomingForm = await readFormData();
  } catch {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Multipart form data with a file is required.",
    );
  }

  const fileEntry = incomingForm.get("file");
  if (!fileEntry || typeof fileEntry === "string") {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "Provide a file in the 'file' multipart field.",
    );
  }

  const fileName =
    typeof (fileEntry as File).name === "string" ? (fileEntry as File).name : "";
  if (fileEntry.size > MAX_WORKSPACE_DOCUMENT_BYTES) {
    return workspaceErrorResult(
      413,
      "PAYLOAD_TOO_LARGE",
      "Document exceeds 2 MiB",
    );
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

  const upstreamForm = new FormData();
  upstreamForm.append("file", fileEntry, fileName);

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/documents`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: upstreamForm,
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

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace document response format.",
    );
  }

  const parsed = parseWorkspaceDocumentItem(rawJson);
  if (!parsed) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace document response format.",
    );
  }

  return {
    status: upstreamRes.status === 201 ? 201 : 200,
    body: parsed as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceDocumentDownloadBridgeRequest(
  options: HandleWorkspaceDocumentDownloadBridgeOptions,
): Promise<WorkspaceDocumentDownloadBridgeResult> {
  const { method, workspaceId, documentId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validDocumentId = validateWorkspaceId(documentId);
  if (!validWorkspaceId || !validDocumentId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_DOCUMENT_ID"),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/documents/${encodeURIComponent(validDocumentId)}/content`,
      {
        method: "GET",
        headers: {
          Accept: "application/octet-stream, application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await upstreamRes.arrayBuffer();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Could not read document binary content.",
      ),
    };
  }

  const contentType =
    upstreamRes.headers.get("content-type")?.trim() ||
    "application/octet-stream";
  const contentDisposition =
    upstreamRes.headers.get("content-disposition")?.trim() ||
    `attachment; filename=document-${validDocumentId}`;
  const contentTypeOptions =
    upstreamRes.headers.get("x-content-type-options")?.trim() || "nosniff";

  return {
    ok: true,
    status: 200,
    bytes,
    contentType,
    contentDisposition,
    contentTypeOptions,
  };
}

export async function fetchWorkspaceDocuments(
  workspaceId: string,
  query: WorkspaceDocumentsQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<readonly WorkspaceDocumentItem[]> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validated = validateWorkspaceHistoryQuery({
    page: query.page,
    size: query.size ?? DEFAULT_WORKSPACE_DOCUMENTS_PAGE_SIZE,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      validated.detail,
    );
  }
  const normalized = validated.query;
  const params = new URLSearchParams({
    page: String(normalized.page),
    size: String(normalized.size),
  });
  const fetchImpl = options?.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(
      `/api/workspaces/${encodeURIComponent(validId)}/documents?${params.toString()}`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (isAbortError(err)) {
      throw err;
    }
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw toWorkspaceServiceErrorFromJson(res.status, body);
  }

  const parsed = parseWorkspaceDocumentList(body);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace documents payload.",
    );
  }
  return parsed;
}

function toWorkspaceServiceErrorFromJson(
  status: number,
  body: unknown,
): WorkspaceServiceError {
  const data =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  const code =
    typeof data?.errorCode === "string"
      ? (data.errorCode as WorkspaceErrorCode)
      : status === 401
        ? "UNAUTHENTICATED"
        : status === 403
          ? "FORBIDDEN"
          : status === 404
            ? "NOT_FOUND"
            : status === 409
              ? "CONFLICT"
              : status === 413
                ? "PAYLOAD_TOO_LARGE"
                : status === 400
                  ? "VALIDATION_ERROR"
                  : status >= 500
                    ? "BACKEND_UNAVAILABLE"
                    : "UPSTREAM_ERROR";
  const detail = typeof data?.detail === "string" ? data.detail : undefined;
  return new WorkspaceServiceError(code, status, detail);
}

export async function uploadWorkspaceDocument(
  workspaceId: string,
  file: File,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDocumentItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validationCode = validateWorkspaceDocumentFile({
    name: file.name,
    size: file.size,
  });
  if (validationCode === "FILE_TOO_LARGE") {
    throw new WorkspaceServiceError(
      "PAYLOAD_TOO_LARGE",
      413,
      "Document exceeds 2 MiB",
    );
  }
  if (validationCode !== null) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      validationCode,
    );
  }

  const formData = new FormData();
  formData.append("file", file, file.name);
  const fetchImpl = options?.fetchImpl ?? fetch;

  let res: Response;
  try {
    res = await fetchImpl(
      `/api/workspaces/${encodeURIComponent(validId)}/documents`,
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
        },
        body: formData,
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw toWorkspaceServiceErrorFromJson(res.status, body);
  }

  const parsed = parseWorkspaceDocumentItem(body);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace document payload.",
    );
  }
  return parsed;
}

export async function downloadWorkspaceDocumentContent(
  workspaceId: string,
  documentId: string,
  fallbackFileName?: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<{
  readonly blob: Blob;
  readonly fileName: string;
  readonly contentType: string;
}> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validDocumentId = validateWorkspaceId(documentId);
  if (!validWorkspaceId || !validDocumentId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_DOCUMENT_ID",
    );
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(
      `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/documents/${encodeURIComponent(validDocumentId)}/content`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          Accept: "application/octet-stream, application/json",
        },
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }

  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    throw toWorkspaceServiceErrorFromJson(res.status, body);
  }

  const blob = await res.blob();
  const contentType =
    res.headers.get("content-type")?.trim() || "application/octet-stream";
  const disposition = res.headers.get("content-disposition") ?? "";
  const match = /filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i.exec(disposition);
  const headerName = match?.[1]?.trim();
  const fileName =
    (fallbackFileName && fallbackFileName.trim()) ||
    headerName ||
    `document-${validDocumentId}`;

  return { blob, fileName, contentType };
}

export function triggerBrowserFileDownload(blob: Blob, fileName: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

const VALID_CONFIG_FIELD_TYPES = new Set<WorkspaceConfigurationFieldType>([
  "STRING",
  "NUMBER",
  "BOOLEAN",
  "INSTANT",
]);

const VALID_CONFIG_TRANSFORMS = new Set<WorkspaceConfigurationTransform>([
  "IDENTITY",
  "TRIM",
  "UPPERCASE",
  "DECIMAL",
  "BOOLEAN",
  "ISO_INSTANT",
  "DIFFERENT_TEXT",
]);

const VALID_CONFIG_LOGICS = new Set<WorkspaceConfigurationLogic>(["AND", "OR"]);

const VALID_CONFIG_OPERATORS = new Set<WorkspaceConfigurationOperator>([
  "EQ",
  "NE",
  "GT",
  "GTE",
  "LT",
  "LTE",
  "IN",
  "NOT_IN",
  "HAS_VALUE",
  "HAS_NO_VALUE",
]);

function parseWorkspaceConfigurationField(
  raw: unknown,
): WorkspaceConfigurationField | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.name !== "string" ||
    !obj.name.trim() ||
    typeof obj.type !== "string" ||
    !VALID_CONFIG_FIELD_TYPES.has(obj.type as WorkspaceConfigurationFieldType) ||
    typeof obj.required !== "boolean" ||
    typeof obj.sensitive !== "boolean"
  ) {
    return null;
  }
  if (
    obj.description !== undefined &&
    obj.description !== null &&
    typeof obj.description !== "string"
  ) {
    return null;
  }
  return {
    name: obj.name,
    type: obj.type as WorkspaceConfigurationFieldType,
    required: obj.required,
    sensitive: obj.sensitive,
    description: typeof obj.description === "string" ? obj.description : null,
  };
}

function parseWorkspaceConfigurationBinding(
  raw: unknown,
): WorkspaceConfigurationBinding | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.target !== "string" ||
    !obj.target.trim() ||
    typeof obj.source !== "string" ||
    !obj.source.trim()
  ) {
    return null;
  }
  if (
    obj.transform !== undefined &&
    obj.transform !== null &&
    (typeof obj.transform !== "string" ||
      !VALID_CONFIG_TRANSFORMS.has(obj.transform as WorkspaceConfigurationTransform))
  ) {
    return null;
  }
  if (
    obj.otherSource !== undefined &&
    obj.otherSource !== null &&
    typeof obj.otherSource !== "string"
  ) {
    return null;
  }
  return {
    target: obj.target,
    source: obj.source,
    transform:
      typeof obj.transform === "string"
        ? (obj.transform as WorkspaceConfigurationTransform)
        : null,
    otherSource: typeof obj.otherSource === "string" ? obj.otherSource : null,
  };
}

function parseWorkspaceConfigurationCondition(
  raw: unknown,
): WorkspaceConfigurationCondition | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.field !== "string" ||
    !obj.field.trim() ||
    typeof obj.operator !== "string" ||
    !VALID_CONFIG_OPERATORS.has(obj.operator as WorkspaceConfigurationOperator)
  ) {
    return null;
  }
  return {
    field: obj.field,
    operator: obj.operator as WorkspaceConfigurationOperator,
    value: obj.value ?? null,
  };
}

function parseWorkspaceConfigurationRule(
  raw: unknown,
): WorkspaceConfigurationRule | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== "string" ||
    !obj.id.trim() ||
    typeof obj.name !== "string" ||
    !obj.name.trim() ||
    typeof obj.enabled !== "boolean" ||
    typeof obj.logic !== "string" ||
    !VALID_CONFIG_LOGICS.has(obj.logic as WorkspaceConfigurationLogic) ||
    !Array.isArray(obj.conditions)
  ) {
    return null;
  }
  if (
    obj.description !== undefined &&
    obj.description !== null &&
    typeof obj.description !== "string"
  ) {
    return null;
  }
  const conditions: WorkspaceConfigurationCondition[] = [];
  for (const cond of obj.conditions) {
    const parsedCond = parseWorkspaceConfigurationCondition(cond);
    if (!parsedCond) {
      return null;
    }
    conditions.push(parsedCond);
  }
  return {
    id: obj.id,
    name: obj.name,
    description: typeof obj.description === "string" ? obj.description : null,
    enabled: obj.enabled,
    logic: obj.logic as WorkspaceConfigurationLogic,
    conditions,
  };
}

function parseWorkspaceRuleConfiguration(
  raw: unknown,
): WorkspaceRuleConfiguration | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const def = raw as Record<string, unknown>;
  if (
    !Array.isArray(def.fields) ||
    !Array.isArray(def.jsonMapping) ||
    !Array.isArray(def.csvMapping) ||
    !Array.isArray(def.rules)
  ) {
    return null;
  }

  const fields: WorkspaceConfigurationField[] = [];
  for (const entry of def.fields) {
    const parsed = parseWorkspaceConfigurationField(entry);
    if (!parsed) return null;
    fields.push(parsed);
  }

  const jsonMapping: WorkspaceConfigurationBinding[] = [];
  for (const entry of def.jsonMapping) {
    const parsed = parseWorkspaceConfigurationBinding(entry);
    if (!parsed) return null;
    jsonMapping.push(parsed);
  }

  const csvMapping: WorkspaceConfigurationBinding[] = [];
  for (const entry of def.csvMapping) {
    const parsed = parseWorkspaceConfigurationBinding(entry);
    if (!parsed) return null;
    csvMapping.push(parsed);
  }

  const rules: WorkspaceConfigurationRule[] = [];
  for (const entry of def.rules) {
    const parsed = parseWorkspaceConfigurationRule(entry);
    if (!parsed) return null;
    rules.push(parsed);
  }

  return { fields, jsonMapping, csvMapping, rules };
}

function parseWorkspaceConfigurationDraft(
  raw: unknown,
): WorkspaceConfigurationDraft | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.workspaceId !== "string" ||
    !obj.workspaceId.trim() ||
    typeof obj.version !== "number" ||
    !Number.isFinite(obj.version) ||
    typeof obj.specificationVersion !== "number" ||
    !Number.isFinite(obj.specificationVersion) ||
    typeof obj.updatedAt !== "string" ||
    !obj.updatedAt.trim()
  ) {
    return null;
  }
  const definition = parseWorkspaceRuleConfiguration(obj.definition);
  if (!definition) {
    return null;
  }
  return {
    workspaceId: obj.workspaceId,
    version: obj.version,
    specificationVersion: obj.specificationVersion,
    definition,
    updatedAt: obj.updatedAt,
  };
}

export async function handleWorkspaceConfigurationDraftBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/draft`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationDraft(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration draft response format.",
  );
}

export async function fetchWorkspaceConfigurationDraft(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationDraft> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/draft`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationDraft(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration draft payload.",
    );
  }
  return parsed;
}

const FIELD_NAME_REGEX = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const RFC6901_BAD_TILDE_REGEX = /~(?![01])/;
const ISO_OFFSET_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function isCompatibleConfigurationTransform(
  type: WorkspaceConfigurationFieldType,
  transform: WorkspaceConfigurationTransform,
): boolean {
  switch (transform) {
    case "IDENTITY":
      return true;
    case "TRIM":
    case "UPPERCASE":
      return type === "STRING";
    case "DECIMAL":
      return type === "NUMBER";
    case "BOOLEAN":
    case "DIFFERENT_TEXT":
      return type === "BOOLEAN";
    case "ISO_INSTANT":
      return type === "INSTANT";
  }
}

function validateConfigurationSourcePath(
  source: string,
  json: boolean,
): string | null {
  if (!source || !source.trim() || source.length > 200) {
    return json
      ? "JSON_SOURCE_REQUIRED"
      : "CSV_SOURCE_REQUIRED";
  }
  if (json) {
    if (!source.startsWith("/") || RFC6901_BAD_TILDE_REGEX.test(source)) {
      return "INVALID_JSON_POINTER";
    }
    return null;
  }
  if (
    source !== source.trim() ||
    source.includes("\n") ||
    source.includes("\r")
  ) {
    return "INVALID_CSV_SOURCE";
  }
  return null;
}

function validateTypedConfigurationValue(
  value: unknown,
  type: WorkspaceConfigurationFieldType,
): boolean {
  if (value === null || value === undefined) return false;
  switch (type) {
    case "STRING":
      return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        value.length <= 2000
      );
    case "BOOLEAN":
      return typeof value === "boolean";
    case "NUMBER":
      return typeof value === "number" && Number.isFinite(value);
    case "INSTANT":
      return (
        typeof value === "string" &&
        ISO_OFFSET_REGEX.test(value.trim()) &&
        !Number.isNaN(Date.parse(value.trim()))
      );
  }
}

function validateSingleConfigurationRule(
  rule: WorkspaceConfigurationRule,
  fieldMap: ReadonlyMap<string, WorkspaceConfigurationField>,
  ruleIds?: Set<string>,
): string | null {
  if (
    !rule ||
    typeof rule.id !== "string" ||
    !rule.id.trim() ||
    rule.id.length > 64 ||
    (ruleIds && ruleIds.has(rule.id)) ||
    typeof rule.name !== "string" ||
    !rule.name.trim() ||
    rule.name.length > 120 ||
    (rule.description !== null &&
      rule.description !== undefined &&
      rule.description.length > 2000) ||
    typeof rule.enabled !== "boolean" ||
    !VALID_CONFIG_LOGICS.has(rule.logic) ||
    !Array.isArray(rule.conditions) ||
    rule.conditions.length === 0 ||
    rule.conditions.length > 30
  ) {
    return "Invalid rule definition.";
  }
  if (ruleIds) {
    ruleIds.add(rule.id);
  }
  for (const cond of rule.conditions) {
    const targetField = cond ? fieldMap.get(cond.field) : undefined;
    if (
      !cond ||
      !targetField ||
      !VALID_CONFIG_OPERATORS.has(cond.operator)
    ) {
      return "Rule references an undeclared field or invalid operator.";
    }
    if (cond.operator === "HAS_VALUE" || cond.operator === "HAS_NO_VALUE") {
      if (cond.value !== null && cond.value !== undefined) {
        return "Empty-value operators do not take a value.";
      }
    } else if (cond.operator === "IN" || cond.operator === "NOT_IN") {
      if (
        !Array.isArray(cond.value) ||
        cond.value.length === 0 ||
        cond.value.length > 100 ||
        !cond.value.every((entry: unknown) =>
          validateTypedConfigurationValue(entry, targetField.type),
        )
      ) {
        return "List operators require 1-100 typed values.";
      }
    } else {
      if (
        (cond.operator === "GT" ||
          cond.operator === "GTE" ||
          cond.operator === "LT" ||
          cond.operator === "LTE") &&
        targetField.type !== "NUMBER" &&
        targetField.type !== "INSTANT"
      ) {
        return "Ordering requires a NUMBER or INSTANT field.";
      }
      if (!validateTypedConfigurationValue(cond.value, targetField.type)) {
        return "Condition value must be nonempty and match the field type.";
      }
    }
  }
  return null;
}

export function validateWorkspaceRuleLibraryRule(
  rule: WorkspaceConfigurationRule,
  fields: readonly WorkspaceConfigurationField[],
): string | null {
  if (!Array.isArray(fields) || fields.length === 0 || fields.length > 100) {
    return "Provide 1-100 declared fields first.";
  }
  const fieldMap = new Map<string, WorkspaceConfigurationField>();
  for (const field of fields) {
    if (!field || typeof field.name !== "string") {
      return "Invalid field definition.";
    }
    fieldMap.set(field.name, field);
  }
  return validateSingleConfigurationRule(rule, fieldMap);
}

export function validateWorkspaceConfigurationDefinition(
  config: WorkspaceRuleConfiguration,
): string | null {
  if (
    !config ||
    !Array.isArray(config.fields) ||
    config.fields.length === 0 ||
    config.fields.length > 100 ||
    !Array.isArray(config.rules) ||
    config.rules.length === 0 ||
    config.rules.length > 100
  ) {
    return "Provide 1-100 fields and rules.";
  }

  const fieldMap = new Map<string, WorkspaceConfigurationField>();
  for (const field of config.fields) {
    if (
      !field ||
      typeof field.name !== "string" ||
      !FIELD_NAME_REGEX.test(field.name) ||
      !VALID_CONFIG_FIELD_TYPES.has(field.type) ||
      typeof field.required !== "boolean" ||
      typeof field.sensitive !== "boolean" ||
      (field.description !== null &&
        field.description !== undefined &&
        field.description.length > 1000) ||
      fieldMap.has(field.name)
    ) {
      return "Invalid or duplicate field definition.";
    }
    fieldMap.set(field.name, field);
  }

  for (const [isJson, bindings] of [
    [true, config.jsonMapping],
    [false, config.csvMapping],
  ] as const) {
    if (!Array.isArray(bindings) || bindings.length !== fieldMap.size) {
      return "Map every declared field once per channel.";
    }
    const targets = new Set<string>();
    for (const binding of bindings) {
      const targetField = binding ? fieldMap.get(binding.target) : undefined;
      if (
        !binding ||
        !targetField ||
        targets.has(binding.target) ||
        !binding.transform ||
        !VALID_CONFIG_TRANSFORMS.has(binding.transform)
      ) {
        return "Invalid or duplicate mapping target.";
      }
      targets.add(binding.target);
      const sourceErr = validateConfigurationSourcePath(binding.source, isJson);
      if (sourceErr) {
        return isJson
          ? "JSON sources must be RFC 6901 pointers starting with '/'."
          : "CSV source must be an exact nonblank column name without leading/trailing whitespace.";
      }
      if (!isCompatibleConfigurationTransform(targetField.type, binding.transform)) {
        return "Transform does not match target field type.";
      }
      if (binding.transform === "DIFFERENT_TEXT") {
        const otherErr = validateConfigurationSourcePath(
          binding.otherSource ?? "",
          isJson,
        );
        if (otherErr) {
          return "Text comparison requires two valid sources.";
        }
      } else if (binding.otherSource !== null && binding.otherSource !== undefined) {
        return "Unexpected second mapping source.";
      }
    }
  }

  const ruleIds = new Set<string>();
  let anyEnabled = false;
  for (const rule of config.rules) {
    const ruleError = validateSingleConfigurationRule(rule, fieldMap, ruleIds);
    if (ruleError) {
      return ruleError;
    }
    if (rule.enabled) {
      anyEnabled = true;
    }
  }

  if (!anyEnabled) {
    return "At least one rule must be enabled.";
  }

  return null;
}

function parseWorkspaceConfigurationDraftSavePayload(
  raw: unknown,
): WorkspaceConfigurationDraftSavePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "definition") {
      return null;
    }
  }
  const version = obj.version;
  if (
    version !== null &&
    (typeof version !== "number" ||
      !Number.isInteger(version) ||
      version < 0)
  ) {
    return null;
  }
  const defRaw = obj.definition;
  if (!defRaw || typeof defRaw !== "object" || Array.isArray(defRaw)) {
    return null;
  }
  const defObj = defRaw as Record<string, unknown>;
  if (
    !Array.isArray(defObj.fields) ||
    !Array.isArray(defObj.jsonMapping) ||
    !Array.isArray(defObj.csvMapping) ||
    !Array.isArray(defObj.rules)
  ) {
    return null;
  }

  const fields: WorkspaceConfigurationField[] = [];
  for (const entry of defObj.fields) {
    const parsed = parseWorkspaceConfigurationField(entry);
    if (!parsed) return null;
    fields.push(parsed);
  }
  const jsonMapping: WorkspaceConfigurationBinding[] = [];
  for (const entry of defObj.jsonMapping) {
    const parsed = parseWorkspaceConfigurationBinding(entry);
    if (!parsed) return null;
    jsonMapping.push(parsed);
  }
  const csvMapping: WorkspaceConfigurationBinding[] = [];
  for (const entry of defObj.csvMapping) {
    const parsed = parseWorkspaceConfigurationBinding(entry);
    if (!parsed) return null;
    csvMapping.push(parsed);
  }
  const rules: WorkspaceConfigurationRule[] = [];
  for (const entry of defObj.rules) {
    const parsed = parseWorkspaceConfigurationRule(entry);
    if (!parsed) return null;
    rules.push(parsed);
  }

  return {
    version,
    definition: { fields, jsonMapping, csvMapping, rules },
  };
}

export async function handleWorkspaceConfigurationDraftSaveBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/draft`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationDraft(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration draft response format.",
    {
      method: "PUT",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(rawText);
        } catch {
          throw new WorkspaceServiceError(
            "VALIDATION_ERROR",
            400,
            "Invalid JSON payload.",
          );
        }
        const payload = parseWorkspaceConfigurationDraftSavePayload(parsedJson);
        if (!payload) {
          throw new WorkspaceServiceError(
            "VALIDATION_ERROR",
            400,
            "INVALID_CONFIGURATION_DRAFT_PAYLOAD",
          );
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function saveWorkspaceConfigurationDraft(
  workspaceId: string,
  payload: WorkspaceConfigurationDraftSavePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationDraft> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validationError = validateWorkspaceConfigurationDefinition(
    payload.definition,
  );
  if (validationError) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validationError);
  }

  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/draft`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify(payload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationDraft(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration draft payload.",
    );
  }
  return parsed;
}

export const MAX_CONFIGURATION_SAMPLES_TEXT_LENGTH = 262_144;
export const MAX_CONFIGURATION_SAMPLE_ROWS = 200;

const VALID_CHANNELS = new Set<WorkspaceConfigurationChannel>(["JSON", "CSV"]);
const VALID_EXPECTED = new Set<WorkspaceConfigurationExpectedOutcome>([
  "NORMAL",
  "ABNORMAL",
]);
const VALID_ROW_OUTCOMES = new Set<WorkspaceConfigurationRowOutcome>([
  "VALID",
  "INVALID",
  "ABNORMAL",
  "NORMAL",
]);
const SAMPLES_ALLOWED_KEYS = new Set([
  "version",
  "channel",
  "rows",
  "csv",
  "expected",
]);

function parseConfigurationConditionResult(
  raw: unknown,
): WorkspaceConfigurationConditionResult | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.field !== "string" ||
    typeof obj.operator !== "string" ||
    typeof obj.matched !== "boolean"
  ) {
    return null;
  }
  return {
    field: obj.field,
    operator: obj.operator,
    matched: obj.matched,
  };
}

function parseConfigurationRuleResult(
  raw: unknown,
): WorkspaceConfigurationRuleResult | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.ruleId !== "string" ||
    typeof obj.name !== "string" ||
    typeof obj.matched !== "boolean" ||
    !Array.isArray(obj.conditions)
  ) {
    return null;
  }
  const conditions: WorkspaceConfigurationConditionResult[] = [];
  for (const c of obj.conditions) {
    const parsed = parseConfigurationConditionResult(c);
    if (!parsed) return null;
    conditions.push(parsed);
  }
  return {
    ruleId: obj.ruleId,
    name: obj.name,
    matched: obj.matched,
    conditions,
  };
}

function parseConfigurationEvalRow(
  raw: unknown,
): WorkspaceConfigurationEvalRow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.row !== "number" ||
    !Number.isFinite(obj.row) ||
    typeof obj.outcome !== "string" ||
    !VALID_ROW_OUTCOMES.has(obj.outcome as WorkspaceConfigurationRowOutcome) ||
    !obj.normalized ||
    typeof obj.normalized !== "object" ||
    Array.isArray(obj.normalized) ||
    !Array.isArray(obj.rules)
  ) {
    return null;
  }
  if (obj.error !== undefined && obj.error !== null && typeof obj.error !== "string") {
    return null;
  }
  const rules: WorkspaceConfigurationRuleResult[] = [];
  for (const r of obj.rules) {
    const parsed = parseConfigurationRuleResult(r);
    if (!parsed) return null;
    rules.push(parsed);
  }
  return {
    row: obj.row,
    outcome: obj.outcome as WorkspaceConfigurationRowOutcome,
    normalized: obj.normalized as Record<string, unknown>,
    rules,
    error: typeof obj.error === "string" ? obj.error : null,
  };
}

function parseConfigurationPreviewResponse(
  raw: unknown,
): WorkspaceConfigurationPreviewResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.channel !== "string" ||
    !VALID_CHANNELS.has(obj.channel as WorkspaceConfigurationChannel) ||
    !Array.isArray(obj.rows)
  ) {
    return null;
  }
  const rows: WorkspaceConfigurationEvalRow[] = [];
  for (const r of obj.rows) {
    const parsed = parseConfigurationEvalRow(r);
    if (!parsed) return null;
    rows.push(parsed);
  }
  return {
    channel: obj.channel as WorkspaceConfigurationChannel,
    rows,
  };
}

function parseConfigurationTestReceipt(
  raw: unknown,
): WorkspaceConfigurationTestReceipt | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== "string" ||
    !obj.id.trim() ||
    typeof obj.workspaceId !== "string" ||
    !obj.workspaceId.trim() ||
    typeof obj.draftVersion !== "number" ||
    typeof obj.specificationVersion !== "number" ||
    typeof obj.channel !== "string" ||
    !VALID_CHANNELS.has(obj.channel as WorkspaceConfigurationChannel) ||
    typeof obj.evaluatorVersion !== "string" ||
    typeof obj.total !== "number" ||
    typeof obj.errors !== "number" ||
    typeof obj.abnormal !== "number" ||
    typeof obj.labeled !== "number" ||
    typeof obj.mismatches !== "number" ||
    typeof obj.passed !== "boolean" ||
    typeof obj.executedBy !== "string" ||
    typeof obj.createdAt !== "string"
  ) {
    return null;
  }
  return {
    id: obj.id,
    workspaceId: obj.workspaceId,
    draftVersion: obj.draftVersion,
    specificationVersion: obj.specificationVersion,
    channel: obj.channel as WorkspaceConfigurationChannel,
    evaluatorVersion: obj.evaluatorVersion,
    total: obj.total,
    errors: obj.errors,
    abnormal: obj.abnormal,
    labeled: obj.labeled,
    mismatches: obj.mismatches,
    passed: obj.passed,
    executedBy: obj.executedBy,
    createdAt: obj.createdAt,
  };
}

function parseConfigurationTestResponse(
  raw: unknown,
): WorkspaceConfigurationTestResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const receipt = parseConfigurationTestReceipt(obj.receipt);
  if (!receipt || !Array.isArray(obj.rows)) return null;
  const rows: WorkspaceConfigurationEvalRow[] = [];
  for (const r of obj.rows) {
    const parsed = parseConfigurationEvalRow(r);
    if (!parsed) return null;
    rows.push(parsed);
  }
  return { receipt, rows };
}

function parseConfigurationReceiptPageResponse(
  raw: unknown,
): WorkspaceConfigurationReceiptPageResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    !Array.isArray(obj.items) ||
    typeof obj.page !== "number" ||
    typeof obj.size !== "number" ||
    typeof obj.totalElements !== "number" ||
    typeof obj.totalPages !== "number"
  ) {
    return null;
  }
  const items: WorkspaceConfigurationTestReceipt[] = [];
  for (const entry of obj.items) {
    const parsed = parseConfigurationTestReceipt(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: obj.page,
    size: obj.size,
    totalElements: obj.totalElements,
    totalPages: obj.totalPages,
  };
}

/**
 * Serializes sample payloads while preserving raw JSON numeric literals verbatim
 * so large integers or high-precision decimals are never altered by JS Number rounding.
 */
export function buildConfigurationSamplesRequestBody(
  payload: WorkspaceConfigurationSamplesPayload,
): { readonly ok: true; readonly body: string } | { readonly ok: false; readonly detail: string } {
  if (
    typeof payload.version !== "number" ||
    !Number.isInteger(payload.version) ||
    payload.version < 0
  ) {
    return { ok: false, detail: "Saved draft version must be a nonnegative integer." };
  }
  if (!VALID_CHANNELS.has(payload.channel)) {
    return { ok: false, detail: "Select JSON or CSV channel." };
  }

  let expectedPart = "";
  if (payload.expected !== undefined) {
    if (!Array.isArray(payload.expected)) {
      return { ok: false, detail: "Expected outcomes must be an array." };
    }
    for (const item of payload.expected) {
      if (!VALID_EXPECTED.has(item)) {
        return { ok: false, detail: "Expected outcomes may only contain NORMAL or ABNORMAL." };
      }
    }
    expectedPart = `,"expected":${JSON.stringify(payload.expected)}`;
  }

  if (payload.channel === "JSON") {
    const trimmed = (payload.rowsJson ?? "").trim();
    if (!trimmed) {
      return { ok: false, detail: "Provide a JSON array of 1-200 sample objects." };
    }
    if (trimmed.length > MAX_CONFIGURATION_SAMPLES_TEXT_LENGTH) {
      return { ok: false, detail: "JSON sample text exceeds 262,144 characters." };
    }
    let parsedRows: unknown;
    try {
      parsedRows = JSON.parse(trimmed);
    } catch {
      return { ok: false, detail: "Invalid JSON syntax in sample rows." };
    }
    if (
      !Array.isArray(parsedRows) ||
      parsedRows.length === 0 ||
      parsedRows.length > MAX_CONFIGURATION_SAMPLE_ROWS
    ) {
      return { ok: false, detail: "Provide 1-200 JSON sample rows." };
    }
    if (payload.expected !== undefined && payload.expected.length !== parsedRows.length) {
      return { ok: false, detail: "Expected outcomes count must match JSON sample rows." };
    }
    return {
      ok: true,
      body: `{"version":${payload.version},"channel":"JSON","rows":${trimmed}${expectedPart}}`,
    };
  }

  const csvText = payload.csv ?? "";
  if (!csvText.trim()) {
    return { ok: false, detail: "Provide CSV sample text with header and data rows." };
  }
  if (csvText.length > MAX_CONFIGURATION_SAMPLES_TEXT_LENGTH) {
    return { ok: false, detail: "CSV sample text exceeds 262,144 characters." };
  }
  return {
    ok: true,
    body: `{"version":${payload.version},"channel":"CSV","csv":${JSON.stringify(csvText)}${expectedPart}}`,
  };
}

export async function handleWorkspaceConfigurationSamplesBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
  endpoint: "preview" | "tests",
): Promise<BridgeResult> {
  let rawValidatedBody = "";
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/${endpoint}`,
      };
    },
    (json) => {
      const parsed =
        endpoint === "preview"
          ? parseConfigurationPreviewResponse(json)
          : parseConfigurationTestResponse(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    `Invalid workspace configuration ${endpoint} response format.`,
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          throw new Error("INVALID_JSON");
        }
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("INVALID_OBJECT");
        }
        const obj = parsed as Record<string, unknown>;
        for (const key of Object.keys(obj)) {
          if (!SAMPLES_ALLOWED_KEYS.has(key)) {
            throw new Error("UNKNOWN_KEY");
          }
        }
        if (
          typeof obj.version !== "number" ||
          !Number.isInteger(obj.version) ||
          obj.version < 0 ||
          typeof obj.channel !== "string" ||
          !VALID_CHANNELS.has(obj.channel as WorkspaceConfigurationChannel)
        ) {
          throw new Error("INVALID_HEADER");
        }
        if (obj.channel === "JSON") {
          if (obj.csv !== undefined && obj.csv !== null) throw new Error("UNEXPECTED_CSV");
          if (!Array.isArray(obj.rows) || obj.rows.length === 0 || obj.rows.length > MAX_CONFIGURATION_SAMPLE_ROWS) {
            throw new Error("INVALID_ROWS");
          }
        } else {
          if (obj.rows !== undefined && obj.rows !== null) throw new Error("UNEXPECTED_ROWS");
          if (typeof obj.csv !== "string" || !obj.csv.trim() || obj.csv.length > MAX_CONFIGURATION_SAMPLES_TEXT_LENGTH) {
            throw new Error("INVALID_CSV");
          }
        }
        if (obj.expected !== undefined && obj.expected !== null) {
          if (!Array.isArray(obj.expected) || !obj.expected.every((v) => VALID_EXPECTED.has(v as WorkspaceConfigurationExpectedOutcome))) {
            throw new Error("INVALID_EXPECTED");
          }
        }
        // Forward the exact raw JSON string to preserve high-precision decimal literals in JSON rows.
        rawValidatedBody = rawText;
        return rawValidatedBody;
      },
    },
  );
}

export async function handleWorkspaceConfigurationTestsListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      const params = new URLSearchParams({
        page: String(validated.query.page),
        size: String(validated.query.size),
      });
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/tests?${params.toString()}`,
      };
    },
    (json) => {
      const parsed = parseConfigurationReceiptPageResponse(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration test receipts response format.",
  );
}

export async function handleWorkspaceConfigurationReceiptBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & { readonly testId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWorkspaceId = validateWorkspaceId(options.workspaceId);
      const validTestId = validateWorkspaceId(options.testId);
      if (!validWorkspaceId || !validTestId) {
        return { ok: false, detail: "INVALID_TEST_RECEIPT_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/configuration/tests/${encodeURIComponent(validTestId)}`,
      };
    },
    (json) => {
      const parsed = parseConfigurationTestReceipt(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration test receipt response format.",
  );
}

export async function previewWorkspaceConfiguration(
  workspaceId: string,
  payload: WorkspaceConfigurationSamplesPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationPreviewResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const built = buildConfigurationSamplesRequestBody(payload);
  if (!built.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, built.detail);
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/preview`,
    {
      method: "POST",
      csrf: true,
      body: built.body,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationPreviewResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration preview payload.",
    );
  }
  return parsed;
}

export async function testWorkspaceConfiguration(
  workspaceId: string,
  payload: WorkspaceConfigurationSamplesPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationTestResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const built = buildConfigurationSamplesRequestBody(payload);
  if (!built.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, built.detail);
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/tests`,
    {
      method: "POST",
      csrf: true,
      body: built.body,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationTestResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration test payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationTests(
  workspaceId: string,
  query: WorkspaceHistoryQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationReceiptPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = validateWorkspaceHistoryQuery({
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }
  const params = new URLSearchParams({
    page: String(validated.query.page),
    size: String(validated.query.size),
  });
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/tests?${params.toString()}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationReceiptPageResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration test receipts payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationReceipt(
  workspaceId: string,
  testId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationTestReceipt> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validTestId = validateWorkspaceId(testId);
  if (!validWorkspaceId || !validTestId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_TEST_RECEIPT_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/configuration/tests/${encodeURIComponent(validTestId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationTestReceipt(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration test receipt payload.",
    );
  }
  return parsed;
}

export const MAX_CONFIGURATION_REVIEW_NOTE_LENGTH = 2000;

const PUBLISH_ALLOWED_KEYS = new Set([
  "version",
  "jsonTestId",
  "csvTestId",
  "reviewNote",
  "approved",
]);
const READINESS_ALLOWED_KEYS = new Set([
  "confirmationReference",
  "reviewed",
]);

function parseConfigurationRelease(
  raw: unknown,
): WorkspaceConfigurationRelease | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== "string" ||
    !obj.id.trim() ||
    typeof obj.workspaceId !== "string" ||
    !obj.workspaceId.trim() ||
    typeof obj.number !== "number" ||
    !Number.isFinite(obj.number) ||
    typeof obj.draftVersion !== "number" ||
    !Number.isFinite(obj.draftVersion) ||
    typeof obj.specificationVersion !== "number" ||
    !Number.isFinite(obj.specificationVersion) ||
    typeof obj.evaluatorVersion !== "string" ||
    typeof obj.jsonTestId !== "string" ||
    !obj.jsonTestId.trim() ||
    typeof obj.csvTestId !== "string" ||
    !obj.csvTestId.trim() ||
    typeof obj.reviewNote !== "string" ||
    typeof obj.publishedBy !== "string" ||
    !obj.publishedBy.trim() ||
    typeof obj.publishedAt !== "string" ||
    !obj.publishedAt.trim()
  ) {
    return null;
  }
  const definition = parseWorkspaceRuleConfiguration(obj.definition);
  if (!definition) return null;

  if (
    obj.readinessBy !== undefined &&
    obj.readinessBy !== null &&
    typeof obj.readinessBy !== "string"
  ) {
    return null;
  }
  if (
    obj.readinessAt !== undefined &&
    obj.readinessAt !== null &&
    typeof obj.readinessAt !== "string"
  ) {
    return null;
  }
  if (
    obj.confirmationReference !== undefined &&
    obj.confirmationReference !== null &&
    typeof obj.confirmationReference !== "string"
  ) {
    return null;
  }

  return {
    id: obj.id,
    workspaceId: obj.workspaceId,
    number: obj.number,
    draftVersion: obj.draftVersion,
    specificationVersion: obj.specificationVersion,
    evaluatorVersion: obj.evaluatorVersion,
    definition,
    jsonTestId: obj.jsonTestId,
    csvTestId: obj.csvTestId,
    reviewNote: obj.reviewNote,
    publishedBy: obj.publishedBy,
    publishedAt: obj.publishedAt,
    readinessBy: typeof obj.readinessBy === "string" ? obj.readinessBy : null,
    readinessAt: typeof obj.readinessAt === "string" ? obj.readinessAt : null,
    confirmationReference:
      typeof obj.confirmationReference === "string"
        ? obj.confirmationReference
        : null,
  };
}

function parseConfigurationReleasePageResponse(
  raw: unknown,
): WorkspaceConfigurationReleasePageResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    !Array.isArray(obj.items) ||
    typeof obj.page !== "number" ||
    typeof obj.size !== "number" ||
    typeof obj.totalElements !== "number" ||
    typeof obj.totalPages !== "number"
  ) {
    return null;
  }
  const items: WorkspaceConfigurationRelease[] = [];
  for (const entry of obj.items) {
    const parsed = parseConfigurationRelease(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: obj.page,
    size: obj.size,
    totalElements: obj.totalElements,
    totalPages: obj.totalPages,
  };
}

function parseConfigurationPublishPayload(
  raw: unknown,
): WorkspaceConfigurationPublishPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!PUBLISH_ALLOWED_KEYS.has(key)) return null;
  }
  if (
    typeof obj.version !== "number" ||
    !Number.isInteger(obj.version) ||
    obj.version < 0 ||
    typeof obj.jsonTestId !== "string" ||
    !validateWorkspaceId(obj.jsonTestId) ||
    typeof obj.csvTestId !== "string" ||
    !validateWorkspaceId(obj.csvTestId) ||
    typeof obj.reviewNote !== "string" ||
    !obj.reviewNote.trim() ||
    obj.reviewNote.trim().length > MAX_CONFIGURATION_REVIEW_NOTE_LENGTH ||
    obj.approved !== true
  ) {
    return null;
  }
  return {
    version: obj.version,
    jsonTestId: obj.jsonTestId.trim(),
    csvTestId: obj.csvTestId.trim(),
    reviewNote: obj.reviewNote.trim(),
    approved: true,
  };
}

function parseConfigurationReadinessPayload(
  raw: unknown,
): WorkspaceConfigurationReadinessPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!READINESS_ALLOWED_KEYS.has(key)) return null;
  }
  if (
    typeof obj.confirmationReference !== "string" ||
    !obj.confirmationReference.trim() ||
    obj.confirmationReference.trim().length > MAX_CONFIGURATION_REVIEW_NOTE_LENGTH ||
    obj.reviewed !== true
  ) {
    return null;
  }
  return {
    confirmationReference: obj.confirmationReference.trim(),
    reviewed: true,
  };
}

export async function handleWorkspaceConfigurationReleasesListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) {
        return { ok: false, detail: validated.detail };
      }
      const params = new URLSearchParams({
        page: String(validated.query.page),
        size: String(validated.query.size),
      });
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/releases?${params.toString()}`,
      };
    },
    (json) => {
      const parsed = parseConfigurationReleasePageResponse(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration releases response format.",
  );
}

export async function handleWorkspaceConfigurationPublishBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/releases`,
      };
    },
    (json) => {
      const parsed = parseConfigurationRelease(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration release response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseConfigurationPublishPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_PUBLISH_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceConfigurationReleaseDetailBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & { readonly releaseId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWorkspaceId = validateWorkspaceId(options.workspaceId);
      const validReleaseId = validateWorkspaceId(options.releaseId);
      if (!validWorkspaceId || !validReleaseId) {
        return { ok: false, detail: "INVALID_RELEASE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/configuration/releases/${encodeURIComponent(validReleaseId)}`,
      };
    },
    (json) => {
      const parsed = parseConfigurationRelease(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration release response format.",
  );
}

export async function handleWorkspaceConfigurationReleaseReadinessBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions & { readonly releaseId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWorkspaceId = validateWorkspaceId(options.workspaceId);
      const validReleaseId = validateWorkspaceId(options.releaseId);
      if (!validWorkspaceId || !validReleaseId) {
        return { ok: false, detail: "INVALID_RELEASE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/configuration/releases/${encodeURIComponent(validReleaseId)}/readiness`,
      };
    },
    (json) => {
      const parsed = parseConfigurationRelease(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration release readiness response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseConfigurationReadinessPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_READINESS_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function fetchWorkspaceConfigurationReleases(
  workspaceId: string,
  query: WorkspaceHistoryQuery = {},
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationReleasePageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = validateWorkspaceHistoryQuery({
    page: query.page,
    size: query.size,
  });
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }
  const params = new URLSearchParams({
    page: String(validated.query.page),
    size: String(validated.query.size),
  });
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/releases?${params.toString()}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationReleasePageResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration releases payload.",
    );
  }
  return parsed;
}

export async function publishWorkspaceConfigurationRelease(
  workspaceId: string,
  payload: WorkspaceConfigurationPublishPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationRelease> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = parseConfigurationPublishPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Provide valid draft version, passing JSON/CSV test IDs, review note, and explicit approval.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/releases`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationRelease(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration release payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationReleaseDetail(
  workspaceId: string,
  releaseId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationRelease> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validReleaseId = validateWorkspaceId(releaseId);
  if (!validWorkspaceId || !validReleaseId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_RELEASE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/configuration/releases/${encodeURIComponent(validReleaseId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationRelease(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration release payload.",
    );
  }
  return parsed;
}

export async function recordWorkspaceConfigurationReleaseReadiness(
  workspaceId: string,
  releaseId: string,
  payload: WorkspaceConfigurationReadinessPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationRelease> {
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  const validReleaseId = validateWorkspaceId(releaseId);
  if (!validWorkspaceId || !validReleaseId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_RELEASE_ID");
  }
  const validated = parseConfigurationReadinessPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Provide a confirmation reference (1-2000 characters) and explicit readiness review.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWorkspaceId)}/configuration/releases/${encodeURIComponent(validReleaseId)}/readiness`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseConfigurationRelease(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration release readiness payload.",
    );
  }
  return parsed;
}

export const MAX_HANDOVER_COMMENT_LENGTH = 2000;

const VALID_HANDOVER_STAGES = new Set<WorkspaceHandoverStage>([
  "AWAITING_READINESS",
  "READY_FOR_REVIEW",
  "APPROVED",
  "ACTIVE",
  "CHANGES_REQUESTED",
  "STALE_CONFIGURATION",
  "READINESS_REVOKED",
]);

const HANDOVER_REVIEW_ALLOWED_KEYS = new Set([
  "version",
  "releaseId",
  "approved",
  "comment",
]);
const HANDOVER_CHANGE_ALLOWED_KEYS = new Set(["version", "comment"]);

function parseOptionalUuid(val: unknown): string | null | undefined {
  if (val === undefined || val === null) return null;
  if (typeof val !== "string" || !val.trim()) return undefined;
  return val;
}

function parseOptionalIso(val: unknown): string | null | undefined {
  if (val === undefined || val === null) return null;
  if (typeof val !== "string" || !val.trim()) return undefined;
  return val;
}

function parseOptionalInt(val: unknown): number | null | undefined {
  if (val === undefined || val === null) return null;
  if (typeof val !== "number" || !Number.isFinite(val)) return undefined;
  return val;
}

function parseWorkspaceHandoverStatus(
  raw: unknown,
): WorkspaceHandoverStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.workspaceId !== "string" ||
    !obj.workspaceId.trim() ||
    typeof obj.version !== "number" ||
    !Number.isFinite(obj.version) ||
    typeof obj.stage !== "string" ||
    !VALID_HANDOVER_STAGES.has(obj.stage as WorkspaceHandoverStage)
  ) {
    return null;
  }

  const draftVersion = parseOptionalInt(obj.draftVersion);
  const specificationVersion = parseOptionalInt(obj.specificationVersion);
  const releaseId = parseOptionalUuid(obj.releaseId);
  const readyBy = parseOptionalUuid(obj.readyBy);
  const readyAt = parseOptionalIso(obj.readyAt);
  const approvedBy = parseOptionalUuid(obj.approvedBy);
  const approvedAt = parseOptionalIso(obj.approvedAt);
  const activatedBy = parseOptionalUuid(obj.activatedBy);
  const activatedAt = parseOptionalIso(obj.activatedAt);

  if (
    draftVersion === undefined ||
    specificationVersion === undefined ||
    releaseId === undefined ||
    readyBy === undefined ||
    readyAt === undefined ||
    approvedBy === undefined ||
    approvedAt === undefined ||
    activatedBy === undefined ||
    activatedAt === undefined
  ) {
    return null;
  }

  if (
    obj.comment !== undefined &&
    obj.comment !== null &&
    typeof obj.comment !== "string"
  ) {
    return null;
  }

  return {
    workspaceId: obj.workspaceId,
    version: obj.version,
    stage: obj.stage as WorkspaceHandoverStage,
    draftVersion,
    specificationVersion,
    releaseId,
    readyBy,
    readyAt,
    approvedBy,
    approvedAt,
    activatedBy,
    activatedAt,
    comment: typeof obj.comment === "string" ? obj.comment : null,
  };
}

function parseWorkspaceHandoverReviewPayload(
  raw: unknown,
): WorkspaceHandoverReviewPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!HANDOVER_REVIEW_ALLOWED_KEYS.has(key)) return null;
  }
  if (
    typeof obj.version !== "number" ||
    !Number.isInteger(obj.version) ||
    obj.version < 0 ||
    typeof obj.releaseId !== "string" ||
    !validateWorkspaceId(obj.releaseId) ||
    typeof obj.approved !== "boolean"
  ) {
    return null;
  }
  if (
    obj.comment !== undefined &&
    obj.comment !== null &&
    typeof obj.comment !== "string"
  ) {
    return null;
  }
  const trimmedComment =
    typeof obj.comment === "string" && obj.comment.trim()
      ? obj.comment.trim()
      : null;
  if (trimmedComment && trimmedComment.length > MAX_HANDOVER_COMMENT_LENGTH) {
    return null;
  }
  if (!obj.approved && !trimmedComment) {
    return null;
  }
  return {
    version: obj.version,
    releaseId: obj.releaseId.trim(),
    approved: obj.approved,
    comment: trimmedComment,
  };
}

function parseWorkspaceHandoverChangePayload(
  raw: unknown,
): WorkspaceHandoverChangePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!HANDOVER_CHANGE_ALLOWED_KEYS.has(key)) return null;
  }
  if (
    typeof obj.version !== "number" ||
    !Number.isInteger(obj.version) ||
    obj.version < 0 ||
    typeof obj.comment !== "string" ||
    !obj.comment.trim() ||
    obj.comment.trim().length > MAX_HANDOVER_COMMENT_LENGTH
  ) {
    return null;
  }
  return {
    version: obj.version,
    comment: obj.comment.trim(),
  };
}

export async function handleWorkspaceHandoverStatusBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/handover`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceHandoverStatus(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace handover status response format.",
  );
}

export async function handleWorkspaceHandoverReviewBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/handover/review`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceHandoverStatus(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace handover review response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceHandoverReviewPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_HANDOVER_REVIEW_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceHandoverChangesBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/handover/changes`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceHandoverStatus(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace handover change response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceHandoverChangePayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_HANDOVER_CHANGE_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function fetchWorkspaceHandoverStatus(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHandoverStatus> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/handover`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceHandoverStatus(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace handover status payload.",
    );
  }
  return parsed;
}

export async function reviewWorkspaceHandover(
  workspaceId: string,
  payload: WorkspaceHandoverReviewPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHandoverStatus> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = parseWorkspaceHandoverReviewPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      payload.approved
        ? "Provide valid handover version, release ID, and review comment (max 2000 characters)."
        : "Explain the requested changes (1-2000 characters) before returning handover.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/handover/review`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceHandoverStatus(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace handover review payload.",
    );
  }
  return parsed;
}

export async function requestWorkspaceHandoverChanges(
  workspaceId: string,
  payload: WorkspaceHandoverChangePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHandoverStatus> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = parseWorkspaceHandoverChangePayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Provide a comment (1-2000 characters) describing the requested changes.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/handover/changes`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceHandoverStatus(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace handover change payload.",
    );
  }
  return parsed;
}

const uuidRegex = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function isPlanType(value: unknown): value is WorkspacePlanType {
  return value === "FREE" || value === "SUBSCRIPTION";
}

function isBillingPeriod(value: unknown): value is WorkspaceBillingPeriod {
  return value === "MONTH" || value === "YEAR";
}

function isActivationState(value: unknown): value is WorkspaceActivationState {
  return value === "ACTIVE" || value === "AWAITING_ACTIVATION";
}

function parseWorkspaceInitialPlanAllocation(
  value: unknown,
): WorkspaceInitialPlanAllocation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.workspaceId !== "string" ||
    !uuidRegex.test(r.workspaceId) ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.offerId !== "string" ||
    !uuidRegex.test(r.offerId) ||
    typeof r.offerName !== "string" ||
    !r.offerName.trim() ||
    !isPlanType(r.planType) ||
    (r.period !== null && !isBillingPeriod(r.period)) ||
    typeof r.allocatedBy !== "string" ||
    !uuidRegex.test(r.allocatedBy) ||
    typeof r.allocatedAt !== "string"
  ) {
    return null;
  }
  return {
    workspaceId: r.workspaceId,
    version: r.version,
    offerId: r.offerId,
    offerName: r.offerName,
    planType: r.planType,
    period: r.period,
    allocatedBy: r.allocatedBy,
    allocatedAt: r.allocatedAt,
  };
}

function parseWorkspaceInitialPlanAllocatePayload(
  value: unknown,
): WorkspaceInitialPlanAllocatePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.offerId !== "string" ||
    !uuidRegex.test(r.offerId) ||
    typeof r.offerVersion !== "number" ||
    !Number.isSafeInteger(r.offerVersion) ||
    r.offerVersion < 0 ||
    (r.period !== null && !isBillingPeriod(r.period))
  ) {
    return null;
  }
  if (r.version !== undefined) {
    if (
      typeof r.version !== "number" ||
      !Number.isSafeInteger(r.version) ||
      r.version < 0
    ) {
      return null;
    }
    return {
      version: r.version,
      offerId: r.offerId,
      offerVersion: r.offerVersion,
      period: r.period,
    };
  }
  return {
    offerId: r.offerId,
    offerVersion: r.offerVersion,
    period: r.period,
  };
}

function parseWorkspaceActivationPayload(
  value: unknown,
): WorkspaceActivationPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.releaseId !== "string" ||
    !uuidRegex.test(r.releaseId) ||
    r.accepted !== true
  ) {
    return null;
  }
  return {
    version: r.version,
    releaseId: r.releaseId,
    accepted: true,
  };
}

function parseWorkspaceSubscriptionCurrent(
  value: unknown,
): WorkspaceSubscriptionCurrent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.workspaceId !== "string" ||
    !uuidRegex.test(r.workspaceId) ||
    !isActivationState(r.activationState) ||
    !isPlanType(r.planType) ||
    (r.activatedAt !== null && typeof r.activatedAt !== "string") ||
    (r.validFrom !== null && typeof r.validFrom !== "string") ||
    (r.validUntil !== null && typeof r.validUntil !== "string") ||
    typeof r.canUseAi !== "boolean" ||
    typeof r.canCreateCases !== "boolean" ||
    typeof r.canPurchase !== "boolean" ||
    typeof r.gatewayAvailable !== "boolean"
  ) {
    return null;
  }
  let initialAllocation: WorkspaceInitialPlanAllocation | null = null;
  if (r.initialAllocation !== null && r.initialAllocation !== undefined) {
    initialAllocation = parseWorkspaceInitialPlanAllocation(r.initialAllocation);
    if (!initialAllocation) return null;
  }
  return {
    workspaceId: r.workspaceId,
    activationState: r.activationState,
    planType: r.planType,
    activatedAt: r.activatedAt,
    validFrom: r.validFrom,
    validUntil: r.validUntil,
    canUseAi: r.canUseAi,
    canCreateCases: r.canCreateCases,
    canPurchase: r.canPurchase,
    gatewayAvailable: r.gatewayAvailable,
    initialAllocation,
  };
}

export function classifyWorkspaceInitialPlanNotFound(
  cause: unknown,
): "allocation_missing" | "unknown" {
  if (!isWorkspaceServiceError(cause) || cause.status !== 404) {
    return "unknown";
  }
  const normalized = cause.message.toLowerCase();
  if (normalized.includes("initial allocation not found")) {
    return "allocation_missing";
  }
  return "unknown";
}

export async function handleWorkspaceInitialPlanGetBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/initial-plan`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceInitialPlanAllocation(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace initial plan response format.",
  );
}

export async function handleWorkspaceInitialPlanAllocateBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/initial-plan`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceInitialPlanAllocation(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace initial plan allocation response format.",
    {
      method: "PUT",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceInitialPlanAllocatePayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_INITIAL_PLAN_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceActivationBridgeRequest(
  options: HandleWorkspaceUpdateBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/activation`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceHandoverStatus(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace activation response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceActivationPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_ACTIVATION_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleSubscriptionCurrentBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({
      ok: true,
      path: "/api/v1/subscription/current",
    }),
    (json) => {
      const parsed = parseWorkspaceSubscriptionCurrent(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription current response format.",
  );
}

export async function fetchWorkspaceInitialPlan(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceInitialPlanAllocation> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/initial-plan`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceInitialPlanAllocation(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace initial plan payload.",
    );
  }
  return parsed;
}

export async function allocateWorkspaceInitialPlan(
  workspaceId: string,
  payload: WorkspaceInitialPlanAllocatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceInitialPlanAllocation> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = parseWorkspaceInitialPlanAllocatePayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Invalid initial plan allocation payload.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/initial-plan`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceInitialPlanAllocation(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace initial plan allocation payload.",
    );
  }
  return parsed;
}

export async function activateWorkspace(
  workspaceId: string,
  payload: WorkspaceActivationPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceHandoverStatus> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validated = parseWorkspaceActivationPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Invalid workspace activation payload.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/activation`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceHandoverStatus(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace activation response payload.",
    );
  }
  return parsed;
}

export async function fetchSubscriptionCurrent(options?: {
  readonly signal?: AbortSignal;
  readonly fetchImpl?: typeof fetch;
}): Promise<WorkspaceSubscriptionCurrent> {
  const data = await fetchWorkspaceBridgeJson("/api/subscription/current", {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceSubscriptionCurrent(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription current payload.",
    );
  }
  return parsed;
}

function parseSubscriptionOffer(value: unknown): PlanOffer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  if (
    typeof item.id !== "string" ||
    !uuidRegex.test(item.id) ||
    typeof item.name !== "string" ||
    !item.name.trim() ||
    (item.planType !== "FREE" && item.planType !== "SUBSCRIPTION") ||
    typeof item.available !== "boolean" ||
    typeof item.version !== "number" ||
    !Number.isSafeInteger(item.version) ||
    item.version < 0 ||
    typeof item.createdAt !== "string" ||
    typeof item.updatedAt !== "string" ||
    (item.description !== null && typeof item.description !== "string") ||
    (item.monthlyPrice !== null &&
      (typeof item.monthlyPrice !== "number" || !Number.isFinite(item.monthlyPrice))) ||
    (item.annualPrice !== null &&
      (typeof item.annualPrice !== "number" || !Number.isFinite(item.annualPrice))) ||
    (item.currency !== null && typeof item.currency !== "string") ||
    (item.taxTreatment !== null && typeof item.taxTreatment !== "string")
  ) {
    return null;
  }
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    planType: item.planType,
    monthlyPrice: item.monthlyPrice,
    annualPrice: item.annualPrice,
    currency: item.currency,
    taxTreatment: item.taxTreatment,
    available: item.available,
    version: item.version,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function parseSubscriptionOfferPage(value: unknown): PlanOfferPage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    !Array.isArray(r.items) ||
    typeof r.page !== "number" ||
    !Number.isSafeInteger(r.page) ||
    r.page < 0 ||
    typeof r.size !== "number" ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    typeof r.totalElements !== "number" ||
    !Number.isSafeInteger(r.totalElements) ||
    r.totalElements < 0 ||
    typeof r.totalPages !== "number" ||
    !Number.isSafeInteger(r.totalPages) ||
    r.totalPages < 0
  ) {
    return null;
  }
  const items: PlanOffer[] = [];
  for (const entry of r.items) {
    const parsed = parseSubscriptionOffer(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

function parseWorkspacePlanPurchaseCreatePayload(
  value: unknown,
): WorkspacePlanPurchaseCreatePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.requestId !== "string" ||
    !uuidRegex.test(r.requestId) ||
    typeof r.offerId !== "string" ||
    !uuidRegex.test(r.offerId) ||
    typeof r.offerVersion !== "number" ||
    !Number.isSafeInteger(r.offerVersion) ||
    r.offerVersion < 0 ||
    !isBillingPeriod(r.period)
  ) {
    return null;
  }
  return {
    requestId: r.requestId,
    offerId: r.offerId,
    offerVersion: r.offerVersion,
    period: r.period,
  };
}

function parseWorkspacePlanPurchase(value: unknown): WorkspacePlanPurchase | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const amount =
    typeof r.amount === "number" && Number.isFinite(r.amount)
      ? r.amount
      : typeof r.amount === "string" && r.amount.trim() && Number.isFinite(Number(r.amount))
        ? Number(r.amount)
        : null;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.requestId !== "string" ||
    !uuidRegex.test(r.requestId) ||
    typeof r.offerId !== "string" ||
    !uuidRegex.test(r.offerId) ||
    typeof r.offerName !== "string" ||
    !r.offerName.trim() ||
    typeof r.offerVersion !== "number" ||
    !Number.isSafeInteger(r.offerVersion) ||
    r.offerVersion < 0 ||
    !isBillingPeriod(r.period) ||
    amount === null ||
    typeof r.currency !== "string" ||
    typeof r.taxTreatment !== "string" ||
    typeof r.status !== "string" ||
    !r.status.trim() ||
    typeof r.createdAt !== "string" ||
    typeof r.checkoutExpiresAt !== "string" ||
    typeof r.checkoutUrl !== "string" ||
    (r.providerTransactionNo !== null && typeof r.providerTransactionNo !== "string") ||
    (r.paidAt !== null && typeof r.paidAt !== "string") ||
    (r.appliedFrom !== null && typeof r.appliedFrom !== "string") ||
    (r.appliedUntil !== null && typeof r.appliedUntil !== "string")
  ) {
    return null;
  }
  return {
    id: r.id,
    requestId: r.requestId,
    offerId: r.offerId,
    offerName: r.offerName,
    offerVersion: r.offerVersion,
    period: r.period,
    amount,
    currency: r.currency,
    taxTreatment: r.taxTreatment,
    status: r.status,
    createdAt: r.createdAt,
    checkoutExpiresAt: r.checkoutExpiresAt,
    checkoutUrl: r.checkoutUrl,
    providerTransactionNo: r.providerTransactionNo,
    paidAt: r.paidAt,
    appliedFrom: r.appliedFrom,
    appliedUntil: r.appliedUntil,
  };
}

function parseWorkspacePlanPurchasePage(
  value: unknown,
): WorkspacePlanPurchasePageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    !Array.isArray(r.items) ||
    typeof r.page !== "number" ||
    !Number.isSafeInteger(r.page) ||
    r.page < 0 ||
    typeof r.size !== "number" ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    typeof r.totalElements !== "number" ||
    !Number.isSafeInteger(r.totalElements) ||
    r.totalElements < 0 ||
    typeof r.totalPages !== "number" ||
    !Number.isSafeInteger(r.totalPages) ||
    r.totalPages < 0
  ) {
    return null;
  }
  const items: WorkspacePlanPurchase[] = [];
  for (const entry of r.items) {
    const parsed = parseWorkspacePlanPurchase(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

function resolveSubscriptionPageQuery(
  url: URL,
  upstreamBasePath: string,
): { ok: true; path: string } | { ok: false; detail: string } {
  const pageRaw = url.searchParams.get("page") ?? "0";
  const sizeRaw = url.searchParams.get("size") ?? "20";
  if (!/^(0|[1-9]\d*)$/.test(pageRaw) || !/^[1-9]\d*$/.test(sizeRaw)) {
    return { ok: false, detail: "Invalid pagination query." };
  }
  const size = Number(sizeRaw);
  if (size < 1 || size > 100) {
    return { ok: false, detail: "Invalid page size." };
  }
  return { ok: true, path: `${upstreamBasePath}?page=${pageRaw}&size=${size}` };
}

export async function handleSubscriptionOffersBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/subscription/offers"),
    (json) => {
      const parsed = parseSubscriptionOfferPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription offers response format.",
  );
}

export async function handleSubscriptionPurchaseListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/subscription/purchases"),
    (json) => {
      const parsed = parseWorkspacePlanPurchasePage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription purchases response format.",
  );
}

export async function handleSubscriptionPurchaseCreateBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({
      ok: true,
      path: "/api/v1/subscription/purchases",
    }),
    (json) => {
      const parsed = parseWorkspacePlanPurchase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription purchase response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspacePlanPurchaseCreatePayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_SUBSCRIPTION_PURCHASE_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleSubscriptionPurchaseDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly purchaseId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.purchaseId);
      if (!validId) {
        return { ok: false, detail: "INVALID_PURCHASE_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/subscription/purchases/${validId}`,
      };
    },
    (json) => {
      const parsed = parseWorkspacePlanPurchase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription purchase detail response format.",
  );
}

export async function handleSubscriptionPurchaseReconcileBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly purchaseId: string;
    readonly readBodyText?: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.purchaseId);
      if (!validId) {
        return { ok: false, detail: "INVALID_PURCHASE_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/subscription/purchases/${validId}/reconcile`,
      };
    },
    (json) => {
      const parsed = parseWorkspacePlanPurchase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid subscription purchase reconcile response format.",
    {
      method: "POST",
      readBodyText: async () => "{}",
    },
  );
}

export async function fetchSubscriptionOffers(
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<PlanOfferPage> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/subscription/offers?page=${page}&size=${size}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseSubscriptionOfferPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription offers payload.",
    );
  }
  return parsed;
}

export async function createSubscriptionPurchase(
  payload: WorkspacePlanPurchaseCreatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePlanPurchase> {
  const validated = parseWorkspacePlanPurchaseCreatePayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Invalid subscription purchase payload.",
    );
  }
  const data = await fetchWorkspaceBridgeJson("/api/subscription/purchases", {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspacePlanPurchase(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription purchase payload.",
    );
  }
  return parsed;
}

export async function fetchSubscriptionPurchases(
  page = 0,
  size = 10,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePlanPurchasePageResponse> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/subscription/purchases?page=${page}&size=${size}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePlanPurchasePage(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription purchases payload.",
    );
  }
  return parsed;
}

export async function fetchSubscriptionPurchaseDetail(
  purchaseId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePlanPurchase> {
  const validId = validateWorkspaceId(purchaseId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PURCHASE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/subscription/purchases/${encodeURIComponent(validId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePlanPurchase(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription purchase detail payload.",
    );
  }
  return parsed;
}

export async function reconcileSubscriptionPurchase(
  purchaseId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspacePlanPurchase> {
  const validId = validateWorkspaceId(purchaseId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PURCHASE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/subscription/purchases/${encodeURIComponent(validId)}/reconcile`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify({}),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePlanPurchase(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid subscription purchase reconcile payload.",
    );
  }
  return parsed;
}

export const MAX_IMPORT_CSV_CHARS = 262144;
export const MAX_IMPORT_COLUMN_NAME_LENGTH = 100;
export const MAX_IMPORT_EXCEL_BYTES = 1048576;

function parseWorkspaceImportRow(value: unknown): WorkspaceImportRow | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.row !== "number" ||
    !Number.isSafeInteger(r.row) ||
    r.row < 1 ||
    typeof r.status !== "string" ||
    !r.status.trim() ||
    (r.transactionId !== null &&
      (typeof r.transactionId !== "string" || !uuidRegex.test(r.transactionId))) ||
    (r.error !== null && typeof r.error !== "string")
  ) {
    return null;
  }
  return {
    row: r.row,
    status: r.status,
    transactionId: r.transactionId,
    error: r.error,
  };
}

function parseWorkspaceImportResponse(value: unknown): WorkspaceImportResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.releaseId !== "string" ||
    !uuidRegex.test(r.releaseId) ||
    typeof r.status !== "string" ||
    !r.status.trim() ||
    typeof r.total !== "number" ||
    !Number.isSafeInteger(r.total) ||
    r.total < 0 ||
    typeof r.accepted !== "number" ||
    !Number.isSafeInteger(r.accepted) ||
    r.accepted < 0 ||
    typeof r.duplicates !== "number" ||
    !Number.isSafeInteger(r.duplicates) ||
    r.duplicates < 0 ||
    typeof r.errors !== "number" ||
    !Number.isSafeInteger(r.errors) ||
    r.errors < 0 ||
    typeof r.createdAt !== "string" ||
    (r.completedAt !== null && typeof r.completedAt !== "string")
  ) {
    return null;
  }
  const rows: WorkspaceImportRow[] = [];
  if (Array.isArray(r.rows)) {
    for (const entry of r.rows) {
      const parsed = parseWorkspaceImportRow(entry);
      if (!parsed) return null;
      rows.push(parsed);
    }
  } else if (r.rows !== null && r.rows !== undefined) {
    return null;
  }
  return {
    id: r.id,
    releaseId: r.releaseId,
    status: r.status,
    total: r.total,
    accepted: r.accepted,
    duplicates: r.duplicates,
    errors: r.errors,
    rows,
    createdAt: r.createdAt,
    completedAt: r.completedAt,
  };
}

function parseWorkspaceImportList(value: unknown): readonly WorkspaceImportResponse[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceImportResponse[] = [];
  for (const entry of value) {
    const parsed = parseWorkspaceImportResponse(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

function parseWorkspaceCsvImportPayload(
  value: unknown,
): WorkspaceCsvImportPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.csv !== "string" ||
    !r.csv.trim() ||
    r.csv.length > MAX_IMPORT_CSV_CHARS ||
    typeof r.idColumn !== "string" ||
    !r.idColumn.trim() ||
    r.idColumn.length > MAX_IMPORT_COLUMN_NAME_LENGTH ||
    typeof r.timeColumn !== "string" ||
    !r.timeColumn.trim() ||
    r.timeColumn.length > MAX_IMPORT_COLUMN_NAME_LENGTH
  ) {
    return null;
  }
  return {
    csv: r.csv,
    idColumn: r.idColumn.trim(),
    timeColumn: r.timeColumn.trim(),
  };
}

export function validateWorkspaceImportExcelFile(
  file: Pick<File, "name" | "size">,
): { readonly ok: true } | { readonly ok: false; readonly reason: "empty" | "too_large" | "invalid_extension" } {
  const lower = file.name.trim().toLowerCase();
  if (!lower.endsWith(".xls") && !lower.endsWith(".xlsx")) {
    return { ok: false, reason: "invalid_extension" };
  }
  if (file.size <= 0) {
    return { ok: false, reason: "empty" };
  }
  if (file.size > MAX_IMPORT_EXCEL_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  return { ok: true };
}

export async function handleWorkspaceImportCsvBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/imports/csv" }),
    (json) => {
      const parsed = parseWorkspaceImportResponse(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid import CSV response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceCsvImportPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_IMPORT_CSV_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceImportExcelBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly readFormData: () => Promise<FormData>;
  },
): Promise<BridgeResult> {
  const { method, requestUrl, headers, readFormData } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
    return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
  }

  const { origin, secure } = resolveExpectedOrigin(headers, requestUrl);
  const csrfCheck = verifySameOriginMutation(headers, origin);
  if (!csrfCheck.ok) {
    return workspaceErrorResult(403, "CSRF_REJECTED", csrfCheck.detail);
  }
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  let incomingForm: FormData;
  try {
    incomingForm = await readFormData();
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid multipart form data.");
  }

  const fileEntry = incomingForm.get("file");
  const idColumnRaw = incomingForm.get("idColumn");
  const timeColumnRaw = incomingForm.get("timeColumn");
  if (
    !(fileEntry instanceof Blob) ||
    typeof idColumnRaw !== "string" ||
    !idColumnRaw.trim() ||
    idColumnRaw.trim().length > MAX_IMPORT_COLUMN_NAME_LENGTH ||
    typeof timeColumnRaw !== "string" ||
    !timeColumnRaw.trim() ||
    timeColumnRaw.trim().length > MAX_IMPORT_COLUMN_NAME_LENGTH
  ) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Provide Excel file, idColumn, and timeColumn.");
  }

  const fileName =
    "name" in fileEntry && typeof fileEntry.name === "string" && fileEntry.name.trim()
      ? fileEntry.name.trim()
      : "import.xlsx";
  const fileCheck = validateWorkspaceImportExcelFile({ name: fileName, size: fileEntry.size });
  if (!fileCheck.ok) {
    if (fileCheck.reason === "too_large") {
      return workspaceErrorResult(413, "PAYLOAD_TOO_LARGE", "Excel file exceeds 1 MiB.");
    }
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Provide a non-empty .xls or .xlsx file.");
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

  const upstreamForm = new FormData();
  upstreamForm.append("file", fileEntry, fileName);
  const params = new URLSearchParams({
    idColumn: idColumnRaw.trim(),
    timeColumn: timeColumnRaw.trim(),
  });

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `/api/v1/imports/excel?${params.toString()}`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: upstreamForm,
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

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid import Excel response format.");
  }

  const parsed = parseWorkspaceImportResponse(rawJson);
  if (!parsed) {
    return workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid import Excel response format.");
  }

  return {
    status: 200,
    body: parsed as unknown as Record<string, unknown>,
  };
}

export type WorkspaceImportListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly items: readonly WorkspaceImportResponse[];
      readonly setCookie?: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export async function handleWorkspaceImportListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<WorkspaceImportListBridgeResult> {
  const { method, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL."),
    };
  }
  const queryCheck = resolveSubscriptionPageQuery(parsedUrl, "/api/v1/imports");
  if (!queryCheck.ok) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", queryCheck.detail),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      queryCheck.path,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid import history response format."),
    };
  }

  const items = parseWorkspaceImportList(rawJson);
  if (!items) {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid import history response format."),
    };
  }

  return {
    ok: true,
    status: 200,
    items,
  };
}

export async function handleWorkspaceImportDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly importId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.importId);
      if (!validId) {
        return { ok: false, detail: "INVALID_IMPORT_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/imports/${validId}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceImportResponse(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid import detail response format.",
  );
}

export async function importWorkspaceCsv(
  payload: WorkspaceCsvImportPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceImportResponse> {
  const validated = parseWorkspaceCsvImportPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Provide valid CSV content (<= 262144 chars) and column names (<= 100 chars).",
    );
  }
  const data = await fetchWorkspaceBridgeJson("/api/imports/csv", {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceImportResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid import CSV payload.");
  }
  return parsed;
}

export async function importWorkspaceExcel(
  file: File,
  idColumn: string,
  timeColumn: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceImportResponse> {
  const fileCheck = validateWorkspaceImportExcelFile(file);
  if (!fileCheck.ok) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      fileCheck.reason === "too_large" ? 413 : 400,
      fileCheck.reason === "too_large"
        ? "Excel file exceeds 1 MiB."
        : "Provide a non-empty .xls or .xlsx file.",
    );
  }
  const trimmedId = idColumn.trim();
  const trimmedTime = timeColumn.trim();
  if (
    !trimmedId ||
    trimmedId.length > MAX_IMPORT_COLUMN_NAME_LENGTH ||
    !trimmedTime ||
    trimmedTime.length > MAX_IMPORT_COLUMN_NAME_LENGTH
  ) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Provide identifier and timestamp column names (<= 100 chars).",
    );
  }

  const form = new FormData();
  form.append("file", file, file.name);
  form.append("idColumn", trimmedId);
  form.append("timeColumn", trimmedTime);

  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl("/api/imports/excel", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        "X-FraudGuard-Csrf": "1",
      },
      body: form,
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Network request failed.");
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>)
        : {};
    const detail =
      typeof errObj.detail === "string"
        ? errObj.detail
        : typeof errObj.message === "string"
          ? errObj.message
          : `Request failed with status ${response.status}`;
    const code =
      response.status === 401
        ? "UNAUTHENTICATED"
        : response.status === 403
          ? "FORBIDDEN"
          : response.status === 404
            ? "NOT_FOUND"
            : response.status === 409
              ? "CONFLICT"
              : response.status === 413
                ? "PAYLOAD_TOO_LARGE"
                : response.status >= 500
                  ? "BACKEND_UNAVAILABLE"
                  : "VALIDATION_ERROR";
    throw new WorkspaceServiceError(code, response.status, detail);
  }

  const parsed = parseWorkspaceImportResponse(body);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid import Excel payload.");
  }
  return parsed;
}

export async function fetchWorkspaceImports(
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<readonly WorkspaceImportResponse[]> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(`/api/imports?page=${page}&size=${size}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: options?.signal,
    });
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw toWorkspaceServiceErrorFromJson(response.status, data);
  }
  const parsed = parseWorkspaceImportList(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid import history payload.");
  }
  return parsed;
}

export async function fetchWorkspaceImportDetail(
  importId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceImportResponse> {
  const validId = validateWorkspaceId(importId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_IMPORT_ID");
  }
  const data = await fetchWorkspaceBridgeJson(`/api/imports/${encodeURIComponent(validId)}`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceImportResponse(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid import detail payload.");
  }
  return parsed;
}

function parseAlertConditionEvidence(
  value: unknown,
): WorkspaceAlertConditionEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.field !== "string" ||
    typeof r.operator !== "string" ||
    typeof r.matched !== "boolean"
  ) {
    return null;
  }
  return {
    field: r.field,
    operator: r.operator,
    expected: r.expected ?? null,
    matched: r.matched,
  };
}

function parseAlertRuleEvidence(value: unknown): WorkspaceAlertRuleEvidence | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    typeof r.name !== "string" ||
    (r.description !== null &&
      r.description !== undefined &&
      typeof r.description !== "string")
  ) {
    return null;
  }
  const conditions: WorkspaceAlertConditionEvidence[] = [];
  if (Array.isArray(r.conditions)) {
    for (const c of r.conditions) {
      const parsed = parseAlertConditionEvidence(c);
      if (!parsed) return null;
      conditions.push(parsed);
    }
  } else if (r.conditions !== null && r.conditions !== undefined) {
    return null;
  }
  return {
    id: r.id,
    name: r.name,
    description: r.description ?? null,
    conditions,
  };
}

function parseWorkspaceDetectionAlert(
  value: unknown,
): WorkspaceDetectionAlert | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.transactionId !== "string" ||
    !uuidRegex.test(r.transactionId) ||
    typeof r.attemptId !== "string" ||
    !uuidRegex.test(r.attemptId) ||
    typeof r.source !== "string" ||
    !r.source.trim() ||
    typeof r.createdAt !== "string" ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.flagged !== "boolean"
  ) {
    return null;
  }
  const rules: WorkspaceAlertRuleEvidence[] = [];
  if (Array.isArray(r.rules)) {
    for (const entry of r.rules) {
      const parsed = parseAlertRuleEvidence(entry);
      if (!parsed) return null;
      rules.push(parsed);
    }
  } else if (r.rules !== null && r.rules !== undefined) {
    return null;
  }
  return {
    id: r.id,
    transactionId: r.transactionId,
    attemptId: r.attemptId,
    source: r.source,
    rules,
    createdAt: r.createdAt,
    version: r.version,
    flagged: r.flagged,
  };
}

function parseWorkspaceDetectionAlertPage(
  value: unknown,
): WorkspaceDetectionAlertPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    !Array.isArray(r.items) ||
    typeof r.page !== "number" ||
    !Number.isSafeInteger(r.page) ||
    r.page < 0 ||
    typeof r.size !== "number" ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    typeof r.totalElements !== "number" ||
    !Number.isSafeInteger(r.totalElements) ||
    r.totalElements < 0 ||
    typeof r.totalPages !== "number" ||
    !Number.isSafeInteger(r.totalPages) ||
    r.totalPages < 0
  ) {
    return null;
  }
  const items: WorkspaceDetectionAlert[] = [];
  for (const entry of r.items) {
    const parsed = parseWorkspaceDetectionAlert(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

function parseWorkspaceAlertReviewPayload(
  value: unknown,
): WorkspaceAlertReviewPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.flagged !== "boolean"
  ) {
    return null;
  }
  return {
    version: r.version,
    flagged: r.flagged,
  };
}

function parseWorkspaceAlertReviewEvent(
  value: unknown,
): WorkspaceAlertReviewEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.actorId !== "string" ||
    !uuidRegex.test(r.actorId) ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.flagged !== "boolean" ||
    typeof r.occurredAt !== "string"
  ) {
    return null;
  }
  return {
    id: r.id,
    actorId: r.actorId,
    version: r.version,
    flagged: r.flagged,
    occurredAt: r.occurredAt,
  };
}

function parseWorkspaceAlertReviewHistoryPage(
  value: unknown,
): WorkspaceAlertReviewHistoryPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    !Array.isArray(r.items) ||
    typeof r.page !== "number" ||
    !Number.isSafeInteger(r.page) ||
    r.page < 0 ||
    typeof r.size !== "number" ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    typeof r.totalElements !== "number" ||
    !Number.isSafeInteger(r.totalElements) ||
    r.totalElements < 0 ||
    typeof r.totalPages !== "number" ||
    !Number.isSafeInteger(r.totalPages) ||
    r.totalPages < 0
  ) {
    return null;
  }
  const items: WorkspaceAlertReviewEvent[] = [];
  for (const entry of r.items) {
    const parsed = parseWorkspaceAlertReviewEvent(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

function parseWorkspaceDetectionAttempt(
  value: unknown,
): WorkspaceDetectionAttempt | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.transactionId !== "string" ||
    !uuidRegex.test(r.transactionId) ||
    typeof r.releaseId !== "string" ||
    !uuidRegex.test(r.releaseId) ||
    typeof r.source !== "string" ||
    !r.source.trim() ||
    typeof r.outcome !== "string" ||
    !r.outcome.trim() ||
    (r.evaluatorVersion !== null &&
      r.evaluatorVersion !== undefined &&
      typeof r.evaluatorVersion !== "string") ||
    (r.modelVersion !== null &&
      r.modelVersion !== undefined &&
      typeof r.modelVersion !== "string") ||
    typeof r.createdAt !== "string"
  ) {
    return null;
  }
  const rules: WorkspaceAlertRuleEvidence[] = [];
  if (Array.isArray(r.rules)) {
    for (const entry of r.rules) {
      const parsed = parseAlertRuleEvidence(entry);
      if (!parsed) return null;
      rules.push(parsed);
    }
  } else if (r.rules !== null && r.rules !== undefined) {
    return null;
  }
  return {
    id: r.id,
    transactionId: r.transactionId,
    releaseId: r.releaseId,
    source: r.source,
    outcome: r.outcome,
    evaluatorVersion: r.evaluatorVersion ?? null,
    modelVersion: r.modelVersion ?? null,
    rules,
    createdAt: r.createdAt,
  };
}

function parseWorkspaceTransactionDetail(
  value: unknown,
): WorkspaceTransactionDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.occurredAt !== "string" ||
    typeof r.acceptedAt !== "string" ||
    typeof r.channel !== "string" ||
    typeof r.releaseId !== "string" ||
    !uuidRegex.test(r.releaseId) ||
    !r.values ||
    typeof r.values !== "object" ||
    Array.isArray(r.values)
  ) {
    return null;
  }
  const attempts: WorkspaceDetectionAttempt[] = [];
  if (Array.isArray(r.attempts)) {
    for (const entry of r.attempts) {
      const parsed = parseWorkspaceDetectionAttempt(entry);
      if (!parsed) return null;
      attempts.push(parsed);
    }
  } else if (r.attempts !== null && r.attempts !== undefined) {
    return null;
  }
  return {
    id: r.id,
    occurredAt: r.occurredAt,
    acceptedAt: r.acceptedAt,
    channel: r.channel,
    releaseId: r.releaseId,
    values: r.values as Readonly<Record<string, unknown>>,
    attempts,
  };
}

export async function handleWorkspaceAlertsListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/alerts"),
    (json) => {
      const parsed = parseWorkspaceDetectionAlertPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid alerts list response format.",
  );
}

export async function handleWorkspaceAlertDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly alertId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.alertId);
      if (!validId) {
        return { ok: false, detail: "INVALID_ALERT_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/alerts/${validId}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceDetectionAlert(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid alert detail response format.",
  );
}

export async function handleWorkspaceAlertReviewBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly alertId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.alertId);
      if (!validId) {
        return { ok: false, detail: "INVALID_ALERT_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/alerts/${validId}/review`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceDetectionAlert(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid alert review response format.",
    {
      method: "PUT",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceAlertReviewPayload(parsedJson);
        if (!payload) {
          throw new Error("INVALID_ALERT_REVIEW_PAYLOAD");
        }
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceAlertReviewHistoryBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly alertId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const validId = validateWorkspaceId(options.alertId);
      if (!validId) {
        return { ok: false, detail: "INVALID_ALERT_ID" };
      }
      return resolveSubscriptionPageQuery(url, `/api/v1/alerts/${validId}/review-history`);
    },
    (json) => {
      const parsed = parseWorkspaceAlertReviewHistoryPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid alert review history response format.",
  );
}

export async function handleWorkspaceTransactionDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly transactionId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.transactionId);
      if (!validId) {
        return { ok: false, detail: "INVALID_TRANSACTION_ID" };
      }
      return {
        ok: true,
        path: `/api/v1/transactions/${validId}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceTransactionDetail(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid transaction detail response format.",
  );
}

export async function fetchWorkspaceAlerts(
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDetectionAlertPageResponse> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const data = await fetchWorkspaceBridgeJson(`/api/alerts?page=${page}&size=${size}`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceDetectionAlertPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid alerts list payload.");
  }
  return parsed;
}

export async function fetchWorkspaceAlertDetail(
  alertId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDetectionAlert> {
  const validId = validateWorkspaceId(alertId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ALERT_ID");
  }
  const data = await fetchWorkspaceBridgeJson(`/api/alerts/${encodeURIComponent(validId)}`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceDetectionAlert(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid alert detail payload.");
  }
  return parsed;
}

export async function reviewWorkspaceRuleAlert(
  alertId: string,
  payload: WorkspaceAlertReviewPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceDetectionAlert> {
  const validId = validateWorkspaceId(alertId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ALERT_ID");
  }
  const validated = parseWorkspaceAlertReviewPayload(payload);
  if (!validated) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid alert review payload.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/alerts/${encodeURIComponent(validId)}/review`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceDetectionAlert(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid alert review response payload.");
  }
  return parsed;
}

export async function fetchWorkspaceAlertReviewHistory(
  alertId: string,
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceAlertReviewHistoryPageResponse> {
  const validId = validateWorkspaceId(alertId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ALERT_ID");
  }
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/alerts/${encodeURIComponent(validId)}/review-history?page=${page}&size=${size}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceAlertReviewHistoryPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid alert review history payload.");
  }
  return parsed;
}

export async function fetchWorkspaceTransactionDetail(
  transactionId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceTransactionDetail> {
  const validId = validateWorkspaceId(transactionId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_TRANSACTION_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/transactions/${encodeURIComponent(validId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceTransactionDetail(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid transaction detail payload.");
  }
  return parsed;
}

function parseWorkspaceNotification(value: unknown): WorkspaceNotification | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const id = typeof r.id === "string" && validateWorkspaceId(r.id) ? r.id : null;
  const kind = typeof r.kind === "string" && r.kind.trim().length > 0 ? r.kind.trim() : null;
  const referenceId =
    typeof r.referenceId === "string" && validateWorkspaceId(r.referenceId) ? r.referenceId : null;
  const createdAt = typeof r.createdAt === "string" && r.createdAt.trim() ? r.createdAt.trim() : null;
  const readAt =
    r.readAt === null || r.readAt === undefined
      ? null
      : typeof r.readAt === "string" && r.readAt.trim()
        ? r.readAt.trim()
        : undefined;
  if (!id || !kind || !referenceId || !createdAt || readAt === undefined) return null;
  return {
    id,
    kind,
    referenceId,
    createdAt,
    readAt,
  };
}

function parseWorkspaceNotificationPage(
  value: unknown,
): WorkspaceNotificationPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (!Array.isArray(r.items)) return null;
  const items: WorkspaceNotification[] = [];
  for (const item of r.items) {
    const parsed = parseWorkspaceNotification(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  if (
    typeof r.page !== "number" ||
    typeof r.size !== "number" ||
    typeof r.totalElements !== "number" ||
    typeof r.totalPages !== "number"
  ) {
    return null;
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

function parseWorkspaceEmailDelivery(value: unknown): WorkspaceEmailDelivery | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const notificationId =
    typeof r.notificationId === "string" && validateWorkspaceId(r.notificationId)
      ? r.notificationId
      : null;
  const version =
    typeof r.version === "number" && Number.isInteger(r.version) && r.version >= 0
      ? r.version
      : null;
  const status =
    typeof r.status === "string" && r.status.trim().length > 0 ? r.status.trim() : null;
  const attempts =
    typeof r.attempts === "number" && Number.isInteger(r.attempts) && r.attempts >= 0
      ? r.attempts
      : null;
  const nextAttemptAt =
    r.nextAttemptAt === null || r.nextAttemptAt === undefined
      ? null
      : typeof r.nextAttemptAt === "string" && r.nextAttemptAt.trim()
        ? r.nextAttemptAt.trim()
        : undefined;
  const submittedAt =
    r.submittedAt === null || r.submittedAt === undefined
      ? null
      : typeof r.submittedAt === "string" && r.submittedAt.trim()
        ? r.submittedAt.trim()
        : undefined;
  const failureCode =
    r.failureCode === null || r.failureCode === undefined
      ? null
      : typeof r.failureCode === "string" && r.failureCode.trim()
        ? r.failureCode.trim()
        : undefined;
  if (
    !notificationId ||
    version === null ||
    !status ||
    attempts === null ||
    nextAttemptAt === undefined ||
    submittedAt === undefined ||
    failureCode === undefined
  ) {
    return null;
  }
  return {
    notificationId,
    version,
    status,
    attempts,
    nextAttemptAt,
    submittedAt,
    failureCode,
  };
}

function parseWorkspaceEmailRetryPayload(value: unknown): WorkspaceEmailRetryPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const keys = Object.keys(r);
  if (keys.length !== 1 || keys[0] !== "version") return null;
  if (typeof r.version !== "number" || !Number.isInteger(r.version) || r.version < 0) {
    return null;
  }
  return { version: r.version };
}

export async function handleWorkspaceNotificationsListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/notifications"),
    (json) => {
      const parsed = parseWorkspaceNotificationPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid notifications list response format.",
  );
}

export async function handleWorkspaceNotificationReadBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly notificationId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.notificationId);
      if (!validId) return { ok: false, detail: "INVALID_NOTIFICATION_ID" };
      return { ok: true, path: `/api/v1/notifications/${validId}/read` };
    },
    (json) => {
      const parsed = parseWorkspaceNotification(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid notification read response format.",
    { method: "POST", readBodyText: async () => "{}" },
  );
}

export async function handleWorkspaceNotificationEmailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly notificationId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.notificationId);
      if (!validId) return { ok: false, detail: "INVALID_NOTIFICATION_ID" };
      return { ok: true, path: `/api/v1/notifications/${validId}/email` };
    },
    (json) => {
      const parsed = parseWorkspaceEmailDelivery(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid notification email delivery response format.",
  );
}

export async function handleWorkspaceNotificationEmailRetryBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly notificationId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.notificationId);
      if (!validId) return { ok: false, detail: "INVALID_NOTIFICATION_ID" };
      return { ok: true, path: `/api/v1/notifications/${validId}/email/retry` };
    },
    (json) => {
      const parsed = parseWorkspaceEmailDelivery(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid notification email retry response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceEmailRetryPayload(parsedJson);
        if (!payload) throw new Error("INVALID_EMAIL_RETRY_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function fetchWorkspaceNotifications(
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceNotificationPageResponse> {
  const data = await fetchWorkspaceBridgeJson(
    `/api/notifications?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceNotificationPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid notifications payload.");
  }
  return parsed;
}

export async function markWorkspaceNotificationRead(
  notificationId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceNotification> {
  const validId = validateWorkspaceId(notificationId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_NOTIFICATION_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/notifications/${encodeURIComponent(validId)}/read`,
    {
      method: "POST",
      csrf: true,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceNotification(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid notification read payload.");
  }
  return parsed;
}

export async function fetchWorkspaceNotificationEmail(
  notificationId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceEmailDelivery> {
  const validId = validateWorkspaceId(notificationId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_NOTIFICATION_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/notifications/${encodeURIComponent(validId)}/email`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceEmailDelivery(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid email delivery payload.");
  }
  return parsed;
}

export async function retryWorkspaceNotificationEmail(
  notificationId: string,
  payload: WorkspaceEmailRetryPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceEmailDelivery> {
  const validId = validateWorkspaceId(notificationId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_NOTIFICATION_ID");
  }
  const validPayload = parseWorkspaceEmailRetryPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_EMAIL_RETRY_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/notifications/${encodeURIComponent(validId)}/email/retry`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceEmailDelivery(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid email retry payload.");
  }
  return parsed;
}

const VALID_REPORT_CATEGORIES = new Set<WorkspaceReportCategory>([
  "DETECTION",
  "INVESTIGATION",
  "ALL",
]);
const MAX_REPORT_RANGE_MS = 366 * 24 * 60 * 60 * 1000;
const MIN_BE_INSTANT_MS = Date.parse("0001-01-01T00:00:00Z");
const MAX_BE_INSTANT_MS = Date.parse("9999-12-31T23:59:59Z");

function parseCountsMap(value: unknown): Readonly<Record<string, number>> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
    out[k] = v;
  }
  return out;
}

function parseWorkspaceReportingOverview(
  value: unknown,
): WorkspaceReportingOverview | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const workspaceId =
    typeof r.workspaceId === "string" && validateWorkspaceId(r.workspaceId)
      ? r.workspaceId
      : null;
  const asOf = typeof r.asOf === "string" && r.asOf.trim() ? r.asOf.trim() : null;
  const planType =
    r.planType === "FREE" || r.planType === "SUBSCRIPTION" ? r.planType : null;
  const transactions =
    typeof r.transactions === "number" && Number.isFinite(r.transactions) && r.transactions >= 0
      ? r.transactions
      : null;
  const detection = parseCountsMap(r.detection);
  const cases = parseCountsMap(r.cases);
  if (!workspaceId || !asOf || !planType || transactions === null || !detection || !cases) {
    return null;
  }
  return { workspaceId, asOf, planType, transactions, detection, cases };
}

function parseWorkspaceEnterpriseReport(
  value: unknown,
): WorkspaceEnterpriseReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const id = typeof r.id === "string" && validateWorkspaceId(r.id) ? r.id : null;
  const workspaceId =
    typeof r.workspaceId === "string" && validateWorkspaceId(r.workspaceId)
      ? r.workspaceId
      : null;
  const generatedBy =
    typeof r.generatedBy === "string" && validateWorkspaceId(r.generatedBy)
      ? r.generatedBy
      : null;
  const generatedAt =
    typeof r.generatedAt === "string" && r.generatedAt.trim() ? r.generatedAt.trim() : null;
  const from = typeof r.from === "string" && r.from.trim() ? r.from.trim() : null;
  const to = typeof r.to === "string" && r.to.trim() ? r.to.trim() : null;
  const category =
    typeof r.category === "string" &&
    VALID_REPORT_CATEGORIES.has(r.category as WorkspaceReportCategory)
      ? (r.category as WorkspaceReportCategory)
      : null;
  const status =
    typeof r.status === "string" && r.status.trim() ? r.status.trim() : null;
  const counts = parseCountsMap(r.counts);
  if (
    !id ||
    !workspaceId ||
    !generatedBy ||
    !generatedAt ||
    !from ||
    !to ||
    !category ||
    !status ||
    !counts
  ) {
    return null;
  }
  return {
    id,
    workspaceId,
    generatedBy,
    generatedAt,
    from,
    to,
    category,
    status,
    counts,
  };
}

function parseWorkspaceGenerateReportPayload(
  value: unknown,
): WorkspaceGenerateReportPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const keys = Object.keys(r);
  if (
    keys.length !== 3 ||
    !keys.includes("from") ||
    !keys.includes("to") ||
    !keys.includes("category")
  ) {
    return null;
  }
  const from = typeof r.from === "string" && r.from.trim() ? r.from.trim() : null;
  const to = typeof r.to === "string" && r.to.trim() ? r.to.trim() : null;
  const category =
    typeof r.category === "string" &&
    VALID_REPORT_CATEGORIES.has(r.category as WorkspaceReportCategory)
      ? (r.category as WorkspaceReportCategory)
      : null;
  if (!from || !to || !category) return null;
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  if (
    !Number.isFinite(fromMs) ||
    !Number.isFinite(toMs) ||
    fromMs < MIN_BE_INSTANT_MS ||
    toMs > MAX_BE_INSTANT_MS ||
    fromMs >= toMs ||
    toMs - fromMs > MAX_REPORT_RANGE_MS
  ) {
    return null;
  }
  return {
    from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(),
    category,
  };
}

export async function handleWorkspaceReportingOverviewBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/reporting/overview" }),
    (json) => {
      const parsed = parseWorkspaceReportingOverview(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid reporting overview response format.",
  );
}

export async function handleWorkspaceReportGenerateBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly readBodyText: () => Promise<string> },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/reporting/reports" }),
    (json) => {
      const parsed = parseWorkspaceEnterpriseReport(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid generated report response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceGenerateReportPayload(parsedJson);
        if (!payload) throw new Error("INVALID_GENERATE_REPORT_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceReportDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly reportId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.reportId);
      if (!validId) return { ok: false, detail: "INVALID_REPORT_ID" };
      return { ok: true, path: `/api/v1/reporting/reports/${validId}` };
    },
    (json) => {
      const parsed = parseWorkspaceEnterpriseReport(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid report detail response format.",
  );
}

export async function handleWorkspaceReportCsvExportBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly reportId: string },
): Promise<WorkspaceDocumentDownloadBridgeResult> {
  const { method, reportId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validReportId = validateWorkspaceId(reportId);
  if (!validReportId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_REPORT_ID"),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `/api/v1/reporting/reports/${encodeURIComponent(validReportId)}/export.csv`,
      {
        method: "GET",
        headers: {
          Accept: "text/csv, application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(upstreamRes.status, parsedUpstream.detail, secure),
    };
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await upstreamRes.arrayBuffer();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", "Unable to read CSV export bytes."),
    };
  }

  const rawContentType = upstreamRes.headers.get("content-type")?.trim() || "";
  const contentType = rawContentType.toLowerCase().startsWith("text/csv")
    ? rawContentType
    : "text/csv; charset=utf-8";

  return {
    ok: true,
    status: 200,
    bytes,
    contentType,
    contentDisposition: `attachment; filename="report-${validReportId}.csv"`,
    contentTypeOptions: "nosniff",
  };
}

export async function fetchWorkspaceReportingOverview(options?: {
  readonly signal?: AbortSignal;
  readonly fetchImpl?: typeof fetch;
}): Promise<WorkspaceReportingOverview> {
  const data = await fetchWorkspaceBridgeJson("/api/reporting/overview", {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceReportingOverview(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid reporting overview payload.");
  }
  return parsed;
}

export async function generateWorkspaceEnterpriseReport(
  payload: WorkspaceGenerateReportPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceEnterpriseReport> {
  const validPayload = parseWorkspaceGenerateReportPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_GENERATE_REPORT_PAYLOAD",
    );
  }
  const data = await fetchWorkspaceBridgeJson("/api/reporting/reports", {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validPayload),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceEnterpriseReport(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid generated report payload.");
  }
  return parsed;
}

export async function fetchWorkspaceEnterpriseReport(
  reportId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceEnterpriseReport> {
  const validId = validateWorkspaceId(reportId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_REPORT_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/reporting/reports/${encodeURIComponent(validId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceEnterpriseReport(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid report detail payload.");
  }
  return parsed;
}

export async function downloadWorkspaceReportCsv(
  reportId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<{ readonly blob: Blob; readonly filename: string }> {
  const validId = validateWorkspaceId(reportId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_REPORT_ID");
  }
  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(
      `/api/reporting/reports/${encodeURIComponent(validId)}/export.csv`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503, "Network error while exporting CSV.");
  }

  if (!response.ok) {
    let body: WorkspaceApiErrorBody | null = null;
    try {
      const text = await response.text();
      body = text ? (JSON.parse(text) as WorkspaceApiErrorBody) : null;
    } catch {
      body = null;
    }
    throw new WorkspaceServiceError(
      body?.errorCode ?? (response.status === 404 ? "NOT_FOUND" : "UPSTREAM_ERROR"),
      response.status,
      body?.detail ?? `CSV export failed (${response.status}).`,
    );
  }

  const blob = await response.blob();
  return { blob, filename: `report-${validId}.csv` };
}

const MAX_OPERATIONS_RANGE_MS = 31 * 24 * 60 * 60 * 1000;

function parsePlatformOperationsSnapshot(
  value: unknown,
): PlatformOperationsSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const observedAt =
    typeof r.observedAt === "string" && r.observedAt.trim() ? r.observedAt.trim() : null;
  const from = typeof r.from === "string" && r.from.trim() ? r.from.trim() : null;
  const to = typeof r.to === "string" && r.to.trim() ? r.to.trim() : null;
  const database =
    typeof r.database === "string" && r.database.trim() ? r.database.trim() : null;
  const ai = typeof r.ai === "string" && r.ai.trim() ? r.ai.trim() : null;
  const emailDispatcher =
    typeof r.emailDispatcher === "string" && r.emailDispatcher.trim()
      ? r.emailDispatcher.trim()
      : null;
  const telemetryStartedAt =
    typeof r.telemetryStartedAt === "string" && r.telemetryStartedAt.trim()
      ? r.telemetryStartedAt.trim()
      : null;
  const counts = parseCountsMap(r.counts);
  if (!r.coverage || typeof r.coverage !== "object" || Array.isArray(r.coverage)) {
    return null;
  }
  const coverage: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.coverage as Record<string, unknown>)) {
    if (typeof v !== "string") return null;
    coverage[k] = v;
  }
  if (!Array.isArray(r.recentFailures)) return null;
  const recentFailures: WorkspaceOperationalFailure[] = [];
  for (const item of r.recentFailures) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const f = item as Record<string, unknown>;
    const reference =
      f.reference === null || f.reference === undefined
        ? null
        : typeof f.reference === "string" && f.reference.trim()
          ? f.reference.trim()
          : undefined;
    const occurredAt =
      typeof f.occurredAt === "string" && f.occurredAt.trim() ? f.occurredAt.trim() : null;
    const category =
      typeof f.category === "string" && f.category.trim() ? f.category.trim() : null;
    const status =
      typeof f.status === "number" && Number.isInteger(f.status) ? f.status : null;
    if (reference === undefined || !occurredAt || !category || status === null) return null;
    recentFailures.push({ reference, occurredAt, category, status });
  }
  if (
    !observedAt ||
    !from ||
    !to ||
    !database ||
    !ai ||
    !emailDispatcher ||
    !telemetryStartedAt ||
    !counts
  ) {
    return null;
  }
  return {
    observedAt,
    from,
    to,
    database,
    ai,
    emailDispatcher,
    counts,
    coverage,
    recentFailures,
    telemetryStartedAt,
  };
}

function parsePlatformAiConnection(value: unknown): PlatformAiConnection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.enabled !== "boolean" ||
    typeof r.configured !== "boolean" ||
    typeof r.available !== "boolean" ||
    typeof r.state !== "string" ||
    !r.state.trim() ||
    typeof r.version !== "number" ||
    !Number.isInteger(r.version) ||
    r.version < 0
  ) {
    return null;
  }
  const modelVersion =
    r.modelVersion === null || r.modelVersion === undefined
      ? null
      : typeof r.modelVersion === "string"
        ? r.modelVersion
        : undefined;
  const updatedAt =
    r.updatedAt === null || r.updatedAt === undefined
      ? null
      : typeof r.updatedAt === "string"
        ? r.updatedAt
        : undefined;
  const updatedBy =
    r.updatedBy === null || r.updatedBy === undefined
      ? null
      : typeof r.updatedBy === "string"
        ? r.updatedBy
        : undefined;
  if (
    modelVersion === undefined ||
    updatedAt === undefined ||
    updatedBy === undefined
  ) {
    return null;
  }
  return {
    enabled: r.enabled,
    configured: r.configured,
    available: r.available,
    state: r.state.trim(),
    modelVersion,
    version: r.version,
    updatedAt,
    updatedBy,
  };
}

function parsePlatformAiConnectionUpdatePayload(
  value: unknown,
): PlatformAiConnectionUpdatePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const keys = Object.keys(r);
  if (keys.length !== 2 || !keys.includes("enabled") || !keys.includes("version")) {
    return null;
  }
  if (
    typeof r.enabled !== "boolean" ||
    typeof r.version !== "number" ||
    !Number.isInteger(r.version) ||
    r.version < 0
  ) {
    return null;
  }
  return { enabled: r.enabled, version: r.version };
}

function parseEnterpriseAuditEvent(value: unknown): EnterpriseAuditEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const id = typeof r.id === "string" && validateWorkspaceId(r.id) ? r.id : null;
  const actorId =
    r.actorId === null || r.actorId === undefined
      ? null
      : typeof r.actorId === "string" && validateWorkspaceId(r.actorId)
        ? r.actorId
        : undefined;
  const action =
    typeof r.action === "string" && r.action.trim() ? r.action.trim() : null;
  const objectId =
    r.objectId === null || r.objectId === undefined
      ? null
      : typeof r.objectId === "string" && validateWorkspaceId(r.objectId)
        ? r.objectId
        : undefined;
  const occurredAt =
    typeof r.occurredAt === "string" && r.occurredAt.trim() ? r.occurredAt.trim() : null;
  if (!id || actorId === undefined || !action || objectId === undefined || !occurredAt) {
    return null;
  }
  return { id, actorId, action, objectId, occurredAt };
}

function parseEnterpriseAuditEventPage(
  value: unknown,
): EnterpriseAuditEventPageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (!Array.isArray(r.items)) return null;
  const items: EnterpriseAuditEvent[] = [];
  for (const item of r.items) {
    const parsed = parseEnterpriseAuditEvent(item);
    if (!parsed) return null;
    items.push(parsed);
  }
  if (
    typeof r.page !== "number" ||
    typeof r.size !== "number" ||
    typeof r.totalElements !== "number" ||
    typeof r.totalPages !== "number"
  ) {
    return null;
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

export async function handlePlatformDashboardBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => validatePlatformDashboardQueryParams(url),
    (json) => {
      const parsed = parsePlatformDashboardSnapshot(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid platform dashboard response format.",
  );
}

export async function handlePlatformOperationsBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const fromRaw = url.searchParams.get("from")?.trim() ?? "";
      const toRaw = url.searchParams.get("to")?.trim() ?? "";
      const fromMs = Date.parse(fromRaw);
      const toMs = Date.parse(toRaw);
      if (
        !fromRaw ||
        !toRaw ||
        !Number.isFinite(fromMs) ||
        !Number.isFinite(toMs) ||
        fromMs < MIN_BE_INSTANT_MS ||
        toMs > MAX_BE_INSTANT_MS ||
        fromMs >= toMs ||
        toMs - fromMs > MAX_OPERATIONS_RANGE_MS
      ) {
        return {
          ok: false,
          detail: "Use a non-empty monitoring period of at most 31 days.",
        };
      }
      const fromIso = new Date(fromMs).toISOString();
      const toIso = new Date(toMs).toISOString();
      return {
        ok: true,
        path: `/api/v1/platform/operations?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      };
    },
    (json) => {
      const parsed = parsePlatformOperationsSnapshot(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid platform operations response format.",
  );
}

export async function handlePlatformAiConnectionGetBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/platform/ai-connection" }),
    (json) => {
      const parsed = parsePlatformAiConnection(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid AI connection response format.",
  );
}

export async function handlePlatformAiConnectionUpdateBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly readBodyText: () => Promise<string> },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/platform/ai-connection" }),
    (json) => {
      const parsed = parsePlatformAiConnection(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid AI connection update response format.",
    {
      method: "PUT",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parsePlatformAiConnectionUpdatePayload(parsedJson);
        if (!payload) throw new Error("INVALID_AI_CONNECTION_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleEnterpriseAuditEventsBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/audit-events"),
    (json) => {
      const parsed = parseEnterpriseAuditEventPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid audit events response format.",
  );
}

export async function fetchPlatformDashboard(
  query: PlatformDashboardQuery,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<PlatformDashboardSnapshot> {
  const queryUrl = new URL(
    `http://localhost/api/platform/dashboard?from=${encodeURIComponent(query.from)}&to=${encodeURIComponent(query.to)}&granularity=${encodeURIComponent(query.granularity)}&currency=${encodeURIComponent(query.currency)}`,
  );
  const validated = validatePlatformDashboardQueryParams(queryUrl);
  if (!validated.ok) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, validated.detail);
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/platform/dashboard?from=${encodeURIComponent(validated.query.from)}&to=${encodeURIComponent(validated.query.to)}&granularity=${encodeURIComponent(validated.query.granularity)}&currency=${encodeURIComponent(validated.query.currency)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parsePlatformDashboardSnapshot(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid platform dashboard payload.",
    );
  }
  return parsed;
}

export async function fetchPlatformOperations(
  from: string,
  to: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<PlatformOperationsSnapshot> {
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  if (
    !Number.isFinite(fromMs) ||
    !Number.isFinite(toMs) ||
    fromMs >= toMs ||
    toMs - fromMs > MAX_OPERATIONS_RANGE_MS
  ) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "Use a non-empty monitoring period of at most 31 days.",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/platform/operations?from=${encodeURIComponent(new Date(fromMs).toISOString())}&to=${encodeURIComponent(new Date(toMs).toISOString())}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parsePlatformOperationsSnapshot(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid platform operations payload.");
  }
  return parsed;
}

export async function fetchPlatformAiConnection(options?: {
  readonly signal?: AbortSignal;
  readonly fetchImpl?: typeof fetch;
}): Promise<PlatformAiConnection> {
  const data = await fetchWorkspaceBridgeJson("/api/platform/ai-connection", {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parsePlatformAiConnection(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid AI connection payload.");
  }
  return parsed;
}

export async function updatePlatformAiConnection(
  payload: PlatformAiConnectionUpdatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<PlatformAiConnection> {
  const validPayload = parsePlatformAiConnectionUpdatePayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_AI_CONNECTION_PAYLOAD",
    );
  }
  const data = await fetchWorkspaceBridgeJson("/api/platform/ai-connection", {
    method: "PUT",
    csrf: true,
    body: JSON.stringify(validPayload),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parsePlatformAiConnection(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid AI connection update payload.");
  }
  return parsed;
}

export async function fetchEnterpriseAuditEvents(
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<EnterpriseAuditEventPageResponse> {
  const data = await fetchWorkspaceBridgeJson(
    `/api/audit-events?page=${encodeURIComponent(String(page))}&size=${encodeURIComponent(String(size))}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseEnterpriseAuditEventPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid audit events payload.");
  }
  return parsed;
}


// ============================================================================
// Step 10B: Workspace Rule Library API
// ============================================================================

export function parseWorkspaceRuleLibraryItem(
  raw: unknown,
): WorkspaceRuleLibraryItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = validateWorkspaceId(obj.id);
  const updatedBy = validateWorkspaceId(obj.updatedBy);
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const deleted = typeof obj.deleted === "boolean" ? obj.deleted : null;
  const updatedAt =
    typeof obj.updatedAt === "string" && obj.updatedAt.trim()
      ? obj.updatedAt
      : null;
  const rule = parseWorkspaceConfigurationRule(obj.rule);
  if (!id || !updatedBy || version === null || deleted === null || !updatedAt || !rule) {
    return null;
  }
  return {
    id,
    version,
    rule,
    deleted,
    updatedBy,
    updatedAt,
  };
}

export function parseWorkspaceRuleLibraryList(
  raw: unknown,
): WorkspaceRuleLibraryItem[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const items: WorkspaceRuleLibraryItem[] = [];
  for (const entry of raw) {
    const parsed = parseWorkspaceRuleLibraryItem(entry);
    if (!parsed) {
      return null;
    }
    items.push(parsed);
  }
  return items;
}

function parseWorkspaceRuleLibraryCreatePayload(
  raw: unknown,
): WorkspaceRuleLibraryCreatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "rule") {
      return null;
    }
  }
  const rule = parseWorkspaceConfigurationRule(obj.rule);
  if (!rule) {
    return null;
  }
  return { rule };
}

function parseWorkspaceRuleLibraryUpdatePayload(
  raw: unknown,
): WorkspaceRuleLibraryUpdatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "rule") {
      return null;
    }
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const rule = parseWorkspaceConfigurationRule(obj.rule);
  if (version === null || !rule) {
    return null;
  }
  return { version, rule };
}

export type WorkspaceRuleLibraryListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly body: WorkspaceRuleLibraryItem[];
    }
  | ({
      readonly ok: false;
    } & BridgeResult);

export async function handleWorkspaceRuleLibraryListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<WorkspaceRuleLibraryListBridgeResult> {
  const { method, workspaceId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID"),
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL."),
    };
  }

  const validated = validateWorkspaceHistoryQuery({
    page: parsedUrl.searchParams.get("page"),
    size: parsedUrl.searchParams.get("size"),
  });
  if (!validated.ok) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", validated.detail),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return {
      ok: false,
      ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE"),
    };
  }

  const upstreamParams = new URLSearchParams({
    page: String(validated.query.page),
    size: String(validated.query.size),
  });

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/rules?${upstreamParams.toString()}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid workspace rule library response format.",
      ),
    };
  }

  const items = parseWorkspaceRuleLibraryList(rawJson);
  if (!items) {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid workspace rule library response format.",
      ),
    };
  }

  return {
    ok: true,
    status: 200,
    body: items,
  };
}

export interface HandleWorkspaceRuleLibraryItemBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly ruleId: string;
}

export interface HandleWorkspaceRuleLibraryItemMutationBridgeOptions
  extends HandleWorkspaceRuleLibraryItemBridgeOptions {
  readonly readBodyText: () => Promise<string>;
}

export async function handleWorkspaceRuleLibraryGetBridgeRequest(
  options: HandleWorkspaceRuleLibraryItemBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) {
        return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      }
      const validRuleId = validateWorkspaceId(options.ruleId);
      if (!validRuleId) {
        return { ok: false, detail: "INVALID_RULE_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/rules/${encodeURIComponent(validRuleId)}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceRuleLibraryItem(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace rule library item response format.",
  );
}

export async function handleWorkspaceRuleLibraryCreateBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  let bodyText: string;
  try {
    bodyText = await readBodyText();
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(bodyText);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const payload = parseWorkspaceRuleLibraryCreatePayload(parsedRaw);
  if (!payload) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "INVALID_RULE_LIBRARY_PAYLOAD",
    );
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/rules`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rule: payload.rule }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const item = parseWorkspaceRuleLibraryItem(parsedUpstream.json);
  if (!item) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace rule library item response format.",
    );
  }

  return {
    status: upstreamRes.status === 201 ? 201 : 200,
    body: item as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceRuleLibraryUpdateBridgeRequest(
  options: HandleWorkspaceRuleLibraryItemMutationBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, ruleId, requestUrl, headers, readBodyText } =
    options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "PUT") {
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
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }
  const validRuleId = validateWorkspaceId(ruleId);
  if (!validRuleId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_RULE_ID");
  }

  let bodyText: string;
  try {
    bodyText = await readBodyText();
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }
  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(bodyText);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const payload = parseWorkspaceRuleLibraryUpdatePayload(parsedRaw);
  if (!payload) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "INVALID_RULE_LIBRARY_PAYLOAD",
    );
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/rules/${encodeURIComponent(validRuleId)}`,
      {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          version: payload.version,
          rule: payload.rule,
        }),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const item = parseWorkspaceRuleLibraryItem(parsedUpstream.json);
  if (!item) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace rule library item response format.",
    );
  }

  return {
    status: 200,
    body: item as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceRuleLibraryDeleteBridgeRequest(
  options: HandleWorkspaceRuleLibraryItemBridgeOptions,
): Promise<BridgeResult> {
  const { method, workspaceId, ruleId, requestUrl, headers } = options;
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

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }
  const validRuleId = validateWorkspaceId(ruleId);
  if (!validRuleId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_RULE_ID");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid request URL.");
  }

  const versionCheck = validateWorkspaceVersionParam(
    parsedUrl.searchParams.get("version"),
  );
  if (!versionCheck.ok) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_VERSION");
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

  const upstreamParams = new URLSearchParams({
    version: String(versionCheck.version),
  });

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/rules/${encodeURIComponent(validRuleId)}?${upstreamParams.toString()}`,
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

  return {
    status: 204,
    body: {},
  };
}

export async function fetchWorkspaceRuleLibrary(
  workspaceId: string,
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<readonly WorkspaceRuleLibraryItem[]> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const fetchFn = options?.fetchImpl ?? fetch;
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  let response: Response;
  try {
    response = await fetchFn(
      `/api/workspaces/${encodeURIComponent(validId)}/rules?${params.toString()}`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }

  let parsedBody: unknown = null;
  try {
    const raw = await response.text();
    if (raw.trim()) {
      parsedBody = JSON.parse(raw);
    }
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const obj =
      parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody)
        ? (parsedBody as Record<string, unknown>)
        : null;
    const code =
      typeof obj?.errorCode === "string"
        ? (obj.errorCode as WorkspaceErrorCode)
        : response.status === 401
          ? "UNAUTHENTICATED"
          : response.status === 403
            ? "FORBIDDEN"
            : response.status === 404
              ? "NOT_FOUND"
              : response.status === 409
                ? "CONFLICT"
                : response.status === 400
                  ? "VALIDATION_ERROR"
                  : response.status >= 500
                    ? "BACKEND_UNAVAILABLE"
                    : "UPSTREAM_ERROR";
    const detail = typeof obj?.detail === "string" ? obj.detail : undefined;
    throw new WorkspaceServiceError(code, response.status, detail);
  }

  const items = parseWorkspaceRuleLibraryList(parsedBody);
  if (!items) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace rule library payload.",
    );
  }
  return items;
}

export async function fetchWorkspaceRuleLibraryItem(
  workspaceId: string,
  ruleId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceRuleLibraryItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validRuleId = validateWorkspaceId(ruleId);
  if (!validRuleId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_RULE_ID",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/rules/${encodeURIComponent(validRuleId)}`,
    {
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const item = parseWorkspaceRuleLibraryItem(data);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace rule library item payload.",
    );
  }
  return item;
}

export async function createWorkspaceRuleLibraryItem(
  workspaceId: string,
  payload: WorkspaceRuleLibraryCreatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceRuleLibraryItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validPayload = parseWorkspaceRuleLibraryCreatePayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_RULE_LIBRARY_PAYLOAD",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/rules`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const item = parseWorkspaceRuleLibraryItem(data);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace rule library item payload.",
    );
  }
  return item;
}

export async function updateWorkspaceRuleLibraryItem(
  workspaceId: string,
  ruleId: string,
  payload: WorkspaceRuleLibraryUpdatePayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceRuleLibraryItem> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validRuleId = validateWorkspaceId(ruleId);
  if (!validRuleId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_RULE_ID",
    );
  }
  const validPayload = parseWorkspaceRuleLibraryUpdatePayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_RULE_LIBRARY_PAYLOAD",
    );
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/rules/${encodeURIComponent(validRuleId)}`,
    {
      method: "PUT",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const item = parseWorkspaceRuleLibraryItem(data);
  if (!item) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace rule library item payload.",
    );
  }
  return item;
}

export async function deleteWorkspaceRuleLibraryItem(
  workspaceId: string,
  ruleId: string,
  version: number,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<void> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_WORKSPACE_ID",
    );
  }
  const validRuleId = validateWorkspaceId(ruleId);
  if (!validRuleId) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_RULE_ID",
    );
  }
  if (!Number.isInteger(version) || version < 0) {
    throw new WorkspaceServiceError(
      "VALIDATION_ERROR",
      400,
      "INVALID_VERSION",
    );
  }
  const params = new URLSearchParams({ version: String(version) });
  await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/rules/${encodeURIComponent(validRuleId)}?${params.toString()}`,
    {
      method: "DELETE",
      csrf: true,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
}


// ============================================================================
// Step 10C: Post-Activation Configuration Operation & Update Applications API
// ============================================================================

const VALID_APPLICATION_STATUSES = new Set<WorkspaceConfigurationApplicationStatus>([
  "SUBMITTED",
  "APPROVED",
  "APPLIED",
  "RETURNED",
  "CHANGES_REQUESTED",
  "SUPERSEDED",
]);

const VALID_BLOCKING_REASONS = new Set<WorkspaceConfigurationBlockingReason>([
  "BASE_RELEASE_CHANGED",
  "DRAFT_CHANGED",
  "SPECIFICATION_CHANGED",
  "EVALUATOR_CHANGED",
  "READINESS_REQUIRED",
  "READINESS_REVOKED",
]);

export function parseWorkspaceConfigurationOperation(
  raw: unknown,
): WorkspaceConfigurationOperation | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const workspaceId = validateWorkspaceId(obj.workspaceId);
  const activeReleaseId = validateWorkspaceId(obj.activeReleaseId);
  const releaseNumber =
    typeof obj.releaseNumber === "number" &&
    Number.isInteger(obj.releaseNumber) &&
    obj.releaseNumber >= 0
      ? obj.releaseNumber
      : null;
  const activatedAt =
    typeof obj.activatedAt === "string" && obj.activatedAt.trim()
      ? obj.activatedAt
      : null;
  const appliedAt =
    typeof obj.appliedAt === "string" && obj.appliedAt.trim()
      ? obj.appliedAt
      : null;
  const lastApplicationId =
    obj.lastApplicationId === null || obj.lastApplicationId === undefined
      ? null
      : validateWorkspaceId(obj.lastApplicationId);

  if (
    !workspaceId ||
    !activeReleaseId ||
    releaseNumber === null ||
    !activatedAt ||
    !appliedAt ||
    (obj.lastApplicationId !== null &&
      obj.lastApplicationId !== undefined &&
      !lastApplicationId)
  ) {
    return null;
  }

  return {
    workspaceId,
    activeReleaseId,
    releaseNumber,
    activatedAt,
    appliedAt,
    lastApplicationId,
  };
}

export function parseWorkspaceConfigurationApplication(
  raw: unknown,
): WorkspaceConfigurationApplication | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = validateWorkspaceId(obj.id);
  const workspaceId = validateWorkspaceId(obj.workspaceId);
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const baseReleaseId = validateWorkspaceId(obj.baseReleaseId);
  const releaseId = validateWorkspaceId(obj.releaseId);
  const status =
    typeof obj.status === "string" &&
    VALID_APPLICATION_STATUSES.has(obj.status as WorkspaceConfigurationApplicationStatus)
      ? (obj.status as WorkspaceConfigurationApplicationStatus)
      : null;
  const confirmationReference =
    typeof obj.confirmationReference === "string"
      ? obj.confirmationReference
      : null;
  const submittedBy = validateWorkspaceId(obj.submittedBy);
  const submittedAt =
    typeof obj.submittedAt === "string" && obj.submittedAt.trim()
      ? obj.submittedAt
      : null;
  const reviewedBy =
    obj.reviewedBy === null || obj.reviewedBy === undefined
      ? null
      : validateWorkspaceId(obj.reviewedBy);
  const reviewedAt =
    obj.reviewedAt === null || obj.reviewedAt === undefined
      ? null
      : typeof obj.reviewedAt === "string" && obj.reviewedAt.trim()
        ? obj.reviewedAt
        : null;
  const appliedBy =
    obj.appliedBy === null || obj.appliedBy === undefined
      ? null
      : validateWorkspaceId(obj.appliedBy);
  const appliedAt =
    obj.appliedAt === null || obj.appliedAt === undefined
      ? null
      : typeof obj.appliedAt === "string" && obj.appliedAt.trim()
        ? obj.appliedAt
        : null;
  const blockingReason =
    obj.blockingReason === null || obj.blockingReason === undefined
      ? null
      : typeof obj.blockingReason === "string" &&
          VALID_BLOCKING_REASONS.has(
            obj.blockingReason as WorkspaceConfigurationBlockingReason,
          )
        ? (obj.blockingReason as WorkspaceConfigurationBlockingReason)
        : null;

  if (
    !id ||
    !workspaceId ||
    version === null ||
    !baseReleaseId ||
    !releaseId ||
    !status ||
    confirmationReference === null ||
    !submittedBy ||
    !submittedAt ||
    (obj.reviewedBy !== null && obj.reviewedBy !== undefined && !reviewedBy) ||
    (obj.appliedBy !== null && obj.appliedBy !== undefined && !appliedBy) ||
    (obj.blockingReason !== null &&
      obj.blockingReason !== undefined &&
      !blockingReason)
  ) {
    return null;
  }

  return {
    id,
    workspaceId,
    version,
    baseReleaseId,
    releaseId,
    status,
    confirmationReference,
    submittedBy,
    submittedAt,
    reviewedBy,
    reviewedAt,
    appliedBy,
    appliedAt,
    blockingReason,
  };
}

function parseWorkspaceConfigurationApplicationsPage(
  raw: unknown,
): WorkspaceConfigurationApplicationsPageResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) return null;
  const items: WorkspaceConfigurationApplication[] = [];
  for (const entry of obj.items) {
    const parsed = parseWorkspaceConfigurationApplication(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  if (
    typeof obj.page !== "number" ||
    typeof obj.size !== "number" ||
    typeof obj.totalElements !== "number" ||
    typeof obj.totalPages !== "number"
  ) {
    return null;
  }
  return {
    items,
    page: obj.page,
    size: obj.size,
    totalElements: obj.totalElements,
    totalPages: obj.totalPages,
  };
}

function parseWorkspaceConfigurationApplicationEvent(
  raw: unknown,
): WorkspaceConfigurationApplicationEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const id = validateWorkspaceId(obj.id);
  const actorId = validateWorkspaceId(obj.actorId);
  const action =
    typeof obj.action === "string" && obj.action.trim() ? obj.action : null;
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const note =
    obj.note === null || obj.note === undefined
      ? null
      : typeof obj.note === "string"
        ? obj.note
        : null;
  const occurredAt =
    typeof obj.occurredAt === "string" && obj.occurredAt.trim()
      ? obj.occurredAt
      : null;

  if (
    !id ||
    !actorId ||
    !action ||
    version === null ||
    (obj.note !== null && obj.note !== undefined && note === null) ||
    !occurredAt
  ) {
    return null;
  }

  return { id, actorId, action, version, note, occurredAt };
}

function parseWorkspaceConfigurationApplicationHistoryPage(
  raw: unknown,
): WorkspaceConfigurationApplicationHistoryPageResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) return null;
  const items: WorkspaceConfigurationApplicationEvent[] = [];
  for (const entry of obj.items) {
    const parsed = parseWorkspaceConfigurationApplicationEvent(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  if (
    typeof obj.page !== "number" ||
    typeof obj.size !== "number" ||
    typeof obj.totalElements !== "number" ||
    typeof obj.totalPages !== "number"
  ) {
    return null;
  }
  return {
    items,
    page: obj.page,
    size: obj.size,
    totalElements: obj.totalElements,
    totalPages: obj.totalPages,
  };
}

function parseApplicationSubmitPayload(
  raw: unknown,
): WorkspaceConfigurationApplicationSubmitPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (
      key !== "baseReleaseId" &&
      key !== "releaseId" &&
      key !== "confirmationReference"
    ) {
      return null;
    }
  }
  const baseReleaseId = validateWorkspaceId(obj.baseReleaseId);
  const releaseId = validateWorkspaceId(obj.releaseId);
  const confirmationReference =
    typeof obj.confirmationReference === "string"
      ? obj.confirmationReference.trim()
      : "";
  if (
    !baseReleaseId ||
    !releaseId ||
    !confirmationReference ||
    confirmationReference.length > 2000
  ) {
    return null;
  }
  return { baseReleaseId, releaseId, confirmationReference };
}

function parseApplicationReviewPayload(
  raw: unknown,
): WorkspaceConfigurationApplicationReviewPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "approved" && key !== "comment") {
      return null;
    }
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const approved = typeof obj.approved === "boolean" ? obj.approved : null;
  const commentRaw =
    obj.comment === null || obj.comment === undefined
      ? null
      : typeof obj.comment === "string"
        ? obj.comment.trim()
        : undefined;
  if (
    version === null ||
    approved === null ||
    commentRaw === undefined ||
    (commentRaw !== null && commentRaw.length > 2000) ||
    (!approved && (!commentRaw || !commentRaw.length))
  ) {
    return null;
  }
  return {
    version,
    approved,
    comment: commentRaw && commentRaw.length > 0 ? commentRaw : null,
  };
}

function parseApplicationChangesPayload(
  raw: unknown,
): WorkspaceConfigurationApplicationChangesPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "comment") return null;
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const comment =
    typeof obj.comment === "string" ? obj.comment.trim() : "";
  if (version === null || !comment || comment.length > 2000) {
    return null;
  }
  return { version, comment };
}

function parseApplicationApplyPayload(
  raw: unknown,
): WorkspaceConfigurationApplicationApplyPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "accepted") return null;
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  if (version === null || obj.accepted !== true) {
    return null;
  }
  return { version, accepted: true };
}

export async function handleWorkspaceConfigurationOperationBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/operation`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationOperation(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration operation response format.",
  );
}

export async function handleWorkspaceConfigurationApplicationsListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) return { ok: false, detail: validated.detail };
      const params = new URLSearchParams({
        page: String(validated.query.page),
        size: String(validated.query.size),
      });
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/applications?${params.toString()}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationApplicationsPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration applications response format.",
  );
}

export async function handleWorkspaceConfigurationApplicationSubmitBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(await readBodyText());
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const payload = parseApplicationSubmitPayload(rawJson);
  if (!payload) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "INVALID_APPLICATION_PAYLOAD",
    );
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/applications`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const app = parseWorkspaceConfigurationApplication(parsedUpstream.json);
  if (!app) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid workspace configuration application response format.",
    );
  }

  return {
    status: upstreamRes.status === 201 ? 201 : 200,
    body: app as unknown as Record<string, unknown>,
  };
}

export interface HandleWorkspaceConfigurationApplicationItemBridgeOptions
  extends HandleWorkspaceDetailBridgeOptions {
  readonly applicationId: string;
}

export async function handleWorkspaceConfigurationApplicationGetBridgeRequest(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      const validAppId = validateWorkspaceId(options.applicationId);
      if (!validAppId) return { ok: false, detail: "INVALID_APPLICATION_ID" };
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/applications/${encodeURIComponent(validAppId)}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationApplication(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration application response format.",
  );
}

async function handleApplicationActionBridge(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
  action: "review" | "changes" | "apply",
  parseBody: (raw: unknown) => Record<string, unknown> | null,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      const validAppId = validateWorkspaceId(options.applicationId);
      if (!validAppId) return { ok: false, detail: "INVALID_APPLICATION_ID" };
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/${action}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationApplication(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration application response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const raw = JSON.parse(rawText);
        const validated = parseBody(raw);
        if (!validated) {
          throw new Error("INVALID_APPLICATION_ACTION_PAYLOAD");
        }
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleWorkspaceConfigurationApplicationReviewBridgeRequest(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return handleApplicationActionBridge(options, "review", (raw) =>
    parseApplicationReviewPayload(raw) as unknown as Record<string, unknown> | null,
  );
}

export async function handleWorkspaceConfigurationApplicationChangesBridgeRequest(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return handleApplicationActionBridge(options, "changes", (raw) =>
    parseApplicationChangesPayload(raw) as unknown as Record<string, unknown> | null,
  );
}

export async function handleWorkspaceConfigurationApplicationApplyBridgeRequest(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return handleApplicationActionBridge(options, "apply", (raw) =>
    parseApplicationApplyPayload(raw) as unknown as Record<string, unknown> | null,
  );
}

export async function handleWorkspaceConfigurationApplicationHistoryBridgeRequest(
  options: HandleWorkspaceConfigurationApplicationItemBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      const validAppId = validateWorkspaceId(options.applicationId);
      if (!validAppId) return { ok: false, detail: "INVALID_APPLICATION_ID" };
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) return { ok: false, detail: validated.detail };
      const params = new URLSearchParams({
        page: String(validated.query.page),
        size: String(validated.query.size),
      });
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/history?${params.toString()}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceConfigurationApplicationHistoryPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid workspace configuration application history response format.",
  );
}

export async function fetchWorkspaceConfigurationOperation(
  workspaceId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationOperation> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/operation`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceConfigurationOperation(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration operation payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationApplications(
  workspaceId: string,
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplicationsPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications?${params.toString()}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceConfigurationApplicationsPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration applications payload.",
    );
  }
  return parsed;
}

export async function submitWorkspaceConfigurationApplication(
  workspaceId: string,
  payload: WorkspaceConfigurationApplicationSubmitPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplication> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const validPayload = parseApplicationSubmitPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_APPLICATION_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationApplication(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationApplicationDetail(
  workspaceId: string,
  applicationId: string,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplication> {
  const validId = validateWorkspaceId(workspaceId);
  const validAppId = validateWorkspaceId(applicationId);
  if (!validId || !validAppId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications/${encodeURIComponent(validAppId)}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceConfigurationApplication(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application payload.",
    );
  }
  return parsed;
}

export async function reviewWorkspaceConfigurationApplication(
  workspaceId: string,
  applicationId: string,
  payload: WorkspaceConfigurationApplicationReviewPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplication> {
  const validId = validateWorkspaceId(workspaceId);
  const validAppId = validateWorkspaceId(applicationId);
  if (!validId || !validAppId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const validPayload = parseApplicationReviewPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_REVIEW_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/review`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationApplication(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application payload.",
    );
  }
  return parsed;
}

export async function requestWorkspaceConfigurationApplicationChanges(
  workspaceId: string,
  applicationId: string,
  payload: WorkspaceConfigurationApplicationChangesPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplication> {
  const validId = validateWorkspaceId(workspaceId);
  const validAppId = validateWorkspaceId(applicationId);
  if (!validId || !validAppId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const validPayload = parseApplicationChangesPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CHANGES_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/changes`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationApplication(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application payload.",
    );
  }
  return parsed;
}

export async function applyWorkspaceConfigurationApplication(
  workspaceId: string,
  applicationId: string,
  payload: WorkspaceConfigurationApplicationApplyPayload,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplication> {
  const validId = validateWorkspaceId(workspaceId);
  const validAppId = validateWorkspaceId(applicationId);
  if (!validId || !validAppId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const validPayload = parseApplicationApplyPayload(payload);
  if (!validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_APPLY_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/apply`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceConfigurationApplication(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspaceConfigurationApplicationHistory(
  workspaceId: string,
  applicationId: string,
  page = 0,
  size = 20,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceConfigurationApplicationHistoryPageResponse> {
  const validId = validateWorkspaceId(workspaceId);
  const validAppId = validateWorkspaceId(applicationId);
  if (!validId || !validAppId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/configuration/applications/${encodeURIComponent(validAppId)}/history?${params.toString()}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceConfigurationApplicationHistoryPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid workspace configuration application history payload.",
    );
  }
  return parsed;
}


// ============================================================================
// Step 11A: Personnel Lifecycle & Field Permissions API
// ============================================================================

const PERSONNEL_USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{0,39}$/;

function parseReplaceAdministratorPayload(
  raw: unknown,
): WorkspaceReplaceAdministratorPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (
      key !== "previousAdminId" &&
      key !== "version" &&
      key !== "username" &&
      key !== "displayName" &&
      key !== "deliveryEmail" &&
      key !== "confirmationReference"
    ) {
      return null;
    }
  }
  const previousAdminId = validateWorkspaceId(obj.previousAdminId);
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const username =
    typeof obj.username === "string" ? obj.username.trim() : "";
  const displayName =
    typeof obj.displayName === "string" ? obj.displayName.trim() : "";
  const deliveryEmail =
    typeof obj.deliveryEmail === "string" ? obj.deliveryEmail.trim() : "";
  const confirmationReference =
    typeof obj.confirmationReference === "string"
      ? obj.confirmationReference.trim()
      : "";

  if (
    !previousAdminId ||
    version === null ||
    !PERSONNEL_USERNAME_REGEX.test(username) ||
    !displayName ||
    displayName.length > 120 ||
    !deliveryEmail ||
    deliveryEmail.length > 254 ||
    !deliveryEmail.includes("@") ||
    !confirmationReference ||
    confirmationReference.length > 2000
  ) {
    return null;
  }

  return {
    previousAdminId,
    version,
    username,
    displayName,
    deliveryEmail,
    confirmationReference,
  };
}

function parsePersonnelLifecyclePayload(
  raw: unknown,
): WorkspacePersonnelLifecyclePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "confirmationReference") return null;
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  const confirmationReference =
    typeof obj.confirmationReference === "string"
      ? obj.confirmationReference.trim()
      : "";
  if (
    version === null ||
    !confirmationReference ||
    confirmationReference.length > 2000
  ) {
    return null;
  }
  return { version, confirmationReference };
}

function parseFieldPermissionsPayload(
  raw: unknown,
): WorkspaceFieldPermissionsPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "fields") return null;
  }
  const version =
    typeof obj.version === "number" &&
    Number.isInteger(obj.version) &&
    obj.version >= 0
      ? obj.version
      : null;
  if (version === null || !Array.isArray(obj.fields) || obj.fields.length > 100) {
    return null;
  }
  const fields: string[] = [];
  const seen = new Set<string>();
  for (const entry of obj.fields) {
    if (typeof entry !== "string" || !FIELD_NAME_REGEX.test(entry)) {
      return null;
    }
    if (!seen.has(entry)) {
      seen.add(entry);
      fields.push(entry);
    }
  }
  return { version, fields };
}

function parseFieldPermissionsList(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !FIELD_NAME_REGEX.test(item)) {
      return null;
    }
    result.push(item);
  }
  return result;
}

export async function handleWorkspaceAdministratorReplacementBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      if (!validId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/personnel/administrator-replacement`,
      };
    },
    (json) => {
      const parsed = parseWorkspacePersonnelItem(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid administrator replacement response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseReplaceAdministratorPayload(raw);
        if (!validated) throw new Error("INVALID_REPLACE_ADMIN_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleWorkspacePersonnelUnlockBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly memberId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.workspaceId);
      const validMemberId = validateWorkspaceId(options.memberId);
      if (!validId || !validMemberId) {
        return { ok: false, detail: "INVALID_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validId)}/personnel/${encodeURIComponent(validMemberId)}/unlock`,
      };
    },
    (json) => {
      const parsed = parseWorkspacePersonnelItem(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid personnel unlock response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parsePersonnelLifecyclePayload(raw);
        if (!validated) throw new Error("INVALID_LIFECYCLE_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleWorkspacePersonnelDeleteBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly memberId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers, readBodyText } =
    options;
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
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validId || !validMemberId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_ID");
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(await readBodyText());
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const payload = parsePersonnelLifecyclePayload(rawJson);
  if (!payload) {
    return workspaceErrorResult(
      400,
      "VALIDATION_ERROR",
      "INVALID_LIFECYCLE_PAYLOAD",
    );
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/personnel/${encodeURIComponent(validMemberId)}`,
      {
        method: "DELETE",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const item = parseWorkspacePersonnelItem(parsedUpstream.json);
  if (!item) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid personnel delete response format.",
    );
  }

  return {
    status: 200,
    body: item as unknown as Record<string, unknown>,
  };
}

export type WorkspaceFieldPermissionsBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly body: string[];
    }
  | ({
      readonly ok: false;
    } & BridgeResult);

export async function handleWorkspacePersonnelFieldPermissionsGetBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & { readonly memberId: string },
): Promise<WorkspaceFieldPermissionsBridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validId || !validMemberId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_ID"),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/personnel/${encodeURIComponent(validMemberId)}/field-permissions`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid field permissions response format.",
      ),
    };
  }

  const fields = parseFieldPermissionsList(rawJson);
  if (!fields) {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid field permissions response format.",
      ),
    };
  }

  return { ok: true, status: 200, body: fields };
}

export async function handleWorkspacePersonnelFieldPermissionsUpdateBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly memberId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<WorkspaceFieldPermissionsBridgeResult> {
  const { method, workspaceId, memberId, requestUrl, headers, readBodyText } =
    options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "PUT") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const { origin: expectedOrigin, secure } = resolveExpectedOrigin(
    headers,
    requestUrl,
  );
  const csrfCheck = verifySameOriginMutation(headers, expectedOrigin);
  if (!csrfCheck.ok) {
    return {
      ok: false,
      ...workspaceErrorResult(403, "CSRF_REJECTED", csrfCheck.detail),
    };
  }
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return { ok: false, ...workspaceErrorResult(400, "VALIDATION_ERROR") };
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validId || !validMemberId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_ID"),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(await readBodyText());
  } catch {
    return { ok: false, ...workspaceErrorResult(400, "VALIDATION_ERROR") };
  }

  const payload = parseFieldPermissionsPayload(rawJson);
  if (!payload) {
    return {
      ok: false,
      ...workspaceErrorResult(
        400,
        "VALIDATION_ERROR",
        "INVALID_FIELD_PERMISSIONS_PAYLOAD",
      ),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/personnel/${encodeURIComponent(validMemberId)}/field-permissions`,
      {
        method: "PUT",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let respJson: unknown;
  try {
    respJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid field permissions response format.",
      ),
    };
  }

  const fields = parseFieldPermissionsList(respJson);
  if (!fields) {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid field permissions response format.",
      ),
    };
  }

  return { ok: true, status: 200, body: fields };
}

export async function replaceWorkspaceAdministrator(
  workspaceId: string,
  payload: WorkspaceReplaceAdministratorPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspacePersonnelItem> {
  const validId = validateWorkspaceId(workspaceId);
  const validPayload = parseReplaceAdministratorPayload(payload);
  if (!validId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/personnel/administrator-replacement`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid personnel payload.");
  }
  return parsed;
}

export async function unlockWorkspacePersonnel(
  workspaceId: string,
  memberId: string,
  payload: WorkspacePersonnelLifecyclePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspacePersonnelItem> {
  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  const validPayload = parsePersonnelLifecyclePayload(payload);
  if (!validId || !validMemberId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/personnel/${encodeURIComponent(validMemberId)}/unlock`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid personnel payload.");
  }
  return parsed;
}

export async function deleteWorkspacePersonnel(
  workspaceId: string,
  memberId: string,
  payload: WorkspacePersonnelLifecyclePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspacePersonnelItem> {
  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  const validPayload = parsePersonnelLifecyclePayload(payload);
  if (!validId || !validMemberId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/personnel/${encodeURIComponent(validMemberId)}`,
    {
      method: "DELETE",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspacePersonnelItem(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid personnel payload.");
  }
  return parsed;
}

async function fetchFieldPermissionsArray(
  url: string,
  init: RequestInit,
): Promise<readonly string[]> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }
  let raw: unknown = null;
  try {
    const text = await response.text();
    if (text.trim()) raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  if (!response.ok) {
    const obj =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    const code =
      typeof obj?.errorCode === "string"
        ? (obj.errorCode as WorkspaceErrorCode)
        : response.status === 401
          ? "UNAUTHENTICATED"
          : response.status === 403
            ? "FORBIDDEN"
            : response.status === 404
              ? "NOT_FOUND"
              : response.status === 409
                ? "CONFLICT"
                : response.status === 400
                  ? "VALIDATION_ERROR"
                  : response.status >= 500
                    ? "BACKEND_UNAVAILABLE"
                    : "UPSTREAM_ERROR";
    const detail = typeof obj?.detail === "string" ? obj.detail : undefined;
    throw new WorkspaceServiceError(code, response.status, detail);
  }
  const parsed = parseFieldPermissionsList(raw);
  if (!parsed) {
    throw new WorkspaceServiceError(
      "UPSTREAM_ERROR",
      502,
      "Invalid field permissions payload.",
    );
  }
  return parsed;
}

export async function fetchWorkspacePersonnelFieldPermissions(
  workspaceId: string,
  memberId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly string[]> {
  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  if (!validId || !validMemberId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  const url = `/api/workspaces/${encodeURIComponent(validId)}/personnel/${encodeURIComponent(validMemberId)}/field-permissions`;
  const init: RequestInit = {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: options?.signal,
  };
  if (options?.fetchImpl) {
    const res = await options.fetchImpl(url, init);
    const json: unknown = await res.json();
    const parsed = parseFieldPermissionsList(json);
    if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
    return parsed;
  }
  return fetchFieldPermissionsArray(url, init);
}

export async function updateWorkspacePersonnelFieldPermissions(
  workspaceId: string,
  memberId: string,
  payload: WorkspaceFieldPermissionsPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly string[]> {
  const validId = validateWorkspaceId(workspaceId);
  const validMemberId = validateWorkspaceId(memberId);
  const validPayload = parseFieldPermissionsPayload(payload);
  if (!validId || !validMemberId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_PAYLOAD");
  }
  const url = `/api/workspaces/${encodeURIComponent(validId)}/personnel/${encodeURIComponent(validMemberId)}/field-permissions`;
  const init: RequestInit = {
    method: "PUT",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    },
    body: JSON.stringify(validPayload),
    signal: options?.signal,
  };
  if (options?.fetchImpl) {
    const res = await options.fetchImpl(url, init);
    const json: unknown = await res.json();
    const parsed = parseFieldPermissionsList(json);
    if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502);
    return parsed;
  }
  return fetchFieldPermissionsArray(url, init);
}


// ============================================================================
// Step 11B: Workspace Ingestion Keys & Transactions API
// ============================================================================

export function parseWorkspaceIngestionKeyMetadata(
  raw: unknown,
): WorkspaceIngestionKeyMetadata | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = validateWorkspaceId(obj.id);
  const label =
    typeof obj.label === "string" && obj.label.trim() ? obj.label.trim() : null;
  const issuedAt =
    typeof obj.issuedAt === "string" && obj.issuedAt.trim()
      ? obj.issuedAt
      : null;
  const revokedAt =
    obj.revokedAt === null || obj.revokedAt === undefined
      ? null
      : typeof obj.revokedAt === "string" && obj.revokedAt.trim()
        ? obj.revokedAt
        : null;
  if (
    !id ||
    !label ||
    !issuedAt ||
    (obj.revokedAt !== null && obj.revokedAt !== undefined && revokedAt === null)
  ) {
    return null;
  }
  return { id, label, issuedAt, revokedAt };
}

export function parseWorkspaceIngestionKeysList(
  raw: unknown,
): WorkspaceIngestionKeyMetadata[] | null {
  if (!Array.isArray(raw)) return null;
  const items: WorkspaceIngestionKeyMetadata[] = [];
  for (const entry of raw) {
    const parsed = parseWorkspaceIngestionKeyMetadata(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

export function parseWorkspaceIngestionIssuedKey(
  raw: unknown,
): WorkspaceIngestionIssuedKey | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const metadata = parseWorkspaceIngestionKeyMetadata(obj.metadata);
  const apiKey =
    typeof obj.apiKey === "string" && obj.apiKey.trim() ? obj.apiKey : null;
  if (!metadata || !apiKey) return null;
  return { metadata, apiKey };
}

function parseIngestionKeyCreatePayload(
  raw: unknown,
): WorkspaceIngestionKeyCreatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "label") return null;
  }
  const label = typeof obj.label === "string" ? obj.label.trim() : "";
  if (!label || label.length > 120) return null;
  return { label };
}

function parseTransactionRevealPayload(
  raw: unknown,
): WorkspaceTransactionRevealPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "fields") return null;
  }
  if (!Array.isArray(obj.fields) || obj.fields.length === 0 || obj.fields.length > 100) {
    return null;
  }
  const fields: string[] = [];
  const seen = new Set<string>();
  for (const entry of obj.fields) {
    if (typeof entry !== "string" || !FIELD_NAME_REGEX.test(entry)) {
      return null;
    }
    if (!seen.has(entry)) {
      seen.add(entry);
      fields.push(entry);
    }
  }
  return { fields };
}

function parseTransactionsPage(
  raw: unknown,
): WorkspaceTransactionsPageResponse | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.items)) return null;
  const items: WorkspaceTransactionDetail[] = [];
  for (const entry of obj.items) {
    const parsed = parseWorkspaceTransactionDetail(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  if (
    typeof obj.page !== "number" ||
    typeof obj.size !== "number" ||
    typeof obj.totalElements !== "number" ||
    typeof obj.totalPages !== "number"
  ) {
    return null;
  }
  return {
    items,
    page: obj.page,
    size: obj.size,
    totalElements: obj.totalElements,
    totalPages: obj.totalPages,
  };
}

function parseTransactionRecoveryReceipt(
  raw: unknown,
): WorkspaceTransactionRecoveryReceipt | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = validateWorkspaceId(obj.id);
  const status =
    typeof obj.status === "string" && obj.status.trim() ? obj.status : null;
  const duplicate = typeof obj.duplicate === "boolean" ? obj.duplicate : null;
  const detection =
    obj.detection === null || obj.detection === undefined
      ? null
      : parseWorkspaceDetectionAttempt(obj.detection);
  if (
    !id ||
    !status ||
    duplicate === null ||
    (obj.detection !== null && obj.detection !== undefined && !detection)
  ) {
    return null;
  }
  return { id, status, duplicate, detection };
}

export type WorkspaceIngestionKeysListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly body: WorkspaceIngestionKeyMetadata[];
    }
  | ({ readonly ok: false } & BridgeResult);

export async function handleWorkspaceIngestionKeysListBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions,
): Promise<WorkspaceIngestionKeysListBridgeResult> {
  const { method, workspaceId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID"),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validId)}/ingestion-keys`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(
        upstreamRes.status,
        parsedUpstream.detail,
        secure,
      ),
    };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid ingestion keys response format.",
      ),
    };
  }

  const keys = parseWorkspaceIngestionKeysList(rawJson);
  if (!keys) {
    return {
      ok: false,
      ...workspaceErrorResult(
        502,
        "UPSTREAM_ERROR",
        "Invalid ingestion keys response format.",
      ),
    };
  }

  return { ok: true, status: 200, body: keys };
}

export async function handleWorkspaceIngestionKeyCreateBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & {
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  const { method, workspaceId, requestUrl, headers, readBodyText } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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
  if (!headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return workspaceErrorResult(401, "UNAUTHENTICATED");
  }

  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID");
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(await readBodyText());
  } catch {
    return workspaceErrorResult(400, "VALIDATION_ERROR");
  }

  const payload = parseIngestionKeyCreatePayload(rawJson);
  if (!payload) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_KEY_LABEL");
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/ingestion-keys`,
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      },
      fetchImpl,
    );
  } catch {
    return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
  }

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const issued = parseWorkspaceIngestionIssuedKey(parsedUpstream.json);
  if (!issued) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid issued key response format.",
    );
  }

  return {
    status: upstreamRes.status === 201 ? 201 : 200,
    body: issued as unknown as Record<string, unknown>,
  };
}

export async function handleWorkspaceIngestionKeyRevokeBridgeRequest(
  options: HandleWorkspaceDetailBridgeOptions & { readonly keyId: string },
): Promise<BridgeResult> {
  const { method, workspaceId, keyId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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

  const validId = validateWorkspaceId(workspaceId);
  const validKeyId = validateWorkspaceId(keyId);
  if (!validId || !validKeyId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_ID");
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
      `${buildWorkspaceDetailUpstreamPath(validId)}/ingestion-keys/${encodeURIComponent(validKeyId)}/revoke`,
      {
        method: "POST",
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

export async function handleTransactionsListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (parsedUrl) => {
      const validated = validateWorkspaceHistoryQuery({
        page: parsedUrl.searchParams.get("page"),
        size: parsedUrl.searchParams.get("size"),
      });
      if (!validated.ok) return { ok: false, detail: validated.detail };
      const params = new URLSearchParams({
        page: String(validated.query.page),
        size: String(validated.query.size),
      });
      return { ok: true, path: `/api/v1/transactions?${params.toString()}` };
    },
    (json) => {
      const parsed = parseTransactionsPage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid transactions list response format.",
  );
}

export async function handleTransactionRevealBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly transactionId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validTxId = validateWorkspaceId(options.transactionId);
      if (!validTxId) return { ok: false, detail: "INVALID_TRANSACTION_ID" };
      return {
        ok: true,
        path: `/api/v1/transactions/${encodeURIComponent(validTxId)}/reveal`,
      };
    },
    (json) => {
      if (!json || typeof json !== "object" || Array.isArray(json)) return null;
      return json;
    },
    "Invalid transaction reveal response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseTransactionRevealPayload(raw);
        if (!validated) throw new Error("INVALID_REVEAL_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleTransactionRecoverAiBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly transactionId: string },
): Promise<BridgeResult> {
  const { method, transactionId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "POST") {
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

  const validTxId = validateWorkspaceId(transactionId);
  if (!validTxId) {
    return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_TRANSACTION_ID");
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
      `/api/v1/transactions/${encodeURIComponent(validTxId)}/recover-ai`,
      {
        method: "POST",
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

  const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
  if (!upstreamRes.ok) {
    return mapUpstreamWorkspaceError(
      upstreamRes.status,
      parsedUpstream.detail,
      secure,
    );
  }

  const receipt = parseTransactionRecoveryReceipt(parsedUpstream.json);
  if (!receipt) {
    return workspaceErrorResult(
      502,
      "UPSTREAM_ERROR",
      "Invalid AI recovery receipt response format.",
    );
  }

  return {
    status: 200,
    body: receipt as unknown as Record<string, unknown>,
  };
}

export async function fetchWorkspaceIngestionKeys(
  workspaceId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceIngestionKeyMetadata[]> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  }
  const fetchFn = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchFn(
      `/api/workspaces/${encodeURIComponent(validId)}/ingestion-keys`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }
  let raw: unknown = null;
  try {
    const text = await response.text();
    if (text.trim()) raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  if (!response.ok) {
    const obj =
      raw && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    const code =
      typeof obj?.errorCode === "string"
        ? (obj.errorCode as WorkspaceErrorCode)
        : response.status === 401
          ? "UNAUTHENTICATED"
          : response.status === 403
            ? "FORBIDDEN"
            : response.status === 404
              ? "NOT_FOUND"
              : response.status >= 500
                ? "BACKEND_UNAVAILABLE"
                : "UPSTREAM_ERROR";
    const detail = typeof obj?.detail === "string" ? obj.detail : undefined;
    throw new WorkspaceServiceError(code, response.status, detail);
  }
  const parsed = parseWorkspaceIngestionKeysList(raw);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid ingestion keys payload.");
  }
  return parsed;
}

export async function createWorkspaceIngestionKey(
  workspaceId: string,
  payload: WorkspaceIngestionKeyCreatePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceIngestionIssuedKey> {
  const validId = validateWorkspaceId(workspaceId);
  const validPayload = parseIngestionKeyCreatePayload(payload);
  if (!validId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_KEY_LABEL");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/ingestion-keys`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceIngestionIssuedKey(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid issued key payload.");
  }
  return parsed;
}

export async function revokeWorkspaceIngestionKey(
  workspaceId: string,
  keyId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<void> {
  const validId = validateWorkspaceId(workspaceId);
  const validKeyId = validateWorkspaceId(keyId);
  if (!validId || !validKeyId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_ID");
  }
  await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/ingestion-keys/${encodeURIComponent(validKeyId)}/revoke`,
    {
      method: "POST",
      csrf: true,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
}

export async function fetchWorkspaceTransactions(
  page = 0,
  size = 20,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceTransactionsPageResponse> {
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
  });
  const data = await fetchWorkspaceBridgeJson(
    `/api/transactions?${params.toString()}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseTransactionsPage(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid transactions list payload.");
  }
  return parsed;
}

export async function revealWorkspaceTransactionFields(
  transactionId: string,
  payload: WorkspaceTransactionRevealPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<Record<string, unknown>> {
  const validTxId = validateWorkspaceId(transactionId);
  const validPayload = parseTransactionRevealPayload(payload);
  if (!validTxId || !validPayload) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_REVEAL_PAYLOAD");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/transactions/${encodeURIComponent(validTxId)}/reveal`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validPayload),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid transaction reveal payload.");
  }
  return data;
}

export async function recoverWorkspaceTransactionAi(
  transactionId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceTransactionRecoveryReceipt> {
  const validTxId = validateWorkspaceId(transactionId);
  if (!validTxId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_TRANSACTION_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/transactions/${encodeURIComponent(validTxId)}/recover-ai`,
    {
      method: "POST",
      csrf: true,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseTransactionRecoveryReceipt(data);
  if (!parsed) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid AI recovery receipt payload.");
  }
  return parsed;
}

export const MAX_CASE_TITLE_LENGTH = 255;
export const MAX_CASE_NOTE_LENGTH = 2000;
export const MAX_CASE_FINDINGS_LENGTH = 20000;

function isCaseConclusion(value: unknown): value is WorkspaceCaseConclusion {
  return (
    value === "CONFIRMED_FRAUD" ||
    value === "ABNORMAL_LEGITIMATE" ||
    value === "FALSE_ALERT" ||
    value === "INSUFFICIENT_EVIDENCE"
  );
}

function parseWorkspaceInvestigationCase(
  value: unknown,
): WorkspaceInvestigationCase | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.title !== "string" ||
    typeof r.description !== "string" ||
    typeof r.status !== "string" ||
    !r.status.trim() ||
    typeof r.createdBy !== "string" ||
    !uuidRegex.test(r.createdBy) ||
    (r.assignedTo !== null &&
      r.assignedTo !== undefined &&
      (typeof r.assignedTo !== "string" || !uuidRegex.test(r.assignedTo))) ||
    (r.conclusion !== null &&
      r.conclusion !== undefined &&
      !isCaseConclusion(r.conclusion)) ||
    !Array.isArray(r.alertIds) ||
    typeof r.createdAt !== "string" ||
    typeof r.updatedAt !== "string"
  ) {
    return null;
  }
  const alertIds: string[] = [];
  for (const id of r.alertIds) {
    if (typeof id !== "string" || !uuidRegex.test(id)) return null;
    alertIds.push(id);
  }
  return {
    id: r.id,
    version: r.version,
    title: r.title,
    description: r.description,
    status: r.status,
    createdBy: r.createdBy,
    assignedTo: r.assignedTo ?? null,
    conclusion: r.conclusion ?? null,
    alertIds,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

function parseWorkspaceInvestigationCasePage(
  value: unknown,
): WorkspaceInvestigationCasePageResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    !Array.isArray(r.items) ||
    typeof r.page !== "number" ||
    !Number.isSafeInteger(r.page) ||
    r.page < 0 ||
    typeof r.size !== "number" ||
    !Number.isSafeInteger(r.size) ||
    r.size < 1 ||
    typeof r.totalElements !== "number" ||
    !Number.isSafeInteger(r.totalElements) ||
    r.totalElements < 0 ||
    typeof r.totalPages !== "number" ||
    !Number.isSafeInteger(r.totalPages) ||
    r.totalPages < 0
  ) {
    return null;
  }
  const items: WorkspaceInvestigationCase[] = [];
  for (const entry of r.items) {
    const parsed = parseWorkspaceInvestigationCase(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return {
    items,
    page: r.page,
    size: r.size,
    totalElements: r.totalElements,
    totalPages: r.totalPages,
  };
}

export function parseWorkspaceCaseReportAttachment(
  value: unknown,
): WorkspaceCaseReportAttachment | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.fileName !== "string" ||
    !raw.fileName.trim() ||
    typeof raw.byteSize !== "number" ||
    !Number.isSafeInteger(raw.byteSize) ||
    raw.byteSize < 0
  ) {
    return null;
  }
  return {
    fileName: raw.fileName,
    byteSize: raw.byteSize,
  };
}

function parseWorkspaceCaseReport(value: unknown): WorkspaceCaseReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.number !== "number" ||
    !Number.isSafeInteger(r.number) ||
    r.number < 1 ||
    typeof r.submittedBy !== "string" ||
    !uuidRegex.test(r.submittedBy) ||
    typeof r.findings !== "string" ||
    !isCaseConclusion(r.proposedConclusion) ||
    typeof r.submittedAt !== "string"
  ) {
    return null;
  }
  let attachment: WorkspaceCaseReportAttachment | null = null;
  if (r.attachment !== undefined && r.attachment !== null) {
    const parsedAttachment = parseWorkspaceCaseReportAttachment(r.attachment);
    if (!parsedAttachment) return null;
    attachment = parsedAttachment;
  }
  return {
    id: r.id,
    number: r.number,
    submittedBy: r.submittedBy,
    findings: r.findings,
    proposedConclusion: r.proposedConclusion,
    submittedAt: r.submittedAt,
    attachment,
  };
}

function parseWorkspaceCaseInvestigatorList(
  value: unknown,
): readonly WorkspaceCaseInvestigator[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceCaseInvestigator[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const raw = entry as Record<string, unknown>;
    if (
      typeof raw.id !== "string" ||
      !uuidRegex.test(raw.id) ||
      typeof raw.displayName !== "string" ||
      !raw.displayName.trim()
    ) {
      return null;
    }
    items.push({ id: raw.id, displayName: raw.displayName });
  }
  return items;
}

function parseWorkspaceDetectionAlertList(
  value: unknown,
): readonly WorkspaceDetectionAlert[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceDetectionAlert[] = [];
  for (const entry of value) {
    const parsed = parseWorkspaceDetectionAlert(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

export const MAX_CASE_REPORT_ATTACHMENT_BYTES = 2 * 1024 * 1024;
export const MAX_CASE_REPORT_ATTACHMENT_NAME_LENGTH = 200;

export function validateWorkspaceCaseReportAttachmentFile(file: {
  readonly name: string;
  readonly size: number;
}): { readonly ok: true } | { readonly ok: false; readonly status: 400 | 413; readonly detail: string } {
  if (file.size > MAX_CASE_REPORT_ATTACHMENT_BYTES) {
    return { ok: false, status: 413, detail: "Document exceeds 2 MiB" };
  }
  const name = file.name;
  let hasControlChar = false;
  for (let i = 0; i < name.length; i += 1) {
    const code = name.charCodeAt(i);
    if (code < 32 || code === 127) {
      hasControlChar = true;
      break;
    }
  }
  if (
    !name ||
    name.length > MAX_CASE_REPORT_ATTACHMENT_NAME_LENGTH ||
    name.includes("/") ||
    name.includes("\\") ||
    hasControlChar ||
    !/^.+\.(pdf|docx|txt|png|jpe?g)$/i.test(name) ||
    file.size <= 0
  ) {
    return {
      ok: false,
      status: 400,
      detail: "Provide a named PDF, DOCX, TXT, PNG or JPEG document up to 2 MiB",
    };
  }
  return { ok: true };
}

function parseWorkspaceCaseReportList(
  value: unknown,
): readonly WorkspaceCaseReport[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceCaseReport[] = [];
  for (const entry of value) {
    const parsed = parseWorkspaceCaseReport(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

function parseWorkspaceCaseHistoryEvent(
  value: unknown,
): WorkspaceCaseHistoryEvent | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.actor !== "string" ||
    !uuidRegex.test(r.actor) ||
    typeof r.action !== "string" ||
    !r.action.trim() ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.note !== "string" ||
    typeof r.occurredAt !== "string"
  ) {
    return null;
  }
  return {
    id: r.id,
    actor: r.actor,
    action: r.action,
    version: r.version,
    note: r.note,
    occurredAt: r.occurredAt,
  };
}

function parseWorkspaceCaseHistoryList(
  value: unknown,
): readonly WorkspaceCaseHistoryEvent[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceCaseHistoryEvent[] = [];
  for (const entry of value) {
    const parsed = parseWorkspaceCaseHistoryEvent(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

function parseWorkspaceCaseCreatePayload(
  value: unknown,
): WorkspaceCaseCreatePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.title !== "string" ||
    !r.title.trim() ||
    r.title.trim().length > MAX_CASE_TITLE_LENGTH ||
    typeof r.description !== "string" ||
    !r.description.trim() ||
    r.description.trim().length > MAX_CASE_NOTE_LENGTH ||
    !Array.isArray(r.alertIds) ||
    r.alertIds.length < 1 ||
    r.alertIds.length > 100
  ) {
    return null;
  }
  const alertIds: string[] = [];
  for (const id of r.alertIds) {
    if (typeof id !== "string" || !uuidRegex.test(id)) return null;
    alertIds.push(id);
  }
  return {
    title: r.title.trim(),
    description: r.description.trim(),
    alertIds,
  };
}

function parseWorkspaceCaseAssignPayload(
  value: unknown,
): WorkspaceCaseAssignPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.investigatorId !== "string" ||
    !uuidRegex.test(r.investigatorId) ||
    typeof r.note !== "string" ||
    !r.note.trim() ||
    r.note.trim().length > MAX_CASE_NOTE_LENGTH
  ) {
    return null;
  }
  return {
    version: r.version,
    investigatorId: r.investigatorId,
    note: r.note.trim(),
  };
}

function parseWorkspaceCaseStartPayload(
  value: unknown,
): WorkspaceCaseStartPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.note !== "string" ||
    !r.note.trim() ||
    r.note.trim().length > MAX_CASE_NOTE_LENGTH
  ) {
    return null;
  }
  return {
    version: r.version,
    note: r.note.trim(),
  };
}

function parseWorkspaceCaseNotePayload(
  value: unknown,
): WorkspaceCaseNotePayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.findings !== "string" ||
    !r.findings.trim() ||
    r.findings.trim().length > MAX_CASE_FINDINGS_LENGTH ||
    !Array.isArray(r.transactionIds) ||
    r.transactionIds.length > 100
  ) {
    return null;
  }
  const transactionIds: string[] = [];
  for (const id of r.transactionIds) {
    if (typeof id !== "string" || !uuidRegex.test(id)) return null;
    transactionIds.push(id);
  }
  return {
    version: r.version,
    findings: r.findings.trim(),
    transactionIds,
  };
}

function parseWorkspaceCaseReportPayload(
  value: unknown,
): WorkspaceCaseReportPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.findings !== "string" ||
    !r.findings.trim() ||
    r.findings.trim().length > MAX_CASE_FINDINGS_LENGTH ||
    !isCaseConclusion(r.proposedConclusion)
  ) {
    return null;
  }
  return {
    version: r.version,
    findings: r.findings.trim(),
    proposedConclusion: r.proposedConclusion,
  };
}

function parseWorkspaceCaseReviewPayload(
  value: unknown,
): WorkspaceCaseReviewPayload | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.approved !== "boolean" ||
    typeof r.note !== "string" ||
    !r.note.trim() ||
    r.note.trim().length > MAX_CASE_NOTE_LENGTH
  ) {
    return null;
  }
  if (r.approved) {
    if (!isCaseConclusion(r.conclusion)) return null;
  } else if (r.conclusion !== null && r.conclusion !== undefined && !isCaseConclusion(r.conclusion)) {
    return null;
  }
  return {
    version: r.version,
    approved: r.approved,
    conclusion: r.approved ? (r.conclusion as WorkspaceCaseConclusion) : null,
    note: r.note.trim(),
  };
}

export async function handleWorkspaceCaseCreateBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly readBodyText: () => Promise<string> },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => ({ ok: true, path: "/api/v1/cases" }),
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid create case response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const parsedJson: unknown = JSON.parse(rawText);
        const payload = parseWorkspaceCaseCreatePayload(parsedJson);
        if (!payload) throw new Error("INVALID_CASE_CREATE_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceCaseListBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => resolveSubscriptionPageQuery(url, "/api/v1/cases"),
    (json) => {
      const parsed = parseWorkspaceInvestigationCasePage(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid cases list response format.",
  );
}

export async function handleWorkspaceCaseDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}` };
    },
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case detail response format.",
  );
}

export async function handleWorkspaceCaseAssignBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}/assignment` };
    },
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case assign response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const payload = parseWorkspaceCaseAssignPayload(JSON.parse(rawText));
        if (!payload) throw new Error("INVALID_CASE_ASSIGN_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceCaseStartBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}/start` };
    },
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case start response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const payload = parseWorkspaceCaseStartPayload(JSON.parse(rawText));
        if (!payload) throw new Error("INVALID_CASE_START_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceCaseNoteBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}/notes` };
    },
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case note response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const payload = parseWorkspaceCaseNotePayload(JSON.parse(rawText));
        if (!payload) throw new Error("INVALID_CASE_NOTE_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceCaseReportSubmitBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly readBodyText: () => Promise<string>;
    readonly readFormData?: () => Promise<FormData>;
  },
): Promise<BridgeResult> {
  const contentType = options.headers.get("content-type")?.trim().toLowerCase() ?? "";
  if (contentType.startsWith("multipart/form-data") && options.readFormData) {
    const { method, caseId, requestUrl, headers, readFormData } = options;
    const fetchImpl = options.fetchImpl ?? fetch;
    const env = options.env ?? process.env;

    if (method !== "POST") {
      return workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.");
    }
    const { origin, secure } = resolveExpectedOrigin(headers, requestUrl);
    const csrfCheck = verifySameOriginMutation(headers, origin);
    if (!csrfCheck.ok) {
      return workspaceErrorResult(403, "CSRF_REJECTED", csrfCheck.detail);
    }
    const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
    if (!token) {
      return workspaceErrorResult(401, "UNAUTHENTICATED");
    }
    const validId = validateWorkspaceId(caseId);
    if (!validId) {
      return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_ID");
    }

    let incomingForm: FormData;
    try {
      incomingForm = await readFormData();
    } catch {
      return workspaceErrorResult(400, "VALIDATION_ERROR", "Multipart form data is required.");
    }

    const reportEntry = incomingForm.get("report");
    let rawReportText = "";
    if (typeof reportEntry === "string") {
      rawReportText = reportEntry;
    } else if (reportEntry && typeof (reportEntry as Blob).text === "function") {
      rawReportText = await (reportEntry as Blob).text();
    } else {
      return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_REPORT_PAYLOAD");
    }

    let validatedReport: WorkspaceCaseReportPayload | null = null;
    try {
      validatedReport = parseWorkspaceCaseReportPayload(JSON.parse(rawReportText));
    } catch {
      validatedReport = null;
    }
    if (!validatedReport) {
      return workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_REPORT_PAYLOAD");
    }

    const fileEntry = incomingForm.get("file");
    if (!fileEntry || typeof fileEntry === "string") {
      return workspaceErrorResult(400, "VALIDATION_ERROR", "Provide a file in the 'file' multipart field.");
    }
    const fileName = typeof (fileEntry as File).name === "string" ? (fileEntry as File).name : "";
    const fileCheck = validateWorkspaceCaseReportAttachmentFile({
      name: fileName,
      size: fileEntry.size,
    });
    if (!fileCheck.ok) {
      return workspaceErrorResult(
        fileCheck.status,
        fileCheck.status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
        fileCheck.detail,
      );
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

    const upstreamForm = new FormData();
    upstreamForm.append(
      "report",
      new Blob([JSON.stringify(validatedReport)], { type: "application/json" }),
      "report.json",
    );
    upstreamForm.append("file", fileEntry, fileName);

    let upstreamRes: Response;
    try {
      upstreamRes = await callUpstream(
        baseUrl,
        `/api/v1/cases/${validId}/reports`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: upstreamForm,
        },
        fetchImpl,
      );
    } catch {
      return workspaceErrorResult(503, "BACKEND_UNAVAILABLE");
    }

    if (!upstreamRes.ok) {
      const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
      return mapUpstreamWorkspaceError(upstreamRes.status, parsedUpstream.detail, secure);
    }

    let json: unknown;
    try {
      json = await upstreamRes.json();
    } catch {
      return workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid case report response format.");
    }
    const parsed = parseWorkspaceCaseReport(json);
    if (!parsed) {
      return workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid case report response format.");
    }
    return {
      status: upstreamRes.status,
      body: parsed as unknown as Record<string, unknown>,
    };
  }

  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}/reports` };
    },
    (json) => {
      const parsed = parseWorkspaceCaseReport(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case report response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const payload = parseWorkspaceCaseReportPayload(JSON.parse(rawText));
        if (!payload) throw new Error("INVALID_CASE_REPORT_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export type WorkspaceCaseReportsListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly items: readonly WorkspaceCaseReport[];
      readonly setCookie?: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export async function handleWorkspaceCaseReportsListBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
): Promise<WorkspaceCaseReportsListBridgeResult> {
  return handleWorkspaceCaseArrayGet(options, (id) => `/api/v1/cases/${id}/reports`, parseWorkspaceCaseReportList, "Invalid case reports response format.");
}

export type WorkspaceCaseHistoryBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly items: readonly WorkspaceCaseHistoryEvent[];
      readonly setCookie?: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export async function handleWorkspaceCaseHistoryBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
): Promise<WorkspaceCaseHistoryBridgeResult> {
  return handleWorkspaceCaseArrayGet(options, (id) => `/api/v1/cases/${id}/history`, parseWorkspaceCaseHistoryList, "Invalid case history response format.");
}

async function handleWorkspaceCaseArrayGet<T>(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
  buildPath: (validId: string) => string,
  parser: (json: unknown) => readonly T[] | null,
  invalidMessage: string,
): Promise<
  | { readonly ok: true; readonly status: 200; readonly items: readonly T[]; readonly setCookie?: string }
  | ({ readonly ok: false } & BridgeResult)
> {
  const { method, caseId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return { ok: false, ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed.") };
  }
  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return { ok: false, ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected.") };
  }
  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  const validId = validateWorkspaceId(caseId);
  if (!validId) return { ok: false, ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_ID") };

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail) };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      buildPath(validId),
      {
        method: "GET",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return { ok: false, ...mapUpstreamWorkspaceError(upstreamRes.status, parsedUpstream.detail, secure) };
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamRes.json();
  } catch {
    return { ok: false, ...workspaceErrorResult(502, "UPSTREAM_ERROR", invalidMessage) };
  }

  const items = parser(rawJson);
  if (!items) {
    return { ok: false, ...workspaceErrorResult(502, "UPSTREAM_ERROR", invalidMessage) };
  }
  return { ok: true, status: 200, items };
}

export async function handleWorkspaceCaseReviewBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validId = validateWorkspaceId(options.caseId);
      if (!validId) return { ok: false, detail: "INVALID_CASE_ID" };
      return { ok: true, path: `/api/v1/cases/${validId}/review` };
    },
    (json) => {
      const parsed = parseWorkspaceInvestigationCase(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case review response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const rawText = await options.readBodyText();
        const payload = parseWorkspaceCaseReviewPayload(JSON.parse(rawText));
        if (!payload) throw new Error("INVALID_CASE_REVIEW_PAYLOAD");
        return JSON.stringify(payload);
      },
    },
  );
}

export async function handleWorkspaceCaseTransactionDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly transactionId: string;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validCaseId = validateWorkspaceId(options.caseId);
      const validTxId = validateWorkspaceId(options.transactionId);
      if (!validCaseId || !validTxId) return { ok: false, detail: "INVALID_CASE_OR_TX_ID" };
      return { ok: true, path: `/api/v1/cases/${validCaseId}/transactions/${validTxId}` };
    },
    (json) => {
      const parsed = parseWorkspaceTransactionDetail(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid case transaction detail response format.",
  );
}

export async function createWorkspaceCase(
  payload: WorkspaceCaseCreatePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validated = parseWorkspaceCaseCreatePayload(payload);
  if (!validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid create case payload.");
  const data = await fetchWorkspaceBridgeJson("/api/cases", {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid create case response payload.");
  return parsed;
}

export async function fetchWorkspaceCases(
  page = 0,
  size = 20,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCasePageResponse> {
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const data = await fetchWorkspaceBridgeJson(`/api/cases?page=${page}&size=${size}`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCasePage(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid cases list payload.");
  return parsed;
}

export async function fetchWorkspaceCaseDetail(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case detail payload.");
  return parsed;
}

export async function assignWorkspaceCase(
  caseId: string,
  payload: WorkspaceCaseAssignPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validId = validateWorkspaceId(caseId);
  const validated = parseWorkspaceCaseAssignPayload(payload);
  if (!validId || !validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid assign case payload.");
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}/assignment`, {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid assign case payload.");
  return parsed;
}

export async function startWorkspaceCase(
  caseId: string,
  payload: WorkspaceCaseStartPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validId = validateWorkspaceId(caseId);
  const validated = parseWorkspaceCaseStartPayload(payload);
  if (!validId || !validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid start case payload.");
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}/start`, {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid start case payload.");
  return parsed;
}

export async function saveWorkspaceCaseNote(
  caseId: string,
  payload: WorkspaceCaseNotePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validId = validateWorkspaceId(caseId);
  const validated = parseWorkspaceCaseNotePayload(payload);
  if (!validId || !validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid case note payload.");
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}/notes`, {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case note response.");
  return parsed;
}

export async function submitWorkspaceCaseReport(
  caseId: string,
  payload: WorkspaceCaseReportPayload,
  options?: {
    readonly file?: File | null;
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<WorkspaceCaseReport> {
  const validId = validateWorkspaceId(caseId);
  const validated = parseWorkspaceCaseReportPayload(payload);
  if (!validId || !validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid case report payload.");
  let body: string | FormData = JSON.stringify(validated);
  if (options?.file) {
    const fileCheck = validateWorkspaceCaseReportAttachmentFile(options.file);
    if (!fileCheck.ok) {
      throw new WorkspaceServiceError(
        fileCheck.status === 413 ? "PAYLOAD_TOO_LARGE" : "VALIDATION_ERROR",
        fileCheck.status,
        fileCheck.detail,
      );
    }
    const form = new FormData();
    form.append(
      "report",
      new Blob([JSON.stringify(validated)], { type: "application/json" }),
      "report.json",
    );
    form.append("file", options.file, options.file.name);
    body = form;
  }
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}/reports`, {
    method: "POST",
    csrf: true,
    body,
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceCaseReport(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case report response.");
  return parsed;
}

export async function fetchWorkspaceCaseReports(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceCaseReport[]> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const data = await fetchWorkspaceBridgeJsonValue(`/api/cases/${encodeURIComponent(validId)}/reports`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceCaseReportList(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case reports payload.");
  return parsed;
}

export async function reviewWorkspaceCase(
  caseId: string,
  payload: WorkspaceCaseReviewPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceInvestigationCase> {
  const validId = validateWorkspaceId(caseId);
  const validated = parseWorkspaceCaseReviewPayload(payload);
  if (!validId || !validated) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid case review payload.");
  const data = await fetchWorkspaceBridgeJson(`/api/cases/${encodeURIComponent(validId)}/review`, {
    method: "POST",
    csrf: true,
    body: JSON.stringify(validated),
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceInvestigationCase(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case review response.");
  return parsed;
}

export async function fetchWorkspaceCaseHistory(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceCaseHistoryEvent[]> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const data = await fetchWorkspaceBridgeJsonValue(`/api/cases/${encodeURIComponent(validId)}/history`, {
    signal: options?.signal,
    fetchImpl: options?.fetchImpl,
  });
  const parsed = parseWorkspaceCaseHistoryList(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case history payload.");
  return parsed;
}

export async function fetchWorkspaceCaseTransactionDetail(
  caseId: string,
  transactionId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceTransactionDetail> {
  const validCaseId = validateWorkspaceId(caseId);
  const validTxId = validateWorkspaceId(transactionId);
  if (!validCaseId || !validTxId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_OR_TX_ID");
  const data = await fetchWorkspaceBridgeJson(
    `/api/cases/${encodeURIComponent(validCaseId)}/transactions/${encodeURIComponent(validTxId)}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceTransactionDetail(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case transaction detail payload.");
  return parsed;
}

export async function handleWorkspaceCaseInvestigatorsBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
) {
  return handleWorkspaceCaseArrayGet(
    options,
    (id) => `/api/v1/cases/${id}/investigators`,
    parseWorkspaceCaseInvestigatorList,
    "Invalid case investigators response format.",
  );
}

export async function handleWorkspaceCaseAlertsBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
) {
  return handleWorkspaceCaseArrayGet(
    options,
    (id) => `/api/v1/cases/${id}/alerts`,
    parseWorkspaceDetectionAlertList,
    "Invalid case alerts response format.",
  );
}

export async function handleWorkspaceCaseTransactionRevealBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly transactionId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validCaseId = validateWorkspaceId(options.caseId);
      const validTxId = validateWorkspaceId(options.transactionId);
      if (!validCaseId || !validTxId) return { ok: false, detail: "INVALID_CASE_OR_TX_ID" };
      return {
        ok: true,
        path: `/api/v1/cases/${encodeURIComponent(validCaseId)}/transactions/${encodeURIComponent(validTxId)}/reveal`,
      };
    },
    (json) => {
      if (!json || typeof json !== "object" || Array.isArray(json)) return null;
      return json;
    },
    "Invalid case transaction reveal response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseTransactionRevealPayload(raw);
        if (!validated) throw new Error("INVALID_REVEAL_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

async function handleWorkspaceAuthenticatedBinaryGet(
  options: HandleWorkspaceBridgeOptions & {
    readonly upstreamPath: string;
    readonly defaultContentType: string;
    readonly acceptHeader: string;
    readonly contentDisposition: string;
    readonly readErrorMessage: string;
    readonly preserveCsvContentType?: boolean;
  },
): Promise<WorkspaceDocumentDownloadBridgeResult> {
  const { method, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }

  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }

  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      options.upstreamPath,
      {
        method: "GET",
        headers: {
          Accept: options.acceptHeader,
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(upstreamRes.status, parsedUpstream.detail, secure),
    };
  }

  let bytes: ArrayBuffer;
  try {
    bytes = await upstreamRes.arrayBuffer();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", options.readErrorMessage),
    };
  }

  const rawContentType = upstreamRes.headers.get("content-type")?.trim() || "";
  const contentType =
    options.preserveCsvContentType && rawContentType.toLowerCase().startsWith("text/csv")
      ? rawContentType
      : options.defaultContentType;

  return {
    ok: true,
    status: 200,
    bytes,
    contentType,
    contentDisposition: options.contentDisposition,
    contentTypeOptions: "nosniff",
  };
}

export async function handleWorkspaceCaseCsvExportBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly caseId: string },
): Promise<WorkspaceDocumentDownloadBridgeResult> {
  const validCaseId = validateWorkspaceId(options.caseId);
  if (!validCaseId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_ID"),
    };
  }
  return handleWorkspaceAuthenticatedBinaryGet({
    ...options,
    upstreamPath: `/api/v1/reporting/cases/${encodeURIComponent(validCaseId)}/export.csv`,
    acceptHeader: "text/csv, application/json",
    defaultContentType: "text/csv; charset=utf-8",
    preserveCsvContentType: true,
    contentDisposition: `attachment; filename="case-${validCaseId}.csv"`,
    readErrorMessage: "Unable to read case CSV export bytes.",
  });
}

export async function handleWorkspaceCaseReportAttachmentDownloadBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly caseId: string;
    readonly reportId: string;
  },
): Promise<WorkspaceDocumentDownloadBridgeResult> {
  const validCaseId = validateWorkspaceId(options.caseId);
  const validReportId = validateWorkspaceId(options.reportId);
  if (!validCaseId || !validReportId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_CASE_OR_REPORT_ID"),
    };
  }
  return handleWorkspaceAuthenticatedBinaryGet({
    ...options,
    upstreamPath: `/api/v1/cases/${encodeURIComponent(validCaseId)}/reports/${encodeURIComponent(validReportId)}/attachment/content`,
    acceptHeader: "application/octet-stream, application/json",
    defaultContentType: "application/octet-stream",
    contentDisposition: `attachment; filename="report-${validReportId}"`,
    readErrorMessage: "Unable to read report attachment bytes.",
  });
}

export async function fetchWorkspaceCaseInvestigators(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceCaseInvestigator[]> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const data = await fetchWorkspaceBridgeJsonValue(
    `/api/cases/${encodeURIComponent(validId)}/investigators`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceCaseInvestigatorList(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case investigators payload.");
  return parsed;
}

export async function fetchWorkspaceCaseAlerts(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceDetectionAlert[]> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const data = await fetchWorkspaceBridgeJsonValue(
    `/api/cases/${encodeURIComponent(validId)}/alerts`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceDetectionAlertList(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case alerts payload.");
  return parsed;
}

export async function revealWorkspaceCaseTransactionFields(
  caseId: string,
  transactionId: string,
  payload: WorkspaceTransactionRevealPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<Readonly<Record<string, unknown>>> {
  const validCaseId = validateWorkspaceId(caseId);
  const validTxId = validateWorkspaceId(transactionId);
  const validated = parseTransactionRevealPayload(payload);
  if (!validCaseId || !validTxId || !validated) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid case transaction reveal payload.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/cases/${encodeURIComponent(validCaseId)}/transactions/${encodeURIComponent(validTxId)}/reveal`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid case transaction reveal response.");
  }
  return data;
}

export async function downloadWorkspaceCaseCsv(
  caseId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<{ readonly blob: Blob; readonly filename: string }> {
  const validId = validateWorkspaceId(caseId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_ID");
  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(`/api/reporting/cases/${encodeURIComponent(validId)}/export.csv`, {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503, "Network error while exporting case CSV.");
  }
  if (!response.ok) {
    let body: WorkspaceApiErrorBody | null = null;
    try {
      const text = await response.text();
      body = text ? (JSON.parse(text) as WorkspaceApiErrorBody) : null;
    } catch {
      body = null;
    }
    throw new WorkspaceServiceError(
      body?.errorCode ?? (response.status === 404 ? "NOT_FOUND" : "UPSTREAM_ERROR"),
      response.status,
      body?.detail ?? `Case CSV export failed (${response.status}).`,
    );
  }
  const blob = await response.blob();
  return { blob, filename: `case-${validId}.csv` };
}

export async function downloadWorkspaceCaseReportAttachment(
  caseId: string,
  reportId: string,
  preferredFileName?: string | null,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<{ readonly blob: Blob; readonly filename: string }> {
  const validCaseId = validateWorkspaceId(caseId);
  const validReportId = validateWorkspaceId(reportId);
  if (!validCaseId || !validReportId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_CASE_OR_REPORT_ID");
  }
  const fetchImpl = options?.fetchImpl ?? fetch;
  let response: Response;
  try {
    response = await fetchImpl(
      `/api/cases/${encodeURIComponent(validCaseId)}/reports/${encodeURIComponent(validReportId)}/attachment/content`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503, "Network error while downloading report attachment.");
  }
  if (!response.ok) {
    let body: WorkspaceApiErrorBody | null = null;
    try {
      const text = await response.text();
      body = text ? (JSON.parse(text) as WorkspaceApiErrorBody) : null;
    } catch {
      body = null;
    }
    throw new WorkspaceServiceError(
      body?.errorCode ?? (response.status === 404 ? "NOT_FOUND" : "UPSTREAM_ERROR"),
      response.status,
      body?.detail ?? `Attachment download failed (${response.status}).`,
    );
  }
  const blob = await response.blob();
  const safeName = preferredFileName?.trim()
    ? preferredFileName.trim().replace(/[/\\]/g, "_")
    : `report-${validReportId}`;
  return { blob, filename: safeName };
}

export const MAX_WOOCOMMERCE_LABEL_LENGTH = 120;
export const MAX_WOOCOMMERCE_SOURCE_URL_LENGTH = 500;

function isValidWooCommerceShopSourceUrlInput(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_WOOCOMMERCE_SOURCE_URL_LENGTH) {
    return false;
  }
  try {
    const uri = new URL(trimmed);
    if (!uri.hostname || uri.username || uri.password || uri.search || uri.hash) {
      return false;
    }
    if (uri.protocol === "https:") return true;
    if (uri.protocol === "http:") {
      const host = uri.hostname.toLowerCase();
      return (
        host === "localhost" ||
        host === "127.0.0.1" ||
        host === "[::1]" ||
        host === "::1" ||
        host === "host.docker.internal"
      );
    }
    return false;
  } catch {
    return false;
  }
}

export function parseWorkspaceWooCommerceCreatePayload(
  raw: unknown,
): WorkspaceWooCommerceCreatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "label" && key !== "sourceUrl") return null;
  }
  if (typeof obj.label !== "string" || typeof obj.sourceUrl !== "string") {
    return null;
  }
  const label = obj.label.trim();
  const sourceUrl = obj.sourceUrl.trim();
  if (!label || label.length > MAX_WOOCOMMERCE_LABEL_LENGTH) return null;
  if (!isValidWooCommerceShopSourceUrlInput(sourceUrl)) return null;
  return { label, sourceUrl };
}

export function parseWorkspaceWooCommerceStatusPayload(
  raw: unknown,
): WorkspaceWooCommerceStatusPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version" && key !== "enabled") return null;
  }
  if (
    typeof obj.version !== "number" ||
    !Number.isSafeInteger(obj.version) ||
    obj.version < 0 ||
    typeof obj.enabled !== "boolean"
  ) {
    return null;
  }
  return { version: obj.version, enabled: obj.enabled };
}

export function parseWorkspaceWooCommerceRotatePayload(
  raw: unknown,
): WorkspaceWooCommerceRotatePayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key !== "version") return null;
  }
  if (
    typeof obj.version !== "number" ||
    !Number.isSafeInteger(obj.version) ||
    obj.version < 0
  ) {
    return null;
  }
  return { version: obj.version };
}

export function parseWorkspaceWooCommerceConnection(
  value: unknown,
): WorkspaceWooCommerceConnection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (
    typeof r.id !== "string" ||
    !uuidRegex.test(r.id) ||
    typeof r.workspaceId !== "string" ||
    !uuidRegex.test(r.workspaceId) ||
    typeof r.label !== "string" ||
    typeof r.sourceUrl !== "string" ||
    typeof r.webhookUrl !== "string" ||
    typeof r.version !== "number" ||
    !Number.isSafeInteger(r.version) ||
    r.version < 0 ||
    typeof r.enabled !== "boolean" ||
    typeof r.state !== "string" ||
    !r.state.trim() ||
    typeof r.createdBy !== "string" ||
    !uuidRegex.test(r.createdBy) ||
    typeof r.createdAt !== "string" ||
    typeof r.updatedAt !== "string" ||
    (r.lastPingAt !== null && typeof r.lastPingAt !== "string") ||
    (r.verifiedAt !== null && typeof r.verifiedAt !== "string") ||
    (r.lastReceivedAt !== null && typeof r.lastReceivedAt !== "string") ||
    (r.lastOutcome !== null && typeof r.lastOutcome !== "string")
  ) {
    return null;
  }
  return {
    id: r.id,
    workspaceId: r.workspaceId,
    label: r.label,
    sourceUrl: r.sourceUrl,
    webhookUrl: r.webhookUrl,
    version: r.version,
    enabled: r.enabled,
    state: r.state as WorkspaceWooCommerceConnectionState,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    lastPingAt: r.lastPingAt,
    verifiedAt: r.verifiedAt,
    lastReceivedAt: r.lastReceivedAt,
    lastOutcome: r.lastOutcome,
  };
}

export function parseWorkspaceWooCommerceConnectionList(
  value: unknown,
): readonly WorkspaceWooCommerceConnection[] | null {
  if (!Array.isArray(value)) return null;
  const items: WorkspaceWooCommerceConnection[] = [];
  for (const entry of value) {
    const parsed = parseWorkspaceWooCommerceConnection(entry);
    if (!parsed) return null;
    items.push(parsed);
  }
  return items;
}

export function parseWorkspaceWooCommerceIssuedSecret(
  value: unknown,
): WorkspaceWooCommerceIssuedSecret | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  const connection = parseWorkspaceWooCommerceConnection(r.connection);
  if (!connection || typeof r.secret !== "string" || !r.secret.trim()) {
    return null;
  }
  return { connection, secret: r.secret };
}

export type WorkspaceWooCommerceConnectionsListBridgeResult =
  | {
      readonly ok: true;
      readonly status: 200;
      readonly items: readonly WorkspaceWooCommerceConnection[];
      readonly setCookie?: string;
    }
  | ({ readonly ok: false } & BridgeResult);

export async function handleWorkspaceWooCommerceConnectionsListBridgeRequest(
  options: HandleWorkspaceBridgeOptions & { readonly workspaceId: string },
): Promise<WorkspaceWooCommerceConnectionsListBridgeResult> {
  const { method, workspaceId, requestUrl, headers } = options;
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  if (method !== "GET") {
    return {
      ok: false,
      ...workspaceErrorResult(405, "VALIDATION_ERROR", "Method not allowed."),
    };
  }
  const fetchSite = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return {
      ok: false,
      ...workspaceErrorResult(403, "FORBIDDEN", "Cross-site request rejected."),
    };
  }
  const { secure } = resolveExpectedOrigin(headers, requestUrl);
  const token = extractAuthTokenFromCookieHeader(headers.get("cookie"));
  if (!token) {
    return { ok: false, ...workspaceErrorResult(401, "UNAUTHENTICATED") };
  }
  const validWorkspaceId = validateWorkspaceId(workspaceId);
  if (!validWorkspaceId) {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "INVALID_WORKSPACE_ID"),
    };
  }

  let page = 0;
  let size = 20;
  try {
    const parsedUrl = new URL(requestUrl);
    const pageRaw = parsedUrl.searchParams.get("page");
    const sizeRaw = parsedUrl.searchParams.get("size");
    if (pageRaw !== null) {
      if (!/^\d+$/.test(pageRaw)) throw new Error("INVALID_PAGINATION");
      page = Number(pageRaw);
    }
    if (sizeRaw !== null) {
      if (!/^\d+$/.test(sizeRaw)) throw new Error("INVALID_PAGINATION");
      size = Number(sizeRaw);
    }
    if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
      throw new Error("INVALID_PAGINATION");
    }
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(400, "VALIDATION_ERROR", "Invalid pagination query."),
    };
  }

  let baseUrl: string;
  try {
    baseUrl = resolveBackendBaseUrl(env);
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return {
        ok: false,
        ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE", err.detail),
      };
    }
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await callUpstream(
      baseUrl,
      `${buildWorkspaceDetailUpstreamPath(validWorkspaceId)}/woocommerce-connections?page=${page}&size=${size}`,
      {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
        },
      },
      fetchImpl,
    );
  } catch {
    return { ok: false, ...workspaceErrorResult(503, "BACKEND_UNAVAILABLE") };
  }

  if (!upstreamRes.ok) {
    const parsedUpstream = await parseUpstreamJsonOrText(upstreamRes);
    return {
      ok: false,
      ...mapUpstreamWorkspaceError(upstreamRes.status, parsedUpstream.detail, secure),
    };
  }

  let json: unknown;
  try {
    json = await upstreamRes.json();
  } catch {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid WooCommerce connections response format."),
    };
  }
  const items = parseWorkspaceWooCommerceConnectionList(json);
  if (!items) {
    return {
      ok: false,
      ...workspaceErrorResult(502, "UPSTREAM_ERROR", "Invalid WooCommerce connections response format."),
    };
  }
  return { ok: true, status: 200, items };
}

export async function handleWorkspaceWooCommerceConnectionDetailBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly workspaceId: string;
    readonly connectionId: string;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWsId = validateWorkspaceId(options.workspaceId);
      const validConnId = validateWorkspaceId(options.connectionId);
      if (!validWsId || !validConnId) {
        return { ok: false, detail: "INVALID_WORKSPACE_OR_CONNECTION_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceWooCommerceConnection(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid WooCommerce connection detail response format.",
  );
}

export async function handleWorkspaceWooCommerceConnectionCreateBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly workspaceId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWsId = validateWorkspaceId(options.workspaceId);
      if (!validWsId) return { ok: false, detail: "INVALID_WORKSPACE_ID" };
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWsId)}/woocommerce-connections`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceWooCommerceIssuedSecret(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid WooCommerce connection creation response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseWorkspaceWooCommerceCreatePayload(raw);
        if (!validated) throw new Error("INVALID_WOOCOMMERCE_CREATE_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleWorkspaceWooCommerceConnectionStatusBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly workspaceId: string;
    readonly connectionId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWsId = validateWorkspaceId(options.workspaceId);
      const validConnId = validateWorkspaceId(options.connectionId);
      if (!validWsId || !validConnId) {
        return { ok: false, detail: "INVALID_WORKSPACE_OR_CONNECTION_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}/status`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceWooCommerceConnection(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid WooCommerce connection status response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseWorkspaceWooCommerceStatusPayload(raw);
        if (!validated) throw new Error("INVALID_WOOCOMMERCE_STATUS_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function handleWorkspaceWooCommerceConnectionRotateSecretBridgeRequest(
  options: HandleWorkspaceBridgeOptions & {
    readonly workspaceId: string;
    readonly connectionId: string;
    readonly readBodyText: () => Promise<string>;
  },
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    () => {
      const validWsId = validateWorkspaceId(options.workspaceId);
      const validConnId = validateWorkspaceId(options.connectionId);
      if (!validWsId || !validConnId) {
        return { ok: false, detail: "INVALID_WORKSPACE_OR_CONNECTION_ID" };
      }
      return {
        ok: true,
        path: `${buildWorkspaceDetailUpstreamPath(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}/rotate-secret`,
      };
    },
    (json) => {
      const parsed = parseWorkspaceWooCommerceIssuedSecret(json);
      return parsed ? (parsed as unknown as Record<string, unknown>) : null;
    },
    "Invalid WooCommerce rotate secret response format.",
    {
      method: "POST",
      readBodyText: async () => {
        const raw = JSON.parse(await options.readBodyText());
        const validated = parseWorkspaceWooCommerceRotatePayload(raw);
        if (!validated) throw new Error("INVALID_WOOCOMMERCE_ROTATE_PAYLOAD");
        return JSON.stringify(validated);
      },
    },
  );
}

export async function fetchWorkspaceWooCommerceConnections(
  workspaceId: string,
  page = 0,
  size = 20,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<readonly WorkspaceWooCommerceConnection[]> {
  const validId = validateWorkspaceId(workspaceId);
  if (!validId) throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_ID");
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 100) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid pagination query.");
  }
  const fetchImpl = options?.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(
      `/api/workspaces/${encodeURIComponent(validId)}/woocommerce-connections?page=${page}&size=${size}`,
      {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: options?.signal,
      },
    );
  } catch (err) {
    if (isAbortError(err)) throw err;
    throw new WorkspaceServiceError("BACKEND_UNAVAILABLE", 503);
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw toWorkspaceServiceErrorFromJson(res.status, body);
  }
  const parsed = parseWorkspaceWooCommerceConnectionList(body);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid WooCommerce connections payload.");
  return parsed;
}

export async function fetchWorkspaceWooCommerceConnectionDetail(
  workspaceId: string,
  connectionId: string,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceWooCommerceConnection> {
  const validWsId = validateWorkspaceId(workspaceId);
  const validConnId = validateWorkspaceId(connectionId);
  if (!validWsId || !validConnId) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "INVALID_WORKSPACE_OR_CONNECTION_ID");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}`,
    { signal: options?.signal, fetchImpl: options?.fetchImpl },
  );
  const parsed = parseWorkspaceWooCommerceConnection(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid WooCommerce connection detail payload.");
  return parsed;
}

export async function createWorkspaceWooCommerceConnection(
  workspaceId: string,
  payload: WorkspaceWooCommerceCreatePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceWooCommerceIssuedSecret> {
  const validId = validateWorkspaceId(workspaceId);
  const validated = parseWorkspaceWooCommerceCreatePayload(payload);
  if (!validId || !validated) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid WooCommerce connection create payload.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validId)}/woocommerce-connections`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceWooCommerceIssuedSecret(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid WooCommerce connection create response.");
  return parsed;
}

export async function updateWorkspaceWooCommerceConnectionStatus(
  workspaceId: string,
  connectionId: string,
  payload: WorkspaceWooCommerceStatusPayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceWooCommerceConnection> {
  const validWsId = validateWorkspaceId(workspaceId);
  const validConnId = validateWorkspaceId(connectionId);
  const validated = parseWorkspaceWooCommerceStatusPayload(payload);
  if (!validWsId || !validConnId || !validated) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid WooCommerce connection status payload.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}/status`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceWooCommerceConnection(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid WooCommerce connection status response.");
  return parsed;
}

export async function rotateWorkspaceWooCommerceConnectionSecret(
  workspaceId: string,
  connectionId: string,
  payload: WorkspaceWooCommerceRotatePayload,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<WorkspaceWooCommerceIssuedSecret> {
  const validWsId = validateWorkspaceId(workspaceId);
  const validConnId = validateWorkspaceId(connectionId);
  const validated = parseWorkspaceWooCommerceRotatePayload(payload);
  if (!validWsId || !validConnId || !validated) {
    throw new WorkspaceServiceError("VALIDATION_ERROR", 400, "Invalid WooCommerce rotate secret payload.");
  }
  const data = await fetchWorkspaceBridgeJson(
    `/api/workspaces/${encodeURIComponent(validWsId)}/woocommerce-connections/${encodeURIComponent(validConnId)}/rotate-secret`,
    {
      method: "POST",
      csrf: true,
      body: JSON.stringify(validated),
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    },
  );
  const parsed = parseWorkspaceWooCommerceIssuedSecret(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid WooCommerce rotate secret response.");
  return parsed;
}

export interface VnpayPaymentReturn {
  readonly purchaseId: string;
  readonly status: string;
  readonly entitlementApplied: boolean;
}

function parseVnpayPaymentReturn(raw: unknown): VnpayPaymentReturn | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.purchaseId !== "string" || !validateWorkspaceId(value.purchaseId)
      || typeof value.status !== "string"
      || !["PENDING", "PAID", "CANCELLED", "FAILED"].includes(value.status)
      || typeof value.entitlementApplied !== "boolean"
      || value.entitlementApplied !== (value.status === "PAID")) return null;
  return { purchaseId: value.purchaseId, status: value.status, entitlementApplied: value.entitlementApplied };
}

export async function handleVnpayReturnBridgeRequest(
  options: HandleWorkspaceBridgeOptions,
): Promise<BridgeResult> {
  return executeAuthenticatedWorkspaceUpstreamGet(
    options,
    (url) => {
      const params = new URLSearchParams();
      for (const [key, value] of url.searchParams) {
        if (key.startsWith("vnp_")) params.append(key, value);
      }
      if (!params.has("vnp_TxnRef") || !params.has("vnp_SecureHash") || params.toString().length > 8192)
        return { ok: false, detail: "Invalid payment return parameters." };
      return { ok: true, path: `/api/v1/payments/vnpay/return?${params}` };
    },
    (json) => {
      const parsed = parseVnpayPaymentReturn(json);
      return parsed ? { ...parsed } : null;
    },
    "Invalid payment confirmation response.",
  );
}

export async function confirmVnpayReturn(
  params: URLSearchParams,
  options?: { readonly signal?: AbortSignal; readonly fetchImpl?: typeof fetch },
): Promise<VnpayPaymentReturn> {
  const signed = new URLSearchParams();
  for (const [key, value] of params) {
    if (key.startsWith("vnp_")) signed.append(key, value);
  }
  const data = await fetchWorkspaceBridgeJson(`/api/payments/vnpay/return?${signed}`, options);
  const parsed = parseVnpayPaymentReturn(data);
  if (!parsed) throw new WorkspaceServiceError("UPSTREAM_ERROR", 502, "Invalid payment confirmation response.");
  return parsed;
}
