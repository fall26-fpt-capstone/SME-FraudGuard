"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  Globe,
  History,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  User,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { TranslationKey } from "@/config/translations";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { buildEnterpriseLoginUrl } from "@/utils/enterprise-login-url";
import { ActionConfirmDialog, type ConfirmChangeItem } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import { WorkspaceCreateModal } from "./WorkspaceCreateModal";
import { WorkspaceConfigurationDraftPanel } from "./WorkspaceConfigurationDraftPanel";
import { WorkspaceDocumentsPanel } from "./WorkspaceDocumentsPanel";
import { WorkspaceSubdomainCheckModal } from "./WorkspaceSubdomainCheckModal";
import { WorkspaceWooCommerceConnectionsPanel } from "./WorkspaceWooCommerceConnectionsPanel";
import type {
  NormalizedWorkspaceEligibleStaffQuery,
  NormalizedWorkspaceHistoryQuery,
  NormalizedWorkspaceListQuery,
  NormalizedWorkspaceStaffAssignmentsQuery,
  WorkspaceAssignStaffPayload,
  WorkspaceDirectoryItem,
  WorkspaceEligibleStaffItem,
  WorkspaceEligibleStaffPageResponse,
  WorkspaceEligibleStaffQuery,
  WorkspaceHistoryItem,
  WorkspaceHistoryPageResponse,
  WorkspaceHistoryQuery,
  WorkspaceListQuery,
  WorkspaceMetadataUpdatePayload,
  WorkspacePageResponse,
  WorkspaceRemoveStaffPayload,
  WorkspaceSpecificationCreatePayload,
  WorkspaceSpecificationItem,
  WorkspaceSpecificationUpdatePayload,
  WorkspaceStaffAssignmentItem,
  WorkspaceStaffAssignmentPageResponse,
  WorkspaceStaffAssignmentResult,
  WorkspaceStaffAssignmentsQuery,
  WorkspaceCreatePayload,
  WorkspacePersonnelCreatePayload,
  WorkspacePersonnelItem,
  WorkspaceProvisionablePersonnelRole,
  WorkspaceProvisionedResponse,
  WorkspaceReplaceAdministratorPayload,
  WorkspaceSetupDeliveryPayload,
  WorkspaceSubdomainCheckResult,
} from "@/types/workspace";
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  MAX_ADMIN_DELIVERY_EMAIL_LENGTH,
  MAX_ADMIN_NAME_LENGTH,
  MAX_ADMIN_USERNAME_LENGTH,
  MAX_CONFIRMATION_REFERENCE_LENGTH,
  MAX_CONTACT_EMAIL_LENGTH,
  MAX_CONTACT_NAME_LENGTH,
  MAX_CONTACT_PHONE_LENGTH,
  MAX_ENTERPRISE_NAME_LENGTH,
  MAX_REQUESTER_LENGTH,
  MAX_SPECIFICATION_FIELD_LENGTH,
  MAX_WORKSPACE_SEARCH_LENGTH,
  type WorkspaceMetadataField,
  type WorkspaceMetadataValidationCode,
  type WorkspacePersonnelCreateField,
  type WorkspacePersonnelCreateValidationCode,
  type WorkspaceSpecificationField,
  type WorkspaceSpecificationValidationCode,
  WorkspaceServiceError,
  assignWorkspaceStaff,
  classifyWorkspaceConflict,
  classifyWorkspaceSpecificationNotFound,
  createWorkspacePersonnel,
  createWorkspaceSpecification,
  deliverWorkspacePersonnelSetup,
  fetchWorkspaceDetail,
  fetchWorkspaceEligibleStaff,
  fetchWorkspaceHistory,
  fetchWorkspacePage,
  fetchWorkspacePersonnel,
  fetchWorkspaceSpecification,
  fetchWorkspaceSpecificationHistory,
  fetchWorkspaceStaffAssignments,
  removeWorkspaceStaff,
  requestWorkspacePersonnelSetup,
  updateWorkspaceMetadata,
  updateWorkspaceSpecification,
  replaceWorkspaceAdministrator,
  validateWorkspaceMetadataInput,
  validateWorkspacePersonnelCreateInput,
  validateWorkspaceSpecificationCreateInput,
  createWorkspace,
  fetchWorkspaceSubdomainAvailability,
  fetchWorkspaceSubdomainSuggestion,
} from "@/services/workspaces";
import styles from "./SecurityDashboard.module.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;
const DEFAULT_SEARCH_DEBOUNCE_MS = 250;

export type StaffWorkspaceSection =
  | "assigned"
  | "specification"
  | "documents"
  | "configuration"
  | "woocommerce"
  | "personnel";

export interface PlatformWorkspaceListViewProps {
  readonly viewerRole?: "PLATFORM_ADMIN" | "IMPLEMENTATION_STAFF";
  readonly staffSection?: StaffWorkspaceSection;
  readonly onNavigateToStaffSection?: (
    section: Exclude<StaffWorkspaceSection, "assigned">,
    workspaceId: string,
  ) => void;
  readonly onRegisterNavigationGuard?: (
    guard: ((proceed: () => void) => boolean) | null,
  ) => void;
  readonly accountId?: string;
  readonly enterpriseDomain?: string | null;
  readonly currentOrigin?: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadPage?: (
    query: WorkspaceListQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePageResponse>;
  readonly loadDetail?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDirectoryItem>;
  readonly loadSpecification?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSpecificationItem>;
  readonly createSpecification?: (
    workspaceId: string,
    payload: WorkspaceSpecificationCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSpecificationItem>;
  readonly saveSpecification?: (
    workspaceId: string,
    payload: WorkspaceSpecificationUpdatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSpecificationItem>;
  readonly loadSpecificationHistory?: (
    workspaceId: string,
    query: WorkspaceHistoryQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHistoryPageResponse>;
  readonly loadHistory?: (
    workspaceId: string,
    query: WorkspaceHistoryQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHistoryPageResponse>;
  readonly loadStaffAssignments?: (
    workspaceId: string,
    query: WorkspaceStaffAssignmentsQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceStaffAssignmentPageResponse>;
  readonly loadEligibleStaff?: (
    workspaceId: string,
    query: WorkspaceEligibleStaffQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceEligibleStaffPageResponse>;
  readonly assignStaff?: (
    workspaceId: string,
    payload: WorkspaceAssignStaffPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceStaffAssignmentResult>;
  readonly removeStaff?: (
    workspaceId: string,
    payload: WorkspaceRemoveStaffPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceStaffAssignmentResult>;
  readonly saveMetadata?: (
    workspaceId: string,
    payload: WorkspaceMetadataUpdatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDirectoryItem>;
  readonly provisionWorkspace?: (
    payload: WorkspaceCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceProvisionedResponse>;
  readonly suggestSubdomain?: (
    enterpriseName: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSubdomainCheckResult>;
  readonly checkSubdomainAvailability?: (
    workspaceKey: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSubdomainCheckResult>;
  readonly loadPersonnel?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspacePersonnelItem[]>;
  readonly sendSetupDelivery?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspaceSetupDeliveryPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly requestSetup?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspaceSetupDeliveryPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly createPersonnel?: (
    workspaceId: string,
    payload: WorkspacePersonnelCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly replaceAdmin?: (
    workspaceId: string,
    payload: WorkspaceReplaceAdministratorPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly searchDebounceMs?: number;
}

type ViewLoadStatus = "loading" | "ready" | "forbidden" | "error";

type DetailModalStatus =
  | "loading"
  | "ready"
  | "forbidden"
  | "not_found"
  | "error";

type ModalPanelMode =
  | "view"
  | "edit"
  | "history"
  | "staff"
  | "personnel"
  | "specification"
  | "specification_history"
  | "documents"
  | "configuration"
  | "woocommerce";

type SpecificationPanelStatus =
  | "loading"
  | "ready"
  | "not_submitted"
  | "not_found"
  | "workspace_not_found"
  | "forbidden"
  | "error";

interface SpecificationPanelState {
  readonly status: SpecificationPanelStatus;
  readonly item: WorkspaceSpecificationItem | null;
}

interface SpecificationFormDraft {
  readonly businessSpecification: string;
  readonly fieldDescriptions: string;
  readonly knownAnomalyConditions: string;
}

type SpecificationEditorState =
  | {
      readonly mode: "create";
      readonly workspaceId: string;
    }
  | {
      readonly mode: "edit";
      readonly workspaceId: string;
      readonly baseVersion: number;
      readonly notFoundRecovery?: "checking" | "check_failed" | "restored";
    };

type SpecificationBannerKind =
  | "info"
  | "reconnected_existing"
  | "edit_not_found_restored"
  | "validation"
  | "csrf"
  | "conflict"
  | "network";

interface SpecificationBannerState {
  readonly kind: SpecificationBannerKind;
  readonly message: string;
}

type DetailModalState =
  | { readonly open: false }
  | {
      readonly open: true;
      readonly workspaceId: string;
      readonly fallbackTitle: string;
      readonly status: DetailModalStatus;
      readonly detail: WorkspaceDirectoryItem | null;
    };

interface HistoryPanelState {
  readonly status: DetailModalStatus;
  readonly pageData: WorkspaceHistoryPageResponse | null;
}

interface StaffAssignmentsPanelState {
  readonly status: DetailModalStatus;
  readonly pageData: WorkspaceStaffAssignmentPageResponse | null;
}

interface EligibleStaffPanelState {
  readonly status: DetailModalStatus;
  readonly pageData: WorkspaceEligibleStaffPageResponse | null;
}

interface PendingStaffRemovalState {
  readonly workspaceId: string;
  readonly enterpriseDisplay: string;
  readonly staffId: string;
  readonly staffDisplay: string;
  readonly boundVersion: number;
}

interface StaffRemovalConfirmDialogProps {
  readonly pendingRemoval: PendingStaffRemovalState;
  readonly isRemoving: boolean;
  readonly removeCopy: TranslationKey["platformWorkspaces"]["detail"]["staff"]["remove"];
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

function StaffRemovalConfirmDialog({
  pendingRemoval,
  isRemoving,
  removeCopy,
  onCancel,
  onConfirm,
}: StaffRemovalConfirmDialogProps) {
  const confirmDialogRef = useDialogFocus(true, onCancel);

  return (
    <div
      className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop} ${styles.workspaceConfirmBackdrop}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        ref={confirmDialogRef}
        className={`${styles.onboardingModalDialog} ${styles.workspaceConfirmDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-workspace-remove-staff-title"
        aria-describedby="platform-workspace-remove-staff-desc"
        aria-busy={isRemoving}
        tabIndex={-1}
      >
        <div className={styles.onboardingModalHeader}>
          <div className={styles.workspaceDetailHeaderMain}>
            <div
              className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
            >
              <UserMinus size={15} aria-hidden="true" />
            </div>
            <div className={styles.workspaceDetailTitleWrap}>
              <h2
                id="platform-workspace-remove-staff-title"
                className={styles.workspaceDetailTitle}
              >
                {removeCopy.confirmTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            aria-label={removeCopy.cancelBtn}
            onClick={onCancel}
            disabled={isRemoving}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.onboardingModalBody}>
          <p
            id="platform-workspace-remove-staff-desc"
            className={styles.workspaceConfirmPrompt}
          >
            {removeCopy.confirmPrompt
              .replace("{staff}", pendingRemoval.staffDisplay)
              .replace("{enterprise}", pendingRemoval.enterpriseDisplay)}
          </p>
          <p className={styles.workspaceConfirmHint}>{removeCopy.confirmHint}</p>
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            data-initial-focus="true"
            onClick={onCancel}
            disabled={isRemoving}
          >
            {removeCopy.cancelBtn}
          </button>
          <button
            type="button"
            className={styles.workspaceConfirmDangerBtn}
            onClick={onConfirm}
            disabled={isRemoving}
            aria-busy={isRemoving}
          >
            <UserMinus size={14} aria-hidden="true" />
            <span>
              {isRemoving ? removeCopy.removingBtn : removeCopy.removeBtn}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

type StaffBannerState =
  | { readonly kind: "info"; readonly message: string }
  | { readonly kind: "conflict_stale"; readonly message: string }
  | { readonly kind: "remove_conflict_reload_failed"; readonly message: string }
  | { readonly kind: "network"; readonly message: string }
  | { readonly kind: "remove_network"; readonly message: string }
  | { readonly kind: "ineligible"; readonly message: string }
  | {
      readonly kind: "validation" | "forbidden" | "not_found" | "csrf";
      readonly message: string;
    };

interface EditFormDraft {
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
}

type EditBannerState =
  | { readonly kind: "validation" | "forbidden" | "csrf"; readonly message: string }
  | {
      readonly kind: "conflict_stale" | "conflict_generic" | "reload_failed";
      readonly message: string;
    }
  | { readonly kind: "conflict_duplicate"; readonly message: string }
  | { readonly kind: "network"; readonly message: string }
  | { readonly kind: "info"; readonly message: string };

export interface FormattedSpecBlock {
  readonly label: string;
  readonly before?: string | null;
  readonly after: string | null;
}

export interface DescribedWorkspaceHistoryEvent {
  readonly title: string;
  readonly summaryLines: readonly string[];
  readonly staffAssignmentDetail?: {
    readonly label: string;
    readonly staffId: string;
    readonly staffLoginName?: string;
  };
  readonly specBlocks?: readonly FormattedSpecBlock[];
  readonly specVersionText?: string;
  readonly hasLongChangeText: boolean;
}

function asPlainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeOptionalText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function readNonNegativeInt(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

export function describeWorkspaceHistoryEvent(
  event: WorkspaceHistoryItem,
  detailCopy: TranslationKey["platformWorkspaces"]["detail"],
  knownStaffLoginsById?: ReadonlyMap<string, string>,
): DescribedWorkspaceHistoryEvent {
  const historyCopy = detailCopy.history;
  const details = event.details;

  if (event.action === "METADATA_UPDATED") {
    const beforeObj = asPlainObject(details?.before);
    const afterObj = asPlainObject(details?.after);
    const fieldSpecs: readonly {
      readonly key:
        | "enterpriseName"
        | "contactName"
        | "contactEmail"
        | "contactPhone";
      readonly label: string;
    }[] = [
      { key: "enterpriseName", label: detailCopy.edit.enterpriseNameLabel },
      { key: "contactName", label: detailCopy.fields.contactName },
      { key: "contactEmail", label: detailCopy.fields.contactEmail },
      { key: "contactPhone", label: detailCopy.fields.contactPhone },
    ];

    const lines: string[] = [];
    if (beforeObj && afterObj) {
      for (const spec of fieldSpecs) {
        const beforeVal = normalizeOptionalText(beforeObj[spec.key]);
        const afterVal = normalizeOptionalText(afterObj[spec.key]);
        if (beforeVal === afterVal) {
          continue;
        }
        if (!beforeVal && afterVal) {
          lines.push(
            historyCopy.summaries.fieldAdded
              .replace("{field}", spec.label)
              .replace("{after}", afterVal),
          );
        } else if (beforeVal && !afterVal) {
          lines.push(
            historyCopy.summaries.fieldRemoved
              .replace("{field}", spec.label)
              .replace("{before}", beforeVal),
          );
        } else {
          lines.push(
            historyCopy.summaries.fieldChanged
              .replace("{field}", spec.label)
              .replace("{before}", beforeVal)
              .replace("{after}", afterVal),
          );
        }
      }
    }

    const summaryLines =
      lines.length > 0 ? lines : [historyCopy.summaries.metadataUpdatedFallback];
    const hasLongChangeText = summaryLines.some((l) => l.length > 110);

    return {
      title: historyCopy.actions.metadataUpdated,
      summaryLines,
      hasLongChangeText,
    };
  }

  if (event.action === "STAFF_ASSIGNED" || event.action === "STAFF_REMOVED") {
    const isAssigned = event.action === "STAFF_ASSIGNED";
    const staffId = normalizeOptionalText(details?.staffId);
    const knownLogin =
      staffId && knownStaffLoginsById
        ? knownStaffLoginsById.get(staffId)
        : undefined;
    return {
      title: isAssigned
        ? historyCopy.actions.staffAssigned
        : historyCopy.actions.staffRemoved,
      summaryLines: [
        isAssigned
          ? historyCopy.summaries.staffAssignedSummary
          : historyCopy.summaries.staffRemovedSummary,
      ],
      ...(staffId
        ? {
            staffAssignmentDetail: {
              label: isAssigned
                ? historyCopy.assignedStaffIdLabel
                : historyCopy.removedStaffIdLabel,
              staffId,
              ...(knownLogin ? { staffLoginName: knownLogin } : {}),
            },
          }
        : {}),
      hasLongChangeText: false,
    };
  }

  const specFieldDefs: readonly {
    readonly key:
      | "businessSpecification"
      | "fieldDescriptions"
      | "knownAnomalyConditions";
    readonly label: string;
  }[] = [
    {
      key: "businessSpecification",
      label: historyCopy.specFields.businessSpecification,
    },
    {
      key: "fieldDescriptions",
      label: historyCopy.specFields.fieldDescriptions,
    },
    {
      key: "knownAnomalyConditions",
      label: historyCopy.specFields.knownAnomalyConditions,
    },
  ];

  if (event.action === "SPECIFICATION_CREATED") {
    const specBlocks: FormattedSpecBlock[] = [];
    const createdVersion = details ? readNonNegativeInt(details.version) : null;
    if (details) {
      for (const fieldDef of specFieldDefs) {
        const val = normalizeOptionalText(details[fieldDef.key]);
        specBlocks.push({
          label: fieldDef.label,
          after: val || null,
        });
      }
    }
    return {
      title: historyCopy.actions.specificationCreated,
      summaryLines: [historyCopy.summaries.specCreatedSummary],
      ...(specBlocks.length > 0 ? { specBlocks } : {}),
      ...(createdVersion !== null
        ? { specVersionText: String(createdVersion) }
        : {}),
      hasLongChangeText: specBlocks.length > 0,
    };
  }

  if (event.action === "WORKSPACE_CREATED") {
    return {
      title: historyCopy.actions.workspaceCreated,
      summaryLines: [historyCopy.summaries.workspaceCreatedSummary],
      hasLongChangeText: false,
    };
  }

  if (event.action === "SPECIFICATION_UPDATED") {
    const beforeObj = asPlainObject(details?.before);
    const afterObj = asPlainObject(details?.after);
    const changedLabels: string[] = [];
    const specBlocks: FormattedSpecBlock[] = [];
    const beforeVersion = beforeObj ? readNonNegativeInt(beforeObj.version) : null;
    const afterVersion = afterObj ? readNonNegativeInt(afterObj.version) : null;
    const specVersionText =
      beforeVersion !== null && afterVersion !== null
        ? detailCopy.specification.history.specVersionTransition
            .replace("{before}", String(beforeVersion))
            .replace("{after}", String(afterVersion))
        : afterVersion !== null
          ? String(afterVersion)
          : undefined;

    const rawString = (v: unknown): string => (typeof v === "string" ? v : "");

    if (beforeObj && afterObj) {
      for (const fieldDef of specFieldDefs) {
        const rawBefore = rawString(beforeObj[fieldDef.key]);
        const rawAfter = rawString(afterObj[fieldDef.key]);
        const beforeTrim = rawBefore.trim();
        const afterTrim = rawAfter.trim();
        // Compare BE strings verbatim so whitespace-only edits still count; trim only picks the "Empty" label.
        if (rawBefore !== rawAfter) {
          changedLabels.push(fieldDef.label);
          specBlocks.push({
            label: fieldDef.label,
            before: beforeTrim ? rawBefore : null,
            after: afterTrim ? rawAfter : null,
          });
        }
      }
    } else if (afterObj) {
      for (const fieldDef of specFieldDefs) {
        const rawAfter = rawString(afterObj[fieldDef.key]);
        const afterTrim = rawAfter.trim();
        if (afterTrim) {
          specBlocks.push({
            label: fieldDef.label,
            after: rawAfter,
          });
        }
      }
    }

    const summaryLine =
      changedLabels.length > 0
        ? historyCopy.summaries.specUpdatedSummary.replace(
            "{fields}",
            changedLabels.join(", "),
          )
        : historyCopy.summaries.specUpdatedFallback;

    return {
      title: historyCopy.actions.specificationUpdated,
      summaryLines: [summaryLine],
      ...(specBlocks.length > 0 ? { specBlocks } : {}),
      ...(specVersionText !== undefined ? { specVersionText } : {}),
      hasLongChangeText: specBlocks.length > 0,
    };
  }

  return {
    title: historyCopy.actions.unknownEvent.replace("{action}", event.action),
    summaryLines: [historyCopy.summaries.unknownSummary],
    hasLongChangeText: false,
  };
}

export function buildPaginationTokens(
  currentZeroBasedPage: number,
  totalPages: number,
): readonly (number | "ellipsis-start" | "ellipsis-end")[] {
  if (totalPages <= 1) {
    return totalPages === 1 ? [0] : [];
  }
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx);
  }

  const tokens: (number | "ellipsis-start" | "ellipsis-end")[] = [0];
  const windowStart = Math.max(1, currentZeroBasedPage - 1);
  const windowEnd = Math.min(totalPages - 2, currentZeroBasedPage + 1);

  if (windowStart > 1) {
    tokens.push("ellipsis-start");
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < totalPages - 2) {
    tokens.push("ellipsis-end");
  }
  tokens.push(totalPages - 1);
  return tokens;
}

export function formatWorkspaceTimestamp(
  isoValue: string,
  language: "vi" | "en",
  fallback: string,
): string {
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) {
    return fallback;
  }
  return parsed.toLocaleString(language === "vi" ? "vi-VN" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isAbortError(err: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

function isWorkspaceError(err: unknown): err is WorkspaceServiceError {
  return (
    err instanceof WorkspaceServiceError ||
    Boolean(
      err &&
        typeof err === "object" &&
        (err as { name?: unknown }).name === "WorkspaceServiceError" &&
        typeof (err as { code?: unknown }).code === "string",
    )
  );
}

function draftFromItem(item: WorkspaceDirectoryItem): EditFormDraft {
  return {
    enterpriseName: item.enterpriseName,
    contactName: item.contactName,
    contactEmail: item.contactEmail,
    contactPhone: item.contactPhone ?? "",
  };
}

export function PlatformWorkspaceListView({
  viewerRole = "PLATFORM_ADMIN",
  staffSection,
  onNavigateToStaffSection,
  onRegisterNavigationGuard,
  accountId = "",
  enterpriseDomain = null,
  currentOrigin,
  onSessionExpired,
  onUnauthenticated,
  loadPage = fetchWorkspacePage,
  loadDetail = fetchWorkspaceDetail,
  loadSpecification = fetchWorkspaceSpecification,
  createSpecification = createWorkspaceSpecification,
  saveSpecification = updateWorkspaceSpecification,
  loadSpecificationHistory = fetchWorkspaceSpecificationHistory,
  loadHistory = fetchWorkspaceHistory,
  loadStaffAssignments = fetchWorkspaceStaffAssignments,
  loadEligibleStaff = fetchWorkspaceEligibleStaff,
  assignStaff = assignWorkspaceStaff,
  removeStaff = removeWorkspaceStaff,
  saveMetadata = updateWorkspaceMetadata,
  provisionWorkspace = createWorkspace,
  suggestSubdomain = fetchWorkspaceSubdomainSuggestion,
  checkSubdomainAvailability = fetchWorkspaceSubdomainAvailability,
  loadPersonnel = fetchWorkspacePersonnel,
  sendSetupDelivery = deliverWorkspacePersonnelSetup,
  requestSetup = requestWorkspacePersonnelSetup,
  createPersonnel = createWorkspacePersonnel,
  replaceAdmin = replaceWorkspaceAdministrator,
  searchDebounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
}: PlatformWorkspaceListViewProps) {
  const { language, t } = useLanguage();
  const isAdminViewer = viewerRole === "PLATFORM_ADMIN";
  const isStaffAssignedOnly = !isAdminViewer && staffSection === "assigned";
  const isStaffFeaturePage =
    !isAdminViewer && Boolean(staffSection && staffSection !== "assigned");
  const activeStaffFeature = isStaffFeaturePage
    ? (staffSection as Exclude<StaffWorkspaceSection, "assigned">)
    : null;
  const copy = t.platformWorkspaces;
  const staffFeatureCopy = (() => {
    const vi = language === "vi";
    switch (activeStaffFeature) {
      case "specification":
        return {
          title: vi ? "Đặc tả nghiệp vụ" : "Business specifications",
          subtitle: vi
            ? "Chọn một doanh nghiệp được phân công để xem, tạo, chỉnh sửa và theo dõi lịch sử đặc tả nghiệp vụ."
            : "Select an assigned enterprise to view, create, edit, and review business specification history.",
          actionAria: (name: string) =>
            vi
              ? `Xem đặc tả nghiệp vụ của ${name}`
              : `View business specification for ${name}`,
        };
      case "documents":
        return {
          title: vi ? "Tài liệu đính kèm" : "Attached documents",
          subtitle: vi
            ? "Chọn một doanh nghiệp được phân công để xem, tải lên hoặc tải xuống tài liệu đính kèm."
            : "Select an assigned enterprise to view, upload, or download attached documents.",
          actionAria: (name: string) =>
            vi
              ? `Xem tài liệu đính kèm của ${name}`
              : `View attached documents for ${name}`,
        };
      case "configuration":
        return {
          title: vi ? "Cấu hình dữ liệu & quy tắc" : "Data & rule configuration",
          subtitle: vi
            ? "Chọn một doanh nghiệp được phân công để cấu hình trường dữ liệu, mapping, quy tắc, chạy thử và phát hành."
            : "Select an assigned enterprise to configure schema fields, mappings, rules, sample tests, and releases.",
          actionAria: (name: string) =>
            vi
              ? `Xem cấu hình dữ liệu & quy tắc của ${name}`
              : `View data & rule configuration for ${name}`,
        };
      case "woocommerce":
        return {
          title: vi ? "Kết nối WooCommerce" : "WooCommerce connections",
          subtitle: vi
            ? "Chọn một doanh nghiệp được phân công để tạo kết nối, theo dõi trạng thái và đổi secret WooCommerce."
            : "Select an assigned enterprise to create connections, monitor verification status, and rotate secrets.",
          actionAria: (name: string) =>
            vi
              ? `Xem kết nối WooCommerce của ${name}`
              : `View WooCommerce connections for ${name}`,
        };
      case "personnel":
        return {
          title: vi ? "Nhân sự doanh nghiệp" : "Enterprise personnel",
          subtitle: vi
            ? "Chọn một doanh nghiệp được phân công để quản lý nhân sự vận hành và điều tra theo quyền được cấp."
            : "Select an assigned enterprise to manage operational and investigation personnel within your permissions.",
          actionAria: (name: string) =>
            vi
              ? `Xem nhân sự doanh nghiệp của ${name}`
              : `View enterprise personnel for ${name}`,
        };
      default:
        return null;
    }
  })();
  const pageTitle = isAdminViewer
    ? copy.title
    : (staffFeatureCopy?.title ?? copy.staffTitle);
  const pageSubtitle = isAdminViewer
    ? copy.subtitle
    : (staffFeatureCopy?.subtitle ?? copy.staffSubtitle);
  const detailCopy = copy.detail;
  const editCopy = detailCopy.edit;
  const historyCopy = detailCopy.history;
  const staffCopy = detailCopy.staff;
  const specificationCopy = detailCopy.specification;

  const [searchInput, setSearchInput] = useState("");
  const [searchError, setSearchError] = useState("");
  const [query, setQuery] = useState<NormalizedWorkspaceListQuery>({
    search: "",
    page: 0,
    size: DEFAULT_WORKSPACE_PAGE_SIZE,
  });
  const [reloadNonce, setReloadNonce] = useState(0);
  const [status, setStatus] = useState<ViewLoadStatus>("loading");
  const [pageData, setPageData] = useState<WorkspacePageResponse | null>(null);
  const [loadedQuery, setLoadedQuery] =
    useState<NormalizedWorkspaceListQuery | null>(null);
  const [detailState, setDetailState] = useState<DetailModalState>({
    open: false,
  });

  const [modalMode, setModalMode] = useState<ModalPanelMode>("view");
  const [editBaseVersion, setEditBaseVersion] = useState<number>(0);
  const [editDraft, setEditDraft] = useState<EditFormDraft>({
    enterpriseName: "",
    contactName: "",
    contactEmail: "",
    contactPhone: "",
  });
  const [editFieldErrors, setEditFieldErrors] = useState<
    Partial<Record<WorkspaceMetadataField, string>>
  >({});
  const [editBanner, setEditBanner] = useState<EditBannerState | null>(null);
  const [viewNotice, setViewNotice] = useState<string>("");
  const [knownWorkspaceVersion, setKnownWorkspaceVersion] = useState<
    number | null
  >(null);
  const [isRefreshingDetail, setIsRefreshingDetail] = useState(false);
  const [isPreparingEdit, setIsPreparingEdit] = useState(false);
  const [detailRefreshError, setDetailRefreshError] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);
  const [isInspectingCurrent, setIsInspectingCurrent] = useState(false);
  const [subdomainModalOpen, setSubdomainModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createdProvisioned, setCreatedProvisioned] =
    useState<WorkspaceProvisionedResponse | null>(null);
  const [adminAccountState, setAdminAccountState] = useState<{
    readonly status: "idle" | "loading" | "ready" | "error";
    readonly admin: WorkspacePersonnelItem | null;
  }>({ status: "idle", admin: null });
  const [setupDeliveryBanner, setSetupDeliveryBanner] = useState<{
    readonly kind: "success" | "error" | "info";
    readonly message: string;
  } | null>(null);
  const [isSendingSetupDelivery, setIsSendingSetupDelivery] = useState(false);
  const [isRetryDeliveryPreferred, setIsRetryDeliveryPreferred] =
    useState(false);
  const [pendingSetupDeliveryConfirm, setPendingSetupDeliveryConfirm] = useState<{
    readonly mode: "first_delivery" | "retry_delivery" | "reissue";
    readonly workspaceId: string;
    readonly enterpriseName: string;
    readonly admin: WorkspacePersonnelItem;
  } | null>(null);
  const adminAccountAbortRef = useRef<AbortController | null>(null);
  const adminAccountRequestSeqRef = useRef(0);
  const setupDeliveryAbortRef = useRef<AbortController | null>(null);
  const isSendingSetupDeliveryRef = useRef(false);
  const [enterprisePersonnelState, setEnterprisePersonnelState] = useState<{
    readonly status:
      | "idle"
      | "loading"
      | "ready"
      | "forbidden"
      | "not_found"
      | "error";
    readonly items: readonly WorkspacePersonnelItem[];
  }>({ status: "idle", items: [] });
  const [personnelCreateOpen, setPersonnelCreateOpen] = useState(false);
  const [personnelDraft, setPersonnelDraft] = useState<{
    readonly username: string;
    readonly displayName: string;
    readonly contactEmail: string;
    readonly role: WorkspaceProvisionablePersonnelRole;
    readonly requester: string;
    readonly confirmationReference: string;
  }>({
    username: "",
    displayName: "",
    contactEmail: "",
    role: "OPERATOR",
    requester: "",
    confirmationReference: "",
  });
  const [personnelFieldErrors, setPersonnelFieldErrors] = useState<
    Partial<Record<WorkspacePersonnelCreateField, string>>
  >({});
  const [personnelBanner, setPersonnelBanner] = useState<{
    readonly kind: "success" | "error" | "info";
    readonly message: string;
  } | null>(null);
  const [isCreatingPersonnel, setIsCreatingPersonnel] = useState(false);
  const [replaceAdminOpen, setReplaceAdminOpen] = useState(false);
  const [replaceAdminDraft, setReplaceAdminDraft] = useState<{
    readonly previousAdminId: string;
    readonly username: string;
    readonly displayName: string;
    readonly deliveryEmail: string;
    readonly confirmationReference: string;
  }>({
    previousAdminId: "",
    username: "",
    displayName: "",
    deliveryEmail: "",
    confirmationReference: "",
  });
  const [replaceAdminError, setReplaceAdminError] = useState("");
  const [replaceAdminConfirmOpen, setReplaceAdminConfirmOpen] = useState(false);
  const [isReplacingAdmin, setIsReplacingAdmin] = useState(false);
  const [retryDeliveryMemberIds, setRetryDeliveryMemberIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const personnelAbortRef = useRef<AbortController | null>(null);
  const personnelRequestSeqRef = useRef(0);
  const personnelCreateAbortRef = useRef<AbortController | null>(null);
  const isCreatingPersonnelRef = useRef(false);
  const [copiedLoginLinkTarget, setCopiedLoginLinkTarget] = useState<
    "banner" | "detail" | null
  >(null);
  const [copyLoginLinkErrorTarget, setCopyLoginLinkErrorTarget] = useState<
    "banner" | "detail" | null
  >(null);
  const copyLoginLinkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [pendingEditConfirm, setPendingEditConfirm] = useState<{
    readonly workspaceId: string;
    readonly enterpriseName: string;
    readonly payload: WorkspaceMetadataUpdatePayload;
    readonly changes: readonly ConfirmChangeItem[];
  } | null>(null);
  const [pendingSpecSaveConfirm, setPendingSpecSaveConfirm] = useState<{
    readonly workspaceId: string;
    readonly enterpriseName: string;
    readonly baseVersion: number;
    readonly payload: WorkspaceSpecificationCreatePayload;
    readonly changedSections: readonly ConfirmChangeItem[];
  } | null>(null);
  const [pendingSpecDiscardAction, setPendingSpecDiscardAction] = useState<
    | "cancel_editor"
    | "close_detail"
    | { readonly kind: "switch_workspace"; readonly item: WorkspaceDirectoryItem }
    | { readonly kind: "navigate"; readonly proceed: () => void }
    | {
        readonly kind: "popstate";
        readonly delta: number;
        readonly targetWorkspaceId: string | null;
        readonly targetUrl: string;
      }
    | null
  >(null);
  const configDraftDirtyRef = useRef(false);
  const currentHistoryIdxRef = useRef(0);
  const initialPathnameRef = useRef("");
  const ignoreNextPopStateRef = useRef(false);
  const bypassDirtyOnNextPopStateRef = useRef(false);
  const specBaselineRef = useRef<WorkspaceSpecificationCreatePayload>({
    businessSpecification: "",
    fieldDescriptions: null,
    knownAnomalyConditions: null,
  });
  const specDraftRef = useRef<SpecificationFormDraft>({
    businessSpecification: "",
    fieldDescriptions: "",
    knownAnomalyConditions: "",
  });

  const [historyQuery, setHistoryQuery] =
    useState<NormalizedWorkspaceHistoryQuery>({
      page: 0,
      size: DEFAULT_WORKSPACE_PAGE_SIZE,
    });
  const [historyState, setHistoryState] = useState<HistoryPanelState>({
    status: "loading",
    pageData: null,
  });
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [specificationState, setSpecificationState] =
    useState<SpecificationPanelState>({
      status: "loading",
      item: null,
    });
  const [specEditorState, setSpecEditorState] =
    useState<SpecificationEditorState | null>(null);
  const [isCheckingSpecCreateAccess, setIsCheckingSpecCreateAccess] =
    useState(false);
  const [specAccessCheckError, setSpecAccessCheckError] = useState("");
  const [specDraft, setSpecDraft] = useState<SpecificationFormDraft>({
    businessSpecification: "",
    fieldDescriptions: "",
    knownAnomalyConditions: "",
  });
  const [specFieldErrors, setSpecFieldErrors] = useState<
    Partial<Record<WorkspaceSpecificationField, string>>
  >({});
  const [specBanner, setSpecBanner] =
    useState<SpecificationBannerState | null>(null);
  const [specViewNotice, setSpecViewNotice] = useState("");
  const [conflictExistingSpec, setConflictExistingSpec] =
    useState<WorkspaceSpecificationItem | null>(null);
  const [isSavingSpec, setIsSavingSpec] = useState(false);
  const [isCheckingSpecStatus, setIsCheckingSpecStatus] = useState(false);
  const [specHistoryQuery, setSpecHistoryQuery] =
    useState<NormalizedWorkspaceHistoryQuery>({
      page: 0,
      size: DEFAULT_WORKSPACE_PAGE_SIZE,
    });
  const [specHistoryState, setSpecHistoryState] = useState<HistoryPanelState>({
    status: "loading",
    pageData: null,
  });
  const [expandedSpecHistoryIds, setExpandedSpecHistoryIds] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const [assignmentsQuery, setAssignmentsQuery] =
    useState<NormalizedWorkspaceStaffAssignmentsQuery>({
      page: 0,
      size: DEFAULT_WORKSPACE_PAGE_SIZE,
    });
  const [assignmentsState, setAssignmentsState] =
    useState<StaffAssignmentsPanelState>({
      status: "loading",
      pageData: null,
    });

  const [eligibleSearchInput, setEligibleSearchInput] = useState("");
  const [eligibleSearchError, setEligibleSearchError] = useState("");
  const [eligibleQuery, setEligibleQuery] =
    useState<NormalizedWorkspaceEligibleStaffQuery>({
      search: "",
      page: 0,
      size: DEFAULT_WORKSPACE_PAGE_SIZE,
    });
  const [eligibleLoadedQuery, setEligibleLoadedQuery] =
    useState<NormalizedWorkspaceEligibleStaffQuery | null>(null);
  const [eligibleState, setEligibleState] = useState<EligibleStaffPanelState>({
    status: "loading",
    pageData: null,
  });

  const [knownStaffLoginsById, setKnownStaffLoginsById] = useState<
    ReadonlyMap<string, string>
  >(() => new Map());
  const [confirmedAssignedStaffIds, setConfirmedAssignedStaffIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [selectedStaffId, setSelectedStaffId] = useState<string>("");
  const [isAssigning, setIsAssigning] = useState(false);
  const [pendingRemoval, setPendingRemoval] =
    useState<PendingStaffRemovalState | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isReloadingStaffStatus, setIsReloadingStaffStatus] = useState(false);
  const [staffBanner, setStaffBanner] = useState<StaffBannerState | null>(null);

  const requestSeqRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const detailRequestSeqRef = useRef(0);
  const detailAbortRef = useRef<AbortController | null>(null);
  const detailSyncSeqRef = useRef(0);
  const detailSyncAbortRef = useRef<AbortController | null>(null);
  const loadedDetailRef = useRef<WorkspaceDirectoryItem | null>(null);
  const knownWorkspaceVersionRef = useRef<number | null>(null);
  const isRefreshingDetailRef = useRef(false);
  const pendingEditOnRefreshRef = useRef(false);
  const lastRefreshIntentEditRef = useRef(false);
  const modalModeRef = useRef<ModalPanelMode>("view");
  const saveAbortRef = useRef<AbortController | null>(null);
  const specificationRequestSeqRef = useRef(0);
  const specificationAbortRef = useRef<AbortController | null>(null);
  const specSaveRequestSeqRef = useRef(0);
  const specSaveAbortRef = useRef<AbortController | null>(null);
  const specCheckRequestSeqRef = useRef(0);
  const specCheckAbortRef = useRef<AbortController | null>(null);
  const specEditorRef = useRef<SpecificationEditorState | null>(null);
  const isSavingSpecRef = useRef(false);
  const isCheckingSpecStatusRef = useRef(false);
  const specHistoryRequestSeqRef = useRef(0);
  const specHistoryAbortRef = useRef<AbortController | null>(null);
  const historyRequestSeqRef = useRef(0);
  const historyAbortRef = useRef<AbortController | null>(null);
  const assignmentsRequestSeqRef = useRef(0);
  const assignmentsAbortRef = useRef<AbortController | null>(null);
  const eligibleRequestSeqRef = useRef(0);
  const eligibleAbortRef = useRef<AbortController | null>(null);
  const eligibleDebounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const assignRequestSeqRef = useRef(0);
  const assignAbortRef = useRef<AbortController | null>(null);
  const removeRequestSeqRef = useRef(0);
  const removeAbortRef = useRef<AbortController | null>(null);
  const confirmedAssignmentsVersionRef = useRef<number | null>(null);
  const isAssigningRef = useRef(false);
  const isRemovingRef = useRef(false);
  const lastDisconnectedRemoveStaffIdRef = useRef<string | null>(null);
  const isSavingRef = useRef(false);
  const openWorkspaceIdRef = useRef<string | null>(null);
  const rowTriggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const lastTriggerIdRef = useRef<string | null>(null);
  const lastTriggerElementRef = useRef<HTMLButtonElement | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authRedirectedRef = useRef(false);

  openWorkspaceIdRef.current = detailState.open ? detailState.workspaceId : null;
  modalModeRef.current = modalMode;
  specEditorRef.current = specEditorState;

  const latestHandlersRef = useRef({
    loadPage,
    loadDetail,
    loadSpecification,
    createSpecification,
    saveSpecification,
    loadSpecificationHistory,
    loadHistory,
    loadStaffAssignments,
    loadEligibleStaff,
    assignStaff,
    removeStaff,
    saveMetadata,
    loadPersonnel,
    sendSetupDelivery,
    requestSetup,
    createPersonnel,
    onSessionExpired,
    onUnauthenticated,
    searchTooLongError: copy.states.searchTooLongError,
    editCopy,
    staffCopy,
    specificationCopy,
    adminAccountCopy: detailCopy.adminAccount,
    enterprisePersonnelCopy: detailCopy.enterprisePersonnel,
  });
  latestHandlersRef.current = {
    loadPage,
    loadDetail,
    loadSpecification,
    createSpecification,
    saveSpecification,
    loadSpecificationHistory,
    loadHistory,
    loadStaffAssignments,
    loadEligibleStaff,
    assignStaff,
    removeStaff,
    saveMetadata,
    loadPersonnel,
    sendSetupDelivery,
    requestSetup,
    createPersonnel,
    onSessionExpired,
    onUnauthenticated,
    searchTooLongError: copy.states.searchTooLongError,
    editCopy,
    staffCopy,
    specificationCopy,
    adminAccountCopy: detailCopy.adminAccount,
    enterprisePersonnelCopy: detailCopy.enterprisePersonnel,
  };

  const clearPendingEligibleDebounce = useCallback(() => {
    if (eligibleDebounceTimerRef.current !== null) {
      clearTimeout(eligibleDebounceTimerRef.current);
      eligibleDebounceTimerRef.current = null;
    }
  }, []);

  const resetModalSubStates = useCallback(() => {
    saveAbortRef.current?.abort();
    saveAbortRef.current = null;
    detailSyncAbortRef.current?.abort();
    detailSyncAbortRef.current = null;
    detailSyncSeqRef.current += 1;
    loadedDetailRef.current = null;
    knownWorkspaceVersionRef.current = null;
    isRefreshingDetailRef.current = false;
    pendingEditOnRefreshRef.current = false;
    lastRefreshIntentEditRef.current = false;
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    isSavingSpecRef.current = false;
    isCheckingSpecStatusRef.current = false;
    adminAccountAbortRef.current?.abort();
    adminAccountAbortRef.current = null;
    adminAccountRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setIsRetryDeliveryPreferred(false);
    setPendingSetupDeliveryConfirm(null);
    setSetupDeliveryBanner(null);
    setAdminAccountState({ status: "idle", admin: null });
    personnelAbortRef.current?.abort();
    personnelAbortRef.current = null;
    personnelRequestSeqRef.current += 1;
    personnelCreateAbortRef.current?.abort();
    personnelCreateAbortRef.current = null;
    isCreatingPersonnelRef.current = false;
    setIsCreatingPersonnel(false);
    setPersonnelCreateOpen(false);
    setPersonnelDraft({
      username: "",
      displayName: "",
      contactEmail: "",
      role: "OPERATOR",
      requester: "",
      confirmationReference: "",
    });
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setRetryDeliveryMemberIds(new Set());
    setEnterprisePersonnelState({ status: "idle", items: [] });
    setCopiedLoginLinkTarget(null);
    setCopyLoginLinkErrorTarget(null);
    if (copyLoginLinkTimerRef.current !== null) {
      clearTimeout(copyLoginLinkTimerRef.current);
      copyLoginLinkTimerRef.current = null;
    }
    historyAbortRef.current?.abort();
    historyAbortRef.current = null;
    historyRequestSeqRef.current += 1;
    assignmentsAbortRef.current?.abort();
    assignmentsAbortRef.current = null;
    assignmentsRequestSeqRef.current += 1;
    eligibleAbortRef.current?.abort();
    eligibleAbortRef.current = null;
    eligibleRequestSeqRef.current += 1;
    assignAbortRef.current?.abort();
    assignAbortRef.current = null;
    assignRequestSeqRef.current += 1;
    removeAbortRef.current?.abort();
    removeAbortRef.current = null;
    removeRequestSeqRef.current += 1;
    clearPendingEligibleDebounce();
    confirmedAssignmentsVersionRef.current = null;
    isAssigningRef.current = false;
    isRemovingRef.current = false;
    lastDisconnectedRemoveStaffIdRef.current = null;
    isSavingRef.current = false;
    modalModeRef.current = "view";
    setIsSaving(false);
    setIsInspectingCurrent(false);
    setIsRefreshingDetail(false);
    setIsPreparingEdit(false);
    setKnownWorkspaceVersion(null);
    setDetailRefreshError("");
    setIsAssigning(false);
    setIsRemoving(false);
    setPendingRemoval(null);
    setIsReloadingStaffStatus(false);
    setModalMode("view");
    setEditFieldErrors({});
    setEditBanner(null);
    setViewNotice("");
    setHistoryQuery({ page: 0, size: DEFAULT_WORKSPACE_PAGE_SIZE });
    setHistoryState({ status: "loading", pageData: null });
    setExpandedHistoryIds(new Set());
    setSpecificationState({ status: "loading", item: null });
    specEditorRef.current = null;
    setSpecEditorState(null);
    setIsCheckingSpecCreateAccess(false);
    setSpecAccessCheckError("");
    setSpecDraft({
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    });
    setSpecFieldErrors({});
    setSpecBanner(null);
    setSpecViewNotice("");
    setPendingEditConfirm(null);
    setPendingSpecSaveConfirm(null);
    setPendingSpecDiscardAction(null);
    specBaselineRef.current = {
      businessSpecification: "",
      fieldDescriptions: null,
      knownAnomalyConditions: null,
    };
    specDraftRef.current = {
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    };
    setConflictExistingSpec(null);
    setIsSavingSpec(false);
    setIsCheckingSpecStatus(false);
    setSpecHistoryQuery({ page: 0, size: DEFAULT_WORKSPACE_PAGE_SIZE });
    setSpecHistoryState({ status: "loading", pageData: null });
    setExpandedSpecHistoryIds(new Set());
    setAssignmentsQuery({ page: 0, size: DEFAULT_WORKSPACE_PAGE_SIZE });
    setAssignmentsState({ status: "loading", pageData: null });
    setEligibleSearchInput("");
    setEligibleSearchError("");
    setEligibleQuery({
      search: "",
      page: 0,
      size: DEFAULT_WORKSPACE_PAGE_SIZE,
    });
    setEligibleLoadedQuery(null);
    setEligibleState({ status: "loading", pageData: null });
    setKnownStaffLoginsById(new Map());
    setConfirmedAssignedStaffIds(new Set());
    setSelectedStaffId("");
    setStaffBanner(null);
  }, [clearPendingEligibleDebounce]);

  const clearPendingDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const triggerAuthRedirect = useCallback(
    (code: "SESSION_EXPIRED" | "UNAUTHENTICATED") => {
      if (authRedirectedRef.current) {
        return;
      }
      authRedirectedRef.current = true;
      detailAbortRef.current?.abort();
      detailSyncAbortRef.current?.abort();
      saveAbortRef.current?.abort();
      specificationAbortRef.current?.abort();
      specSaveAbortRef.current?.abort();
      specCheckAbortRef.current?.abort();
      specHistoryAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      assignmentsAbortRef.current?.abort();
      eligibleAbortRef.current?.abort();
      assignAbortRef.current?.abort();
      removeAbortRef.current?.abort();
      clearPendingEligibleDebounce();
      detailRequestSeqRef.current += 1;
      detailSyncSeqRef.current += 1;
      specificationRequestSeqRef.current += 1;
      specSaveRequestSeqRef.current += 1;
      specCheckRequestSeqRef.current += 1;
      specHistoryRequestSeqRef.current += 1;
      historyRequestSeqRef.current += 1;
      assignmentsRequestSeqRef.current += 1;
      eligibleRequestSeqRef.current += 1;
      assignRequestSeqRef.current += 1;
      removeRequestSeqRef.current += 1;
      loadedDetailRef.current = null;
      knownWorkspaceVersionRef.current = null;
      isRefreshingDetailRef.current = false;
      pendingEditOnRefreshRef.current = false;
      lastRefreshIntentEditRef.current = false;
      isAssigningRef.current = false;
      isRemovingRef.current = false;
      lastDisconnectedRemoveStaffIdRef.current = null;
      isSavingRef.current = false;
      isSavingSpecRef.current = false;
      isCheckingSpecStatusRef.current = false;
      openWorkspaceIdRef.current = null;
      modalModeRef.current = "view";
      setIsSaving(false);
      setIsInspectingCurrent(false);
      setIsRefreshingDetail(false);
      setIsPreparingEdit(false);
      setIsAssigning(false);
      setIsRemoving(false);
      setPendingRemoval(null);
      setIsReloadingStaffStatus(false);
      specEditorRef.current = null;
      setSpecEditorState(null);
      setIsCheckingSpecCreateAccess(false);
      setIsSavingSpec(false);
      setIsCheckingSpecStatus(false);
      setModalMode("view");
      setDetailState({ open: false });
      if (
        code === "UNAUTHENTICATED" &&
        latestHandlersRef.current.onUnauthenticated
      ) {
        latestHandlersRef.current.onUnauthenticated();
        return;
      }
      latestHandlersRef.current.onSessionExpired?.();
    },
    [clearPendingEligibleDebounce],
  );

  const handleCloseDetail = useCallback(() => {
    const returnFocusId = lastTriggerIdRef.current;
    const returnFocusElement = lastTriggerElementRef.current;
    lastTriggerElementRef.current = null;
    detailAbortRef.current?.abort();
    detailAbortRef.current = null;
    detailRequestSeqRef.current += 1;
    openWorkspaceIdRef.current = null;
    resetModalSubStates();
    setDetailState({ open: false });

    if (returnFocusId || returnFocusElement) {
      queueMicrotask(() => {
        const currentBtn =
          (returnFocusElement && returnFocusElement.isConnected
            ? returnFocusElement
            : null) ??
          (returnFocusId ? rowTriggerRefs.current.get(returnFocusId) : null);
        if (currentBtn && typeof currentBtn.focus === "function") {
          currentBtn.focus();
        } else if (
          searchInputRef.current &&
          typeof searchInputRef.current.focus === "function"
        ) {
          searchInputRef.current.focus();
        }
      });
    }
  }, [resetModalSubStates]);

  const handleCancelRemoveStaff = useCallback(() => {
    if (isRemovingRef.current) {
      return;
    }
    setPendingRemoval(null);
  }, []);

  const isSpecificationDraftDirty = useCallback((): boolean => {
    const activeEditor = specEditorRef.current;
    if (!activeEditor) {
      return false;
    }
    const baseline = specBaselineRef.current;
    const draft = specDraftRef.current;
    const normBiz = draft.businessSpecification.trim();
    const normDesc = draft.fieldDescriptions.trim() || null;
    const normAnom = draft.knownAnomalyConditions.trim() || null;
    return (
      normBiz !== baseline.businessSpecification ||
      normDesc !== baseline.fieldDescriptions ||
      normAnom !== baseline.knownAnomalyConditions
    );
  }, []);

  const hasUnsavedChanges = useCallback((): boolean => {
    const specDirty =
      !isSavingSpecRef.current &&
      Boolean(specEditorRef.current) &&
      isSpecificationDraftDirty();
    return specDirty || configDraftDirtyRef.current;
  }, [isSpecificationDraftDirty]);

  const handleRequestCloseDetail = useCallback(() => {
    if (hasUnsavedChanges()) {
      setPendingSpecDiscardAction("close_detail");
      return;
    }
    handleCloseDetail();
  }, [handleCloseDetail, hasUnsavedChanges]);

  const hasNestedConfirmOpen = Boolean(
    pendingSpecDiscardAction ||
      pendingSpecSaveConfirm ||
      pendingSetupDeliveryConfirm ||
      pendingEditConfirm ||
      pendingRemoval ||
      replaceAdminConfirmOpen,
  );
  const detailDialogRef = useDialogFocus(
    detailState.open && !hasNestedConfirmOpen,
    handleRequestCloseDetail,
  );
  const restoringConfigurationUrlRef = useRef(false);

  useEffect(() => {
    if (!onRegisterNavigationGuard) return;
    onRegisterNavigationGuard((proceed) => {
      if (!hasUnsavedChanges()) {
        return false;
      }
      setPendingSpecDiscardAction({ kind: "navigate", proceed });
      return true;
    });
    return () => {
      onRegisterNavigationGuard(null);
    };
  }, [hasUnsavedChanges, onRegisterNavigationGuard]);

  useEffect(() => {
    if (typeof window === "undefined" || isAdminViewer) {
      return;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges, isAdminViewer]);

  const commitCompleteWorkspaceDetail = useCallback(
    (
      workspaceId: string,
      incoming: WorkspaceDirectoryItem,
    ): WorkspaceDirectoryItem | null => {
      if (openWorkspaceIdRef.current !== workspaceId) {
        return null;
      }
      const existing = loadedDetailRef.current;
      if (existing && incoming.version < existing.version) {
        return existing;
      }
      loadedDetailRef.current = incoming;
      const nextKnown = Math.max(
        knownWorkspaceVersionRef.current ?? 0,
        incoming.version,
      );
      knownWorkspaceVersionRef.current = nextKnown;
      setKnownWorkspaceVersion(nextKnown);
      if (incoming.version >= nextKnown) {
        setDetailRefreshError("");
      }
      setDetailState({
        open: true,
        workspaceId,
        fallbackTitle: incoming.enterpriseName,
        status: "ready",
        detail: incoming,
      });
      return incoming;
    },
    [],
  );

  const resolvedOrigin =
    currentOrigin !== undefined
      ? currentOrigin
      : typeof window !== "undefined"
        ? window.location.origin
        : null;

  const resolveWorkspaceLoginUrl = useCallback(
    (workspaceKey: string | null | undefined) =>
      buildEnterpriseLoginUrl({
        workspaceKey,
        enterpriseDomain,
        currentOrigin: resolvedOrigin,
      }),
    [enterpriseDomain, resolvedOrigin],
  );

  const handleCopyEnterpriseLoginLink = useCallback(
    async (url: string, target: "banner" | "detail") => {
      if (copyLoginLinkTimerRef.current !== null) {
        clearTimeout(copyLoginLinkTimerRef.current);
        copyLoginLinkTimerRef.current = null;
      }
      setCopyLoginLinkErrorTarget(null);
      try {
        if (
          typeof navigator === "undefined" ||
          !navigator.clipboard ||
          typeof navigator.clipboard.writeText !== "function"
        ) {
          throw new Error("Clipboard unavailable");
        }
        await navigator.clipboard.writeText(url);
        setCopiedLoginLinkTarget(target);
        copyLoginLinkTimerRef.current = setTimeout(() => {
          setCopiedLoginLinkTarget((prev) => (prev === target ? null : prev));
          copyLoginLinkTimerRef.current = null;
        }, 2500);
      } catch {
        setCopiedLoginLinkTarget(null);
        setCopyLoginLinkErrorTarget(target);
      }
    },
    [],
  );

  const selectPrimarySmeAdmin = (
    items: readonly WorkspacePersonnelItem[],
    workspaceId: string,
  ): WorkspacePersonnelItem | null => {
    const normalizedId = workspaceId.toLowerCase();
    const candidates = items.filter(
      (item) =>
        item.role === "SME_ADMIN" &&
        item.workspaceId.toLowerCase() === normalizedId,
    );
    if (candidates.length === 0) {
      return null;
    }
    return candidates.find((item) => item.enabled) ?? candidates[0];
  };

  const loadAdminAccount = useCallback(
    async (workspaceId: string) => {
      if (!isAdminViewer) {
        return;
      }
      adminAccountAbortRef.current?.abort();
      const controller = new AbortController();
      adminAccountAbortRef.current = controller;
      const reqId = adminAccountRequestSeqRef.current + 1;
      adminAccountRequestSeqRef.current = reqId;
      setAdminAccountState({ status: "loading", admin: null });

      try {
        const items = await latestHandlersRef.current.loadPersonnel(workspaceId, {
          signal: controller.signal,
        });
        if (
          adminAccountRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        setAdminAccountState({
          status: "ready",
          admin: selectPrimarySmeAdmin(items, workspaceId),
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          adminAccountRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
        }
        setAdminAccountState({ status: "error", admin: null });
      }
    },
    [isAdminViewer, triggerAuthRedirect],
  );

  const loadEnterprisePersonnel = useCallback(
    async (workspaceId: string) => {
      personnelAbortRef.current?.abort();
      const controller = new AbortController();
      personnelAbortRef.current = controller;
      const reqId = personnelRequestSeqRef.current + 1;
      personnelRequestSeqRef.current = reqId;
      setEnterprisePersonnelState((prev) => ({
        status: "loading",
        items: prev.items,
      }));

      try {
        const items = await latestHandlersRef.current.loadPersonnel(workspaceId, {
          signal: controller.signal,
        });
        if (
          personnelRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        setEnterprisePersonnelState({ status: "ready", items });
      } catch (err) {
        if (
          isAbortError(err) ||
          personnelRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN" || err.status === 403) {
            setEnterprisePersonnelState({ status: "forbidden", items: [] });
            return;
          }
          if (err.code === "NOT_FOUND" || err.status === 404) {
            setEnterprisePersonnelState({ status: "not_found", items: [] });
            return;
          }
        }
        setEnterprisePersonnelState({ status: "error", items: [] });
      }
    },
    [triggerAuthRedirect],
  );

  const handleOpenEnterprisePersonnel = () => {
    if (
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail
    ) {
      return;
    }
    historyAbortRef.current?.abort();
    historyAbortRef.current = null;
    historyRequestSeqRef.current += 1;
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setPendingSetupDeliveryConfirm(null);
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setModalMode("personnel");
    void loadEnterprisePersonnel(detailState.workspaceId);
  };

  const resolvePersonnelValidationMessage = (
    field: WorkspacePersonnelCreateField,
    code: WorkspacePersonnelCreateValidationCode,
  ): string => {
    const errs = latestHandlersRef.current.enterprisePersonnelCopy.errors;
    switch (field) {
      case "username":
        return code === "USERNAME_REQUIRED"
          ? errs.usernameRequired
          : errs.usernameInvalid;
      case "displayName":
        return code === "DISPLAY_NAME_TOO_LONG"
          ? errs.displayNameTooLong
          : errs.displayNameRequired;
      case "contactEmail":
        if (code === "CONTACT_EMAIL_REQUIRED") return errs.contactEmailRequired;
        return code === "CONTACT_EMAIL_TOO_LONG"
          ? errs.contactEmailTooLong
          : errs.contactEmailInvalid;
      case "role":
        return errs.roleInvalid;
      case "requester":
        return code === "REQUESTER_TOO_LONG"
          ? errs.requesterTooLong
          : errs.requesterRequired;
      case "confirmationReference":
        return code === "CONFIRMATION_REFERENCE_TOO_LONG"
          ? errs.confirmationReferenceTooLong
          : errs.confirmationReferenceRequired;
    }
  };

  const handleCreatePersonnelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      isAdminViewer ||
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail ||
      isCreatingPersonnelRef.current
    ) {
      return;
    }

    const validation = validateWorkspacePersonnelCreateInput(personnelDraft);
    if (!validation.ok) {
      const mappedErrors: Partial<Record<WorkspacePersonnelCreateField, string>> = {};
      for (const [field, code] of Object.entries(validation.fieldErrors) as [
        WorkspacePersonnelCreateField,
        WorkspacePersonnelCreateValidationCode,
      ][]) {
        if (code) {
          mappedErrors[field] = resolvePersonnelValidationMessage(field, code);
        }
      }
      setPersonnelFieldErrors(mappedErrors);
      setPersonnelBanner({
        kind: "error",
        message: latestHandlersRef.current.enterprisePersonnelCopy.errors.validationBanner,
      });
      return;
    }

    const targetWorkspaceId = detailState.workspaceId;
    personnelCreateAbortRef.current?.abort();
    const controller = new AbortController();
    personnelCreateAbortRef.current = controller;
    isCreatingPersonnelRef.current = true;
    setIsCreatingPersonnel(true);
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);

    try {
      const created = await latestHandlersRef.current.createPersonnel(
        targetWorkspaceId,
        validation.payload,
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      isCreatingPersonnelRef.current = false;
      setIsCreatingPersonnel(false);
      setEnterprisePersonnelState((prev) => {
        const withoutDup = prev.items.filter((item) => item.id !== created.id);
        return { status: "ready", items: [created, ...withoutDup] };
      });
      setPersonnelCreateOpen(false);
      setPersonnelDraft({
        username: "",
        displayName: "",
        contactEmail: "",
        role: "OPERATOR",
        requester: "",
        confirmationReference: "",
      });
      setPersonnelFieldErrors({});
      setPersonnelBanner({
        kind: "success",
        message: latestHandlersRef.current.enterprisePersonnelCopy.createdNotice.replace(
          "{loginName}",
          created.loginName,
        ),
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      isCreatingPersonnelRef.current = false;
      setIsCreatingPersonnel(false);
      const errs = latestHandlersRef.current.enterprisePersonnelCopy.errors;
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "CONFLICT" || err.status === 409) {
          setPersonnelFieldErrors({ username: errs.duplicateLogin });
          setPersonnelBanner({ kind: "error", message: errs.duplicateLogin });
          return;
        }
        if (err.code === "FORBIDDEN" || err.status === 403) {
          setPersonnelBanner({ kind: "error", message: errs.forbidden });
          return;
        }
        if (err.code === "NOT_FOUND" || err.status === 404) {
          setPersonnelBanner({ kind: "error", message: errs.notFound });
          return;
        }
        if (err.code === "VALIDATION_ERROR" || err.status === 400) {
          setPersonnelBanner({ kind: "error", message: errs.validationBanner });
          return;
        }
      }
      setPersonnelBanner({ kind: "error", message: errs.unavailable });
    }
  };

  const handleConfirmSetupDelivery = async () => {
    const pending = pendingSetupDeliveryConfirm;
    if (!pending || isSendingSetupDeliveryRef.current) {
      return;
    }
    const controller = new AbortController();
    setupDeliveryAbortRef.current = controller;
    isSendingSetupDeliveryRef.current = true;
    setIsSendingSetupDelivery(true);
    if (isAdminViewer) {
      setSetupDeliveryBanner(null);
    } else {
      setPersonnelBanner(null);
    }

    const applyUpdatedMember = (member: WorkspacePersonnelItem) => {
      if (isAdminViewer) {
        setAdminAccountState({ status: "ready", admin: member });
      } else {
        setEnterprisePersonnelState((prev) => ({
          status: "ready",
          items: prev.items.some((item) => item.id === member.id)
            ? prev.items.map((item) => (item.id === member.id ? member : item))
            : [member, ...prev.items],
        }));
      }
    };

    const setSetupBanner = (banner: {
      readonly kind: "success" | "error" | "info";
      readonly message: string;
    }) => {
      if (isAdminViewer) {
        setSetupDeliveryBanner(banner);
      } else {
        setPersonnelBanner(banner);
      }
    };

    let didRequestSetupSuccess = false;

    try {
      let targetForDelivery = pending.admin;
      if (pending.mode === "reissue") {
        targetForDelivery = await latestHandlersRef.current.requestSetup(
          pending.workspaceId,
          pending.admin.id,
          { version: pending.admin.version },
          { signal: controller.signal },
        );
        if (
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== pending.workspaceId
        ) {
          return;
        }
        didRequestSetupSuccess = true;
        applyUpdatedMember(targetForDelivery);
      }

      const updated = await latestHandlersRef.current.sendSetupDelivery(
        pending.workspaceId,
        targetForDelivery.id,
        { version: targetForDelivery.version },
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== pending.workspaceId
      ) {
        return;
      }
      isSendingSetupDeliveryRef.current = false;
      setIsSendingSetupDelivery(false);
      if (isAdminViewer) {
        setIsRetryDeliveryPreferred(false);
      } else {
        setRetryDeliveryMemberIds((prev) => {
          const next = new Set(prev);
          next.delete(updated.id);
          return next;
        });
      }
      setPendingSetupDeliveryConfirm(null);
      applyUpdatedMember(updated);
      setSetupBanner({
        kind: "success",
        message: latestHandlersRef.current.adminAccountCopy.sentNotice.replace(
          "{email}",
          updated.contactEmail,
        ),
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== pending.workspaceId
      ) {
        return;
      }
      isSendingSetupDeliveryRef.current = false;
      setIsSendingSetupDelivery(false);
      setPendingSetupDeliveryConfirm(null);

      const errs = latestHandlersRef.current.adminAccountCopy;
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "FORBIDDEN" || err.status === 403) {
          setSetupBanner({ kind: "error", message: errs.forbidden });
          return;
        }
        if (err.code === "NOT_FOUND" || err.status === 404) {
          setSetupBanner({ kind: "error", message: errs.notFound });
          return;
        }
        if (err.code === "CONFLICT" || err.status === 409) {
          if (isAdminViewer) {
            setIsRetryDeliveryPreferred(false);
            void loadAdminAccount(pending.workspaceId);
          } else {
            setRetryDeliveryMemberIds((prev) => {
              const next = new Set(prev);
              next.delete(pending.admin.id);
              return next;
            });
            void loadEnterprisePersonnel(pending.workspaceId);
          }
          setSetupBanner({
            kind: "info",
            message: errs.conflictReloaded,
          });
          return;
        }
        if (err.code === "BACKEND_UNAVAILABLE" || err.status === 503) {
          if (isAdminViewer) {
            setIsRetryDeliveryPreferred(true);
          } else {
            setRetryDeliveryMemberIds((prev) => new Set(prev).add(pending.admin.id));
          }
          setSetupBanner({
            kind: "error",
            message: didRequestSetupSuccess
              ? errs.reissuePartialFailure
              : errs.deliveryUnavailable,
          });
          return;
        }
      }
      if (isAdminViewer) {
        setIsRetryDeliveryPreferred(true);
      } else {
        setRetryDeliveryMemberIds((prev) => new Set(prev).add(pending.admin.id));
      }
      setSetupBanner({
        kind: "error",
        message: didRequestSetupSuccess
          ? errs.reissuePartialFailure
          : errs.deliveryUnavailable,
      });
    }
  };

  const executeDetailLoad = useCallback(
    async (workspaceId: string, fallbackTitle: string) => {
      detailAbortRef.current?.abort();
      resetModalSubStates();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      const requestId = detailRequestSeqRef.current + 1;
      detailRequestSeqRef.current = requestId;
      openWorkspaceIdRef.current = workspaceId;

      setDetailState({
        open: true,
        workspaceId,
        fallbackTitle,
        status: "loading",
        detail: null,
      });

      try {
        const detail = await latestHandlersRef.current.loadDetail(workspaceId, {
          signal: controller.signal,
        });
        if (
          detailRequestSeqRef.current !== requestId ||
          controller.signal.aborted
        ) {
          return;
        }
        commitCompleteWorkspaceDetail(workspaceId, detail);
        void loadAdminAccount(workspaceId);
      } catch (err) {
        if (
          isAbortError(err) ||
          detailRequestSeqRef.current !== requestId ||
          controller.signal.aborted
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            setDetailState({
              open: true,
              workspaceId,
              fallbackTitle,
              status: "forbidden",
              detail: null,
            });
            return;
          }
          if (err.code === "NOT_FOUND") {
            setDetailState({
              open: true,
              workspaceId,
              fallbackTitle,
              status: "not_found",
              detail: null,
            });
            return;
          }
        }
        setDetailState({
          open: true,
          workspaceId,
          fallbackTitle,
          status: "error",
          detail: null,
        });
      }
    },
      [
        commitCompleteWorkspaceDetail,
        resetModalSubStates,
        triggerAuthRedirect,
      ],
  );

  const executeHistoryLoad = useCallback(
    async (
      workspaceId: string,
      targetHistoryQuery: NormalizedWorkspaceHistoryQuery,
    ) => {
      historyAbortRef.current?.abort();
      const controller = new AbortController();
      historyAbortRef.current = controller;
      const reqId = historyRequestSeqRef.current + 1;
      historyRequestSeqRef.current = reqId;

      setExpandedHistoryIds(new Set());
      setHistoryState((prev) => ({
        status: "loading",
        pageData: prev.pageData,
      }));

      try {
        const result = await latestHandlersRef.current.loadHistory(
          workspaceId,
          targetHistoryQuery,
          { signal: controller.signal },
        );
        if (
          historyRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (
          result.items.length === 0 &&
          result.totalElements > 0 &&
          result.totalPages > 0 &&
          targetHistoryQuery.page >= result.totalPages
        ) {
          const clampedQuery = {
            page: Math.max(0, result.totalPages - 1),
            size: targetHistoryQuery.size,
          };
          setHistoryQuery(clampedQuery);
          void executeHistoryLoad(workspaceId, clampedQuery);
          return;
        }
        setHistoryState({
          status: "ready",
          pageData: result,
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          historyRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            setHistoryState({ status: "forbidden", pageData: null });
            return;
          }
          if (err.code === "NOT_FOUND") {
            setHistoryState({ status: "not_found", pageData: null });
            return;
          }
        }
        setHistoryState({ status: "error", pageData: null });
      }
    },
    [triggerAuthRedirect],
  );

  const executeSpecHistoryLoad = useCallback(
    async (
      workspaceId: string,
      targetQuery: NormalizedWorkspaceHistoryQuery,
    ) => {
      specHistoryAbortRef.current?.abort();
      const controller = new AbortController();
      specHistoryAbortRef.current = controller;
      const reqId = specHistoryRequestSeqRef.current + 1;
      specHistoryRequestSeqRef.current = reqId;

      setExpandedSpecHistoryIds(new Set());
      setSpecHistoryState({
        status: "loading",
        pageData: null,
      });

      try {
        const result =
          await latestHandlersRef.current.loadSpecificationHistory(
            workspaceId,
            targetQuery,
            { signal: controller.signal },
          );
        if (
          specHistoryRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (
          result.items.length === 0 &&
          result.totalElements > 0 &&
          result.totalPages > 0 &&
          targetQuery.page >= result.totalPages
        ) {
          const clampedQuery = {
            page: Math.max(0, result.totalPages - 1),
            size: targetQuery.size,
          };
          setSpecHistoryQuery(clampedQuery);
          void executeSpecHistoryLoad(workspaceId, clampedQuery);
          return;
        }
        setSpecHistoryState({
          status: "ready",
          pageData: result,
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          specHistoryRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            loadedDetailRef.current = null;
            setExpandedSpecHistoryIds(new Set());
            setSpecificationState({ status: "forbidden", item: null });
            setSpecHistoryState({ status: "forbidden", pageData: null });
            return;
          }
          if (err.code === "NOT_FOUND") {
            loadedDetailRef.current = null;
            setExpandedSpecHistoryIds(new Set());
            setSpecificationState({ status: "workspace_not_found", item: null });
            setSpecHistoryState({ status: "not_found", pageData: null });
            return;
          }
        }
        setExpandedSpecHistoryIds(new Set());
        setSpecHistoryState({ status: "error", pageData: null });
      }
    },
    [triggerAuthRedirect],
  );

  const executeSpecificationLoad = useCallback(
    async (workspaceId: string) => {
      specificationAbortRef.current?.abort();
      const controller = new AbortController();
      specificationAbortRef.current = controller;
      const reqId = specificationRequestSeqRef.current + 1;
      specificationRequestSeqRef.current = reqId;

      setSpecAccessCheckError("");
      setSpecViewNotice("");
      setSpecificationState({
        status: "loading",
        item: null,
      });

      try {
        const result = await latestHandlersRef.current.loadSpecification(
          workspaceId,
          { signal: controller.signal },
        );
        if (
          specificationRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (result.workspaceId.trim().toLowerCase() !== workspaceId.trim().toLowerCase()) {
          setSpecificationState({ status: "error", item: null });
          return;
        }
        setSpecificationState({
          status: "ready",
          item: result,
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          specificationRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            if (!isAdminViewer) {
              loadedDetailRef.current = null;
            }
            setSpecificationState({ status: "forbidden", item: null });
            return;
          }
          if (err.code === "NOT_FOUND") {
            const notFoundReason = classifyWorkspaceSpecificationNotFound(
              err.detail,
            );
            if (notFoundReason === "NOT_SUBMITTED") {
              setSpecificationState({ status: "not_submitted", item: null });
              return;
            }
            if (notFoundReason === "WORKSPACE_NOT_FOUND") {
              if (!isAdminViewer) {
                loadedDetailRef.current = null;
              }
              setSpecificationState({
                status: "workspace_not_found",
                item: null,
              });
              return;
            }
            if (!isAdminViewer) {
              loadedDetailRef.current = null;
            }
            setSpecificationState({ status: "not_found", item: null });
            return;
          }
        }
        setSpecificationState({ status: "error", item: null });
      }
    },
    [isAdminViewer, triggerAuthRedirect],
  );

  const openWorkspaceForActiveSection = useCallback(
    (
      item: WorkspaceDirectoryItem,
      triggerEl?: HTMLButtonElement | null,
      options?: { readonly skipPushHistory?: boolean; readonly skipDirtyCheck?: boolean },
    ) => {
      if (isStaffFeaturePage && activeStaffFeature) {
        if (
          !options?.skipDirtyCheck &&
          detailState.open &&
          detailState.workspaceId !== item.id &&
          hasUnsavedChanges()
        ) {
          setPendingSpecDiscardAction({ kind: "switch_workspace", item });
          return;
        }
        configDraftDirtyRef.current = false;
        lastTriggerIdRef.current = item.id;
        lastTriggerElementRef.current = triggerEl ?? null;
        void executeDetailLoad(item.id, item.enterpriseName);
        modalModeRef.current = activeStaffFeature;
        setModalMode(activeStaffFeature);
        if (activeStaffFeature === "specification") {
          void executeSpecificationLoad(item.id);
        } else if (activeStaffFeature === "personnel") {
          void loadEnterprisePersonnel(item.id);
        }
        if (typeof window !== "undefined" && !options?.skipPushHistory) {
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.get("workspaceId") !== item.id) {
              url.searchParams.set("workspaceId", item.id);
              url.searchParams.delete("tab");
              url.searchParams.delete("testId");
              url.searchParams.delete("releaseId");
              const existingState =
                window.history.state && typeof window.history.state === "object"
                  ? (window.history.state as Record<string, unknown>)
                  : {};
              const nextIdx = currentHistoryIdxRef.current + 1;
              window.history.pushState(
                { ...existingState, __fgHistoryIndex: nextIdx },
                "",
                url.toString(),
              );
              currentHistoryIdxRef.current = nextIdx;
            }
          } catch {
            // Ignore history errors in restricted environments.
          }
        }
        return;
      }
      lastTriggerIdRef.current = item.id;
      lastTriggerElementRef.current = triggerEl ?? null;
      void executeDetailLoad(item.id, item.enterpriseName);
    },
    [
      activeStaffFeature,
      detailState,
      executeDetailLoad,
      hasUnsavedChanges,
      isStaffFeaturePage,
      loadEnterprisePersonnel,
      executeSpecificationLoad,
    ],
  );

  const handleOpenDetail = useCallback(
    (item: WorkspaceDirectoryItem, triggerEl?: HTMLButtonElement | null) => {
      openWorkspaceForActiveSection(item, triggerEl);
    },
    [openWorkspaceForActiveSection],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const urlWsId = params.get("workspaceId")?.trim();
    const urlTab = params.get("tab")?.trim();
    const isUuid = Boolean(
      urlWsId &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          urlWsId,
        ),
    );
    if (isStaffFeaturePage && activeStaffFeature) {
      initialPathnameRef.current = window.location.pathname;
      try {
        const existingState =
          window.history.state && typeof window.history.state === "object"
            ? (window.history.state as Record<string, unknown>)
            : {};
        const existingIdx = existingState.__fgHistoryIndex;
        if (typeof existingIdx === "number" && Number.isFinite(existingIdx)) {
          currentHistoryIdxRef.current = existingIdx;
        } else {
          window.history.replaceState(
            { ...existingState, __fgHistoryIndex: currentHistoryIdxRef.current },
            "",
            window.location.href,
          );
        }
      } catch {
        // Ignore history errors in restricted environments.
      }
    }
    if (isStaffFeaturePage && activeStaffFeature && isUuid && urlWsId) {
      restoringConfigurationUrlRef.current = true;
      void executeDetailLoad(urlWsId, "");
      modalModeRef.current = activeStaffFeature;
      setModalMode(activeStaffFeature);
      if (activeStaffFeature === "specification") {
        void executeSpecificationLoad(urlWsId);
      } else if (activeStaffFeature === "personnel") {
        void loadEnterprisePersonnel(urlWsId);
      }
      return;
    }
    if (urlTab === "configuration" && isUuid && urlWsId) {
      restoringConfigurationUrlRef.current = true;
      void executeDetailLoad(urlWsId, "");
      modalModeRef.current = "configuration";
      setModalMode("configuration");
    }
  }, [
    activeStaffFeature,
    executeDetailLoad,
    isStaffFeaturePage,
    loadEnterprisePersonnel,
    executeSpecificationLoad,
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !isStaffFeaturePage || !activeStaffFeature) {
      return;
    }
    const handlePopState = (event: PopStateEvent) => {
      const eventState =
        event?.state && typeof event.state === "object"
          ? (event.state as Record<string, unknown>)
          : window.history.state && typeof window.history.state === "object"
            ? (window.history.state as Record<string, unknown>)
            : null;
      const incomingIdx =
        typeof eventState?.__fgHistoryIndex === "number" &&
        Number.isFinite(eventState.__fgHistoryIndex)
          ? eventState.__fgHistoryIndex
          : null;

      if (ignoreNextPopStateRef.current) {
        ignoreNextPopStateRef.current = false;
        if (incomingIdx !== null) {
          currentHistoryIdxRef.current = incomingIdx;
        }
        return;
      }

      const targetUrl = window.location.href;
      const isCrossPage =
        Boolean(initialPathnameRef.current) &&
        window.location.pathname !== initialPathnameRef.current;
      const params = new URLSearchParams(window.location.search);
      const urlWsId = params.get("workspaceId")?.trim();
      const isUuid = Boolean(
        urlWsId &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            urlWsId,
          ),
      );
      const targetWorkspaceId = !isCrossPage && isUuid && urlWsId ? urlWsId : null;
      const delta =
        incomingIdx !== null ? incomingIdx - currentHistoryIdxRef.current : -1;

      if (
        !bypassDirtyOnNextPopStateRef.current &&
        hasUnsavedChanges() &&
        (isCrossPage || targetWorkspaceId !== openWorkspaceIdRef.current)
      ) {
        const navDelta = delta !== 0 ? delta : -1;
        ignoreNextPopStateRef.current = true;
        try {
          window.history.go(-navDelta);
        } catch {
          ignoreNextPopStateRef.current = false;
        }
        setPendingSpecDiscardAction({
          kind: "popstate",
          delta: navDelta,
          targetWorkspaceId,
          targetUrl,
        });
        return;
      }

      bypassDirtyOnNextPopStateRef.current = false;
      if (incomingIdx !== null) {
        currentHistoryIdxRef.current = incomingIdx;
      } else {
        currentHistoryIdxRef.current += delta;
      }
      configDraftDirtyRef.current = false;

      if (isCrossPage) {
        return;
      }
      if (!targetWorkspaceId) {
        if (openWorkspaceIdRef.current) {
          handleCloseDetail();
        }
        return;
      }
      if (openWorkspaceIdRef.current !== targetWorkspaceId) {
        void executeDetailLoad(targetWorkspaceId, "");
        modalModeRef.current = activeStaffFeature;
        setModalMode(activeStaffFeature);
        if (activeStaffFeature === "specification") {
          void executeSpecificationLoad(targetWorkspaceId);
        } else if (activeStaffFeature === "personnel") {
          void loadEnterprisePersonnel(targetWorkspaceId);
        }
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [
    activeStaffFeature,
    executeDetailLoad,
    handleCloseDetail,
    hasUnsavedChanges,
    isStaffFeaturePage,
    loadEnterprisePersonnel,
    executeSpecificationLoad,
  ]);

  const openDetailWorkspaceId = detailState.open
    ? (detailState.detail?.id ?? detailState.workspaceId)
    : undefined;
  const isDetailStateLoading = detailState.open && detailState.status === "loading";

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (restoringConfigurationUrlRef.current && isDetailStateLoading) {
      return;
    }
    restoringConfigurationUrlRef.current = false;
    try {
      const url = new URL(window.location.href);
      if (isStaffFeaturePage) {
        const existingState =
          window.history.state && typeof window.history.state === "object"
            ? (window.history.state as Record<string, unknown>)
            : {};
        if (detailState.open && openDetailWorkspaceId) {
          if (url.searchParams.get("workspaceId") !== openDetailWorkspaceId) {
            url.searchParams.set("workspaceId", openDetailWorkspaceId);
            window.history.replaceState(
              { ...existingState, __fgHistoryIndex: currentHistoryIdxRef.current },
              "",
              url.toString(),
            );
          }
        } else if (
          url.searchParams.has("workspaceId") ||
          url.searchParams.has("tab") ||
          url.searchParams.has("testId") ||
          url.searchParams.has("releaseId")
        ) {
          url.searchParams.delete("workspaceId");
          url.searchParams.delete("tab");
          url.searchParams.delete("testId");
          url.searchParams.delete("releaseId");
          window.history.replaceState(
            { ...existingState, __fgHistoryIndex: currentHistoryIdxRef.current },
            "",
            url.toString(),
          );
        }
        return;
      }
      if (detailState.open && openDetailWorkspaceId && modalMode === "configuration") {
        if (
          url.searchParams.get("workspaceId") !== openDetailWorkspaceId ||
          url.searchParams.get("tab") !== "configuration"
        ) {
          url.searchParams.set("workspaceId", openDetailWorkspaceId);
          url.searchParams.set("tab", "configuration");
          window.history.replaceState(window.history.state, "", url.toString());
        }
      } else if (
        url.searchParams.has("workspaceId") ||
        url.searchParams.has("tab") ||
        url.searchParams.has("testId") ||
        url.searchParams.has("releaseId")
      ) {
        url.searchParams.delete("workspaceId");
        url.searchParams.delete("tab");
        url.searchParams.delete("testId");
        url.searchParams.delete("releaseId");
        window.history.replaceState(window.history.state, "", url.toString());
      }
    } catch {
      // Ignore history errors in restricted environments.
    }
  }, [detailState.open, isDetailStateLoading, isStaffFeaturePage, openDetailWorkspaceId, modalMode]);

  const handleRetryDetail = useCallback(() => {
    if (!detailState.open) {
      return;
    }
    void executeDetailLoad(detailState.workspaceId, detailState.fallbackTitle);
  }, [detailState, executeDetailLoad]);

  const handleOpenSpecification = () => {
    if (!detailState.open || detailState.status !== "ready" || !detailState.detail) {
      return;
    }
    historyAbortRef.current?.abort();
    historyAbortRef.current = null;
    historyRequestSeqRef.current += 1;
    assignmentsAbortRef.current?.abort();
    assignmentsAbortRef.current = null;
    assignmentsRequestSeqRef.current += 1;
    eligibleAbortRef.current?.abort();
    eligibleAbortRef.current = null;
    eligibleRequestSeqRef.current += 1;
    assignAbortRef.current?.abort();
    assignAbortRef.current = null;
    assignRequestSeqRef.current += 1;
    removeAbortRef.current?.abort();
    removeAbortRef.current = null;
    removeRequestSeqRef.current += 1;
    isAssigningRef.current = false;
    isRemovingRef.current = false;
    setIsAssigning(false);
    setIsRemoving(false);
    setPendingRemoval(null);
    pendingEditOnRefreshRef.current = false;
    setIsPreparingEdit(false);
    clearPendingEligibleDebounce();
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    isSavingSpecRef.current = false;
    isCheckingSpecStatusRef.current = false;
    adminAccountAbortRef.current?.abort();
    adminAccountAbortRef.current = null;
    adminAccountRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setIsRetryDeliveryPreferred(false);
    setPendingSetupDeliveryConfirm(null);
    setSetupDeliveryBanner(null);
    setAdminAccountState({ status: "idle", admin: null });
    personnelAbortRef.current?.abort();
    personnelAbortRef.current = null;
    personnelRequestSeqRef.current += 1;
    personnelCreateAbortRef.current?.abort();
    personnelCreateAbortRef.current = null;
    isCreatingPersonnelRef.current = false;
    setIsCreatingPersonnel(false);
    setPersonnelCreateOpen(false);
    setPersonnelDraft({
      username: "",
      displayName: "",
      contactEmail: "",
      role: "OPERATOR",
      requester: "",
      confirmationReference: "",
    });
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setRetryDeliveryMemberIds(new Set());
    setEnterprisePersonnelState({ status: "idle", items: [] });
    setCopiedLoginLinkTarget(null);
    setCopyLoginLinkErrorTarget(null);
    if (copyLoginLinkTimerRef.current !== null) {
      clearTimeout(copyLoginLinkTimerRef.current);
      copyLoginLinkTimerRef.current = null;
    }
    specEditorRef.current = null;
    setSpecEditorState(null);
    setIsCheckingSpecCreateAccess(false);
    setSpecAccessCheckError("");
    setSpecDraft({
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    });
    setSpecFieldErrors({});
    setSpecBanner(null);
    setSpecViewNotice("");
    setConflictExistingSpec(null);
    setIsSavingSpec(false);
    setIsCheckingSpecStatus(false);
    modalModeRef.current = "specification";
    setModalMode("specification");
    setSpecificationState({ status: "loading", item: null });
    void executeSpecificationLoad(detailState.workspaceId);
  };

  const handleRetryOrRefreshSpecification = () => {
    if (!detailState.open) {
      return;
    }
    void executeSpecificationLoad(detailState.workspaceId);
  };

  const revokeStaffWorkspaceAccess = useCallback(
    (
      workspaceId: string,
      fallbackTitle: string,
      nextStatus: "forbidden" | "not_found",
    ) => {
      specSaveAbortRef.current?.abort();
      specSaveAbortRef.current = null;
      specSaveRequestSeqRef.current += 1;
      specCheckAbortRef.current?.abort();
      specCheckAbortRef.current = null;
      specCheckRequestSeqRef.current += 1;
      specHistoryAbortRef.current?.abort();
      specHistoryAbortRef.current = null;
      specHistoryRequestSeqRef.current += 1;
      specificationAbortRef.current?.abort();
      specificationAbortRef.current = null;
      specificationRequestSeqRef.current += 1;
      isSavingSpecRef.current = false;
      isCheckingSpecStatusRef.current = false;
      loadedDetailRef.current = null;
      specEditorRef.current = null;
      setSpecEditorState(null);
      setIsCheckingSpecCreateAccess(false);
      setSpecAccessCheckError("");
      setSpecDraft({
        businessSpecification: "",
        fieldDescriptions: "",
        knownAnomalyConditions: "",
      });
      setSpecFieldErrors({});
      setSpecBanner(null);
      setSpecViewNotice("");
      setConflictExistingSpec(null);
      setIsSavingSpec(false);
      setIsCheckingSpecStatus(false);
      setSpecHistoryQuery({ page: 0, size: DEFAULT_WORKSPACE_PAGE_SIZE });
      setSpecHistoryState({ status: "loading", pageData: null });
      setExpandedSpecHistoryIds(new Set());
      setSpecificationState({
        status: nextStatus === "forbidden" ? "forbidden" : "workspace_not_found",
        item: null,
      });
      modalModeRef.current = "view";
      setModalMode("view");
      setDetailState({
        open: true,
        workspaceId,
        fallbackTitle,
        status: nextStatus,
        detail: null,
      });
    },
    [],
  );

  const mapSpecificationFieldMessage = useCallback(
    (code: WorkspaceSpecificationValidationCode): string => {
      const errs = latestHandlersRef.current.specificationCopy.create.errors;
      switch (code) {
        case "BUSINESS_SPECIFICATION_REQUIRED":
          return errs.businessSpecRequired;
        case "BUSINESS_SPECIFICATION_TOO_LONG":
          return errs.businessSpecTooLong;
        case "FIELD_DESCRIPTIONS_TOO_LONG":
          return errs.fieldDescriptionsTooLong;
        case "KNOWN_ANOMALY_CONDITIONS_TOO_LONG":
          return errs.anomalyConditionsTooLong;
        default:
          return errs.validationFailed;
      }
    },
    [],
  );

  const handleSpecDraftFieldChange = (
    field: WorkspaceSpecificationField,
    nextValue: string,
  ) => {
    specDraftRef.current = {
      ...specDraftRef.current,
      [field]: nextValue,
    };
    setSpecDraft((prev) => ({
      ...prev,
      [field]: nextValue,
    }));
    setSpecFieldErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (
      specBanner?.kind === "validation" ||
      specBanner?.kind === "csrf" ||
      specBanner?.kind === "info"
    ) {
      setSpecBanner(null);
    }
  };

  const openFreshSpecificationCreateForm = (workspaceId: string) => {
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    setSpecAccessCheckError("");
    setSpecFieldErrors({});
    setSpecBanner(null);
    setSpecViewNotice("");
    setConflictExistingSpec(null);
    specBaselineRef.current = {
      businessSpecification: "",
      fieldDescriptions: null,
      knownAnomalyConditions: null,
    };
    specDraftRef.current = {
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    };
    setSpecDraft({
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    });
    const nextEditor: SpecificationEditorState = {
      mode: "create",
      workspaceId,
    };
    specEditorRef.current = nextEditor;
    setSpecEditorState(nextEditor);
  };

  const handleStartEditSpecification = (
    sourceSpec: WorkspaceSpecificationItem,
  ) => {
    if (
      isAdminViewer ||
      !detailState.open ||
      modalModeRef.current !== "specification" ||
      isSavingSpecRef.current
    ) {
      return;
    }
    if (
      sourceSpec.workspaceId.trim().toLowerCase() !==
      detailState.workspaceId.trim().toLowerCase()
    ) {
      return;
    }
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    isCheckingSpecStatusRef.current = false;
    setIsCheckingSpecStatus(false);
    setSpecAccessCheckError("");
    setSpecFieldErrors({});
    setSpecBanner(null);
    setSpecViewNotice("");
    setConflictExistingSpec(null);
    const initialDraft: SpecificationFormDraft = {
      businessSpecification: sourceSpec.businessSpecification,
      fieldDescriptions: sourceSpec.fieldDescriptions ?? "",
      knownAnomalyConditions: sourceSpec.knownAnomalyConditions ?? "",
    };
    specBaselineRef.current = {
      businessSpecification: sourceSpec.businessSpecification.trim(),
      fieldDescriptions: sourceSpec.fieldDescriptions?.trim() || null,
      knownAnomalyConditions: sourceSpec.knownAnomalyConditions?.trim() || null,
    };
    specDraftRef.current = initialDraft;
    setSpecDraft(initialDraft);
    const nextEditor: SpecificationEditorState = {
      mode: "edit",
      workspaceId: sourceSpec.workspaceId,
      baseVersion: sourceSpec.version,
    };
    specEditorRef.current = nextEditor;
    setSpecEditorState(nextEditor);
  };

  const handleStartCreateSpecification = async () => {
    if (
      isAdminViewer ||
      !detailState.open ||
      modalModeRef.current !== "specification" ||
      isCheckingSpecCreateAccess ||
      isSavingSpecRef.current
    ) {
      return;
    }

    const targetWorkspaceId = detailState.workspaceId;

    if (specificationState.status === "not_submitted") {
      openFreshSpecificationCreateForm(targetWorkspaceId);
      return;
    }

    if (specificationState.status !== "not_found") {
      return;
    }

    const fallbackTitle =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;

    specCheckAbortRef.current?.abort();
    const controller = new AbortController();
    specCheckAbortRef.current = controller;
    const checkId = specCheckRequestSeqRef.current + 1;
    specCheckRequestSeqRef.current = checkId;

    setSpecAccessCheckError("");
    setIsCheckingSpecCreateAccess(true);

    try {
      const freshDetail = await latestHandlersRef.current.loadDetail(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }
      if (
        freshDetail.id.trim().toLowerCase() !==
        targetWorkspaceId.trim().toLowerCase()
      ) {
        setIsCheckingSpecCreateAccess(false);
        setSpecAccessCheckError(
          latestHandlersRef.current.specificationCopy.create.errors
            .accessCheckUnavailable,
        );
        return;
      }
      commitCompleteWorkspaceDetail(targetWorkspaceId, freshDetail);
      setIsCheckingSpecCreateAccess(false);
      openFreshSpecificationCreateForm(targetWorkspaceId);
    } catch (err) {
      if (
        isAbortError(err) ||
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }
      setIsCheckingSpecCreateAccess(false);
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "FORBIDDEN") {
          revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "forbidden");
          return;
        }
        if (err.code === "NOT_FOUND") {
          revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "not_found");
          return;
        }
      }
      setSpecAccessCheckError(
        latestHandlersRef.current.specificationCopy.create.errors
          .accessCheckUnavailable,
      );
    }
  };

  const handleCancelCreateSpecification = () => {
    if (isSavingSpecRef.current) {
      return;
    }
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    isCheckingSpecStatusRef.current = false;
    setIsCheckingSpecStatus(false);
    specEditorRef.current = null;
    setSpecEditorState(null);
    setPendingSpecSaveConfirm(null);
    setPendingSpecDiscardAction(null);
    specBaselineRef.current = {
      businessSpecification: "",
      fieldDescriptions: null,
      knownAnomalyConditions: null,
    };
    specDraftRef.current = {
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    };
    setSpecDraft({
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    });
    setSpecFieldErrors({});
    setSpecBanner(null);
    setConflictExistingSpec(null);
  };

  const handleRequestCancelSpecification = () => {
    if (isSavingSpecRef.current) {
      return;
    }
    if (isSpecificationDraftDirty()) {
      setPendingSpecDiscardAction("cancel_editor");
      return;
    }
    handleCancelCreateSpecification();
  };

  const handleConfirmSpecDiscard = () => {
    const action = pendingSpecDiscardAction;
    setPendingSpecDiscardAction(null);
    configDraftDirtyRef.current = false;
    if (action === "close_detail") {
      handleCloseDetail();
    } else if (action === "cancel_editor") {
      handleCancelCreateSpecification();
    } else if (action && typeof action === "object" && action.kind === "switch_workspace") {
      handleCancelCreateSpecification();
      openWorkspaceForActiveSection(action.item, null, { skipDirtyCheck: true });
    } else if (action && typeof action === "object" && action.kind === "navigate") {
      handleCancelCreateSpecification();
      handleCloseDetail();
      action.proceed();
    } else if (action && typeof action === "object" && action.kind === "popstate") {
      handleCancelCreateSpecification();
      bypassDirtyOnNextPopStateRef.current = true;
      if (typeof window !== "undefined") {
        try {
          window.history.go(action.delta);
        } catch {
          bypassDirtyOnNextPopStateRef.current = false;
        }
      }
    }
  };

  const handleCloseSpecComparison = () => {
    if (isSavingSpecRef.current || isCheckingSpecStatusRef.current) {
      return;
    }
    setConflictExistingSpec(null);
    if (specBanner?.kind === "reconnected_existing") {
      setSpecBanner(null);
    }
  };

  const verifyEditDraftAccessAfterNotFound = async (
    targetWorkspaceId: string,
    baseVersion: number,
    fallbackTitle: string,
  ) => {
    specCheckAbortRef.current?.abort();
    const controller = new AbortController();
    specCheckAbortRef.current = controller;
    const checkId = specCheckRequestSeqRef.current + 1;
    specCheckRequestSeqRef.current = checkId;
    isCheckingSpecStatusRef.current = true;
    setIsCheckingSpecStatus(true);
    setSpecBanner(null);

    const checkingEditor: SpecificationEditorState = {
      mode: "edit",
      workspaceId: targetWorkspaceId,
      baseVersion,
      notFoundRecovery: "checking",
    };
    specEditorRef.current = checkingEditor;
    setSpecEditorState(checkingEditor);

    try {
      const detail = await latestHandlersRef.current.loadDetail(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification" ||
        specEditorRef.current?.mode !== "edit" ||
        specEditorRef.current.workspaceId.trim().toLowerCase() !==
          targetWorkspaceId.trim().toLowerCase()
      ) {
        return;
      }

      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);

      if (
        detail.id.trim().toLowerCase() !==
        targetWorkspaceId.trim().toLowerCase()
      ) {
        const failedEditor: SpecificationEditorState = {
          mode: "edit",
          workspaceId: targetWorkspaceId,
          baseVersion,
          notFoundRecovery: "check_failed",
        };
        specEditorRef.current = failedEditor;
        setSpecEditorState(failedEditor);
        return;
      }

      commitCompleteWorkspaceDetail(targetWorkspaceId, detail);
      const restoredEditor: SpecificationEditorState = {
        mode: "edit",
        workspaceId: targetWorkspaceId,
        baseVersion,
        notFoundRecovery: "restored",
      };
      specEditorRef.current = restoredEditor;
      setSpecEditorState(restoredEditor);
      setSpecBanner({
        kind: "edit_not_found_restored",
        message:
          latestHandlersRef.current.specificationCopy.edit.errors
            .saveNotFoundDraftPreserved,
      });
    } catch (detailErr) {
      if (
        isAbortError(detailErr) ||
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification" ||
        specEditorRef.current?.mode !== "edit" ||
        specEditorRef.current.workspaceId.trim().toLowerCase() !==
          targetWorkspaceId.trim().toLowerCase()
      ) {
        return;
      }

      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);

      if (isWorkspaceError(detailErr)) {
        if (
          detailErr.code === "SESSION_EXPIRED" ||
          detailErr.code === "UNAUTHENTICATED"
        ) {
          triggerAuthRedirect(detailErr.code);
          return;
        }
        if (detailErr.code === "FORBIDDEN") {
          revokeStaffWorkspaceAccess(
            targetWorkspaceId,
            fallbackTitle,
            "forbidden",
          );
          return;
        }
        if (detailErr.code === "NOT_FOUND") {
          revokeStaffWorkspaceAccess(
            targetWorkspaceId,
            fallbackTitle,
            "not_found",
          );
          return;
        }
      }

      const failedEditor: SpecificationEditorState = {
        mode: "edit",
        workspaceId: targetWorkspaceId,
        baseVersion,
        notFoundRecovery: "check_failed",
      };
      specEditorRef.current = failedEditor;
      setSpecEditorState(failedEditor);
    }
  };

  const handleRetryEditDraftAccessCheck = () => {
    const activeEditor = specEditorRef.current;
    if (
      isAdminViewer ||
      isSavingSpecRef.current ||
      isCheckingSpecStatusRef.current ||
      !detailState.open ||
      modalModeRef.current !== "specification" ||
      !activeEditor ||
      activeEditor.mode !== "edit" ||
      activeEditor.workspaceId.trim().toLowerCase() !==
        detailState.workspaceId.trim().toLowerCase()
    ) {
      return;
    }
    const fallbackTitle =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;
    void verifyEditDraftAccessAfterNotFound(
      activeEditor.workspaceId,
      activeEditor.baseVersion,
      fallbackTitle,
    );
  };

  const handleSpecificationFormSubmit = async (event: {
    preventDefault: () => void;
  }) => {
    event.preventDefault();
    const activeEditor = specEditorRef.current;
    if (
      isAdminViewer ||
      isSavingSpecRef.current ||
      isCheckingSpecStatusRef.current ||
      !detailState.open ||
      modalModeRef.current !== "specification" ||
      !activeEditor ||
      activeEditor.workspaceId.trim().toLowerCase() !==
        detailState.workspaceId.trim().toLowerCase() ||
      (activeEditor.mode === "edit" &&
        (activeEditor.notFoundRecovery === "checking" ||
          activeEditor.notFoundRecovery === "check_failed"))
    ) {
      return;
    }

    const validated = validateWorkspaceSpecificationCreateInput({
      businessSpecification: specDraft.businessSpecification,
      fieldDescriptions: specDraft.fieldDescriptions,
      knownAnomalyConditions: specDraft.knownAnomalyConditions,
    });
    if (!validated.ok) {
      const mapped: Partial<Record<WorkspaceSpecificationField, string>> = {};
      for (const fieldKey of [
        "businessSpecification",
        "fieldDescriptions",
        "knownAnomalyConditions",
      ] as const) {
        const code = validated.fieldErrors[fieldKey];
        if (code) {
          mapped[fieldKey] = mapSpecificationFieldMessage(code);
        }
      }
      setSpecFieldErrors(mapped);
      setSpecBanner(null);
      return;
    }

    if (activeEditor.mode === "edit") {
      const baseline = specBaselineRef.current;
      const fields = latestHandlersRef.current.specificationCopy.fields;
      const changedSections: ConfirmChangeItem[] = [];
      if (validated.payload.businessSpecification !== baseline.businessSpecification) {
        changedSections.push({ label: fields.businessSpecification });
      }
      if (validated.payload.fieldDescriptions !== baseline.fieldDescriptions) {
        changedSections.push({ label: fields.fieldDescriptions });
      }
      if (
        validated.payload.knownAnomalyConditions !==
        baseline.knownAnomalyConditions
      ) {
        changedSections.push({ label: fields.knownAnomalyConditions });
      }
      if (changedSections.length === 0) {
        setSpecFieldErrors({});
        setSpecBanner({
          kind: "info",
          message:
            latestHandlersRef.current.specificationCopy.edit.confirm.noChangesHint,
        });
        return;
      }
      setSpecFieldErrors({});
      setSpecBanner(null);
      setPendingSpecSaveConfirm({
        workspaceId: activeEditor.workspaceId,
        enterpriseName:
          detailState.detail?.enterpriseName ?? detailState.fallbackTitle,
        baseVersion: activeEditor.baseVersion,
        payload: validated.payload,
        changedSections,
      });
      return;
    }

    await executeSpecificationSave(activeEditor, validated.payload);
  };

  const handleConfirmSpecificationSave = async () => {
    const pending = pendingSpecSaveConfirm;
    const activeEditor = specEditorRef.current;
    if (
      !pending ||
      !activeEditor ||
      activeEditor.mode !== "edit" ||
      isSavingSpecRef.current
    ) {
      return;
    }
    await executeSpecificationSave(
      {
        ...activeEditor,
        workspaceId: pending.workspaceId,
        baseVersion: pending.baseVersion,
      },
      pending.payload,
    );
  };

  const executeSpecificationSave = async (
    activeEditor: SpecificationEditorState,
    payload: WorkspaceSpecificationCreatePayload,
  ) => {
    if (isSavingSpecRef.current) {
      return;
    }

    const targetWorkspaceId = activeEditor.workspaceId;
    const isEditMode = activeEditor.mode === "edit";
    const fallbackTitle = detailState.open
      ? (detailState.detail?.enterpriseName ?? detailState.fallbackTitle)
      : "";

    specSaveAbortRef.current?.abort();
    const controller = new AbortController();
    specSaveAbortRef.current = controller;
    const reqId = specSaveRequestSeqRef.current + 1;
    specSaveRequestSeqRef.current = reqId;
    isSavingSpecRef.current = true;
    setIsSavingSpec(true);
    setSpecFieldErrors({});
    setSpecBanner(null);

    try {
      const saved =
        activeEditor.mode === "edit"
          ? await latestHandlersRef.current.saveSpecification(
              targetWorkspaceId,
              {
                version: activeEditor.baseVersion,
                specification: payload,
              },
              { signal: controller.signal },
            )
          : await latestHandlersRef.current.createSpecification(
              targetWorkspaceId,
              payload,
              { signal: controller.signal },
            );

      if (
        specSaveRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }

      isSavingSpecRef.current = false;
      setIsSavingSpec(false);
      setPendingSpecSaveConfirm(null);

      if (
        saved.workspaceId.trim().toLowerCase() !==
        targetWorkspaceId.trim().toLowerCase()
      ) {
        setSpecBanner({
          kind: "network",
          message:
            latestHandlersRef.current.specificationCopy.create.errors
              .saveUnavailable,
        });
        return;
      }

      specEditorRef.current = null;
      setSpecEditorState(null);
      specBaselineRef.current = {
        businessSpecification: "",
        fieldDescriptions: null,
        knownAnomalyConditions: null,
      };
      specDraftRef.current = {
        businessSpecification: "",
        fieldDescriptions: "",
        knownAnomalyConditions: "",
      };
      setSpecDraft({
        businessSpecification: "",
        fieldDescriptions: "",
        knownAnomalyConditions: "",
      });
      setSpecFieldErrors({});
      setSpecBanner(null);
      setConflictExistingSpec(null);
      setSpecificationState({
        status: "ready",
        item: saved,
      });
      setSpecHistoryQuery((prev) => ({ page: 0, size: prev.size }));
      setSpecHistoryState({ status: "loading", pageData: null });
      setExpandedSpecHistoryIds(new Set());
      setSpecViewNotice(
        isEditMode
          ? latestHandlersRef.current.specificationCopy.edit.notices
              .updatedSuccess
          : latestHandlersRef.current.specificationCopy.create.notices
              .createdSuccess,
      );
    } catch (err) {
      if (
        isAbortError(err) ||
        specSaveRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }

      isSavingSpecRef.current = false;
      setIsSavingSpec(false);
      setPendingSpecSaveConfirm(null);

      const createErrs =
        latestHandlersRef.current.specificationCopy.create.errors;
      const specEditErrs =
        latestHandlersRef.current.specificationCopy.edit.errors;

      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "FORBIDDEN") {
          revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "forbidden");
          return;
        }
        if (err.code === "NOT_FOUND") {
          if (activeEditor.mode !== "edit") {
            revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "not_found");
            return;
          }
          const notFoundReason = classifyWorkspaceSpecificationNotFound(
            err.detail,
          );
          if (notFoundReason === "WORKSPACE_NOT_FOUND") {
            revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "not_found");
            return;
          }
          loadedDetailRef.current = null;
          setSpecFieldErrors({});
          setSpecBanner(null);
          setConflictExistingSpec(null);
          setSpecificationState({
            status:
              notFoundReason === "NOT_SUBMITTED" ? "not_submitted" : "not_found",
            item: null,
          });
          void verifyEditDraftAccessAfterNotFound(
            targetWorkspaceId,
            activeEditor.baseVersion,
            fallbackTitle,
          );
          return;
        }
        if (err.code === "CSRF_REJECTED") {
          setSpecBanner({
            kind: "csrf",
            message: createErrs.csrfRejected,
          });
          return;
        }
        if (err.code === "CONFLICT") {
          setSpecBanner({
            kind: "conflict",
            message: isEditMode
              ? specEditErrs.staleVersionConflict
              : createErrs.alreadyExistsConflict,
          });
          return;
        }
        if (err.code === "VALIDATION_ERROR") {
          const detailCode = err.detail as
            | WorkspaceSpecificationValidationCode
            | undefined;
          if (
            detailCode === "BUSINESS_SPECIFICATION_REQUIRED" ||
            detailCode === "BUSINESS_SPECIFICATION_TOO_LONG"
          ) {
            const msg = mapSpecificationFieldMessage(detailCode);
            setSpecFieldErrors({ businessSpecification: msg });
            setSpecBanner({ kind: "validation", message: msg });
            return;
          }
          if (detailCode === "FIELD_DESCRIPTIONS_TOO_LONG") {
            const msg = mapSpecificationFieldMessage(detailCode);
            setSpecFieldErrors({ fieldDescriptions: msg });
            setSpecBanner({ kind: "validation", message: msg });
            return;
          }
          if (detailCode === "KNOWN_ANOMALY_CONDITIONS_TOO_LONG") {
            const msg = mapSpecificationFieldMessage(detailCode);
            setSpecFieldErrors({ knownAnomalyConditions: msg });
            setSpecBanner({ kind: "validation", message: msg });
            return;
          }
          setSpecBanner({
            kind: "validation",
            message: createErrs.validationFailed,
          });
          return;
        }
      }

      setSpecBanner({
        kind: "network",
        message: createErrs.saveUnavailable,
      });
    }
  };

  const handleViewExistingSpecAfterConflict = async () => {
    if (
      isAdminViewer ||
      isSavingSpecRef.current ||
      isCheckingSpecStatusRef.current ||
      !detailState.open ||
      modalModeRef.current !== "specification"
    ) {
      return;
    }

    const targetWorkspaceId = detailState.workspaceId;
    const fallbackTitle =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;

    specCheckAbortRef.current?.abort();
    const controller = new AbortController();
    specCheckAbortRef.current = controller;
    const checkId = specCheckRequestSeqRef.current + 1;
    specCheckRequestSeqRef.current = checkId;
    isCheckingSpecStatusRef.current = true;
    setIsCheckingSpecStatus(true);

    try {
      const existing = await latestHandlersRef.current.loadSpecification(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }
      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);

      if (
        existing.workspaceId.trim().toLowerCase() !==
        targetWorkspaceId.trim().toLowerCase()
      ) {
        setSpecBanner({
          kind: "conflict",
          message:
            latestHandlersRef.current.specificationCopy.create.errors
              .loadExistingFailed,
        });
        return;
      }

      setSpecificationState({ status: "ready", item: existing });
      setConflictExistingSpec(existing);
      setSpecBanner({
        kind: "conflict",
        message:
          latestHandlersRef.current.specificationCopy.create.notices
            .loadedExistingForComparison,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }
      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);

      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "FORBIDDEN") {
          revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "forbidden");
          return;
        }
        if (err.code === "NOT_FOUND") {
          const reason = classifyWorkspaceSpecificationNotFound(err.detail);
          if (reason === "WORKSPACE_NOT_FOUND") {
            revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "not_found");
            return;
          }
          if (reason === "AMBIGUOUS") {
            try {
              const detail = await latestHandlersRef.current.loadDetail(
                targetWorkspaceId,
                { signal: controller.signal },
              );
              if (
                specCheckRequestSeqRef.current !== checkId ||
                controller.signal.aborted ||
                openWorkspaceIdRef.current !== targetWorkspaceId
              ) {
                return;
              }
              commitCompleteWorkspaceDetail(targetWorkspaceId, detail);
            } catch (detailErr) {
              if (isWorkspaceError(detailErr)) {
                if (
                  detailErr.code === "SESSION_EXPIRED" ||
                  detailErr.code === "UNAUTHENTICATED"
                ) {
                  triggerAuthRedirect(detailErr.code);
                  return;
                }
                if (detailErr.code === "FORBIDDEN") {
                  revokeStaffWorkspaceAccess(
                    targetWorkspaceId,
                    fallbackTitle,
                    "forbidden",
                  );
                  return;
                }
                if (detailErr.code === "NOT_FOUND") {
                  revokeStaffWorkspaceAccess(
                    targetWorkspaceId,
                    fallbackTitle,
                    "not_found",
                  );
                  return;
                }
              }
            }
          }
        }
      }

      setSpecBanner({
        kind: "conflict",
        message:
          latestHandlersRef.current.specificationCopy.create.errors
            .loadExistingFailed,
      });
    }
  };

  const handleCheckStatusAfterSpecDisconnect = async () => {
    if (
      isAdminViewer ||
      isSavingSpecRef.current ||
      isCheckingSpecStatusRef.current ||
      !detailState.open ||
      modalModeRef.current !== "specification"
    ) {
      return;
    }

    const targetWorkspaceId = detailState.workspaceId;
    const fallbackTitle =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;

    specCheckAbortRef.current?.abort();
    const controller = new AbortController();
    specCheckAbortRef.current = controller;
    const checkId = specCheckRequestSeqRef.current + 1;
    specCheckRequestSeqRef.current = checkId;
    isCheckingSpecStatusRef.current = true;
    setIsCheckingSpecStatus(true);

    try {
      const existing = await latestHandlersRef.current.loadSpecification(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }
      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);

      if (
        existing.workspaceId.trim().toLowerCase() !==
        targetWorkspaceId.trim().toLowerCase()
      ) {
        setSpecBanner({
          kind: "network",
          message:
            latestHandlersRef.current.specificationCopy.create.errors
              .checkStatusFailed,
        });
        return;
      }

      setSpecificationState({ status: "ready", item: existing });
      setConflictExistingSpec(existing);
      setSpecBanner({
        kind: "reconnected_existing",
        message:
          latestHandlersRef.current.specificationCopy.create.notices
            .reconnectedExistingNeutral,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        specCheckRequestSeqRef.current !== checkId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId ||
        modalModeRef.current !== "specification"
      ) {
        return;
      }

      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          isCheckingSpecStatusRef.current = false;
          setIsCheckingSpecStatus(false);
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "FORBIDDEN") {
          isCheckingSpecStatusRef.current = false;
          setIsCheckingSpecStatus(false);
          revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "forbidden");
          return;
        }
        if (err.code === "NOT_FOUND") {
          const reason = classifyWorkspaceSpecificationNotFound(err.detail);
          if (reason === "WORKSPACE_NOT_FOUND") {
            isCheckingSpecStatusRef.current = false;
            setIsCheckingSpecStatus(false);
            revokeStaffWorkspaceAccess(targetWorkspaceId, fallbackTitle, "not_found");
            return;
          }
          if (reason === "NOT_SUBMITTED") {
            isCheckingSpecStatusRef.current = false;
            setIsCheckingSpecStatus(false);
            const isEditingSpec = specEditorRef.current?.mode === "edit";
            setSpecBanner({
              kind: "info",
              message: isEditingSpec
                ? latestHandlersRef.current.specificationCopy.edit.notices
                    .reconnectedAbsentWarning
                : latestHandlersRef.current.specificationCopy.create.notices
                    .reconnectedNotSaved,
            });
            return;
          }
          try {
            const detail = await latestHandlersRef.current.loadDetail(
              targetWorkspaceId,
              { signal: controller.signal },
            );
            if (
              specCheckRequestSeqRef.current !== checkId ||
              controller.signal.aborted ||
              openWorkspaceIdRef.current !== targetWorkspaceId ||
              modalModeRef.current !== "specification"
            ) {
              return;
            }
            isCheckingSpecStatusRef.current = false;
            setIsCheckingSpecStatus(false);
            if (
              detail.id.trim().toLowerCase() !==
              targetWorkspaceId.trim().toLowerCase()
            ) {
              setSpecBanner({
                kind: "network",
                message:
                  latestHandlersRef.current.specificationCopy.create.errors
                    .checkStatusFailed,
              });
              return;
            }
            commitCompleteWorkspaceDetail(targetWorkspaceId, detail);
            const isEditingSpec = specEditorRef.current?.mode === "edit";
            setSpecBanner({
              kind: "info",
              message: isEditingSpec
                ? latestHandlersRef.current.specificationCopy.edit.notices
                    .reconnectedAbsentWarning
                : latestHandlersRef.current.specificationCopy.create.notices
                    .reconnectedNotSaved,
            });
            return;
          } catch (detailErr) {
            if (
              isAbortError(detailErr) ||
              specCheckRequestSeqRef.current !== checkId ||
              controller.signal.aborted ||
              openWorkspaceIdRef.current !== targetWorkspaceId ||
              modalModeRef.current !== "specification"
            ) {
              return;
            }
            isCheckingSpecStatusRef.current = false;
            setIsCheckingSpecStatus(false);
            if (isWorkspaceError(detailErr)) {
              if (
                detailErr.code === "SESSION_EXPIRED" ||
                detailErr.code === "UNAUTHENTICATED"
              ) {
                triggerAuthRedirect(detailErr.code);
                return;
              }
              if (detailErr.code === "FORBIDDEN") {
                revokeStaffWorkspaceAccess(
                  targetWorkspaceId,
                  fallbackTitle,
                  "forbidden",
                );
                return;
              }
              if (detailErr.code === "NOT_FOUND") {
                revokeStaffWorkspaceAccess(
                  targetWorkspaceId,
                  fallbackTitle,
                  "not_found",
                );
                return;
              }
            }
            setSpecBanner({
              kind: "network",
              message:
                latestHandlersRef.current.specificationCopy.create.errors
                  .checkStatusFailed,
            });
            return;
          }
        }
      }

      isCheckingSpecStatusRef.current = false;
      setIsCheckingSpecStatus(false);
      setSpecBanner({
        kind: "network",
        message:
          latestHandlersRef.current.specificationCopy.create.errors
            .checkStatusFailed,
      });
    }
  };

  const handleOpenHistory = () => {
    if (
      !isAdminViewer ||
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail
    ) {
      return;
    }
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    isSavingSpecRef.current = false;
    isCheckingSpecStatusRef.current = false;
    adminAccountAbortRef.current?.abort();
    adminAccountAbortRef.current = null;
    adminAccountRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setIsRetryDeliveryPreferred(false);
    setPendingSetupDeliveryConfirm(null);
    setSetupDeliveryBanner(null);
    setAdminAccountState({ status: "idle", admin: null });
    personnelAbortRef.current?.abort();
    personnelAbortRef.current = null;
    personnelRequestSeqRef.current += 1;
    personnelCreateAbortRef.current?.abort();
    personnelCreateAbortRef.current = null;
    isCreatingPersonnelRef.current = false;
    setIsCreatingPersonnel(false);
    setPersonnelCreateOpen(false);
    setPersonnelDraft({
      username: "",
      displayName: "",
      contactEmail: "",
      role: "OPERATOR",
      requester: "",
      confirmationReference: "",
    });
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setRetryDeliveryMemberIds(new Set());
    setEnterprisePersonnelState({ status: "idle", items: [] });
    setCopiedLoginLinkTarget(null);
    setCopyLoginLinkErrorTarget(null);
    if (copyLoginLinkTimerRef.current !== null) {
      clearTimeout(copyLoginLinkTimerRef.current);
      copyLoginLinkTimerRef.current = null;
    }
    removeAbortRef.current?.abort();
    removeAbortRef.current = null;
    removeRequestSeqRef.current += 1;
    isRemovingRef.current = false;
    setIsRemoving(false);
    setPendingRemoval(null);
    pendingEditOnRefreshRef.current = false;
    setIsPreparingEdit(false);
    const nextHistoryQuery: NormalizedWorkspaceHistoryQuery = {
      page: 0,
      size: historyQuery.size,
    };
    modalModeRef.current = "history";
    setModalMode("history");
    setHistoryQuery(nextHistoryQuery);
    setHistoryState({ status: "loading", pageData: null });
    void executeHistoryLoad(detailState.workspaceId, nextHistoryQuery);
  };

  const handleBackToDetailInfo = () => {
    const shouldReverifyStaffAccess =
      !isAdminViewer &&
      detailState.open &&
      modalMode === "specification" &&
      (specificationState.status === "forbidden" ||
        specificationState.status === "not_found" ||
        specificationState.status === "workspace_not_found");

    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    isSavingSpecRef.current = false;
    isCheckingSpecStatusRef.current = false;
    adminAccountAbortRef.current?.abort();
    adminAccountAbortRef.current = null;
    adminAccountRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setIsRetryDeliveryPreferred(false);
    setPendingSetupDeliveryConfirm(null);
    setSetupDeliveryBanner(null);
    setAdminAccountState({ status: "idle", admin: null });
    personnelAbortRef.current?.abort();
    personnelAbortRef.current = null;
    personnelRequestSeqRef.current += 1;
    personnelCreateAbortRef.current?.abort();
    personnelCreateAbortRef.current = null;
    isCreatingPersonnelRef.current = false;
    setIsCreatingPersonnel(false);
    setPersonnelCreateOpen(false);
    setPersonnelDraft({
      username: "",
      displayName: "",
      contactEmail: "",
      role: "OPERATOR",
      requester: "",
      confirmationReference: "",
    });
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setRetryDeliveryMemberIds(new Set());
    setEnterprisePersonnelState({ status: "idle", items: [] });
    setCopiedLoginLinkTarget(null);
    setCopyLoginLinkErrorTarget(null);
    if (copyLoginLinkTimerRef.current !== null) {
      clearTimeout(copyLoginLinkTimerRef.current);
      copyLoginLinkTimerRef.current = null;
    }
    historyAbortRef.current?.abort();
    historyAbortRef.current = null;
    historyRequestSeqRef.current += 1;
    assignmentsAbortRef.current?.abort();
    assignmentsAbortRef.current = null;
    assignmentsRequestSeqRef.current += 1;
    eligibleAbortRef.current?.abort();
    eligibleAbortRef.current = null;
    eligibleRequestSeqRef.current += 1;
    assignAbortRef.current?.abort();
    assignAbortRef.current = null;
    assignRequestSeqRef.current += 1;
    removeAbortRef.current?.abort();
    removeAbortRef.current = null;
    removeRequestSeqRef.current += 1;
    isAssigningRef.current = false;
    isRemovingRef.current = false;
    setIsAssigning(false);
    setIsRemoving(false);
    setPendingRemoval(null);
    specEditorRef.current = null;
    setSpecEditorState(null);
    setIsCheckingSpecCreateAccess(false);
    setSpecAccessCheckError("");
    setSpecDraft({
      businessSpecification: "",
      fieldDescriptions: "",
      knownAnomalyConditions: "",
    });
    setSpecFieldErrors({});
    setSpecBanner(null);
    setSpecViewNotice("");
    setConflictExistingSpec(null);
    setIsSavingSpec(false);
    setIsCheckingSpecStatus(false);
    clearPendingEligibleDebounce();
    modalModeRef.current = "view";
    setModalMode("view");

    if (shouldReverifyStaffAccess && detailState.open) {
      void executeDetailLoad(
        detailState.workspaceId,
        detailState.detail?.enterpriseName ?? detailState.fallbackTitle,
      );
    }
  };

  const refreshWorkspaceDetail = useCallback(
    async (
      workspaceId: string,
      options?: { readonly openEditWhenReady?: boolean },
    ) => {
      if (openWorkspaceIdRef.current !== workspaceId) {
        return;
      }
      if (options?.openEditWhenReady) {
        pendingEditOnRefreshRef.current = true;
        lastRefreshIntentEditRef.current = true;
        setIsPreparingEdit(true);
      }
      setDetailRefreshError("");

      if (isRefreshingDetailRef.current) {
        return;
      }

      detailSyncAbortRef.current?.abort();
      const controller = new AbortController();
      detailSyncAbortRef.current = controller;
      const syncId = detailSyncSeqRef.current + 1;
      detailSyncSeqRef.current = syncId;
      isRefreshingDetailRef.current = true;
      setIsRefreshingDetail(true);
      const priorVersion = loadedDetailRef.current?.version ?? -1;

      try {
        const freshDetail = await latestHandlersRef.current.loadDetail(
          workspaceId,
          { signal: controller.signal },
        );
        if (
          detailSyncSeqRef.current !== syncId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }

        const committed = commitCompleteWorkspaceDetail(
          workspaceId,
          freshDetail,
        );
        const targetKnown = knownWorkspaceVersionRef.current ?? 0;
        const wantOpenEdit = pendingEditOnRefreshRef.current;

        isRefreshingDetailRef.current = false;
        setIsRefreshingDetail(false);

        if (!committed || committed.version < targetKnown) {
          if (committed && committed.version > priorVersion) {
            void refreshWorkspaceDetail(workspaceId, {
              openEditWhenReady: wantOpenEdit,
            });
            return;
          }
          pendingEditOnRefreshRef.current = false;
          setIsPreparingEdit(false);
          setDetailRefreshError(
            latestHandlersRef.current.editCopy.errors.refreshBeforeEditFailed,
          );
          return;
        }

        pendingEditOnRefreshRef.current = false;
        setIsPreparingEdit(false);
        lastRefreshIntentEditRef.current = false;

        if (wantOpenEdit && modalModeRef.current === "view") {
          setViewNotice("");
          setEditFieldErrors({});
          setEditBanner(null);
          setEditBaseVersion(committed.version);
          setEditDraft(draftFromItem(committed));
          modalModeRef.current = "edit";
          setModalMode("edit");
        }
      } catch (err) {
        if (
          isAbortError(err) ||
          detailSyncSeqRef.current !== syncId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        isRefreshingDetailRef.current = false;
        pendingEditOnRefreshRef.current = false;
        setIsRefreshingDetail(false);
        setIsPreparingEdit(false);

        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "NOT_FOUND" && modalModeRef.current !== "edit") {
            const fallback =
              loadedDetailRef.current?.enterpriseName ?? "";
            resetModalSubStates();
            setDetailState({
              open: true,
              workspaceId,
              fallbackTitle: fallback,
              status: "not_found",
              detail: null,
            });
            setReloadNonce((n) => n + 1);
            return;
          }
        }

        if (modalModeRef.current !== "edit") {
          setDetailRefreshError(
            latestHandlersRef.current.editCopy.errors.refreshBeforeEditFailed,
          );
        }
      }
    },
    [commitCompleteWorkspaceDetail, resetModalSubStates, triggerAuthRedirect],
  );

  const observeWorkspaceVersion = useCallback(
    (workspaceId: string, observedVersion: number) => {
      if (openWorkspaceIdRef.current !== workspaceId) {
        return;
      }
      const nextKnown = Math.max(
        knownWorkspaceVersionRef.current ?? 0,
        observedVersion,
      );
      knownWorkspaceVersionRef.current = nextKnown;
      setKnownWorkspaceVersion(nextKnown);
      if (
        loadedDetailRef.current &&
        loadedDetailRef.current.version < nextKnown &&
        modalModeRef.current !== "edit"
      ) {
        void refreshWorkspaceDetail(workspaceId);
      }
    },
    [refreshWorkspaceDetail],
  );

  const applyConfirmedAssignmentsPage = useCallback(
    (
      workspaceId: string,
      pageResult: WorkspaceStaffAssignmentPageResponse,
      options?: {
        readonly extraAssignedStaffId?: string;
        readonly removedStaffId?: string;
        readonly replaceConfirmedSet?: boolean;
      },
    ) => {
      const sameVersion =
        !options?.replaceConfirmedSet &&
        confirmedAssignmentsVersionRef.current === pageResult.workspaceVersion;
      confirmedAssignmentsVersionRef.current = pageResult.workspaceVersion;
      setConfirmedAssignedStaffIds((prev) => {
        const next = sameVersion ? new Set(prev) : new Set<string>();
        if (options?.removedStaffId) {
          next.delete(options.removedStaffId);
        }
        for (const row of pageResult.items) {
          next.add(row.staffId);
        }
        if (options?.extraAssignedStaffId) {
          next.add(options.extraAssignedStaffId);
        }
        return next;
      });
      observeWorkspaceVersion(workspaceId, pageResult.workspaceVersion);
    },
    [observeWorkspaceVersion],
  );

  const executeAssignmentsLoad = useCallback(
    async (
      workspaceId: string,
      targetQuery: NormalizedWorkspaceStaffAssignmentsQuery,
      options?: {
        readonly extraAssignedStaffId?: string;
        readonly removedStaffId?: string;
        readonly replaceConfirmedSet?: boolean;
      },
    ) => {
      assignmentsAbortRef.current?.abort();
      const controller = new AbortController();
      assignmentsAbortRef.current = controller;
      const reqId = assignmentsRequestSeqRef.current + 1;
      assignmentsRequestSeqRef.current = reqId;

      setAssignmentsState((prev) => ({
        status: "loading",
        pageData: prev.pageData,
      }));

      try {
        const result = await latestHandlersRef.current.loadStaffAssignments(
          workspaceId,
          targetQuery,
          { signal: controller.signal },
        );
        if (
          assignmentsRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (
          result.items.length === 0 &&
          result.totalElements > 0 &&
          result.totalPages > 0 &&
          targetQuery.page >= result.totalPages
        ) {
          const clamped = {
            page: Math.max(0, result.totalPages - 1),
            size: targetQuery.size,
          };
          setAssignmentsQuery(clamped);
          void executeAssignmentsLoad(workspaceId, clamped, options);
          return;
        }
        applyConfirmedAssignmentsPage(workspaceId, result, options);
        setAssignmentsState({
          status: "ready",
          pageData: result,
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          assignmentsRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            setAssignmentsState({ status: "forbidden", pageData: null });
            return;
          }
          if (err.code === "NOT_FOUND") {
            setAssignmentsState({ status: "not_found", pageData: null });
            return;
          }
        }
        setAssignmentsState({ status: "error", pageData: null });
      }
    },
    [applyConfirmedAssignmentsPage, triggerAuthRedirect],
  );

  const executeEligibleStaffLoad = useCallback(
    async (
      workspaceId: string,
      targetQuery: NormalizedWorkspaceEligibleStaffQuery,
    ) => {
      eligibleAbortRef.current?.abort();
      const controller = new AbortController();
      eligibleAbortRef.current = controller;
      const reqId = eligibleRequestSeqRef.current + 1;
      eligibleRequestSeqRef.current = reqId;

      setEligibleState((prev) => ({
        status: "loading",
        pageData: prev.pageData,
      }));

      try {
        const result = await latestHandlersRef.current.loadEligibleStaff(
          workspaceId,
          targetQuery,
          { signal: controller.signal },
        );
        if (
          eligibleRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (result.items.length > 0) {
          setKnownStaffLoginsById((prev) => {
            const next = new Map(prev);
            for (const staffItem of result.items) {
              next.set(staffItem.id, staffItem.loginName);
            }
            return next;
          });
        }
        if (
          result.items.length === 0 &&
          result.totalElements > 0 &&
          result.totalPages > 0 &&
          targetQuery.page >= result.totalPages
        ) {
          const clamped = {
            search: targetQuery.search,
            page: Math.max(0, result.totalPages - 1),
            size: targetQuery.size,
          };
          setEligibleQuery(clamped);
          void executeEligibleStaffLoad(workspaceId, clamped);
          return;
        }
        setEligibleLoadedQuery(targetQuery);
        setEligibleState({
          status: "ready",
          pageData: result,
        });
      } catch (err) {
        if (
          isAbortError(err) ||
          eligibleRequestSeqRef.current !== reqId ||
          controller.signal.aborted ||
          openWorkspaceIdRef.current !== workspaceId
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            setEligibleState({ status: "forbidden", pageData: null });
            return;
          }
          if (err.code === "NOT_FOUND") {
            setEligibleState({ status: "not_found", pageData: null });
            return;
          }
          if (err.code === "VALIDATION_ERROR" && err.detail === "SEARCH_TOO_LONG") {
            setEligibleSearchError(
              latestHandlersRef.current.staffCopy.assign.errors.searchTooLong,
            );
            setEligibleState((prev) => ({
              status: "ready",
              pageData: prev.pageData,
            }));
            return;
          }
        }
        setEligibleState({ status: "error", pageData: null });
      }
    },
    [triggerAuthRedirect],
  );

  const handleOpenStaff = () => {
    if (
      !isAdminViewer ||
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail
    ) {
      return;
    }
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specSaveAbortRef.current?.abort();
    specSaveAbortRef.current = null;
    specSaveRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    isSavingSpecRef.current = false;
    isCheckingSpecStatusRef.current = false;
    adminAccountAbortRef.current?.abort();
    adminAccountAbortRef.current = null;
    adminAccountRequestSeqRef.current += 1;
    setupDeliveryAbortRef.current?.abort();
    setupDeliveryAbortRef.current = null;
    isSendingSetupDeliveryRef.current = false;
    setIsSendingSetupDelivery(false);
    setIsRetryDeliveryPreferred(false);
    setPendingSetupDeliveryConfirm(null);
    setSetupDeliveryBanner(null);
    setAdminAccountState({ status: "idle", admin: null });
    personnelAbortRef.current?.abort();
    personnelAbortRef.current = null;
    personnelRequestSeqRef.current += 1;
    personnelCreateAbortRef.current?.abort();
    personnelCreateAbortRef.current = null;
    isCreatingPersonnelRef.current = false;
    setIsCreatingPersonnel(false);
    setPersonnelCreateOpen(false);
    setPersonnelDraft({
      username: "",
      displayName: "",
      contactEmail: "",
      role: "OPERATOR",
      requester: "",
      confirmationReference: "",
    });
    setPersonnelFieldErrors({});
    setPersonnelBanner(null);
    setRetryDeliveryMemberIds(new Set());
    setEnterprisePersonnelState({ status: "idle", items: [] });
    setCopiedLoginLinkTarget(null);
    setCopyLoginLinkErrorTarget(null);
    if (copyLoginLinkTimerRef.current !== null) {
      clearTimeout(copyLoginLinkTimerRef.current);
      copyLoginLinkTimerRef.current = null;
    }
    removeAbortRef.current?.abort();
    removeAbortRef.current = null;
    removeRequestSeqRef.current += 1;
    isRemovingRef.current = false;
    lastDisconnectedRemoveStaffIdRef.current = null;
    setIsRemoving(false);
    setPendingRemoval(null);
    pendingEditOnRefreshRef.current = false;
    setIsPreparingEdit(false);
    historyAbortRef.current?.abort();
    historyRequestSeqRef.current += 1;
    clearPendingEligibleDebounce();

    const nextAssignmentsQuery: NormalizedWorkspaceStaffAssignmentsQuery = {
      page: 0,
      size: assignmentsQuery.size,
    };
    const nextEligibleQuery: NormalizedWorkspaceEligibleStaffQuery = {
      search: "",
      page: 0,
      size: eligibleQuery.size,
    };

    modalModeRef.current = "staff";
    setModalMode("staff");
    setStaffBanner(null);
    setSelectedStaffId("");
    setEligibleSearchInput("");
    setEligibleSearchError("");
    setAssignmentsQuery(nextAssignmentsQuery);
    setEligibleQuery(nextEligibleQuery);
    setEligibleLoadedQuery(null);
    setAssignmentsState({ status: "loading", pageData: null });
    setEligibleState({ status: "loading", pageData: null });
    void executeAssignmentsLoad(detailState.workspaceId, nextAssignmentsQuery);
    void executeEligibleStaffLoad(detailState.workspaceId, nextEligibleQuery);
  };

  const handleAssignmentsPageChange = (nextZeroBasedPage: number) => {
    if (
      !detailState.open ||
      nextZeroBasedPage < 0 ||
      nextZeroBasedPage === assignmentsQuery.page
    ) {
      return;
    }
    const nextQuery = {
      page: nextZeroBasedPage,
      size: assignmentsQuery.size,
    };
    setAssignmentsQuery(nextQuery);
    void executeAssignmentsLoad(detailState.workspaceId, nextQuery);
  };

  const handleAssignmentsPageSizeChange = (nextSize: number) => {
    if (!detailState.open) {
      return;
    }
    const nextQuery = {
      page: 0,
      size: nextSize,
    };
    setAssignmentsQuery(nextQuery);
    void executeAssignmentsLoad(detailState.workspaceId, nextQuery);
  };

  const handleRetryOrRefreshAssignments = () => {
    if (!detailState.open) {
      return;
    }
    void executeAssignmentsLoad(detailState.workspaceId, assignmentsQuery);
  };

  const commitEligibleSearch = useCallback(
    (workspaceId: string, rawValue: string, currentSize: number) => {
      clearPendingEligibleDebounce();
      if (rawValue.length > MAX_WORKSPACE_SEARCH_LENGTH) {
        setEligibleSearchError(
          latestHandlersRef.current.staffCopy.assign.errors.searchTooLong,
        );
        return;
      }
      setEligibleSearchError("");
      const trimmed = rawValue.trim();
      const nextQuery: NormalizedWorkspaceEligibleStaffQuery = {
        search: trimmed,
        page: 0,
        size: currentSize,
      };
      setEligibleQuery(nextQuery);
      void executeEligibleStaffLoad(workspaceId, nextQuery);
    },
    [clearPendingEligibleDebounce, executeEligibleStaffLoad],
  );

  const handleEligibleSearchInputChange = (nextValue: string) => {
    setEligibleSearchInput(nextValue);
    if (!detailState.open) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    if (nextValue.length > MAX_WORKSPACE_SEARCH_LENGTH) {
      clearPendingEligibleDebounce();
      setEligibleSearchError(staffCopy.assign.errors.searchTooLong);
      return;
    }
    if (eligibleSearchError) {
      setEligibleSearchError("");
    }
    clearPendingEligibleDebounce();
    if (searchDebounceMs <= 0) {
      commitEligibleSearch(targetWorkspaceId, nextValue, eligibleQuery.size);
      return;
    }
    eligibleDebounceTimerRef.current = setTimeout(() => {
      eligibleDebounceTimerRef.current = null;
      if (openWorkspaceIdRef.current === targetWorkspaceId) {
        commitEligibleSearch(targetWorkspaceId, nextValue, eligibleQuery.size);
      }
    }, searchDebounceMs);
  };

  const handleEligibleSearchFormSubmit = (event: {
    preventDefault: () => void;
  }) => {
    event.preventDefault();
    if (!detailState.open) {
      return;
    }
    commitEligibleSearch(
      detailState.workspaceId,
      eligibleSearchInput,
      eligibleQuery.size,
    );
  };

  const handleClearEligibleSearch = () => {
    if (!detailState.open) {
      return;
    }
    clearPendingEligibleDebounce();
    setEligibleSearchInput("");
    setEligibleSearchError("");
    const nextQuery: NormalizedWorkspaceEligibleStaffQuery = {
      search: "",
      page: 0,
      size: eligibleQuery.size,
    };
    setEligibleQuery(nextQuery);
    void executeEligibleStaffLoad(detailState.workspaceId, nextQuery);
  };

  const handleEligiblePageChange = (nextZeroBasedPage: number) => {
    if (
      !detailState.open ||
      nextZeroBasedPage < 0 ||
      nextZeroBasedPage === eligibleQuery.page
    ) {
      return;
    }
    clearPendingEligibleDebounce();
    setEligibleSearchInput(eligibleQuery.search);
    setEligibleSearchError("");
    const nextQuery: NormalizedWorkspaceEligibleStaffQuery = {
      search: eligibleQuery.search,
      page: nextZeroBasedPage,
      size: eligibleQuery.size,
    };
    setEligibleQuery(nextQuery);
    void executeEligibleStaffLoad(detailState.workspaceId, nextQuery);
  };

  const handleEligiblePageSizeChange = (nextSize: number) => {
    if (!detailState.open) {
      return;
    }
    clearPendingEligibleDebounce();
    const trimmed = eligibleSearchInput.trim();
    setEligibleSearchError("");
    const nextQuery: NormalizedWorkspaceEligibleStaffQuery = {
      search:
        trimmed.length <= MAX_WORKSPACE_SEARCH_LENGTH
          ? trimmed
          : eligibleQuery.search,
      page: 0,
      size: nextSize,
    };
    setEligibleQuery(nextQuery);
    void executeEligibleStaffLoad(detailState.workspaceId, nextQuery);
  };

  const handleRetryOrRefreshEligible = () => {
    if (!detailState.open) {
      return;
    }
    clearPendingEligibleDebounce();
    const trimmed = eligibleSearchInput.trim();
    if (
      eligibleSearchInput.length <= MAX_WORKSPACE_SEARCH_LENGTH &&
      trimmed !== eligibleQuery.search
    ) {
      const nextQuery: NormalizedWorkspaceEligibleStaffQuery = {
        search: trimmed,
        page: 0,
        size: eligibleQuery.size,
      };
      setEligibleQuery(nextQuery);
      void executeEligibleStaffLoad(detailState.workspaceId, nextQuery);
      return;
    }
    void executeEligibleStaffLoad(detailState.workspaceId, eligibleQuery);
  };

  const handleSelectEligibleStaff = (candidate: WorkspaceEligibleStaffItem) => {
    setSelectedStaffId(candidate.id);
    setKnownStaffLoginsById((prev) => {
      if (prev.get(candidate.id) === candidate.loginName) {
        return prev;
      }
      const next = new Map(prev);
      next.set(candidate.id, candidate.loginName);
      return next;
    });
    if (staffBanner?.kind === "validation") {
      setStaffBanner(null);
    }
  };

  const handleReloadAssignmentsAfterConflict = async () => {
    if (!detailState.open || isAssigning || isRemoving || isReloadingStaffStatus) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    const reqId = assignmentsRequestSeqRef.current + 1;
    assignmentsRequestSeqRef.current = reqId;
    assignmentsAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentsAbortRef.current = controller;
    setIsReloadingStaffStatus(true);

    const nextQuery = { page: 0, size: assignmentsQuery.size };
    setAssignmentsQuery(nextQuery);

    try {
      const freshAssignments =
        await latestHandlersRef.current.loadStaffAssignments(
          targetWorkspaceId,
          nextQuery,
          { signal: controller.signal },
        );
      if (
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      applyConfirmedAssignmentsPage(targetWorkspaceId, freshAssignments, {
        replaceConfirmedSet: true,
      });
      setAssignmentsState({
        status: "ready",
        pageData: freshAssignments,
      });
      setStaffBanner({
        kind: "info",
        message:
          latestHandlersRef.current.staffCopy.assign.notices
            .reloadedVersionNotice,
      });
      void refreshWorkspaceDetail(targetWorkspaceId);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      if (
        isAbortError(err) ||
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          setAssignmentsState({ status: "not_found", pageData: null });
          setStaffBanner({
            kind: "not_found",
            message:
              latestHandlersRef.current.staffCopy.assign.errors.notFoundAssign,
          });
          return;
        }
        if (err.code === "FORBIDDEN") {
          setAssignmentsState({ status: "forbidden", pageData: null });
          setStaffBanner({
            kind: "forbidden",
            message:
              latestHandlersRef.current.staffCopy.assign.errors.forbiddenAssign,
          });
          return;
        }
      }
      setStaffBanner({
        kind: "network",
        message:
          latestHandlersRef.current.staffCopy.assign.errors.assignUnavailable,
      });
    } finally {
      if (
        assignmentsRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsReloadingStaffStatus(false);
      }
    }
  };

  const handleReloadStatusAfterAssignDisconnect = async () => {
    if (!detailState.open || isAssigning || isRemoving || isReloadingStaffStatus) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    const reqId = assignmentsRequestSeqRef.current + 1;
    assignmentsRequestSeqRef.current = reqId;
    assignmentsAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentsAbortRef.current = controller;
    setIsReloadingStaffStatus(true);

    const nextQuery = { page: 0, size: assignmentsQuery.size };
    setAssignmentsQuery(nextQuery);

    try {
      const freshAssignments =
        await latestHandlersRef.current.loadStaffAssignments(
          targetWorkspaceId,
          nextQuery,
          { signal: controller.signal },
        );
      if (
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      applyConfirmedAssignmentsPage(targetWorkspaceId, freshAssignments, {
        replaceConfirmedSet: true,
      });
      setAssignmentsState({
        status: "ready",
        pageData: freshAssignments,
      });
      void refreshWorkspaceDetail(targetWorkspaceId);
      setReloadNonce((n) => n + 1);

      const isSelectedNowOnFirstPage =
        Boolean(selectedStaffId) &&
        freshAssignments.items.some((i) => i.staffId === selectedStaffId);
      setStaffBanner({
        kind: "info",
        message: isSelectedNowOnFirstPage
          ? latestHandlersRef.current.staffCopy.assign.notices
              .reconnectedAssignedNotice
          : latestHandlersRef.current.staffCopy.assign.notices
              .reconnectedNotConfirmedNotice,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          setAssignmentsState({ status: "not_found", pageData: null });
          setStaffBanner({
            kind: "not_found",
            message:
              latestHandlersRef.current.staffCopy.assign.errors.notFoundAssign,
          });
          return;
        }
      }
      setStaffBanner({
        kind: "network",
        message:
          latestHandlersRef.current.staffCopy.assign.errors.assignUnavailable,
      });
    } finally {
      if (
        assignmentsRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsReloadingStaffStatus(false);
      }
    }
  };

  const handleAssignStaffSubmit = async () => {
    if (
      !isAdminViewer ||
      isAssigningRef.current ||
      isRemovingRef.current ||
      isReloadingStaffStatus ||
      !detailState.open ||
      assignmentsState.status !== "ready" ||
      assignmentsState.pageData === null
    ) {
      return;
    }

    if (!selectedStaffId) {
      setStaffBanner({
        kind: "validation",
        message: staffCopy.assign.errors.staffSelectionRequired,
      });
      return;
    }

    const targetWorkspaceId = detailState.workspaceId;
    const targetStaffId = selectedStaffId;
    const submittedVersion = assignmentsState.pageData.workspaceVersion;

    const reqId = assignRequestSeqRef.current + 1;
    assignRequestSeqRef.current = reqId;
    assignAbortRef.current?.abort();
    const controller = new AbortController();
    assignAbortRef.current = controller;
    isAssigningRef.current = true;
    setIsAssigning(true);
    setStaffBanner(null);

    try {
      const result = await latestHandlersRef.current.assignStaff(
        targetWorkspaceId,
        {
          staffId: targetStaffId,
          version: submittedVersion,
        },
        { signal: controller.signal },
      );

      if (
        assignRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isAssigningRef.current = false;
      setIsAssigning(false);

      const wasAlreadyActiveNoop =
        result.workspaceVersion === submittedVersion;

      confirmedAssignmentsVersionRef.current = result.workspaceVersion;
      if (result.assigned) {
        setConfirmedAssignedStaffIds((prev) => {
          const next = new Set(prev);
          next.add(result.staffId);
          return next;
        });
      }

      observeWorkspaceVersion(targetWorkspaceId, result.workspaceVersion);

      setHistoryState({ status: "loading", pageData: null });
      setHistoryQuery((prev) => ({ page: 0, size: prev.size }));

      setStaffBanner({
        kind: "info",
        message: wasAlreadyActiveNoop
          ? latestHandlersRef.current.staffCopy.assign.notices
              .alreadyAssignedNoop
          : latestHandlersRef.current.staffCopy.assign.notices.assignedSuccess,
      });

      const refreshedAssignmentsQuery = {
        page: 0,
        size: assignmentsQuery.size,
      };
      setAssignmentsQuery(refreshedAssignmentsQuery);
      void executeAssignmentsLoad(
        targetWorkspaceId,
        refreshedAssignmentsQuery,
        result.assigned ? { extraAssignedStaffId: result.staffId } : undefined,
      );

      if (!wasAlreadyActiveNoop) {
        setReloadNonce((n) => n + 1);
      }
    } catch (err) {
      if (
        isAbortError(err) ||
        assignRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isAssigningRef.current = false;
      setIsAssigning(false);

      const errs = latestHandlersRef.current.staffCopy.assign.errors;
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "CONFLICT") {
          setStaffBanner({
            kind: "conflict_stale",
            message: errs.staleVersionConflict,
          });
          return;
        }
        if (err.code === "FORBIDDEN") {
          setStaffBanner({
            kind: "forbidden",
            message: errs.forbiddenAssign,
          });
          return;
        }
        if (err.code === "CSRF_REJECTED") {
          setStaffBanner({
            kind: "csrf",
            message: errs.csrfRejected,
          });
          return;
        }
        if (err.code === "NOT_FOUND") {
          setStaffBanner({
            kind: "not_found",
            message: errs.notFoundAssign,
          });
          return;
        }
        if (err.code === "VALIDATION_ERROR") {
          setStaffBanner({
            kind: "ineligible",
            message: errs.ineligibleOrInvalid,
          });
          return;
        }
      }

      setStaffBanner({
        kind: "network",
        message: errs.assignUnavailable,
      });
    }
  };

  const handleOpenRemoveConfirm = (assignment: WorkspaceStaffAssignmentItem) => {
    if (
      !detailState.open ||
      assignmentsState.status !== "ready" ||
      assignmentsState.pageData === null ||
      isRemovingRef.current ||
      isAssigningRef.current ||
      isReloadingStaffStatus
    ) {
      return;
    }
    const exactLogin = knownStaffLoginsById.get(assignment.staffId);
    const staffDisplay = exactLogin
      ? `${exactLogin} (${assignment.staffId})`
      : assignment.staffId;
    const enterpriseDisplay =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;

    setPendingRemoval({
      workspaceId: detailState.workspaceId,
      enterpriseDisplay,
      staffId: assignment.staffId,
      staffDisplay,
      boundVersion: assignmentsState.pageData.workspaceVersion,
    });
  };

  const reloadAssignmentsAfterRemoveConflict = async (
    targetWorkspaceId: string,
    targetSize: number,
  ) => {
    if (openWorkspaceIdRef.current !== targetWorkspaceId) {
      return;
    }
    const reqId = assignmentsRequestSeqRef.current + 1;
    assignmentsRequestSeqRef.current = reqId;
    assignmentsAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentsAbortRef.current = controller;
    setIsReloadingStaffStatus(true);

    const nextQuery = { page: 0, size: targetSize };
    setAssignmentsQuery(nextQuery);

    try {
      const freshAssignments =
        await latestHandlersRef.current.loadStaffAssignments(
          targetWorkspaceId,
          nextQuery,
          { signal: controller.signal },
        );
      if (
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      applyConfirmedAssignmentsPage(targetWorkspaceId, freshAssignments, {
        replaceConfirmedSet: true,
      });
      setAssignmentsState({
        status: "ready",
        pageData: freshAssignments,
      });
      setStaffBanner({
        kind: "validation",
        message:
          latestHandlersRef.current.staffCopy.remove.errors
            .staleVersionConflict,
      });
      void refreshWorkspaceDetail(targetWorkspaceId);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      if (
        isAbortError(err) ||
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          setAssignmentsState({ status: "not_found", pageData: null });
          setStaffBanner({
            kind: "not_found",
            message:
              latestHandlersRef.current.staffCopy.remove.errors.notFoundRemove,
          });
          return;
        }
        if (err.code === "FORBIDDEN") {
          setAssignmentsState({ status: "forbidden", pageData: null });
          setStaffBanner({
            kind: "forbidden",
            message:
              latestHandlersRef.current.staffCopy.remove.errors.forbiddenRemove,
          });
          return;
        }
      }
      setStaffBanner({
        kind: "remove_conflict_reload_failed",
        message:
          latestHandlersRef.current.staffCopy.remove.errors
            .staleVersionReloadFailed,
      });
    } finally {
      if (
        assignmentsRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsReloadingStaffStatus(false);
      }
    }
  };

  const handleReloadStatusAfterRemoveDisconnect = async () => {
    if (!detailState.open || isRemoving || isAssigning || isReloadingStaffStatus) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    const targetRemovedStaffId = lastDisconnectedRemoveStaffIdRef.current;
    const reqId = assignmentsRequestSeqRef.current + 1;
    assignmentsRequestSeqRef.current = reqId;
    assignmentsAbortRef.current?.abort();
    const controller = new AbortController();
    assignmentsAbortRef.current = controller;
    setIsReloadingStaffStatus(true);

    const nextQuery = { page: 0, size: assignmentsQuery.size };
    setAssignmentsQuery(nextQuery);

    try {
      const freshAssignments =
        await latestHandlersRef.current.loadStaffAssignments(
          targetWorkspaceId,
          nextQuery,
          { signal: controller.signal },
        );
      if (
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      applyConfirmedAssignmentsPage(targetWorkspaceId, freshAssignments, {
        replaceConfirmedSet: true,
      });
      setAssignmentsState({
        status: "ready",
        pageData: freshAssignments,
      });
      setHistoryState({ status: "loading", pageData: null });
      setHistoryQuery((prev) => ({ page: 0, size: prev.size }));
      void refreshWorkspaceDetail(targetWorkspaceId);
      setReloadNonce((n) => n + 1);

      const isStillOnFirstPage =
        Boolean(targetRemovedStaffId) &&
        freshAssignments.items.some(
          (i) => i.staffId === targetRemovedStaffId,
        );
      const isConfirmedAbsentEverywhere =
        Boolean(targetRemovedStaffId) &&
        !isStillOnFirstPage &&
        freshAssignments.totalPages <= 1;

      setStaffBanner({
        kind: "info",
        message: isStillOnFirstPage
          ? latestHandlersRef.current.staffCopy.remove.notices
              .reconnectedStillAssigned
          : isConfirmedAbsentEverywhere
            ? latestHandlersRef.current.staffCopy.remove.notices
                .reconnectedRemoved
            : latestHandlersRef.current.staffCopy.remove.notices
                .reconnectedRefreshed,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        assignmentsRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          setAssignmentsState({ status: "not_found", pageData: null });
          setStaffBanner({
            kind: "not_found",
            message:
              latestHandlersRef.current.staffCopy.remove.errors.notFoundRemove,
          });
          return;
        }
        if (err.code === "FORBIDDEN") {
          confirmedAssignmentsVersionRef.current = null;
          setConfirmedAssignedStaffIds(new Set());
          setAssignmentsState({ status: "forbidden", pageData: null });
          setStaffBanner({
            kind: "forbidden",
            message:
              latestHandlersRef.current.staffCopy.assigned.states.forbiddenDesc,
          });
          return;
        }
      }
      setStaffBanner({
        kind: "remove_network",
        message:
          latestHandlersRef.current.staffCopy.remove.errors.removeUnavailable,
      });
    } finally {
      if (
        assignmentsRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsReloadingStaffStatus(false);
      }
    }
  };

  const handleConfirmRemoveStaff = async () => {
    if (
      !isAdminViewer ||
      isRemovingRef.current ||
      isAssigningRef.current ||
      isReloadingStaffStatus ||
      !pendingRemoval ||
      !detailState.open ||
      detailState.workspaceId !== pendingRemoval.workspaceId
    ) {
      return;
    }

    const targetWorkspaceId = pendingRemoval.workspaceId;
    const targetStaffId = pendingRemoval.staffId;
    const submittedVersion = pendingRemoval.boundVersion;
    const currentItemsCount = assignmentsState.pageData?.items.length ?? 0;
    const currentPage = assignmentsQuery.page;
    const currentSize = assignmentsQuery.size;

    const reqId = removeRequestSeqRef.current + 1;
    removeRequestSeqRef.current = reqId;
    removeAbortRef.current?.abort();
    const controller = new AbortController();
    removeAbortRef.current = controller;
    isRemovingRef.current = true;
    setIsRemoving(true);
    setStaffBanner(null);

    try {
      const result = await latestHandlersRef.current.removeStaff(
        targetWorkspaceId,
        {
          staffId: targetStaffId,
          version: submittedVersion,
        },
        { signal: controller.signal },
      );

      if (
        removeRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isRemovingRef.current = false;
      setIsRemoving(false);
      setPendingRemoval(null);
      lastDisconnectedRemoveStaffIdRef.current = null;

      const wasAlreadyRemovedNoop =
        result.workspaceVersion === submittedVersion;

      confirmedAssignmentsVersionRef.current = result.workspaceVersion;
      if (!result.assigned) {
        setConfirmedAssignedStaffIds((prev) => {
          if (!prev.has(result.staffId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(result.staffId);
          return next;
        });
      }

      observeWorkspaceVersion(targetWorkspaceId, result.workspaceVersion);

      setHistoryState({ status: "loading", pageData: null });
      setHistoryQuery((prev) => ({ page: 0, size: prev.size }));

      setStaffBanner({
        kind: "info",
        message: wasAlreadyRemovedNoop
          ? latestHandlersRef.current.staffCopy.remove.notices
              .alreadyRemovedNoop
          : latestHandlersRef.current.staffCopy.remove.notices.removedSuccess,
      });

      const nextPageAfterRemove =
        !wasAlreadyRemovedNoop && currentItemsCount <= 1 && currentPage > 0
          ? currentPage - 1
          : currentPage;
      const refreshedAssignmentsQuery = {
        page: nextPageAfterRemove,
        size: currentSize,
      };
      setAssignmentsQuery(refreshedAssignmentsQuery);
      void executeAssignmentsLoad(
        targetWorkspaceId,
        refreshedAssignmentsQuery,
        {
          removedStaffId: result.staffId,
        },
      );

      if (!wasAlreadyRemovedNoop) {
        setReloadNonce((n) => n + 1);
      }
    } catch (err) {
      if (
        isAbortError(err) ||
        removeRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isRemovingRef.current = false;
      setIsRemoving(false);
      setPendingRemoval(null);

      const removeErrs = latestHandlersRef.current.staffCopy.remove.errors;
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "CONFLICT") {
          void reloadAssignmentsAfterRemoveConflict(
            targetWorkspaceId,
            currentSize,
          );
          return;
        }
        if (err.code === "FORBIDDEN") {
          setStaffBanner({
            kind: "forbidden",
            message: removeErrs.forbiddenRemove,
          });
          return;
        }
        if (err.code === "CSRF_REJECTED") {
          setStaffBanner({
            kind: "csrf",
            message: removeErrs.csrfRejected,
          });
          return;
        }
        if (err.code === "NOT_FOUND") {
          setAssignmentsState({ status: "not_found", pageData: null });
          setStaffBanner({
            kind: "not_found",
            message: removeErrs.notFoundRemove,
          });
          return;
        }
        if (err.code === "VALIDATION_ERROR") {
          setStaffBanner({
            kind: "validation",
            message: removeErrs.invalidRemove,
          });
          return;
        }
      }

      lastDisconnectedRemoveStaffIdRef.current = targetStaffId;
      setStaffBanner({
        kind: "remove_network",
        message: removeErrs.removeUnavailable,
      });
    }
  };

  const handleHistoryPageChange = (nextZeroBasedPage: number) => {
    if (
      !detailState.open ||
      nextZeroBasedPage < 0 ||
      nextZeroBasedPage === historyQuery.page
    ) {
      return;
    }
    const nextQuery = {
      page: nextZeroBasedPage,
      size: historyQuery.size,
    };
    setHistoryQuery(nextQuery);
    void executeHistoryLoad(detailState.workspaceId, nextQuery);
  };

  const handleHistoryPageSizeChange = (nextSize: number) => {
    if (!detailState.open) {
      return;
    }
    const nextQuery = {
      page: 0,
      size: nextSize,
    };
    setHistoryQuery(nextQuery);
    void executeHistoryLoad(detailState.workspaceId, nextQuery);
  };

  const handleRetryOrRefreshHistory = () => {
    if (!detailState.open) {
      return;
    }
    void executeHistoryLoad(detailState.workspaceId, historyQuery);
  };

  const toggleHistoryItemExpanded = (eventId: string) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  };

  const handleOpenSpecificationHistory = () => {
    if (
      isAdminViewer ||
      !detailState.open ||
      modalModeRef.current !== "specification" ||
      isSavingSpecRef.current
    ) {
      return;
    }
    specificationAbortRef.current?.abort();
    specificationAbortRef.current = null;
    specificationRequestSeqRef.current += 1;
    specCheckAbortRef.current?.abort();
    specCheckAbortRef.current = null;
    specCheckRequestSeqRef.current += 1;
    isCheckingSpecStatusRef.current = false;
    setIsCheckingSpecStatus(false);

    const nextQuery: NormalizedWorkspaceHistoryQuery = {
      page: 0,
      size: specHistoryQuery.size,
    };
    modalModeRef.current = "specification_history";
    setModalMode("specification_history");
    setSpecHistoryQuery(nextQuery);
    setExpandedSpecHistoryIds(new Set());
    setSpecHistoryState({ status: "loading", pageData: null });
    void executeSpecHistoryLoad(detailState.workspaceId, nextQuery);
  };

  const handleBackFromSpecificationHistory = () => {
    if (!detailState.open) {
      return;
    }
    specHistoryAbortRef.current?.abort();
    specHistoryAbortRef.current = null;
    specHistoryRequestSeqRef.current += 1;
    setExpandedSpecHistoryIds(new Set());
    modalModeRef.current = "specification";
    setModalMode("specification");
  };

  const handleSpecHistoryPageChange = (nextZeroBasedPage: number) => {
    if (
      !detailState.open ||
      nextZeroBasedPage < 0 ||
      nextZeroBasedPage === specHistoryQuery.page
    ) {
      return;
    }
    const nextQuery = {
      page: nextZeroBasedPage,
      size: specHistoryQuery.size,
    };
    setSpecHistoryQuery(nextQuery);
    void executeSpecHistoryLoad(detailState.workspaceId, nextQuery);
  };

  const handleSpecHistoryPageSizeChange = (nextSize: number) => {
    if (!detailState.open) {
      return;
    }
    const nextQuery = {
      page: 0,
      size: nextSize,
    };
    setSpecHistoryQuery(nextQuery);
    void executeSpecHistoryLoad(detailState.workspaceId, nextQuery);
  };

  const handleRetryOrRefreshSpecHistory = () => {
    if (!detailState.open) {
      return;
    }
    void executeSpecHistoryLoad(detailState.workspaceId, specHistoryQuery);
  };

  const toggleSpecHistoryItemExpanded = (eventId: string) => {
    setExpandedSpecHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(eventId)) {
        next.delete(eventId);
      } else {
        next.add(eventId);
      }
      return next;
    });
  };

  const mapMetadataFieldMessage = useCallback(
    (code: WorkspaceMetadataValidationCode): string => {
      const errs = latestHandlersRef.current.editCopy.errors;
      switch (code) {
        case "ENTERPRISE_NAME_REQUIRED":
          return errs.enterpriseNameRequired;
        case "ENTERPRISE_NAME_TOO_LONG":
          return errs.enterpriseNameTooLong;
        case "CONTACT_NAME_REQUIRED":
          return errs.contactNameRequired;
        case "CONTACT_NAME_TOO_LONG":
          return errs.contactNameTooLong;
        case "CONTACT_EMAIL_REQUIRED":
          return errs.contactEmailRequired;
        case "CONTACT_EMAIL_TOO_LONG":
          return errs.contactEmailTooLong;
        case "CONTACT_EMAIL_INVALID":
          return errs.contactEmailInvalid;
        case "CONTACT_PHONE_TOO_LONG":
          return errs.contactPhoneTooLong;
        default:
          return errs.validationFailed;
      }
    },
    [],
  );

  const handleStartEdit = () => {
    if (
      !isAdminViewer ||
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail ||
      isPreparingEdit
    ) {
      return;
    }
    historyAbortRef.current?.abort();
    historyRequestSeqRef.current += 1;
    setViewNotice("");
    setDetailRefreshError("");

    const currentDetail = loadedDetailRef.current ?? detailState.detail;
    const latestKnown = knownWorkspaceVersionRef.current;
    if (latestKnown !== null && latestKnown > currentDetail.version) {
      lastRefreshIntentEditRef.current = true;
      void refreshWorkspaceDetail(detailState.workspaceId, {
        openEditWhenReady: true,
      });
      return;
    }

    detailSyncAbortRef.current?.abort();
    detailSyncAbortRef.current = null;
    detailSyncSeqRef.current += 1;
    isRefreshingDetailRef.current = false;
    setIsRefreshingDetail(false);
    lastRefreshIntentEditRef.current = false;
    setEditFieldErrors({});
    setEditBanner(null);
    setEditBaseVersion(currentDetail.version);
    setEditDraft(draftFromItem(currentDetail));
    modalModeRef.current = "edit";
    setModalMode("edit");
  };

  const handleCancelEdit = () => {
    if (isSaving) {
      return;
    }
    modalModeRef.current = "view";
    setModalMode("view");
    setEditFieldErrors({});
    setEditBanner(null);
  };

  const handleDraftFieldChange = (
    field: keyof EditFormDraft,
    value: string,
  ) => {
    setEditDraft((prev) => ({ ...prev, [field]: value }));
    if (editFieldErrors[field]) {
      setEditFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleReloadCurrentIntoEdit = async () => {
    if (!detailState.open || isSaving || isInspectingCurrent) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    const reqId = detailRequestSeqRef.current + 1;
    detailRequestSeqRef.current = reqId;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    setIsInspectingCurrent(true);

    try {
      const fresh = await latestHandlersRef.current.loadDetail(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      const authoritative =
        commitCompleteWorkspaceDetail(targetWorkspaceId, fresh) ?? fresh;
      setEditBaseVersion(authoritative.version);
      setEditDraft(draftFromItem(authoritative));
      setEditFieldErrors({});
      setEditBanner({
        kind: "info",
        message: latestHandlersRef.current.editCopy.reloadedCurrentNotice,
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      if (
        isAbortError(err) ||
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          const fallbackTitle = detailState.open ? detailState.fallbackTitle : "";
          resetModalSubStates();
          setDetailState({
            open: true,
            workspaceId: targetWorkspaceId,
            fallbackTitle,
            status: "not_found",
            detail: null,
          });
          setReloadNonce((n) => n + 1);
          return;
        }
        if (err.code === "FORBIDDEN") {
          setEditBanner({
            kind: "forbidden",
            message: latestHandlersRef.current.editCopy.errors.forbiddenUpdate,
          });
          return;
        }
      }
      setEditBanner({
        kind: "reload_failed",
        message: latestHandlersRef.current.editCopy.errors.reloadCurrentFailed,
      });
    } finally {
      if (
        detailRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsInspectingCurrent(false);
      }
    }
  };

  const handleCheckStatusAfterDisconnect = async () => {
    if (!detailState.open || isSaving || isInspectingCurrent) {
      return;
    }
    const targetWorkspaceId = detailState.workspaceId;
    const reqId = detailRequestSeqRef.current + 1;
    detailRequestSeqRef.current = reqId;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    setIsInspectingCurrent(true);

    const normalizedDraftPhone =
      editDraft.contactPhone.trim().length > 0
        ? editDraft.contactPhone.trim()
        : null;

    try {
      const fresh = await latestHandlersRef.current.loadDetail(
        targetWorkspaceId,
        { signal: controller.signal },
      );
      if (
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      const authoritative =
        commitCompleteWorkspaceDetail(targetWorkspaceId, fresh) ?? fresh;

      if (authoritative.version === editBaseVersion) {
        setEditBanner({
          kind: "info",
          message: latestHandlersRef.current.editCopy.reconnectedUnchangedNotice,
        });
        return;
      }

      const matchesSubmittedDraft =
        authoritative.enterpriseName === editDraft.enterpriseName.trim() &&
        authoritative.contactName === editDraft.contactName.trim() &&
        authoritative.contactEmail === editDraft.contactEmail.trim() &&
        (authoritative.contactPhone ?? null) === normalizedDraftPhone;

      setReloadNonce((n) => n + 1);

      if (matchesSubmittedDraft) {
        modalModeRef.current = "view";
        setModalMode("view");
        setEditFieldErrors({});
        setEditBanner(null);
        setViewNotice(latestHandlersRef.current.editCopy.savedNotice);
        return;
      }

      setEditBanner({
        kind: "conflict_stale",
        message: latestHandlersRef.current.editCopy.errors.staleVersionConflict,
      });
    } catch (err) {
      if (
        isAbortError(err) ||
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          const fallbackTitle = detailState.open ? detailState.fallbackTitle : "";
          resetModalSubStates();
          setDetailState({
            open: true,
            workspaceId: targetWorkspaceId,
            fallbackTitle,
            status: "not_found",
            detail: null,
          });
          setReloadNonce((n) => n + 1);
          return;
        }
      }
      setEditBanner({
        kind: "network",
        message: latestHandlersRef.current.editCopy.errors.saveUnavailable,
      });
    } finally {
      if (
        detailRequestSeqRef.current === reqId &&
        openWorkspaceIdRef.current === targetWorkspaceId
      ) {
        setIsInspectingCurrent(false);
      }
    }
  };

  const handleEditFormSubmit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (
      isSavingRef.current ||
      isInspectingCurrent ||
      !detailState.open ||
      detailState.status !== "ready" ||
      !detailState.detail
    ) {
      return;
    }

    setEditFieldErrors({});
    setEditBanner(null);

    const validation = validateWorkspaceMetadataInput({
      version: editBaseVersion,
      enterpriseName: editDraft.enterpriseName,
      contactName: editDraft.contactName,
      contactEmail: editDraft.contactEmail,
      contactPhone: editDraft.contactPhone,
    });

    if (!validation.ok) {
      const mappedFields: Partial<Record<WorkspaceMetadataField, string>> = {};
      for (const key of Object.keys(
        validation.fieldErrors,
      ) as WorkspaceMetadataField[]) {
        const code = validation.fieldErrors[key];
        if (code) {
          mappedFields[key] = mapMetadataFieldMessage(code);
        }
      }
      setEditFieldErrors(mappedFields);
      return;
    }

    const currentDetail = detailState.detail;
    const changes: ConfirmChangeItem[] = [];
    const baseEnterpriseName = currentDetail.enterpriseName.trim();
    const baseContactName = currentDetail.contactName.trim();
    const baseContactEmail = currentDetail.contactEmail.trim();
    const baseContactPhone = currentDetail.contactPhone?.trim() || null;

    if (validation.payload.enterpriseName !== baseEnterpriseName) {
      changes.push({
        label: editCopy.enterpriseNameLabel,
        before: baseEnterpriseName,
        after: validation.payload.enterpriseName,
      });
    }
    if (validation.payload.contactName !== baseContactName) {
      changes.push({
        label: detailCopy.fields.contactName,
        before: baseContactName,
        after: validation.payload.contactName,
      });
    }
    if (validation.payload.contactEmail !== baseContactEmail) {
      changes.push({
        label: detailCopy.fields.contactEmail,
        before: baseContactEmail,
        after: validation.payload.contactEmail,
      });
    }
    if (validation.payload.contactPhone !== baseContactPhone) {
      changes.push({
        label: detailCopy.fields.contactPhone,
        before: baseContactPhone ?? copy.emptyValue,
        after:
          validation.payload.contactPhone ?? editCopy.confirm.clearedValue,
      });
    }

    if (changes.length === 0) {
      setEditBanner({
        kind: "info",
        message: editCopy.confirm.noChangesHint,
      });
      return;
    }

    setPendingEditConfirm({
      workspaceId: detailState.workspaceId,
      enterpriseName: currentDetail.enterpriseName,
      payload: validation.payload,
      changes,
    });
  };

  const handleConfirmWorkspaceEdit = async () => {
    const pending = pendingEditConfirm;
    if (!pending || isSavingRef.current) {
      return;
    }
    await executeWorkspaceMetadataSave(pending.workspaceId, pending.payload);
  };

  const executeWorkspaceMetadataSave = async (
    targetWorkspaceId: string,
    payload: WorkspaceMetadataUpdatePayload,
  ) => {
    if (isSavingRef.current) {
      return;
    }
    const reqId = detailRequestSeqRef.current + 1;
    detailRequestSeqRef.current = reqId;
    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;
    isSavingRef.current = true;
    setIsSaving(true);

    try {
      const updated = await latestHandlersRef.current.saveMetadata(
        targetWorkspaceId,
        payload,
        { signal: controller.signal },
      );

      setReloadNonce((n) => n + 1);

      if (
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isSavingRef.current = false;
      setIsSaving(false);
      setPendingEditConfirm(null);
      modalModeRef.current = "view";
      setModalMode("view");
      setEditFieldErrors({});
      setEditBanner(null);
      setHistoryState({ status: "loading", pageData: null });
      setHistoryQuery((prev) => ({ page: 0, size: prev.size }));
      setViewNotice(latestHandlersRef.current.editCopy.savedNotice);
      commitCompleteWorkspaceDetail(targetWorkspaceId, updated);
    } catch (err) {
      if (
        isAbortError(err) ||
        detailRequestSeqRef.current !== reqId ||
        controller.signal.aborted ||
        openWorkspaceIdRef.current !== targetWorkspaceId
      ) {
        return;
      }

      isSavingRef.current = false;
      setIsSaving(false);
      setPendingEditConfirm(null);

      const errs = latestHandlersRef.current.editCopy.errors;
      if (isWorkspaceError(err)) {
        if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
          triggerAuthRedirect(err.code);
          return;
        }
        if (err.code === "NOT_FOUND") {
          const fallbackTitle = detailState.open ? detailState.fallbackTitle : "";
          resetModalSubStates();
          setDetailState({
            open: true,
            workspaceId: targetWorkspaceId,
            fallbackTitle,
            status: "not_found",
            detail: null,
          });
          setReloadNonce((n) => n + 1);
          return;
        }
        if (err.code === "FORBIDDEN") {
          setEditBanner({
            kind: "forbidden",
            message: errs.forbiddenUpdate,
          });
          return;
        }
        if (err.code === "CSRF_REJECTED") {
          setEditBanner({
            kind: "csrf",
            message: errs.csrfRejected,
          });
          return;
        }
        if (err.code === "VALIDATION_ERROR") {
          setEditBanner({
            kind: "validation",
            message: errs.validationFailed,
          });
          return;
        }
        if (err.code === "CONFLICT") {
          const reason = classifyWorkspaceConflict(err.detail);
          if (reason === "STALE_VERSION") {
            setEditBanner({
              kind: "conflict_stale",
              message: errs.staleVersionConflict,
            });
            return;
          }
          if (reason === "DUPLICATE_NAME") {
            setEditFieldErrors({ enterpriseName: errs.duplicateNameConflict });
            setEditBanner({
              kind: "conflict_duplicate",
              message: errs.duplicateNameConflict,
            });
            return;
          }
          setEditBanner({
            kind: "conflict_generic",
            message: errs.genericConflict,
          });
          return;
        }
      }

      setEditBanner({
        kind: "network",
        message: errs.saveUnavailable,
      });
    }
  };

  const executeLoad = useCallback(
    async (targetQuery: NormalizedWorkspaceListQuery) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const requestId = requestSeqRef.current + 1;
      requestSeqRef.current = requestId;

      setStatus("loading");

      try {
        const result = await latestHandlersRef.current.loadPage(targetQuery, {
          signal: controller.signal,
        });
        if (requestSeqRef.current !== requestId || controller.signal.aborted) {
          return;
        }
        if (
          result.items.length === 0 &&
          result.totalElements > 0 &&
          result.totalPages > 0 &&
          targetQuery.page >= result.totalPages
        ) {
          setQuery((prev) => ({
            ...prev,
            page: Math.max(0, result.totalPages - 1),
          }));
          return;
        }
        setPageData(result);
        setLoadedQuery(targetQuery);
        setStatus("ready");
      } catch (err) {
        if (
          isAbortError(err) ||
          requestSeqRef.current !== requestId ||
          controller.signal.aborted
        ) {
          return;
        }
        if (isWorkspaceError(err)) {
          if (err.code === "SESSION_EXPIRED" || err.code === "UNAUTHENTICATED") {
            triggerAuthRedirect(err.code);
            return;
          }
          if (err.code === "FORBIDDEN") {
            setPageData(null);
            setStatus("forbidden");
            return;
          }
          if (err.code === "VALIDATION_ERROR" && err.detail === "SEARCH_TOO_LONG") {
            setSearchError(latestHandlersRef.current.searchTooLongError);
            setStatus("ready");
            return;
          }
        }
        setStatus("error");
      }
    },
    [triggerAuthRedirect],
  );

  useEffect(() => {
    void executeLoad(query);
  }, [executeLoad, query, reloadNonce]);

  useEffect(() => {
    return () => {
      clearPendingDebounce();
      clearPendingEligibleDebounce();
      activeAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      detailSyncAbortRef.current?.abort();
      saveAbortRef.current?.abort();
      specificationAbortRef.current?.abort();
      specSaveAbortRef.current?.abort();
      specCheckAbortRef.current?.abort();
      specHistoryAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      assignmentsAbortRef.current?.abort();
      eligibleAbortRef.current?.abort();
      assignAbortRef.current?.abort();
      removeAbortRef.current?.abort();
    };
  }, [clearPendingDebounce, clearPendingEligibleDebounce]);

  const commitSearch = useCallback(
    (rawValue: string) => {
      clearPendingDebounce();
      if (rawValue.length > MAX_WORKSPACE_SEARCH_LENGTH) {
        setSearchError(copy.states.searchTooLongError);
        return;
      }
      setSearchError("");
      const trimmed = rawValue.trim();
      setQuery((prev) => {
        if (prev.search === trimmed && prev.page === 0) {
          return prev;
        }
        return {
          search: trimmed,
          page: 0,
          size: prev.size,
        };
      });
    },
    [clearPendingDebounce, copy.states.searchTooLongError],
  );

  const handleSearchInputChange = (nextValue: string) => {
    setSearchInput(nextValue);
    if (nextValue.length > MAX_WORKSPACE_SEARCH_LENGTH) {
      clearPendingDebounce();
      setSearchError(copy.states.searchTooLongError);
      return;
    }
    if (searchError) {
      setSearchError("");
    }
    clearPendingDebounce();
    if (searchDebounceMs <= 0) {
      commitSearch(nextValue);
      return;
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      commitSearch(nextValue);
    }, searchDebounceMs);
  };

  const handleSearchFormSubmit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    clearPendingDebounce();
    if (searchInput.length > MAX_WORKSPACE_SEARCH_LENGTH) {
      setSearchError(copy.states.searchTooLongError);
      return;
    }
    setSearchError("");
    if (query.search === trimmed && query.page === 0) {
      setReloadNonce((n) => n + 1);
      return;
    }
    setQuery((prev) => ({
      search: trimmed,
      page: 0,
      size: prev.size,
    }));
  };

  const handleClearSearch = () => {
    clearPendingDebounce();
    setSearchInput("");
    setSearchError("");
    if (query.search === "" && query.page === 0) {
      if (status === "error") {
        setReloadNonce((n) => n + 1);
      }
      return;
    }
    setQuery((prev) => ({
      search: "",
      page: 0,
      size: prev.size,
    }));
  };

  const handlePageSizeChange = (nextSize: number) => {
    clearPendingDebounce();
    const trimmed = searchInput.trim();
    setSearchError("");
    setQuery({
      search:
        trimmed.length <= MAX_WORKSPACE_SEARCH_LENGTH ? trimmed : query.search,
      page: 0,
      size: nextSize,
    });
  };

  const handlePageChange = (nextZeroBasedPage: number) => {
    if (nextZeroBasedPage < 0 || nextZeroBasedPage === query.page) {
      return;
    }
    clearPendingDebounce();
    setSearchInput(query.search);
    setSearchError("");
    setQuery((prev) => ({
      ...prev,
      page: nextZeroBasedPage,
    }));
  };

  const handleRetryOrRefresh = () => {
    clearPendingDebounce();
    const trimmed = searchInput.trim();
    if (searchInput.length <= MAX_WORKSPACE_SEARCH_LENGTH && trimmed !== query.search) {
      setQuery((prev) => ({
        search: trimmed,
        page: 0,
        size: prev.size,
      }));
      return;
    }
    setReloadNonce((n) => n + 1);
  };

  const isLoading = status === "loading";
  const effectiveSearch = loadedQuery ? loadedQuery.search : query.search;
  const items: readonly WorkspaceDirectoryItem[] =
    status === "ready" && pageData ? pageData.items : [];
  const totalElements = pageData?.totalElements ?? 0;
  const totalPages = pageData?.totalPages ?? 0;
  const currentZeroBasedPage = pageData?.page ?? query.page;
  const currentPageSize = pageData?.size ?? query.size;

  const paginationTokens = useMemo(
    () => buildPaginationTokens(currentZeroBasedPage, totalPages),
    [currentZeroBasedPage, totalPages],
  );

  const rangeText = useMemo(() => {
    if (!pageData || pageData.totalElements === 0 || pageData.items.length === 0) {
      return "";
    }
    const from = pageData.page * pageData.size + 1;
    const to = Math.min(
      pageData.page * pageData.size + pageData.items.length,
      pageData.totalElements,
    );
    const showing = copy.pagination.showingRange
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{total}", String(pageData.totalElements));
    const pagePart = copy.pagination.pageStatus
      .replace("{page}", String(pageData.page + 1))
      .replace("{totalPages}", String(Math.max(1, pageData.totalPages)));
    return `${showing} · ${pagePart}`;
  }, [copy.pagination.pageStatus, copy.pagination.showingRange, pageData]);

  const historyPageData = historyState.pageData;
  const historyTotalElements = historyPageData?.totalElements ?? 0;
  const historyTotalPages = historyPageData?.totalPages ?? 0;
  const currentHistoryPage = historyPageData?.page ?? historyQuery.page;
  const currentHistorySize = historyPageData?.size ?? historyQuery.size;
  const isHistoryLoading = historyState.status === "loading";
  const isSpecificationLoading = specificationState.status === "loading";

  const historyPaginationTokens = useMemo(
    () => buildPaginationTokens(currentHistoryPage, historyTotalPages),
    [currentHistoryPage, historyTotalPages],
  );

  const historyRangeText = useMemo(() => {
    if (
      !historyPageData ||
      historyPageData.totalElements === 0 ||
      historyPageData.items.length === 0
    ) {
      return "";
    }
    const from = historyPageData.page * historyPageData.size + 1;
    const to = Math.min(
      historyPageData.page * historyPageData.size + historyPageData.items.length,
      historyPageData.totalElements,
    );
    const showing = historyCopy.showingRange
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{total}", String(historyPageData.totalElements));
    const pagePart = copy.pagination.pageStatus
      .replace("{page}", String(historyPageData.page + 1))
      .replace("{totalPages}", String(Math.max(1, historyPageData.totalPages)));
    return `${showing} · ${pagePart}`;
  }, [copy.pagination.pageStatus, historyCopy.showingRange, historyPageData]);

  const specHistoryPageData = specHistoryState.pageData;
  const specHistoryTotalElements = specHistoryPageData?.totalElements ?? 0;
  const specHistoryTotalPages = specHistoryPageData?.totalPages ?? 0;
  const currentSpecHistoryPage =
    specHistoryPageData?.page ?? specHistoryQuery.page;
  const currentSpecHistorySize =
    specHistoryPageData?.size ?? specHistoryQuery.size;
  const isSpecHistoryLoading = specHistoryState.status === "loading";

  const specHistoryPaginationTokens = useMemo(
    () => buildPaginationTokens(currentSpecHistoryPage, specHistoryTotalPages),
    [currentSpecHistoryPage, specHistoryTotalPages],
  );

  const specHistoryRangeText = useMemo(() => {
    if (
      !specHistoryPageData ||
      specHistoryPageData.totalElements === 0 ||
      specHistoryPageData.items.length === 0
    ) {
      return "";
    }
    const from = specHistoryPageData.page * specHistoryPageData.size + 1;
    const to = Math.min(
      specHistoryPageData.page * specHistoryPageData.size +
        specHistoryPageData.items.length,
      specHistoryPageData.totalElements,
    );
    const showing = historyCopy.showingRange
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{total}", String(specHistoryPageData.totalElements));
    const pagePart = copy.pagination.pageStatus
      .replace("{page}", String(specHistoryPageData.page + 1))
      .replace(
        "{totalPages}",
        String(Math.max(1, specHistoryPageData.totalPages)),
      );
    return `${showing} · ${pagePart}`;
  }, [
    copy.pagination.pageStatus,
    historyCopy.showingRange,
    specHistoryPageData,
  ]);

  const assignmentsPageData = assignmentsState.pageData;
  const assignmentsTotalElements = assignmentsPageData?.totalElements ?? 0;
  const assignmentsTotalPages = assignmentsPageData?.totalPages ?? 0;
  const currentAssignmentsPage =
    assignmentsPageData?.page ?? assignmentsQuery.page;
  const currentAssignmentsSize =
    assignmentsPageData?.size ?? assignmentsQuery.size;
  const isAssignmentsLoading = assignmentsState.status === "loading";

  const assignmentsPaginationTokens = useMemo(
    () => buildPaginationTokens(currentAssignmentsPage, assignmentsTotalPages),
    [currentAssignmentsPage, assignmentsTotalPages],
  );

  const assignmentsRangeText = useMemo(() => {
    if (
      !assignmentsPageData ||
      assignmentsPageData.totalElements === 0 ||
      assignmentsPageData.items.length === 0
    ) {
      return "";
    }
    const from = assignmentsPageData.page * assignmentsPageData.size + 1;
    const to = Math.min(
      assignmentsPageData.page * assignmentsPageData.size +
        assignmentsPageData.items.length,
      assignmentsPageData.totalElements,
    );
    const showing = staffCopy.assigned.showingRange
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{total}", String(assignmentsPageData.totalElements));
    const pagePart = copy.pagination.pageStatus
      .replace("{page}", String(assignmentsPageData.page + 1))
      .replace(
        "{totalPages}",
        String(Math.max(1, assignmentsPageData.totalPages)),
      );
    return `${showing} · ${pagePart}`;
  }, [
    assignmentsPageData,
    copy.pagination.pageStatus,
    staffCopy.assigned.showingRange,
  ]);

  const eligiblePageData = eligibleState.pageData;
  const eligibleTotalElements = eligiblePageData?.totalElements ?? 0;
  const eligibleTotalPages = eligiblePageData?.totalPages ?? 0;
  const currentEligiblePage = eligiblePageData?.page ?? eligibleQuery.page;
  const currentEligibleSize = eligiblePageData?.size ?? eligibleQuery.size;
  const isEligibleLoading = eligibleState.status === "loading";
  const effectiveEligibleSearch = eligibleLoadedQuery
    ? eligibleLoadedQuery.search
    : eligibleQuery.search;

  const eligiblePaginationTokens = useMemo(
    () => buildPaginationTokens(currentEligiblePage, eligibleTotalPages),
    [currentEligiblePage, eligibleTotalPages],
  );

  const eligibleRangeText = useMemo(() => {
    if (
      !eligiblePageData ||
      eligiblePageData.totalElements === 0 ||
      eligiblePageData.items.length === 0
    ) {
      return "";
    }
    const from = eligiblePageData.page * eligiblePageData.size + 1;
    const to = Math.min(
      eligiblePageData.page * eligiblePageData.size +
        eligiblePageData.items.length,
      eligiblePageData.totalElements,
    );
    const showing = staffCopy.assign.showingRange
      .replace("{from}", String(from))
      .replace("{to}", String(to))
      .replace("{total}", String(eligiblePageData.totalElements));
    const pagePart = copy.pagination.pageStatus
      .replace("{page}", String(eligiblePageData.page + 1))
      .replace(
        "{totalPages}",
        String(Math.max(1, eligiblePageData.totalPages)),
      );
    return `${showing} · ${pagePart}`;
  }, [
    copy.pagination.pageStatus,
    eligiblePageData,
    staffCopy.assign.showingRange,
  ]);

  const renderDetailButton = (item: WorkspaceDirectoryItem) => {
    const ariaLabel =
      isStaffFeaturePage && staffFeatureCopy
        ? staffFeatureCopy.actionAria(item.enterpriseName)
        : detailCopy.openAria.replace("{name}", item.enterpriseName);
    return (
      <DetailAction
        ref={(el) => {
          if (el) {
            rowTriggerRefs.current.set(item.id, el as HTMLButtonElement);
          } else {
            rowTriggerRefs.current.delete(item.id);
          }
        }}
        className={styles.workspaceNameTrigger}
        ariaLabel={ariaLabel}
        ariaHasPopup="dialog"
        onClick={(e) =>
          openWorkspaceForActiveSection(
            item,
            e?.currentTarget as HTMLButtonElement | undefined,
          )
        }
      />
    );
  };

  const renderContactCell = (item: WorkspaceDirectoryItem) => {
    const hasName = item.contactName.trim().length > 0;
    const hasEmail = item.contactEmail.trim().length > 0;
    const hasPhone = Boolean(item.contactPhone && item.contactPhone.trim().length > 0);

    if (!hasName && !hasEmail && !hasPhone) {
      return <span className={styles.muted}>{copy.emptyValue}</span>;
    }

    return (
      <div className={styles.workspaceContactStack}>
        {hasName && (
          <span className={styles.workspaceContactName}>{item.contactName}</span>
        )}
        {hasEmail && (
          <span className={styles.workspaceContactDetail}>{item.contactEmail}</span>
        )}
        {hasPhone && (
          <span className={styles.workspaceContactDetail}>{item.contactPhone}</span>
        )}
      </div>
    );
  };

  const renderDetailValue = (rawValue: string | null | undefined) => {
    const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";
    if (!trimmed) {
      return <span className={styles.muted}>{copy.emptyValue}</span>;
    }
    return trimmed;
  };

  const renderEditBanner = () => {
    if (!editBanner) {
      return null;
    }
    const isInfo = editBanner.kind === "info";
    const showReloadCurrent =
      editBanner.kind === "conflict_stale" ||
      editBanner.kind === "conflict_generic" ||
      editBanner.kind === "reload_failed";
    const showCheckStatus = editBanner.kind === "network";

    return (
      <div
        className={
          isInfo ? styles.workspaceNoticeBanner : styles.workspaceEditErrorBanner
        }
        role={isInfo ? "status" : "alert"}
      >
        <div className={styles.workspaceBannerRow}>
          {isInfo ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <span>{editBanner.message}</span>
        </div>

        {(showReloadCurrent || showCheckStatus) && (
          <div className={styles.workspaceBannerActions}>
            {showReloadCurrent && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleReloadCurrentIntoEdit()}
                disabled={isSaving || isInspectingCurrent}
                aria-busy={isInspectingCurrent}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isInspectingCurrent
                    ? editCopy.reloadingCurrentBtn
                    : editCopy.reloadCurrentBtn}
                </span>
              </button>
            )}

            {showCheckStatus && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleCheckStatusAfterDisconnect()}
                disabled={isSaving || isInspectingCurrent}
                aria-busy={isInspectingCurrent}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isInspectingCurrent
                    ? editCopy.checkingStatusBtn
                    : editCopy.checkStatusBtn}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderSpecificationText = (rawValue: string | null | undefined) => {
    const hasContent =
      typeof rawValue === "string" && rawValue.trim().length > 0;
    if (!hasContent) {
      return <span className={styles.muted}>{copy.emptyValue}</span>;
    }
    return <p className={styles.workspaceSpecContent}>{rawValue}</p>;
  };

  const renderSpecificationBanner = () => {
    if (!specBanner) {
      return null;
    }
    const isNeutralNotice =
      specBanner.kind === "info" || specBanner.kind === "reconnected_existing";
    const isConflict = specBanner.kind === "conflict";
    const isNetwork = specBanner.kind === "network";
    const isEditNotFoundRestored =
      specBanner.kind === "edit_not_found_restored";
    const showComparisonControls =
      Boolean(conflictExistingSpec) &&
      (isConflict || specBanner.kind === "reconnected_existing");

    return (
      <div
        className={
          isNeutralNotice
            ? styles.workspaceNoticeBanner
            : styles.workspaceEditErrorBanner
        }
        role={isNeutralNotice ? "status" : "alert"}
      >
        <div className={styles.workspaceBannerRow}>
          {isNeutralNotice ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <span>{specBanner.message}</span>
        </div>

        {(isConflict ||
          isNetwork ||
          showComparisonControls ||
          isEditNotFoundRestored) && (
          <div className={styles.workspaceBannerActions}>
            {isConflict && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleViewExistingSpecAfterConflict()}
                disabled={isSavingSpec || isCheckingSpecStatus}
                aria-busy={isCheckingSpecStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isCheckingSpecStatus
                    ? specificationCopy.create.viewingExistingBtn
                    : specificationCopy.create.viewExistingBtn}
                </span>
              </button>
            )}

            {showComparisonControls && (
              <>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={handleCloseSpecComparison}
                  disabled={isSavingSpec || isCheckingSpecStatus}
                >
                  <X size={14} aria-hidden="true" />
                  <span>{specificationCopy.create.closeComparisonBtn}</span>
                </button>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleCancelCreateSpecification}
                  disabled={isSavingSpec || isCheckingSpecStatus}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>{specificationCopy.create.discardDraftBtn}</span>
                </button>
              </>
            )}

            {isEditNotFoundRestored && !showComparisonControls && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleCancelCreateSpecification}
                disabled={isSavingSpec || isCheckingSpecStatus}
              >
                <FileText size={14} aria-hidden="true" />
                <span>{specificationCopy.create.discardDraftBtn}</span>
              </button>
            )}

            {isNetwork && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleCheckStatusAfterSpecDisconnect()}
                disabled={isSavingSpec || isCheckingSpecStatus}
                aria-busy={isCheckingSpecStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isCheckingSpecStatus
                    ? specificationCopy.create.reloadingStatusBtn
                    : specificationCopy.create.reloadStatusBtn}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderSpecificationMode = () => {
    const specItem =
      specificationState.status === "ready" ? specificationState.item : null;
    const modalEnterpriseTitle = detailState.open
      ? (detailState.detail?.enterpriseName ?? detailState.fallbackTitle)
      : "";
    const modalWorkspaceKey = detailState.open
      ? (detailState.detail?.workspaceKey ?? null)
      : null;

    if (!isAdminViewer && specEditorState) {
      const isEditingSpecForm = specEditorState.mode === "edit";
      const editNotFoundRecovery = isEditingSpecForm
        ? specEditorState.notFoundRecovery
        : undefined;
      const isDraftHiddenForAccessCheck =
        editNotFoundRecovery === "checking" ||
        editNotFoundRecovery === "check_failed";

      return (
        <form
          className={styles.workspaceDetailEditForm}
          onSubmit={handleSpecificationFormSubmit}
          noValidate
        >
          <div
            className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
          >
            {editNotFoundRecovery === "checking" && (
              <div
                className={styles.workspaceStateBox}
                role="status"
                aria-live="polite"
              >
                <strong className={styles.workspaceStateTitle}>
                  {specificationCopy.create.checkingAccessBtn}
                </strong>
                <span className={styles.workspaceStateDesc}>
                  {specificationCopy.edit.checkingAccessAfterSaveDesc}
                </span>
              </div>
            )}

            {editNotFoundRecovery === "check_failed" && (
              <div className={styles.workspaceStateBox} role="alert">
                <AlertCircle
                  size={22}
                  color="var(--critical-text)"
                  aria-hidden="true"
                />
                <h3 className={styles.workspaceStateTitle}>
                  {specificationCopy.edit.errors.accessCheckAfterSaveFailedTitle}
                </h3>
                <p className={styles.workspaceStateDesc}>
                  {specificationCopy.edit.errors.accessCheckAfterSaveFailedDesc}
                </p>
                <div className={styles.workspaceStateActions}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={handleRetryEditDraftAccessCheck}
                    disabled={isSavingSpec || isCheckingSpecStatus}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>{specificationCopy.states.retryBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {!isDraftHiddenForAccessCheck && (
              <>
                {renderSpecificationBanner()}

                <section className={styles.onboardingFormSection}>
                  <h3 className={styles.onboardingFormSectionTitle}>
                    <Building2
                      size={15}
                      style={{ color: "var(--security-blue)" }}
                      aria-hidden="true"
                    />
                    <span>{detailCopy.groups.enterprise}</span>
                  </h3>
                  <dl
                    className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                  >
                    <dt>{specificationCopy.create.targetEnterpriseLabel}</dt>
                    <dd>{modalEnterpriseTitle}</dd>
                    {modalWorkspaceKey && (
                      <>
                        <dt>{detailCopy.fields.workspaceKey}</dt>
                        <dd>
                          <code className={styles.workspaceKeyCode}>
                            {modalWorkspaceKey}
                          </code>
                        </dd>
                      </>
                    )}
                    {isEditingSpecForm && (
                      <>
                        <dt>{specificationCopy.edit.editingVersionLabel}</dt>
                        <dd className={styles.workspaceTimestampValue}>
                          {specEditorState.baseVersion}
                        </dd>
                      </>
                    )}
                  </dl>
                </section>

                {conflictExistingSpec && (
                  <section className={styles.onboardingFormSection}>
                    <h3 className={styles.onboardingFormSectionTitle}>
                      <FileText
                        size={15}
                        style={{ color: "var(--security-blue)" }}
                        aria-hidden="true"
                      />
                      <span>{specificationCopy.create.existingServerHeading}</span>
                    </h3>
                    <dl
                      className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                    >
                      <dt>{specificationCopy.fields.businessSpecification}</dt>
                      <dd>
                        {renderSpecificationText(
                          conflictExistingSpec.businessSpecification,
                        )}
                      </dd>
                      <dt>{specificationCopy.fields.fieldDescriptions}</dt>
                      <dd>
                        {renderSpecificationText(
                          conflictExistingSpec.fieldDescriptions,
                        )}
                      </dd>
                      <dt>{specificationCopy.fields.knownAnomalyConditions}</dt>
                      <dd>
                        {renderSpecificationText(
                          conflictExistingSpec.knownAnomalyConditions,
                        )}
                      </dd>
                      <dt>{specificationCopy.fields.version}</dt>
                      <dd className={styles.workspaceTimestampValue}>
                        {conflictExistingSpec.version}
                      </dd>
                      <dt>{specificationCopy.fields.updatedAt}</dt>
                      <dd className={styles.workspaceTimestampValue}>
                        {formatWorkspaceTimestamp(
                          conflictExistingSpec.updatedAt,
                          language,
                          copy.emptyValue,
                        )}
                      </dd>
                    </dl>
                  </section>
                )}

                <section className={styles.onboardingFormSection}>
                  {conflictExistingSpec && (
                    <h3 className={styles.onboardingFormSectionTitle}>
                      <Pencil
                        size={15}
                        style={{ color: "var(--security-blue)" }}
                        aria-hidden="true"
                      />
                      <span>{specificationCopy.create.draftComparisonHeading}</span>
                    </h3>
                  )}

                  <div className={styles.onboardingFormField}>
                    <div className={styles.workspaceSpecFieldHeader}>
                      <label
                        htmlFor="workspace-spec-business"
                        className={styles.onboardingFormLabel}
                      >
                        <span>{specificationCopy.fields.businessSpecification}</span>
                        <span style={{ color: "var(--critical-text)" }}>*</span>
                      </label>
                      <span className={styles.workspaceSpecCharCount}>
                        {specificationCopy.create.charLimitCount
                          .replace(
                            "{count}",
                            String(specDraft.businessSpecification.length),
                          )
                          .replace("{max}", String(MAX_SPECIFICATION_FIELD_LENGTH))}
                      </span>
                    </div>
                    <textarea
                      id="workspace-spec-business"
                      name="businessSpecification"
                      rows={6}
                      className={`${styles.onboardingFormInput} ${styles.workspaceSpecTextarea}`}
                      placeholder={specificationCopy.create.businessSpecPlaceholder}
                      value={specDraft.businessSpecification}
                      disabled={isSavingSpec}
                      onChange={(e) =>
                        handleSpecDraftFieldChange(
                          "businessSpecification",
                          e.target.value,
                        )
                      }
                      aria-invalid={Boolean(specFieldErrors.businessSpecification)}
                      aria-describedby={
                        specFieldErrors.businessSpecification
                          ? "workspace-spec-business-error"
                          : undefined
                      }
                      required
                    />
                    {specFieldErrors.businessSpecification && (
                      <p
                        id="workspace-spec-business-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {specFieldErrors.businessSpecification}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <div className={styles.workspaceSpecFieldHeader}>
                      <label
                        htmlFor="workspace-spec-fields"
                        className={styles.onboardingFormLabel}
                      >
                        <span>{specificationCopy.fields.fieldDescriptions}</span>
                        <span className={styles.muted}>{editCopy.optionalHint}</span>
                      </label>
                      <span className={styles.workspaceSpecCharCount}>
                        {specificationCopy.create.charLimitCount
                          .replace(
                            "{count}",
                            String(specDraft.fieldDescriptions.length),
                          )
                          .replace("{max}", String(MAX_SPECIFICATION_FIELD_LENGTH))}
                      </span>
                    </div>
                    <textarea
                      id="workspace-spec-fields"
                      name="fieldDescriptions"
                      rows={4}
                      className={`${styles.onboardingFormInput} ${styles.workspaceSpecTextarea}`}
                      placeholder={
                        specificationCopy.create.fieldDescriptionsPlaceholder
                      }
                      value={specDraft.fieldDescriptions}
                      disabled={isSavingSpec}
                      onChange={(e) =>
                        handleSpecDraftFieldChange(
                          "fieldDescriptions",
                          e.target.value,
                        )
                      }
                      aria-invalid={Boolean(specFieldErrors.fieldDescriptions)}
                      aria-describedby={
                        specFieldErrors.fieldDescriptions
                          ? "workspace-spec-fields-error"
                          : undefined
                      }
                    />
                    {specFieldErrors.fieldDescriptions && (
                      <p
                        id="workspace-spec-fields-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {specFieldErrors.fieldDescriptions}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <div className={styles.workspaceSpecFieldHeader}>
                      <label
                        htmlFor="workspace-spec-anomalies"
                        className={styles.onboardingFormLabel}
                      >
                        <span>
                          {specificationCopy.fields.knownAnomalyConditions}
                        </span>
                        <span className={styles.muted}>{editCopy.optionalHint}</span>
                      </label>
                      <span className={styles.workspaceSpecCharCount}>
                        {specificationCopy.create.charLimitCount
                          .replace(
                            "{count}",
                            String(specDraft.knownAnomalyConditions.length),
                          )
                          .replace("{max}", String(MAX_SPECIFICATION_FIELD_LENGTH))}
                      </span>
                    </div>
                    <textarea
                      id="workspace-spec-anomalies"
                      name="knownAnomalyConditions"
                      rows={4}
                      className={`${styles.onboardingFormInput} ${styles.workspaceSpecTextarea}`}
                      placeholder={
                        specificationCopy.create.anomalyConditionsPlaceholder
                      }
                      value={specDraft.knownAnomalyConditions}
                      disabled={isSavingSpec}
                      onChange={(e) =>
                        handleSpecDraftFieldChange(
                          "knownAnomalyConditions",
                          e.target.value,
                        )
                      }
                      aria-invalid={Boolean(specFieldErrors.knownAnomalyConditions)}
                      aria-describedby={
                        specFieldErrors.knownAnomalyConditions
                          ? "workspace-spec-anomalies-error"
                          : undefined
                      }
                    />
                    {specFieldErrors.knownAnomalyConditions && (
                      <p
                        id="workspace-spec-anomalies-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {specFieldErrors.knownAnomalyConditions}
                      </p>
                    )}
                  </div>
                  {isEditingSpecForm && (
                    <p className={styles.onboardingFormHint}>
                      {specificationCopy.edit.clearOptionalHint}
                    </p>
                  )}
                </section>
              </>
            )}
          </div>

          <div className={styles.onboardingModalFooter}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleRequestCancelSpecification}
              disabled={isSavingSpec}
            >
              {editCopy.cancelBtn}
            </button>
            <button
              type="submit"
              className={styles.btnPrimary}
              disabled={
                isSavingSpec ||
                isCheckingSpecStatus ||
                isDraftHiddenForAccessCheck
              }
              aria-busy={isSavingSpec}
            >
              <span>{isSavingSpec ? editCopy.savingBtn : editCopy.saveBtn}</span>
            </button>
          </div>
        </form>
      );
    }

    return (
      <>
        <div
          className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
        >
          <div className={styles.workspaceHistoryToolbar}>
            {!isStaffFeaturePage && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleBackToDetailInfo}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{specificationCopy.backToInfoBtn}</span>
              </button>
            )}

            <div className={styles.workspaceHistoryMetaGroup}>
              <button
                type="button"
                className={styles.button}
                onClick={handleRetryOrRefreshSpecification}
                disabled={isSpecificationLoading || isCheckingSpecCreateAccess}
                aria-busy={isSpecificationLoading}
                aria-label={specificationCopy.refreshBtn}
                title={specificationCopy.refreshBtn}
              >
                <RefreshCw size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {specViewNotice && (
            <div className={styles.workspaceNoticeBanner} role="status">
              <div className={styles.workspaceBannerRow}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{specViewNotice}</span>
              </div>
            </div>
          )}

          {specAccessCheckError && (
            <div className={styles.workspaceEditErrorBanner} role="alert">
              <div className={styles.workspaceBannerRow}>
                <AlertCircle size={16} aria-hidden="true" />
                <span>{specAccessCheckError}</span>
              </div>
            </div>
          )}

          {isSpecificationLoading && (
            <div
              className={styles.workspaceStateBox}
              role="status"
              aria-live="polite"
            >
              <strong className={styles.workspaceStateTitle}>
                {specificationCopy.states.loadingTitle}
              </strong>
              <span className={styles.workspaceStateDesc}>
                {specificationCopy.states.loadingDesc}
              </span>
            </div>
          )}

          {specificationState.status === "not_submitted" && (
            <div className={styles.workspaceStateBox}>
              <FileText
                size={22}
                color="var(--security-muted)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specificationCopy.states.notSubmittedTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specificationCopy.states.notSubmittedDesc}
              </p>
              {!isAdminViewer && (
                <div className={styles.workspaceStateActions}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => void handleStartCreateSpecification()}
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>{specificationCopy.create.openBtn}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {specificationState.status === "not_found" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--security-orange)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specificationCopy.states.ambiguousNotFoundTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specificationCopy.states.ambiguousNotFoundDesc}
              </p>
              {!isAdminViewer && (
                <div className={styles.workspaceStateActions}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => void handleStartCreateSpecification()}
                    disabled={isCheckingSpecCreateAccess}
                    aria-busy={isCheckingSpecCreateAccess}
                  >
                    <FileText size={14} aria-hidden="true" />
                    <span>
                      {isCheckingSpecCreateAccess
                        ? specificationCopy.create.checkingAccessBtn
                        : specificationCopy.create.openBtn}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {specificationState.status === "workspace_not_found" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--security-orange)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specificationCopy.states.workspaceNotFoundTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specificationCopy.states.workspaceNotFoundDesc}
              </p>
            </div>
          )}

          {specificationState.status === "forbidden" && (
            <div className={styles.workspaceStateBox} role="alert">
              <ShieldAlert
                size={22}
                color="var(--high-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specificationCopy.states.forbiddenTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specificationCopy.states.forbiddenDesc}
              </p>
            </div>
          )}

          {specificationState.status === "error" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--critical-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specificationCopy.states.errorTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specificationCopy.states.errorDesc}
              </p>
              <div className={styles.workspaceStateActions}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleRetryOrRefreshSpecification}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{specificationCopy.states.retryBtn}</span>
                </button>
              </div>
            </div>
          )}

          {specItem && (
            <>
              <section className={styles.onboardingFormSection}>
                <h3 className={styles.onboardingFormSectionTitle}>
                  <FileText
                    size={15}
                    style={{ color: "var(--security-blue)" }}
                    aria-hidden="true"
                  />
                  <span>{specificationCopy.fields.businessSpecification}</span>
                </h3>
                {renderSpecificationText(specItem.businessSpecification)}
              </section>

              <section className={styles.onboardingFormSection}>
                <h3 className={styles.onboardingFormSectionTitle}>
                  <FileText
                    size={15}
                    style={{ color: "var(--security-blue)" }}
                    aria-hidden="true"
                  />
                  <span>{specificationCopy.fields.fieldDescriptions}</span>
                </h3>
                {renderSpecificationText(specItem.fieldDescriptions)}
              </section>

              <section className={styles.onboardingFormSection}>
                <h3 className={styles.onboardingFormSectionTitle}>
                  <FileText
                    size={15}
                    style={{ color: "var(--security-blue)" }}
                    aria-hidden="true"
                  />
                  <span>{specificationCopy.fields.knownAnomalyConditions}</span>
                </h3>
                {renderSpecificationText(specItem.knownAnomalyConditions)}
              </section>

              <section className={styles.onboardingFormSection}>
                <h3 className={styles.onboardingFormSectionTitle}>
                  <Clock
                    size={15}
                    style={{ color: "var(--security-blue)" }}
                    aria-hidden="true"
                  />
                  <span>{detailCopy.groups.timestamps}</span>
                </h3>
                <dl
                  className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                >
                  <dt>{specificationCopy.fields.version}</dt>
                  <dd className={styles.workspaceTimestampValue}>
                    {specItem.version}
                  </dd>
                  <dt>{specificationCopy.fields.updatedAt}</dt>
                  <dd className={styles.workspaceTimestampValue}>
                    {formatWorkspaceTimestamp(
                      specItem.updatedAt,
                      language,
                      copy.emptyValue,
                    )}
                  </dd>
                </dl>
              </section>
            </>
          )}
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleCloseDetail}
          >
            {detailCopy.closeBtn}
          </button>
          {!isAdminViewer &&
            specificationState.status !== "forbidden" &&
            specificationState.status !== "workspace_not_found" && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleOpenSpecificationHistory}
                disabled={isSpecificationLoading || isCheckingSpecCreateAccess}
              >
                <History size={14} aria-hidden="true" />
                <span>{specificationCopy.history.openBtn}</span>
              </button>
            )}
          {!isAdminViewer && specItem && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => handleStartEditSpecification(specItem)}
              disabled={isSpecificationLoading || isSavingSpec}
            >
              <Pencil size={14} aria-hidden="true" />
              <span>{editCopy.editBtn}</span>
            </button>
          )}
        </div>
      </>
    );
  };

  const renderSpecificationHistoryMode = () => {
    const specHistoryCopy = specificationCopy.history;
    const specHistoryItems =
      specHistoryState.status === "ready" && specHistoryPageData
        ? specHistoryPageData.items
        : [];

    return (
      <>
        <div
          className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
        >
          <div className={styles.workspaceHistoryToolbar}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleBackFromSpecificationHistory}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>{specHistoryCopy.backToSpecBtn}</span>
            </button>

            <div className={styles.workspaceHistoryMetaGroup}>
              {specHistoryState.status === "ready" && specHistoryPageData && (
                <span className={styles.tabCount}>
                  {historyCopy.totalBadge.replace(
                    "{count}",
                    String(specHistoryTotalElements),
                  )}
                </span>
              )}
              <select
                className={styles.control}
                aria-label={historyCopy.pageSizeAria}
                value={currentSpecHistorySize}
                onChange={(e) =>
                  handleSpecHistoryPageSizeChange(Number(e.target.value))
                }
                disabled={isSpecHistoryLoading}
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} {historyCopy.perPageSuffix}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.button}
                onClick={handleRetryOrRefreshSpecHistory}
                disabled={isSpecHistoryLoading}
                aria-busy={isSpecHistoryLoading}
                aria-label={specHistoryCopy.refreshBtn}
                title={specHistoryCopy.refreshBtn}
              >
                <RefreshCw size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {isSpecHistoryLoading && (
            <div
              className={styles.workspaceStateBox}
              role="status"
              aria-live="polite"
            >
              <strong className={styles.workspaceStateTitle}>
                {specHistoryCopy.states.loadingTitle}
              </strong>
              <span className={styles.workspaceStateDesc}>
                {specHistoryCopy.states.loadingDesc}
              </span>
            </div>
          )}

          {specHistoryState.status === "forbidden" && (
            <div className={styles.workspaceStateBox} role="alert">
              <ShieldAlert
                size={22}
                color="var(--high-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specHistoryCopy.states.forbiddenTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specHistoryCopy.states.forbiddenDesc}
              </p>
            </div>
          )}

          {specHistoryState.status === "not_found" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--security-orange)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specHistoryCopy.states.notFoundTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specHistoryCopy.states.notFoundDesc}
              </p>
            </div>
          )}

          {specHistoryState.status === "error" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--critical-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {specHistoryCopy.states.errorTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {specHistoryCopy.states.errorDesc}
              </p>
              <div className={styles.workspaceStateActions}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleRetryOrRefreshSpecHistory}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{specHistoryCopy.states.retryBtn}</span>
                </button>
              </div>
            </div>
          )}

          {specHistoryState.status === "ready" && specHistoryItems.length === 0 && (
            <div className={styles.workspaceStateBox}>
              <strong className={styles.workspaceStateTitle}>
                {specHistoryCopy.states.emptyTitle}
              </strong>
              <span className={styles.workspaceStateDesc}>
                {specHistoryCopy.states.emptyDesc}
              </span>
            </div>
          )}

          {specHistoryState.status === "ready" && specHistoryItems.length > 0 && (
            <div
              className={`${styles.tableScroll} ${styles.workspaceSpecHistoryTableWrap}`}
            >
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{language === "vi" ? "STT" : "#"}</th>
                    <th scope="col">{specHistoryCopy.columns.event}</th>
                    <th scope="col">{specHistoryCopy.columns.actor}</th>
                    <th scope="col">{specHistoryCopy.columns.occurredAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {specHistoryItems.map((eventItem, idx) => {
                    const described = describeWorkspaceHistoryEvent(
                      eventItem,
                      detailCopy,
                    );
                    const isExpanded = expandedSpecHistoryIds.has(eventItem.id);
                    const detailRowId = `spec-history-detail-${eventItem.id}`;

                    return (
                      <Fragment key={eventItem.id}>
                        <tr>
                          <td>
                            {currentSpecHistoryPage * currentSpecHistorySize + idx + 1}
                          </td>
                          <td className={styles.workspaceSpecHistoryEventCell}>
                            <div
                              className={styles.workspaceSpecHistoryEventStack}
                            >
                              <strong
                                className={styles.workspaceHistoryActionTitle}
                              >
                                {described.title}
                              </strong>
                              <ul className={styles.workspaceHistorySummaryList}>
                                {described.summaryLines.map((line, idx) => (
                                  <li
                                    key={idx}
                                    className={
                                      !isExpanded && described.hasLongChangeText
                                        ? styles.workspaceHistorySummaryClamp
                                        : styles.workspaceHistorySummaryLine
                                    }
                                  >
                                    {line}
                                  </li>
                                ))}
                              </ul>
                              <button
                                type="button"
                                className={styles.workspaceHistoryToggleBtn}
                                aria-expanded={isExpanded}
                                aria-controls={detailRowId}
                                onClick={() =>
                                  toggleSpecHistoryItemExpanded(eventItem.id)
                                }
                              >
                                <span>
                                  {isExpanded
                                    ? historyCopy.collapseBtn
                                    : historyCopy.expandBtn}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp size={14} aria-hidden="true" />
                                ) : (
                                  <ChevronDown size={14} aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className={styles.workspaceSpecHistoryActorCell}>
                            <code className={styles.workspaceKeyCode}>
                              {eventItem.actorName ?? eventItem.actorId}
                            </code>
                          </td>
                          <td className={styles.workspaceSpecHistoryTimeCell}>
                            {formatWorkspaceTimestamp(
                              eventItem.occurredAt,
                              language,
                              copy.emptyValue,
                            )}
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr
                            id={detailRowId}
                            className={styles.workspaceSpecHistoryDetailRow}
                          >
                            <td
                              colSpan={4}
                              className={styles.workspaceSpecHistoryDetailCell}
                            >
                              <div className={styles.workspaceHistoryDetailBox}>
                                {described.specVersionText !== undefined && (
                                  <div
                                    className={styles.workspaceHistoryMetaRow}
                                  >
                                    <span
                                      className={
                                        styles.workspaceHistoryMetaLabel
                                      }
                                    >
                                      {specHistoryCopy.specVersionLabel}:
                                    </span>
                                    <span
                                      className={styles.workspaceTimestampValue}
                                    >
                                      {described.specVersionText}
                                    </span>
                                  </div>
                                )}

                                {described.specBlocks &&
                                  described.specBlocks.map((block, bIdx) => (
                                    <div
                                      key={bIdx}
                                      className={
                                        styles.workspaceHistorySpecSection
                                      }
                                    >
                                      <strong
                                        className={
                                          styles.workspaceHistorySpecLabel
                                        }
                                      >
                                        {block.label}
                                      </strong>
                                      {block.before !== undefined ? (
                                        <div
                                          className={
                                            styles.workspaceHistorySpecDiffGrid
                                          }
                                        >
                                          <div
                                            className={
                                              styles.workspaceHistorySpecPane
                                            }
                                          >
                                            <span
                                              className={
                                                styles.workspaceHistoryMetaLabel
                                              }
                                            >
                                              {
                                                historyCopy.specFields
                                                  .beforeLabel
                                              }
                                            </span>
                                            <p
                                              className={`${styles.workspaceHistorySpecText} ${
                                                !block.before ? styles.muted : ""
                                              }`}
                                            >
                                              {block.before ||
                                                historyCopy.specFields.emptyText}
                                            </p>
                                          </div>
                                          <div
                                            className={
                                              styles.workspaceHistorySpecPane
                                            }
                                          >
                                            <span
                                              className={
                                                styles.workspaceHistoryMetaLabel
                                              }
                                            >
                                              {
                                                historyCopy.specFields
                                                  .afterLabel
                                              }
                                            </span>
                                            <p
                                              className={`${styles.workspaceHistorySpecText} ${
                                                !block.after ? styles.muted : ""
                                              }`}
                                            >
                                              {block.after ||
                                                (block.before
                                                  ? specHistoryCopy.clearedEmptyText
                                                  : historyCopy.specFields
                                                      .emptyText)}
                                            </p>
                                          </div>
                                        </div>
                                      ) : (
                                        <p
                                          className={`${styles.workspaceHistorySpecText} ${
                                            !block.after ? styles.muted : ""
                                          }`}
                                        >
                                          {block.after ||
                                            historyCopy.specFields.emptyText}
                                        </p>
                                      )}
                                    </div>
                                  ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {specHistoryState.status === "ready" && specHistoryTotalElements > 0 && (
            <div
              className={`${styles.pagination} ${styles.workspaceHistoryPagination}`}
            >
              <span className={styles.paginationInfo}>
                {specHistoryRangeText}
              </span>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  className={styles.paginationBtn}
                  onClick={() =>
                    handleSpecHistoryPageChange(currentSpecHistoryPage - 1)
                  }
                  disabled={isSpecHistoryLoading || currentSpecHistoryPage <= 0}
                >
                  {copy.pagination.previous}
                </button>

                {specHistoryPaginationTokens.map((token) =>
                  typeof token === "number" ? (
                    <button
                      key={token}
                      type="button"
                      className={`${styles.paginationBtn} ${
                        token === currentSpecHistoryPage
                          ? styles.paginationBtnActive
                          : ""
                      }`}
                      aria-label={copy.pagination.goToPageAria.replace(
                        "{page}",
                        String(token + 1),
                      )}
                      aria-current={
                        token === currentSpecHistoryPage ? "page" : undefined
                      }
                      onClick={() => handleSpecHistoryPageChange(token)}
                      disabled={isSpecHistoryLoading}
                    >
                      {token + 1}
                    </button>
                  ) : (
                    <span
                      key={token}
                      className={styles.workspacePaginationEllipsis}
                      aria-hidden="true"
                    >
                      ...
                    </span>
                  ),
                )}

                <button
                  type="button"
                  className={styles.paginationBtn}
                  onClick={() =>
                    handleSpecHistoryPageChange(currentSpecHistoryPage + 1)
                  }
                  disabled={
                    isSpecHistoryLoading ||
                    specHistoryTotalPages === 0 ||
                    currentSpecHistoryPage + 1 >= specHistoryTotalPages
                  }
                >
                  {copy.pagination.next}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleCloseDetail}
          >
            {detailCopy.closeBtn}
          </button>
        </div>
      </>
    );
  };

  const renderHistoryMode = () => {
    const historyItems =
      historyState.status === "ready" && historyPageData
        ? historyPageData.items
        : [];

    return (
      <>
        <div
          className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
        >
          <div className={styles.workspaceHistoryToolbar}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleBackToDetailInfo}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>{historyCopy.backToInfoBtn}</span>
            </button>

            <div className={styles.workspaceHistoryMetaGroup}>
              {historyState.status === "ready" && historyPageData && (
                <span className={styles.tabCount}>
                  {historyCopy.totalBadge.replace(
                    "{count}",
                    String(historyTotalElements),
                  )}
                </span>
              )}
              <select
                className={styles.control}
                aria-label={historyCopy.pageSizeAria}
                value={currentHistorySize}
                onChange={(e) =>
                  handleHistoryPageSizeChange(Number(e.target.value))
                }
                disabled={isHistoryLoading}
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} {historyCopy.perPageSuffix}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.button}
                onClick={handleRetryOrRefreshHistory}
                disabled={isHistoryLoading}
                aria-busy={isHistoryLoading}
                aria-label={historyCopy.refreshBtn}
                title={historyCopy.refreshBtn}
              >
                <RefreshCw size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {isHistoryLoading && (
            <div
              className={styles.workspaceStateBox}
              role="status"
              aria-live="polite"
            >
              <strong className={styles.workspaceStateTitle}>
                {historyCopy.states.loadingTitle}
              </strong>
              <span className={styles.workspaceStateDesc}>
                {historyCopy.states.loadingDesc}
              </span>
            </div>
          )}

          {historyState.status === "forbidden" && (
            <div className={styles.workspaceStateBox} role="alert">
              <ShieldAlert
                size={22}
                color="var(--high-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {historyCopy.states.forbiddenTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {historyCopy.states.forbiddenDesc}
              </p>
            </div>
          )}

          {historyState.status === "not_found" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--security-orange)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {historyCopy.states.notFoundTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {historyCopy.states.notFoundDesc}
              </p>
            </div>
          )}

          {historyState.status === "error" && (
            <div className={styles.workspaceStateBox} role="alert">
              <AlertCircle
                size={22}
                color="var(--critical-text)"
                aria-hidden="true"
              />
              <h3 className={styles.workspaceStateTitle}>
                {historyCopy.states.errorTitle}
              </h3>
              <p className={styles.workspaceStateDesc}>
                {historyCopy.states.errorDesc}
              </p>
              <div className={styles.workspaceStateActions}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleRetryOrRefreshHistory}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{historyCopy.states.retryBtn}</span>
                </button>
              </div>
            </div>
          )}

          {historyState.status === "ready" && historyItems.length === 0 && (
            <div className={styles.workspaceStateBox}>
              <strong className={styles.workspaceStateTitle}>
                {historyCopy.states.emptyTitle}
              </strong>
              <span className={styles.workspaceStateDesc}>
                {historyCopy.states.emptyDesc}
              </span>
            </div>
          )}

          {historyState.status === "ready" && historyItems.length > 0 && (
            <ul className={styles.workspaceHistoryList}>
              {historyItems.map((eventItem) => {
                const described = describeWorkspaceHistoryEvent(
                  eventItem,
                  detailCopy,
                  knownStaffLoginsById,
                );
                const isExpanded = expandedHistoryIds.has(eventItem.id);

                return (
                  <li key={eventItem.id} className={styles.workspaceHistoryItem}>
                    <div className={styles.workspaceHistoryRowHeader}>
                      <div className={styles.workspaceHistoryHeadingGroup}>
                        <strong className={styles.workspaceHistoryActionTitle}>
                          {described.title}
                        </strong>
                        <span className={styles.workspaceHistoryTime}>
                          {formatWorkspaceTimestamp(
                            eventItem.occurredAt,
                            language,
                            copy.emptyValue,
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        className={styles.workspaceHistoryToggleBtn}
                        aria-expanded={isExpanded}
                        onClick={() => toggleHistoryItemExpanded(eventItem.id)}
                      >
                        <span>
                          {isExpanded
                            ? historyCopy.collapseBtn
                            : historyCopy.expandBtn}
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={14} aria-hidden="true" />
                        ) : (
                          <ChevronDown size={14} aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <ul className={styles.workspaceHistorySummaryList}>
                      {described.summaryLines.map((line, idx) => (
                        <li
                          key={idx}
                          className={
                            !isExpanded && described.hasLongChangeText
                              ? styles.workspaceHistorySummaryClamp
                              : styles.workspaceHistorySummaryLine
                          }
                        >
                          {line}
                        </li>
                      ))}
                    </ul>

                    {isExpanded && (
                      <div className={styles.workspaceHistoryDetailBox}>
                        {described.staffAssignmentDetail && (
                          <div className={styles.workspaceHistoryMetaRow}>
                            <span className={styles.workspaceHistoryMetaLabel}>
                              {described.staffAssignmentDetail.label}:
                            </span>
                            {described.staffAssignmentDetail.staffLoginName && (
                              <strong className={styles.workspaceStaffPrimaryLogin}>
                                {described.staffAssignmentDetail.staffLoginName}
                              </strong>
                            )}
                            <code className={styles.workspaceKeyCode}>
                              {described.staffAssignmentDetail.staffId}
                            </code>
                          </div>
                        )}

                        {described.specBlocks &&
                          described.specBlocks.map((block, bIdx) => (
                            <div
                              key={bIdx}
                              className={styles.workspaceHistorySpecSection}
                            >
                              <strong className={styles.workspaceHistorySpecLabel}>
                                {block.label}
                              </strong>
                              {block.before !== undefined ? (
                                <div className={styles.workspaceHistorySpecDiffGrid}>
                                  <div className={styles.workspaceHistorySpecPane}>
                                    <span className={styles.workspaceHistoryMetaLabel}>
                                      {historyCopy.specFields.beforeLabel}
                                    </span>
                                    <p className={styles.workspaceHistorySpecText}>
                                      {block.before ||
                                        historyCopy.specFields.emptyText}
                                    </p>
                                  </div>
                                  <div className={styles.workspaceHistorySpecPane}>
                                    <span className={styles.workspaceHistoryMetaLabel}>
                                      {historyCopy.specFields.afterLabel}
                                    </span>
                                    <p className={styles.workspaceHistorySpecText}>
                                      {block.after ||
                                        historyCopy.specFields.emptyText}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <p className={styles.workspaceHistorySpecText}>
                                  {block.after || historyCopy.specFields.emptyText}
                                </p>
                              )}
                            </div>
                          ))}

                        <div className={styles.workspaceHistoryMetaRow}>
                          <span className={styles.workspaceHistoryMetaLabel}>
                            {eventItem.actorName ? specificationCopy.history.columns.actor : historyCopy.actorIdLabel}:
                          </span>
                          <code className={styles.workspaceKeyCode}>
                            {eventItem.actorName ?? eventItem.actorId}
                          </code>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {historyState.status === "ready" && historyTotalElements > 0 && (
            <div
              className={`${styles.pagination} ${styles.workspaceHistoryPagination}`}
            >
              <span className={styles.paginationInfo}>{historyRangeText}</span>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  className={styles.paginationBtn}
                  onClick={() => handleHistoryPageChange(currentHistoryPage - 1)}
                  disabled={isHistoryLoading || currentHistoryPage <= 0}
                >
                  {copy.pagination.previous}
                </button>

                {historyPaginationTokens.map((token) =>
                  typeof token === "number" ? (
                    <button
                      key={token}
                      type="button"
                      className={`${styles.paginationBtn} ${
                        token === currentHistoryPage
                          ? styles.paginationBtnActive
                          : ""
                      }`}
                      aria-label={copy.pagination.goToPageAria.replace(
                        "{page}",
                        String(token + 1),
                      )}
                      aria-current={
                        token === currentHistoryPage ? "page" : undefined
                      }
                      onClick={() => handleHistoryPageChange(token)}
                      disabled={isHistoryLoading}
                    >
                      {token + 1}
                    </button>
                  ) : (
                    <span
                      key={token}
                      className={styles.workspacePaginationEllipsis}
                      aria-hidden="true"
                    >
                      ...
                    </span>
                  ),
                )}

                <button
                  type="button"
                  className={styles.paginationBtn}
                  onClick={() => handleHistoryPageChange(currentHistoryPage + 1)}
                  disabled={
                    isHistoryLoading ||
                    historyTotalPages === 0 ||
                    currentHistoryPage + 1 >= historyTotalPages
                  }
                >
                  {copy.pagination.next}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleCloseDetail}
          >
            {detailCopy.closeBtn}
          </button>
        </div>
      </>
    );
  };

  const renderStaffBanner = () => {
    if (!staffBanner) {
      return null;
    }
    const isInfo = staffBanner.kind === "info";
    const showConflictReload = staffBanner.kind === "conflict_stale";
    const showRemoveConflictReload =
      staffBanner.kind === "remove_conflict_reload_failed";
    const showDisconnectReload = staffBanner.kind === "network";
    const showRemoveDisconnectReload = staffBanner.kind === "remove_network";
    const showIneligibleRefresh = staffBanner.kind === "ineligible";

    return (
      <div
        className={
          isInfo ? styles.workspaceNoticeBanner : styles.workspaceEditErrorBanner
        }
        role={isInfo ? "status" : "alert"}
      >
        <div className={styles.workspaceBannerRow}>
          {isInfo ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <span>{staffBanner.message}</span>
        </div>

        {(showConflictReload ||
          showRemoveConflictReload ||
          showDisconnectReload ||
          showRemoveDisconnectReload ||
          showIneligibleRefresh) && (
          <div className={styles.workspaceBannerActions}>
            {showConflictReload && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleReloadAssignmentsAfterConflict()}
                disabled={isAssigning || isRemoving || isReloadingStaffStatus}
                aria-busy={isReloadingStaffStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isReloadingStaffStatus
                    ? staffCopy.assign.reloadingAssignmentsBtn
                    : staffCopy.assign.reloadAssignmentsBtn}
                </span>
              </button>
            )}

            {showRemoveConflictReload && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => {
                  if (detailState.open) {
                    void reloadAssignmentsAfterRemoveConflict(
                      detailState.workspaceId,
                      assignmentsQuery.size,
                    );
                  }
                }}
                disabled={isAssigning || isRemoving || isReloadingStaffStatus}
                aria-busy={isReloadingStaffStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isReloadingStaffStatus
                    ? staffCopy.assign.reloadingAssignmentsBtn
                    : staffCopy.assign.reloadAssignmentsBtn}
                </span>
              </button>
            )}

            {showDisconnectReload && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleReloadStatusAfterAssignDisconnect()}
                disabled={isAssigning || isRemoving || isReloadingStaffStatus}
                aria-busy={isReloadingStaffStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isReloadingStaffStatus
                    ? staffCopy.assign.reloadingCurrentStatusBtn
                    : staffCopy.assign.reloadCurrentStatusBtn}
                </span>
              </button>
            )}

            {showRemoveDisconnectReload && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => void handleReloadStatusAfterRemoveDisconnect()}
                disabled={isAssigning || isRemoving || isReloadingStaffStatus}
                aria-busy={isReloadingStaffStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>
                  {isReloadingStaffStatus
                    ? staffCopy.assign.reloadingCurrentStatusBtn
                    : staffCopy.assign.reloadCurrentStatusBtn}
                </span>
              </button>
            )}

            {showIneligibleRefresh && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => {
                  handleRetryOrRefreshEligible();
                  handleRetryOrRefreshAssignments();
                }}
                disabled={isAssigning || isRemoving || isReloadingStaffStatus}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{staffCopy.assign.refreshEligibleBtn}</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderEnterprisePersonnelMode = () => {
    if (!detailState.open || !detailState.detail) {
      return null;
    }
    const workspace = detailState.detail;
    const personnelCopy = detailCopy.enterprisePersonnel;
    const adminCopy = detailCopy.adminAccount;
    const trimmedUsername = personnelDraft.username.trim().toLowerCase();
    const previewLoginName = trimmedUsername
      ? `${trimmedUsername}@${workspace.workspaceKey}.fg`
      : null;

    return (
      <>
        <div
          className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
        >
          <div className={styles.workspaceHistoryToolbar}>
            {!isStaffFeaturePage && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleBackToDetailInfo}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{staffCopy.backToInfoBtn}</span>
              </button>
            )}

            <div className={styles.workspaceHistoryMetaGroup}>
              <button
                type="button"
                className={styles.btnSecondary}
                disabled={enterprisePersonnelState.status === "loading"}
                onClick={() => void loadEnterprisePersonnel(workspace.id)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{personnelCopy.refreshBtn}</span>
              </button>
            </div>
          </div>

          {personnelBanner && (
            <div
              className={
                personnelBanner.kind === "success"
                  ? styles.workspaceNoticeBanner
                  : styles.workspaceEditErrorBanner
              }
              role={personnelBanner.kind === "error" ? "alert" : "status"}
            >
              <div className={styles.workspaceBannerRow}>
                {personnelBanner.kind === "success" ? (
                  <CheckCircle2 size={16} aria-hidden="true" />
                ) : (
                  <AlertCircle size={16} aria-hidden="true" />
                )}
                <span>{personnelBanner.message}</span>
              </div>
            </div>
          )}

          <section className={styles.onboardingFormSection}>
            <div className={styles.workspaceStaffSectionHeader}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <Users
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{personnelCopy.sectionTitle}</span>
              </h3>

                <div className={styles.workspaceStaffSectionControls}>
                {!isAdminViewer && (
                  <button
                    type="button"
                    className={personnelCreateOpen ? styles.btnSecondary : styles.btnPrimary}
                    onClick={() => {
                      setPersonnelCreateOpen((prev) => !prev);
                      setPersonnelFieldErrors({});
                    }}
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    <span>
                      {personnelCreateOpen
                        ? personnelCopy.cancelCreateBtn
                        : personnelCopy.openCreateBtn}
                    </span>
                  </button>
                )}
                {isAdminViewer &&
                  enterprisePersonnelState.items.some(
                    (m) => m.role === "SME_ADMIN" && m.enabled && !m.deletedAt,
                  ) && (
                    <button
                      type="button"
                      className={replaceAdminOpen ? styles.btnSecondary : styles.btnPrimary}
                      onClick={() => {
                        const enabledAdmins = enterprisePersonnelState.items.filter(
                          (m) => m.role === "SME_ADMIN" && m.enabled && !m.deletedAt,
                        );
                        setReplaceAdminOpen((prev) => !prev);
                        setReplaceAdminError("");
                        if (enabledAdmins[0] && !replaceAdminDraft.previousAdminId) {
                          setReplaceAdminDraft((prev) => ({
                            ...prev,
                            previousAdminId: enabledAdmins[0].id,
                          }));
                        }
                      }}
                    >
                      <UserCog size={14} aria-hidden="true" />
                      <span>
                        {replaceAdminOpen
                          ? language === "vi"
                            ? "Đóng thay SME Admin"
                            : "Cancel replacement"
                          : language === "vi"
                            ? "Thay SME Admin"
                            : "Replace SME Admin"}
                      </span>
                    </button>
                  )}
              </div>
            </div>

            <p className={styles.workspaceStaffSectionHint}>{personnelCopy.sectionHint}</p>

            {isAdminViewer && replaceAdminOpen && (
              <form
                className={`${styles.onboardingFormSection} ${styles.workspacePersonnelFormCard}`}
                onSubmit={(e) => {
                  e.preventDefault();
                  setReplaceAdminError("");
                  const prevAdmin = enterprisePersonnelState.items.find(
                    (m) => m.id === replaceAdminDraft.previousAdminId,
                  );
                  if (!prevAdmin || !prevAdmin.enabled || prevAdmin.role !== "SME_ADMIN") {
                    setReplaceAdminError(
                      language === "vi"
                        ? "Vui lòng chọn SME Admin hiện đang hoạt động cần thay thế."
                        : "Select the currently enabled SME Admin to replace.",
                    );
                    return;
                  }
                  if (
                    !replaceAdminDraft.username.trim() ||
                    !replaceAdminDraft.displayName.trim() ||
                    !replaceAdminDraft.deliveryEmail.trim() ||
                    !replaceAdminDraft.confirmationReference.trim()
                  ) {
                    setReplaceAdminError(
                      language === "vi"
                        ? "Vui lòng điền đầy đủ username mới, tên hiển thị, email nhận thiết lập và căn cứ xác nhận."
                        : "Enter new username, display name, delivery email, and confirmation reference.",
                    );
                    return;
                  }
                  setReplaceAdminConfirmOpen(true);
                }}
                noValidate
              >
                <h4 className={styles.onboardingFormSectionTitle}>
                  <UserCog size={14} aria-hidden="true" />
                  <span>
                    {language === "vi"
                      ? "Thay thế tài khoản SME Admin"
                      : "Replace SME Admin account"}
                  </span>
                </h4>
                {replaceAdminError && (
                  <p className={styles.authFieldError} role="alert">
                    {replaceAdminError}
                  </p>
                )}
                <div className={styles.workspacePersonnelFormGrid}>
                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="replace-admin-previous"
                      className={styles.onboardingFormLabel}
                    >
                      {language === "vi" ? "SME Admin cũ *" : "Previous SME Admin *"}
                    </label>
                    <select
                      id="replace-admin-previous"
                      className={styles.onboardingFormInput}
                      value={replaceAdminDraft.previousAdminId}
                      disabled={isReplacingAdmin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReplaceAdminDraft((prev) => ({
                          ...prev,
                          previousAdminId: val,
                        }));
                      }}
                    >
                      {enterprisePersonnelState.items
                        .filter((m) => m.role === "SME_ADMIN" && m.enabled && !m.deletedAt)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} ({m.loginName}) · v{m.version}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="replace-admin-username"
                      className={styles.onboardingFormLabel}
                    >
                      {language === "vi" ? "Username mới *" : "New username *"}
                    </label>
                    <input
                      id="replace-admin-username"
                      className={styles.onboardingFormInput}
                      value={replaceAdminDraft.username}
                      disabled={isReplacingAdmin}
                      placeholder="admin2"
                      onChange={(e) => {
                        const val = e.target.value;
                        setReplaceAdminDraft((prev) => ({ ...prev, username: val }));
                      }}
                    />
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="replace-admin-display-name"
                      className={styles.onboardingFormLabel}
                    >
                      {language === "vi" ? "Tên hiển thị mới *" : "New display name *"}
                    </label>
                    <input
                      id="replace-admin-display-name"
                      className={styles.onboardingFormInput}
                      value={replaceAdminDraft.displayName}
                      disabled={isReplacingAdmin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReplaceAdminDraft((prev) => ({
                          ...prev,
                          displayName: val,
                        }));
                      }}
                    />
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="replace-admin-email"
                      className={styles.onboardingFormLabel}
                    >
                      {language === "vi"
                        ? "Email gửi liên kết thiết lập *"
                        : "Setup delivery email *"}
                    </label>
                    <input
                      id="replace-admin-email"
                      type="email"
                      className={styles.onboardingFormInput}
                      value={replaceAdminDraft.deliveryEmail}
                      disabled={isReplacingAdmin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReplaceAdminDraft((prev) => ({
                          ...prev,
                          deliveryEmail: val,
                        }));
                      }}
                    />
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="replace-admin-ref"
                      className={styles.onboardingFormLabel}
                    >
                      {language === "vi"
                        ? "Căn cứ thay thế *"
                        : "Confirmation reference *"}
                    </label>
                    <input
                      id="replace-admin-ref"
                      className={styles.onboardingFormInput}
                      value={replaceAdminDraft.confirmationReference}
                      disabled={isReplacingAdmin}
                      onChange={(e) => {
                        const val = e.target.value;
                        setReplaceAdminDraft((prev) => ({
                          ...prev,
                          confirmationReference: val,
                        }));
                      }}
                    />
                  </div>
                </div>
                <div className={styles.workspaceBannerActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={isReplacingAdmin}
                  >
                    <UserCog size={14} aria-hidden="true" />
                    <span>
                      {isReplacingAdmin
                        ? language === "vi"
                          ? "Đang thay thế..."
                          : "Replacing..."
                        : language === "vi"
                          ? "Xác nhận thay SME Admin"
                          : "Replace SME Admin"}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {personnelCreateOpen && (
              <form
                className={`${styles.onboardingFormSection} ${styles.workspacePersonnelFormCard}`}
                onSubmit={(e) => void handleCreatePersonnelSubmit(e)}
                noValidate
              >
                <h4 className={styles.onboardingFormSectionTitle}>
                  <UserPlus size={14} aria-hidden="true" />
                  <span>{personnelCopy.createTitle}</span>
                </h4>

                <div className={styles.workspacePersonnelFormGrid}>
                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="staff-personnel-role"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.roleLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <select
                      id="staff-personnel-role"
                      className={styles.onboardingFormInput}
                      value={personnelDraft.role}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.role)}
                      onChange={(e) => {
                        const nextRole =
                          e.target.value === "INVESTIGATOR"
                            ? "INVESTIGATOR"
                            : "OPERATOR";
                        setPersonnelDraft((prev) => ({ ...prev, role: nextRole }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          role: undefined,
                        }));
                      }}
                    >
                      <option value="OPERATOR">{personnelCopy.roles.OPERATOR}</option>
                      <option value="INVESTIGATOR">
                        {personnelCopy.roles.INVESTIGATOR}
                      </option>
                    </select>
                    {personnelFieldErrors.role && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.role}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="staff-personnel-username"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.usernameLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="staff-personnel-username"
                      type="text"
                      className={styles.onboardingFormInput}
                      value={personnelDraft.username}
                      maxLength={MAX_ADMIN_USERNAME_LENGTH}
                      placeholder={personnelCopy.fields.usernamePlaceholder}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.username)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPersonnelDraft((prev) => ({ ...prev, username: val }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          username: undefined,
                        }));
                      }}
                    />
                    <p className={styles.onboardingFormHint}>
                      {personnelCopy.fields.usernameHint}
                    </p>
                    {previewLoginName && (
                      <p className={styles.onboardingFormHint}>
                        {personnelCopy.fields.loginPreviewLabel}{" "}
                        <code className={styles.workspaceKeyCode}>
                          {previewLoginName}
                        </code>
                      </p>
                    )}
                    {personnelFieldErrors.username && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.username}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="staff-personnel-display-name"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.displayNameLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="staff-personnel-display-name"
                      type="text"
                      className={styles.onboardingFormInput}
                      value={personnelDraft.displayName}
                      maxLength={MAX_ADMIN_NAME_LENGTH}
                      placeholder={personnelCopy.fields.displayNamePlaceholder}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.displayName)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPersonnelDraft((prev) => ({ ...prev, displayName: val }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          displayName: undefined,
                        }));
                      }}
                    />
                    {personnelFieldErrors.displayName && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.displayName}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="staff-personnel-contact-email"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.contactEmailLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="staff-personnel-contact-email"
                      type="email"
                      className={styles.onboardingFormInput}
                      value={personnelDraft.contactEmail}
                      maxLength={MAX_ADMIN_DELIVERY_EMAIL_LENGTH}
                      placeholder={personnelCopy.fields.contactEmailPlaceholder}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.contactEmail)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPersonnelDraft((prev) => ({ ...prev, contactEmail: val }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          contactEmail: undefined,
                        }));
                      }}
                    />
                    <p className={styles.onboardingFormHint}>
                      {personnelCopy.fields.contactEmailHint}
                    </p>
                    {personnelFieldErrors.contactEmail && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.contactEmail}
                      </p>
                    )}
                  </div>

                  <div
                    className={`${styles.onboardingFormField} ${styles.workspacePersonnelFormSpanFull}`}
                  >
                    <label
                      htmlFor="staff-personnel-requester"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.requesterLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="staff-personnel-requester"
                      type="text"
                      className={styles.onboardingFormInput}
                      value={personnelDraft.requester}
                      maxLength={MAX_REQUESTER_LENGTH}
                      placeholder={personnelCopy.fields.requesterPlaceholder}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.requester)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPersonnelDraft((prev) => ({ ...prev, requester: val }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          requester: undefined,
                        }));
                      }}
                    />
                    {personnelFieldErrors.requester && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.requester}
                      </p>
                    )}
                  </div>

                  <div
                    className={`${styles.onboardingFormField} ${styles.workspacePersonnelFormSpanFull}`}
                  >
                    <label
                      htmlFor="staff-personnel-confirmation-ref"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{personnelCopy.fields.confirmationReferenceLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <textarea
                      id="staff-personnel-confirmation-ref"
                      className={`${styles.onboardingFormInput} ${styles.workspaceSpecTextarea}`}
                      rows={3}
                      value={personnelDraft.confirmationReference}
                      maxLength={MAX_CONFIRMATION_REFERENCE_LENGTH}
                      placeholder={personnelCopy.fields.confirmationReferencePlaceholder}
                      disabled={isCreatingPersonnel}
                      aria-invalid={Boolean(personnelFieldErrors.confirmationReference)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPersonnelDraft((prev) => ({
                          ...prev,
                          confirmationReference: val,
                        }));
                        setPersonnelFieldErrors((prev) => ({
                          ...prev,
                          confirmationReference: undefined,
                        }));
                      }}
                    />
                    {personnelFieldErrors.confirmationReference && (
                      <p className={styles.authFieldError} role="alert">
                        {personnelFieldErrors.confirmationReference}
                      </p>
                    )}
                  </div>
                </div>

                <div className={styles.workspaceBannerActions}>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={isCreatingPersonnel}
                    aria-busy={isCreatingPersonnel}
                  >
                    <UserPlus size={14} aria-hidden="true" />
                    <span>
                      {isCreatingPersonnel
                        ? personnelCopy.submittingBtn
                        : personnelCopy.submitBtn}
                    </span>
                  </button>
                </div>
              </form>
            )}

          {enterprisePersonnelState.status === "loading" &&
            enterprisePersonnelState.items.length === 0 && (
              <p className={styles.onboardingFormHint} role="status">
                {personnelCopy.loading}
              </p>
            )}

          {enterprisePersonnelState.status === "forbidden" && (
            <p className={styles.authFieldError} role="alert">
              {personnelCopy.errors.forbidden}
            </p>
          )}

          {enterprisePersonnelState.status === "not_found" && (
            <p className={styles.authFieldError} role="alert">
              {personnelCopy.errors.notFound}
            </p>
          )}

          {enterprisePersonnelState.status === "error" && (
            <p className={styles.authFieldError} role="alert">
              {personnelCopy.error}
            </p>
          )}

          {enterprisePersonnelState.status === "ready" &&
            enterprisePersonnelState.items.length === 0 && (
              <p className={styles.onboardingFormHint}>{personnelCopy.empty}</p>
            )}

          {enterprisePersonnelState.items.length > 0 && (
            <div className={styles.workspaceStaffList}>
              {enterprisePersonnelState.items.map((member) => {
                const canStaffDeliver =
                  member.role === "OPERATOR" || member.role === "INVESTIGATOR";
                const isEligibleForFirstDelivery =
                  canStaffDeliver &&
                  member.enabled &&
                  member.setupPending &&
                  member.deliveryStatus === "PENDING";
                const isEligibleForReissue =
                  canStaffDeliver &&
                  member.enabled &&
                  member.setupPending &&
                  member.deliveryStatus === "SENT";
                const isRetryPreferred = retryDeliveryMemberIds.has(member.id);
                const roleLabel =
                  member.role === "SME_ADMIN"
                    ? personnelCopy.roles.SME_ADMIN
                    : member.role === "OPERATOR"
                      ? personnelCopy.roles.OPERATOR
                      : member.role === "INVESTIGATOR"
                        ? personnelCopy.roles.INVESTIGATOR
                        : member.role;
                const statusText = !member.enabled
                  ? adminCopy.statuses.locked
                  : !member.setupPending
                    ? adminCopy.statuses.completed
                    : member.deliveryStatus === "SENT"
                      ? adminCopy.statuses.sent
                      : adminCopy.statuses.pending;

                return (
                  <article
                    key={member.id}
                    className={styles.workspaceStaffAssignedRow}
                  >
                    <div className={styles.workspaceStaffIdentityBlock}>
                      <div className={styles.workspaceStaffBadgeRow}>
                        <span className={styles.workspaceStaffPrimaryLogin}>
                          {member.displayName}
                        </span>
                        <span className={styles.workspaceStaffStatusBadge}>
                          {roleLabel}
                        </span>
                      </div>
                      <div className={styles.workspaceStaffIdLine}>
                        <code className={styles.workspaceKeyCode}>
                          {member.loginName}
                        </code>{" "}
                        <span>{member.contactEmail}</span>
                      </div>
                      <div className={styles.workspaceStaffIdLine}>
                        <span>{statusText}</span>
                        {member.setupExpiresAt && (
                          <>
                            {" · "}
                            <span className={styles.workspaceTimestampValue}>
                              {formatWorkspaceTimestamp(
                                member.setupExpiresAt,
                                language,
                                copy.emptyValue,
                              )}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {(isEligibleForFirstDelivery || isEligibleForReissue) && (
                      <div className={styles.workspaceStaffAssignedRight}>
                        {isEligibleForFirstDelivery && (
                          <button
                            type="button"
                            className={styles.btnPrimary}
                            disabled={isSendingSetupDelivery}
                            aria-busy={isSendingSetupDelivery}
                            onClick={() =>
                              setPendingSetupDeliveryConfirm({
                                mode: isRetryPreferred
                                  ? "retry_delivery"
                                  : "first_delivery",
                                workspaceId: workspace.id,
                                enterpriseName: workspace.enterpriseName,
                                admin: member,
                              })
                            }
                          >
                            <Send size={14} aria-hidden="true" />
                            <span>
                              {isSendingSetupDelivery
                                ? isRetryPreferred
                                  ? adminCopy.retryingDeliveryBtn
                                  : adminCopy.sendingBtn
                                : isRetryPreferred
                                  ? adminCopy.retryDeliveryBtn
                                  : adminCopy.sendBtn}
                            </span>
                          </button>
                        )}
                        {isEligibleForReissue && (
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            disabled={isSendingSetupDelivery}
                            aria-busy={isSendingSetupDelivery}
                            onClick={() =>
                              setPendingSetupDeliveryConfirm({
                                mode: "reissue",
                                workspaceId: workspace.id,
                                enterpriseName: workspace.enterpriseName,
                                admin: member,
                              })
                            }
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>
                              {isSendingSetupDelivery
                                ? adminCopy.reissuingBtn
                                : adminCopy.reissueBtn}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className={styles.onboardingModalFooter}>
        <button
          type="button"
          className={styles.btnSecondary}
          onClick={handleCloseDetail}
        >
          {detailCopy.closeBtn}
        </button>
      </div>
    </>
    );
  };

  const renderStaffMode = () => {
    const assignedItems =
      assignmentsState.status === "ready" && assignmentsPageData
        ? assignmentsPageData.items
        : [];
    const eligibleItems =
      eligibleState.status === "ready" && eligiblePageData
        ? eligiblePageData.items
        : [];
    const hasLoadedAssignmentVersion =
      assignmentsState.status === "ready" && assignmentsPageData !== null;
    const canAssignNow =
      hasLoadedAssignmentVersion &&
      Boolean(selectedStaffId) &&
      !isAssigning &&
      !isRemoving &&
      !isReloadingStaffStatus;

    return (
      <>
        <div
          className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
        >
          <div className={styles.workspaceHistoryToolbar}>
            {!isStaffFeaturePage && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleBackToDetailInfo}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{staffCopy.backToInfoBtn}</span>
              </button>
            )}

            <div className={styles.workspaceHistoryMetaGroup}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleOpenHistory}
              >
                <History size={14} aria-hidden="true" />
                <span>{historyCopy.openBtn}</span>
              </button>
            </div>
          </div>

          {renderStaffBanner()}

          <section className={styles.onboardingFormSection}>
            <div className={styles.workspaceStaffSectionHeader}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <Users
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{staffCopy.assigned.sectionTitle}</span>
              </h3>

              <div className={styles.workspaceStaffSectionControls}>
                {assignmentsState.status === "ready" && assignmentsPageData && (
                  <span className={styles.tabCount}>
                    {staffCopy.assigned.totalBadge.replace(
                      "{count}",
                      String(assignmentsTotalElements),
                    )}
                  </span>
                )}
                <select
                  className={styles.control}
                  aria-label={staffCopy.assigned.pageSizeAria}
                  value={currentAssignmentsSize}
                  onChange={(e) =>
                    handleAssignmentsPageSizeChange(Number(e.target.value))
                  }
                  disabled={isAssignmentsLoading}
                >
                  {PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} {staffCopy.assigned.perPageSuffix}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.button}
                  onClick={handleRetryOrRefreshAssignments}
                  disabled={isAssignmentsLoading}
                  aria-busy={isAssignmentsLoading}
                  aria-label={staffCopy.assigned.refreshBtn}
                  title={staffCopy.assigned.refreshBtn}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            {isAssignmentsLoading && (
              <div
                className={styles.workspaceStateBox}
                role="status"
                aria-live="polite"
              >
                <strong className={styles.workspaceStateTitle}>
                  {staffCopy.assigned.states.loadingTitle}
                </strong>
                <span className={styles.workspaceStateDesc}>
                  {staffCopy.assigned.states.loadingDesc}
                </span>
              </div>
            )}

            {assignmentsState.status === "forbidden" && (
              <div className={styles.workspaceStateBox} role="alert">
                <ShieldAlert
                  size={22}
                  color="var(--high-text)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assigned.states.forbiddenTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assigned.states.forbiddenDesc}
                </p>
              </div>
            )}

            {assignmentsState.status === "not_found" && (
              <div className={styles.workspaceStateBox} role="alert">
                <AlertCircle
                  size={22}
                  color="var(--security-orange)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assigned.states.notFoundTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assigned.states.notFoundDesc}
                </p>
              </div>
            )}

            {assignmentsState.status === "error" && (
              <div className={styles.workspaceStateBox} role="alert">
                <AlertCircle
                  size={22}
                  color="var(--critical-text)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assigned.states.errorTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assigned.states.errorDesc}
                </p>
                <div className={styles.workspaceStateActions}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={handleRetryOrRefreshAssignments}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>{staffCopy.assigned.states.retryBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {assignmentsState.status === "ready" && assignedItems.length === 0 && (
              <div className={styles.workspaceStateBox}>
                <strong className={styles.workspaceStateTitle}>
                  {staffCopy.assigned.states.emptyTitle}
                </strong>
                <span className={styles.workspaceStateDesc}>
                  {staffCopy.assigned.states.emptyDesc}
                </span>
              </div>
            )}

            {assignmentsState.status === "ready" && assignedItems.length > 0 && (
              <ul className={styles.workspaceStaffList}>
                {assignedItems.map((assignment) => {
                  const exactKnownLogin = knownStaffLoginsById.get(
                    assignment.staffId,
                  );
                  const rowStaffDisplay = exactKnownLogin
                    ? `${exactKnownLogin} (${assignment.staffId})`
                    : assignment.staffId;
                  return (
                    <li
                      key={assignment.staffId}
                      className={styles.workspaceStaffAssignedRow}
                    >
                      <div className={styles.workspaceStaffIdentityBlock}>
                        {exactKnownLogin && (
                          <strong className={styles.workspaceStaffPrimaryLogin}>
                            {exactKnownLogin}
                          </strong>
                        )}
                        <span className={styles.workspaceStaffIdLine}>
                          <span>{staffCopy.assigned.staffIdLabel}:</span>
                          <code className={styles.workspaceKeyCode}>
                            {assignment.staffId}
                          </code>
                        </span>
                      </div>
                      <div className={styles.workspaceStaffAssignedRight}>
                        <div className={styles.workspaceStaffTimeBlock}>
                          <span>{staffCopy.assigned.assignedAtLabel}</span>
                          <span>
                            {formatWorkspaceTimestamp(
                              assignment.assignedAt,
                              language,
                              copy.emptyValue,
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={styles.workspaceStaffRemoveBtn}
                          aria-label={staffCopy.remove.removeAria.replace(
                            "{staff}",
                            rowStaffDisplay,
                          )}
                          aria-haspopup="dialog"
                          disabled={
                            isRemoving || isAssigning || isReloadingStaffStatus
                          }
                          onClick={() => handleOpenRemoveConfirm(assignment)}
                        >
                          <UserMinus size={14} aria-hidden="true" />
                          <span>{staffCopy.remove.removeBtn}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {assignmentsState.status === "ready" &&
              assignmentsTotalElements > 0 && (
                <div
                  className={`${styles.pagination} ${styles.workspaceHistoryPagination}`}
                >
                  <span className={styles.paginationInfo}>
                    {assignmentsRangeText}
                  </span>
                  <div className={styles.paginationControls}>
                    <button
                      type="button"
                      className={styles.paginationBtn}
                      onClick={() =>
                        handleAssignmentsPageChange(currentAssignmentsPage - 1)
                      }
                      disabled={
                        isAssignmentsLoading || currentAssignmentsPage <= 0
                      }
                    >
                      {copy.pagination.previous}
                    </button>

                    {assignmentsPaginationTokens.map((token) =>
                      typeof token === "number" ? (
                        <button
                          key={token}
                          type="button"
                          className={`${styles.paginationBtn} ${
                            token === currentAssignmentsPage
                              ? styles.paginationBtnActive
                              : ""
                          }`}
                          aria-label={copy.pagination.goToPageAria.replace(
                            "{page}",
                            String(token + 1),
                          )}
                          aria-current={
                            token === currentAssignmentsPage ? "page" : undefined
                          }
                          onClick={() => handleAssignmentsPageChange(token)}
                          disabled={isAssignmentsLoading}
                        >
                          {token + 1}
                        </button>
                      ) : (
                        <span
                          key={token}
                          className={styles.workspacePaginationEllipsis}
                          aria-hidden="true"
                        >
                          ...
                        </span>
                      ),
                    )}

                    <button
                      type="button"
                      className={styles.paginationBtn}
                      onClick={() =>
                        handleAssignmentsPageChange(currentAssignmentsPage + 1)
                      }
                      disabled={
                        isAssignmentsLoading ||
                        assignmentsTotalPages === 0 ||
                        currentAssignmentsPage + 1 >= assignmentsTotalPages
                      }
                    >
                      {copy.pagination.next}
                    </button>
                  </div>
                </div>
              )}
          </section>

          <section className={styles.onboardingFormSection}>
            <div className={styles.workspaceStaffSectionHeader}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <UserPlus
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{staffCopy.assign.sectionTitle}</span>
              </h3>

              <div className={styles.workspaceStaffSectionControls}>
                {eligibleState.status === "ready" && eligiblePageData && (
                  <span className={styles.tabCount}>
                    {staffCopy.assign.totalBadge.replace(
                      "{count}",
                      String(eligibleTotalElements),
                    )}
                  </span>
                )}
                <select
                  className={styles.control}
                  aria-label={staffCopy.assign.pageSizeAria}
                  value={currentEligibleSize}
                  onChange={(e) =>
                    handleEligiblePageSizeChange(Number(e.target.value))
                  }
                  disabled={isEligibleLoading}
                >
                  {PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt} {staffCopy.assign.perPageSuffix}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.button}
                  onClick={handleRetryOrRefreshEligible}
                  disabled={isEligibleLoading}
                  aria-busy={isEligibleLoading}
                  aria-label={staffCopy.assign.refreshEligibleBtn}
                  title={staffCopy.assign.refreshEligibleBtn}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                </button>
              </div>
            </div>

            <p className={styles.workspaceStaffSectionHint}>
              {staffCopy.assign.sectionHint}
            </p>

            <form
              className={styles.workspaceStaffSearchRow}
              onSubmit={handleEligibleSearchFormSubmit}
              role="search"
            >
              <div className={styles.onboardingSearchBox}>
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  name="eligibleStaffSearch"
                  className={`${styles.onboardingSearchInput} ${styles.searchInput}`}
                  aria-label={staffCopy.assign.searchLabel}
                  placeholder={staffCopy.assign.searchPlaceholder}
                  value={eligibleSearchInput}
                  maxLength={MAX_WORKSPACE_SEARCH_LENGTH}
                  onChange={(e) => handleEligibleSearchInputChange(e.target.value)}
                  aria-invalid={Boolean(eligibleSearchError)}
                />
              </div>

              {(eligibleSearchInput.length > 0 ||
                eligibleQuery.search.length > 0) && (
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={handleClearEligibleSearch}
                >
                  <X size={14} aria-hidden="true" />
                  <span>{staffCopy.assign.clearSearchBtn}</span>
                </button>
              )}
            </form>

            {eligibleSearchError && (
              <div className={styles.workspaceInlineError} role="alert">
                <AlertCircle size={15} aria-hidden="true" />
                <span>{eligibleSearchError}</span>
              </div>
            )}

            {isEligibleLoading && (
              <div
                className={styles.workspaceStateBox}
                role="status"
                aria-live="polite"
              >
                <strong className={styles.workspaceStateTitle}>
                  {staffCopy.assign.states.loadingTitle}
                </strong>
                <span className={styles.workspaceStateDesc}>
                  {staffCopy.assign.states.loadingDesc}
                </span>
              </div>
            )}

            {eligibleState.status === "forbidden" && (
              <div className={styles.workspaceStateBox} role="alert">
                <ShieldAlert
                  size={22}
                  color="var(--high-text)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assign.states.forbiddenTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assign.states.forbiddenDesc}
                </p>
              </div>
            )}

            {eligibleState.status === "not_found" && (
              <div className={styles.workspaceStateBox} role="alert">
                <AlertCircle
                  size={22}
                  color="var(--security-orange)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assign.states.notFoundTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assign.states.notFoundDesc}
                </p>
              </div>
            )}

            {eligibleState.status === "error" && (
              <div className={styles.workspaceStateBox} role="alert">
                <AlertCircle
                  size={22}
                  color="var(--critical-text)"
                  aria-hidden="true"
                />
                <h4 className={styles.workspaceStateTitle}>
                  {staffCopy.assign.states.errorTitle}
                </h4>
                <p className={styles.workspaceStateDesc}>
                  {staffCopy.assign.states.errorDesc}
                </p>
                <div className={styles.workspaceStateActions}>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={handleRetryOrRefreshEligible}
                  >
                    <RefreshCw size={14} aria-hidden="true" />
                    <span>{staffCopy.assign.states.retryBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {eligibleState.status === "ready" &&
              eligibleItems.length === 0 &&
              effectiveEligibleSearch === "" && (
                <div className={styles.workspaceStateBox}>
                  <strong className={styles.workspaceStateTitle}>
                    {staffCopy.assign.states.emptyTitle}
                  </strong>
                  <span className={styles.workspaceStateDesc}>
                    {staffCopy.assign.states.emptyDesc}
                  </span>
                </div>
              )}

            {eligibleState.status === "ready" &&
              eligibleItems.length === 0 &&
              effectiveEligibleSearch !== "" && (
                <div className={styles.workspaceStateBox}>
                  <strong className={styles.workspaceStateTitle}>
                    {staffCopy.assign.states.noMatchesTitle}
                  </strong>
                  <span className={styles.workspaceStateDesc}>
                    {staffCopy.assign.states.noMatchesDesc.replace(
                      "{query}",
                      effectiveEligibleSearch,
                    )}
                  </span>
                  <div className={styles.workspaceStateActions}>
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={handleClearEligibleSearch}
                    >
                      <X size={14} aria-hidden="true" />
                      <span>{staffCopy.assign.clearSearchBtn}</span>
                    </button>
                  </div>
                </div>
              )}

            {eligibleState.status === "ready" && eligibleItems.length > 0 && (
              <fieldset className={styles.workspaceStaffCandidateGroup}>
                <legend className={styles.workspaceStaffSrOnly}>
                  {staffCopy.assign.candidateGroupLabel}
                </legend>
                {eligibleItems.map((candidate) => {
                  const isSelected = selectedStaffId === candidate.id;
                  const isKnownAssigned = confirmedAssignedStaffIds.has(
                    candidate.id,
                  );

                  return (
                    <label
                      key={candidate.id}
                      className={`${styles.workspaceStaffCandidateOption} ${
                        isSelected ? styles.workspaceStaffCandidateSelected : ""
                      }`}
                    >
                      <div className={styles.workspaceStaffCandidateLeft}>
                        <input
                          type="radio"
                          name="eligibleStaffCandidate"
                          className={styles.workspaceStaffRadioInput}
                          value={candidate.id}
                          checked={isSelected}
                          disabled={
                            isAssigning || isRemoving || isReloadingStaffStatus
                          }
                          aria-label={staffCopy.assign.selectStaffAria
                            .replace("{loginName}", candidate.loginName)
                            .replace("{staffId}", candidate.id)}
                          onChange={() => handleSelectEligibleStaff(candidate)}
                        />
                        <div className={styles.workspaceStaffIdentityBlock}>
                          <strong className={styles.workspaceStaffPrimaryLogin}>
                            {candidate.loginName}
                          </strong>
                          <span className={styles.workspaceStaffIdLine}>
                            <span>{staffCopy.assigned.staffIdLabel}:</span>
                            <code className={styles.workspaceKeyCode}>
                              {candidate.id}
                            </code>
                          </span>
                        </div>
                      </div>

                      {(isKnownAssigned || isSelected) && (
                        <div className={styles.workspaceStaffBadgeRow}>
                          {isKnownAssigned && (
                            <span className={styles.workspaceStaffStatusBadge}>
                              {staffCopy.assign.alreadyAssignedBadge}
                            </span>
                          )}
                          {isSelected && (
                            <span className={styles.workspaceStaffSelectedBadge}>
                              {staffCopy.assign.selectedBadge}
                            </span>
                          )}
                        </div>
                      )}
                    </label>
                  );
                })}
              </fieldset>
            )}

            {eligibleState.status === "ready" && eligibleTotalElements > 0 && (
              <div
                className={`${styles.pagination} ${styles.workspaceHistoryPagination}`}
              >
                <span className={styles.paginationInfo}>{eligibleRangeText}</span>
                <div className={styles.paginationControls}>
                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() =>
                      handleEligiblePageChange(currentEligiblePage - 1)
                    }
                    disabled={isEligibleLoading || currentEligiblePage <= 0}
                  >
                    {copy.pagination.previous}
                  </button>

                  {eligiblePaginationTokens.map((token) =>
                    typeof token === "number" ? (
                      <button
                        key={token}
                        type="button"
                        className={`${styles.paginationBtn} ${
                          token === currentEligiblePage
                            ? styles.paginationBtnActive
                            : ""
                        }`}
                        aria-label={copy.pagination.goToPageAria.replace(
                          "{page}",
                          String(token + 1),
                        )}
                        aria-current={
                          token === currentEligiblePage ? "page" : undefined
                        }
                        onClick={() => handleEligiblePageChange(token)}
                        disabled={isEligibleLoading}
                      >
                        {token + 1}
                      </button>
                    ) : (
                      <span
                        key={token}
                        className={styles.workspacePaginationEllipsis}
                        aria-hidden="true"
                      >
                        ...
                      </span>
                    ),
                  )}

                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() =>
                      handleEligiblePageChange(currentEligiblePage + 1)
                    }
                    disabled={
                      isEligibleLoading ||
                      eligibleTotalPages === 0 ||
                      currentEligiblePage + 1 >= eligibleTotalPages
                    }
                  >
                    {copy.pagination.next}
                  </button>
                </div>
              </div>
            )}

            {eligibleState.status !== "forbidden" &&
              eligibleState.status !== "not_found" && (() => {
                const selectedCandidate = selectedStaffId
                  ? eligibleItems.find((item) => item.id === selectedStaffId) ?? null
                  : null;
                const targetEnterpriseName = detailState.open
                  ? (detailState.detail?.enterpriseName ?? detailState.fallbackTitle)
                  : "";
                return (
                  <div className={styles.workspaceStaffAssignBar}>
                    <span className={styles.workspaceStaffSectionHint}>
                      {!hasLoadedAssignmentVersion ? (
                        staffCopy.assign.waitingVersionHint
                      ) : !selectedStaffId ? (
                        staffCopy.assign.selectPromptHint
                      ) : (
                        <span className={styles.workspaceStaffTargetSummary}>
                          {language === "vi" ? (
                            <>
                              Phân công <strong>{selectedCandidate?.loginName ?? selectedStaffId}</strong> vào{" "}
                              <strong>{targetEnterpriseName}</strong>
                            </>
                          ) : (
                            <>
                              Assign <strong>{selectedCandidate?.loginName ?? selectedStaffId}</strong> to{" "}
                              <strong>{targetEnterpriseName}</strong>
                            </>
                          )}
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      onClick={() => void handleAssignStaffSubmit()}
                      disabled={!canAssignNow}
                      aria-busy={isAssigning}
                    >
                      <UserPlus size={14} aria-hidden="true" />
                      <span>
                        {isAssigning
                          ? staffCopy.assign.assigningBtn
                          : staffCopy.assign.assignBtn}
                      </span>
                    </button>
                  </div>
                );
              })()}
          </section>
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleCloseDetail}
          >
            {detailCopy.closeBtn}
          </button>
        </div>
      </>
    );
  };

  const renderDetailModal = () => {
    if (!detailState.open) {
      return null;
    }
    const modalTitle =
      detailState.detail?.enterpriseName ?? detailState.fallbackTitle;
    const isDetailLoading = detailState.status === "loading";
    const isEditing = modalMode === "edit";
    const isHistory = modalMode === "history";
    const isStaff = modalMode === "staff";
    const isPersonnel = modalMode === "personnel";
    const isSpecification = modalMode === "specification";
    const isSpecificationHistory = modalMode === "specification_history";
    const isDocuments = modalMode === "documents";
    const isConfiguration = modalMode === "configuration";
    const isWooCommerce = modalMode === "woocommerce";
    const isDetailOutdated =
      detailState.detail !== null &&
      knownWorkspaceVersion !== null &&
      knownWorkspaceVersion > detailState.detail.version;
    const canShowReadyActions =
      detailState.status === "ready" &&
      detailState.detail !== null &&
      modalMode === "view";

    return (
      <div
        className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            handleRequestCloseDetail();
          }
        }}
      >
        <div
          ref={detailDialogRef}
          className={`${styles.onboardingModalDialog} ${styles.workspaceDetailDialog} ${
            isStaffFeaturePage &&
            (activeStaffFeature === "configuration" ||
              activeStaffFeature === "woocommerce" ||
              activeStaffFeature === "specification")
              ? styles.workspaceFeatureDialogWide
              : ""
          }`}
          data-testid={
            isStaffFeaturePage && activeStaffFeature
              ? `staff-feature-modal-${activeStaffFeature}`
              : undefined
          }
          role="dialog"
          aria-modal="true"
          aria-labelledby="platform-workspace-detail-title"
          aria-busy={
            isDetailLoading ||
            isRefreshingDetail ||
            isPreparingEdit ||
            isSaving ||
            (isHistory && isHistoryLoading) ||
            (isSpecificationHistory && isSpecHistoryLoading) ||
            (isSpecification &&
              (isSpecificationLoading ||
                isCheckingSpecCreateAccess ||
                isSavingSpec ||
                isCheckingSpecStatus)) ||
            (isStaff &&
              (isAssignmentsLoading ||
                isEligibleLoading ||
                isAssigning ||
                isRemoving ||
                isReloadingStaffStatus))
          }
          tabIndex={-1}
        >
          <div className={styles.onboardingModalHeader}>
            <div className={styles.workspaceDetailHeaderMain}>
              <div
                className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
              >
                <Building2 size={15} aria-hidden="true" />
              </div>
              <div className={styles.workspaceDetailTitleWrap}>
                <div className={styles.workspaceDetailTitleRow}>
                  <h2
                    id="platform-workspace-detail-title"
                    className={styles.workspaceDetailTitle}
                  >
                    {modalTitle}
                  </h2>
                  {detailState.detail?.workspaceKey && (
                    <code className={styles.workspaceKeyCode}>
                      {detailState.detail.workspaceKey}
                    </code>
                  )}
                </div>
                <p className={styles.onboardingCardSub}>
                  {isStaffFeaturePage && staffFeatureCopy
                    ? staffFeatureCopy.title
                    : isHistory
                      ? historyCopy.subtitle
                      : isStaff
                        ? staffCopy.subtitle
                        : isSpecificationHistory
                          ? specificationCopy.history.subtitle
                          : isSpecification
                            ? specEditorState
                              ? specEditorState.mode === "edit"
                                ? specificationCopy.edit.subtitle
                                : specificationCopy.create.subtitle
                              : specificationCopy.subtitle
                            : detailCopy.subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              className={styles.drawerCloseBtn}
              aria-label={detailCopy.closeAria}
              onClick={handleRequestCloseDetail}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          {detailState.status === "ready" &&
            detailState.detail &&
            !isEditing &&
            !specEditorState &&
            !isStaffAssignedOnly &&
            !isStaffFeaturePage && (
              <nav
                className={styles.workspaceSectionNav}
                aria-label={language === "vi" ? "Mục hồ sơ doanh nghiệp" : "Enterprise sections"}
              >
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    modalMode === "view" ? styles.workspaceSectionTabActive : ""
                  }`}
                  aria-current={modalMode === "view" ? "page" : undefined}
                  onClick={handleBackToDetailInfo}
                >
                  <Building2 size={14} aria-hidden="true" />
                  <span>{language === "vi" ? "Thông tin chung" : "Overview"}</span>
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    isSpecification || isSpecificationHistory
                      ? styles.workspaceSectionTabActive
                      : ""
                  }`}
                  aria-current={
                    isSpecification || isSpecificationHistory ? "page" : undefined
                  }
                  onClick={handleOpenSpecification}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>{specificationCopy.openBtn}</span>
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    isDocuments ? styles.workspaceSectionTabActive : ""
                  }`}
                  aria-current={isDocuments ? "page" : undefined}
                  onClick={() => setModalMode("documents")}
                >
                  <Paperclip size={14} aria-hidden="true" />
                  <span>{language === "vi" ? "Tài liệu đính kèm" : "Attachments"}</span>
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    isConfiguration ? styles.workspaceSectionTabActive : ""
                  }`}
                  aria-current={isConfiguration ? "page" : undefined}
                  onClick={() => setModalMode("configuration")}
                >
                  <Sliders size={14} aria-hidden="true" />
                  <span>
                    {language === "vi"
                      ? "Cấu hình dữ liệu & quy tắc"
                      : "Data & rule configuration"}
                  </span>
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    isWooCommerce ? styles.workspaceSectionTabActive : ""
                  }`}
                  aria-current={isWooCommerce ? "page" : undefined}
                  onClick={() => setModalMode("woocommerce")}
                >
                  <Globe size={14} aria-hidden="true" />
                  <span>
                    {language === "vi"
                      ? "Kết nối WooCommerce"
                      : "WooCommerce connections"}
                  </span>
                </button>
                <button
                  type="button"
                  className={`${styles.workspaceSectionTab} ${
                    isPersonnel ? styles.workspaceSectionTabActive : ""
                  }`}
                  aria-current={isPersonnel ? "page" : undefined}
                  onClick={handleOpenEnterprisePersonnel}
                >
                  <Users size={14} aria-hidden="true" />
                  <span>{detailCopy.enterprisePersonnel.openBtn}</span>
                </button>
                {isAdminViewer && (
                  <>
                    <button
                      type="button"
                      className={`${styles.workspaceSectionTab} ${
                        isStaff ? styles.workspaceSectionTabActive : ""
                      }`}
                      aria-current={isStaff ? "page" : undefined}
                      onClick={handleOpenStaff}
                    >
                      <Users size={14} aria-hidden="true" />
                      <span>{staffCopy.openBtn}</span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.workspaceSectionTab} ${
                        isHistory ? styles.workspaceSectionTabActive : ""
                      }`}
                      aria-current={isHistory ? "page" : undefined}
                      onClick={handleOpenHistory}
                    >
                      <History size={14} aria-hidden="true" />
                      <span>{historyCopy.openBtn}</span>
                    </button>
                  </>
                )}
              </nav>
            )}

          {isHistory ? (
            renderHistoryMode()
          ) : isStaff ? (
            renderStaffMode()
          ) : isPersonnel && detailState.detail ? (
            renderEnterprisePersonnelMode()
          ) : isSpecificationHistory && detailState.detail ? (
            renderSpecificationHistoryMode()
          ) : isSpecification && detailState.detail ? (
            renderSpecificationMode()
          ) : isDocuments && detailState.detail ? (
            <div className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}>
              <WorkspaceDocumentsPanel
                workspaceId={detailState.detail.id}
                onSessionExpired={onSessionExpired}
                onUnauthenticated={onUnauthenticated}
                embedded
              />
            </div>
          ) : isWooCommerce && detailState.detail ? (
            <div className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}>
              <WorkspaceWooCommerceConnectionsPanel
                workspaceId={detailState.detail.id}
                accountId={accountId}
                canWrite={!isAdminViewer}
                onSessionExpired={onSessionExpired}
                onUnauthenticated={onUnauthenticated}
              />
            </div>
          ) : isConfiguration && detailState.detail ? (
            <div className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}>
              <WorkspaceConfigurationDraftPanel
                workspaceId={detailState.detail.id}
                canEdit={!isAdminViewer}
                viewerRole={isAdminViewer ? "PLATFORM_ADMIN" : "IMPLEMENTATION_STAFF"}
                loadSpecification={loadSpecification}
                onDirtyChange={
                  isStaffFeaturePage
                    ? (dirty) => {
                        configDraftDirtyRef.current = dirty;
                      }
                    : undefined
                }
                onOpenSpecification={() => {
                  if (isStaffFeaturePage && onNavigateToStaffSection && detailState.detail) {
                    const targetId = detailState.detail.id;
                    const proceed = () => {
                      onNavigateToStaffSection("specification", targetId);
                    };
                    if (hasUnsavedChanges()) {
                      setPendingSpecDiscardAction({ kind: "navigate", proceed });
                      return;
                    }
                    proceed();
                    return;
                  }
                  handleOpenSpecification();
                }}
                onSessionExpired={onSessionExpired}
                onUnauthenticated={onUnauthenticated}
                embedded
              />
            </div>
          ) : isEditing &&
            detailState.status === "ready" &&
            detailState.detail ? (
            <form
              className={styles.workspaceDetailEditForm}
              onSubmit={handleEditFormSubmit}
              noValidate
            >
              <div
                className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
              >
                {renderEditBanner()}

                <section className={styles.onboardingFormSection}>
                  <h3 className={styles.onboardingFormSectionTitle}>
                    <Building2
                      size={15}
                      style={{ color: "var(--security-blue)" }}
                      aria-hidden="true"
                    />
                    <span>{detailCopy.groups.enterprise}</span>
                  </h3>
                  <dl
                    className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                  >
                    <dt>{detailCopy.fields.workspaceKey}</dt>
                    <dd>
                      <code className={styles.workspaceKeyCode}>
                        {detailState.detail.workspaceKey}
                      </code>
                    </dd>
                  </dl>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="workspace-edit-enterprise-name"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{editCopy.enterpriseNameLabel}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="workspace-edit-enterprise-name"
                      name="enterpriseName"
                      type="text"
                      className={styles.onboardingFormInput}
                      value={editDraft.enterpriseName}
                      maxLength={MAX_ENTERPRISE_NAME_LENGTH}
                      disabled={isSaving}
                      onChange={(e) =>
                        handleDraftFieldChange("enterpriseName", e.target.value)
                      }
                      aria-invalid={Boolean(editFieldErrors.enterpriseName)}
                      aria-describedby={
                        editFieldErrors.enterpriseName
                          ? "workspace-edit-enterprise-name-error"
                          : undefined
                      }
                      required
                    />
                    {editFieldErrors.enterpriseName && (
                      <p
                        id="workspace-edit-enterprise-name-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {editFieldErrors.enterpriseName}
                      </p>
                    )}
                  </div>
                </section>

                <section className={styles.onboardingFormSection}>
                  <h3 className={styles.onboardingFormSectionTitle}>
                    <User
                      size={15}
                      style={{ color: "var(--security-blue)" }}
                      aria-hidden="true"
                    />
                    <span>{detailCopy.groups.contact}</span>
                  </h3>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="workspace-edit-contact-name"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{detailCopy.fields.contactName}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="workspace-edit-contact-name"
                      name="contactName"
                      type="text"
                      className={styles.onboardingFormInput}
                      value={editDraft.contactName}
                      maxLength={MAX_CONTACT_NAME_LENGTH}
                      disabled={isSaving}
                      onChange={(e) =>
                        handleDraftFieldChange("contactName", e.target.value)
                      }
                      aria-invalid={Boolean(editFieldErrors.contactName)}
                      aria-describedby={
                        editFieldErrors.contactName
                          ? "workspace-edit-contact-name-error"
                          : undefined
                      }
                      required
                    />
                    {editFieldErrors.contactName && (
                      <p
                        id="workspace-edit-contact-name-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {editFieldErrors.contactName}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="workspace-edit-contact-email"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{detailCopy.fields.contactEmail}</span>
                      <span style={{ color: "var(--critical-text)" }}>*</span>
                    </label>
                    <input
                      id="workspace-edit-contact-email"
                      name="contactEmail"
                      type="email"
                      className={styles.onboardingFormInput}
                      value={editDraft.contactEmail}
                      maxLength={MAX_CONTACT_EMAIL_LENGTH}
                      disabled={isSaving}
                      onChange={(e) =>
                        handleDraftFieldChange("contactEmail", e.target.value)
                      }
                      aria-invalid={Boolean(editFieldErrors.contactEmail)}
                      aria-describedby={
                        editFieldErrors.contactEmail
                          ? "workspace-edit-contact-email-error"
                          : undefined
                      }
                      required
                    />
                    {editFieldErrors.contactEmail && (
                      <p
                        id="workspace-edit-contact-email-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {editFieldErrors.contactEmail}
                      </p>
                    )}
                  </div>

                  <div className={styles.onboardingFormField}>
                    <label
                      htmlFor="workspace-edit-contact-phone"
                      className={styles.onboardingFormLabel}
                    >
                      <span>{detailCopy.fields.contactPhone}</span>
                      <span className={styles.muted}>
                        {editCopy.optionalHint}
                      </span>
                    </label>
                    <input
                      id="workspace-edit-contact-phone"
                      name="contactPhone"
                      type="tel"
                      className={styles.onboardingFormInput}
                      value={editDraft.contactPhone}
                      maxLength={MAX_CONTACT_PHONE_LENGTH}
                      disabled={isSaving}
                      onChange={(e) =>
                        handleDraftFieldChange("contactPhone", e.target.value)
                      }
                      aria-invalid={Boolean(editFieldErrors.contactPhone)}
                      aria-describedby={
                        editFieldErrors.contactPhone
                          ? "workspace-edit-contact-phone-error"
                          : "workspace-edit-contact-phone-hint"
                      }
                    />
                    {editFieldErrors.contactPhone ? (
                      <p
                        id="workspace-edit-contact-phone-error"
                        className={styles.authFieldError}
                        role="alert"
                      >
                        {editFieldErrors.contactPhone}
                      </p>
                    ) : (
                      <p
                        id="workspace-edit-contact-phone-hint"
                        className={styles.onboardingFormHint}
                      >
                        {editCopy.phoneClearHint}
                      </p>
                    )}
                  </div>
                </section>

                <section className={styles.onboardingFormSection}>
                  <h3 className={styles.onboardingFormSectionTitle}>
                    <Clock
                      size={15}
                      style={{ color: "var(--security-blue)" }}
                      aria-hidden="true"
                    />
                    <span>{detailCopy.groups.timestamps}</span>
                  </h3>
                  <dl
                    className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                  >
                    <dt>{detailCopy.fields.createdAt}</dt>
                    <dd className={styles.workspaceTimestampValue}>
                      {formatWorkspaceTimestamp(
                        detailState.detail.createdAt,
                        language,
                        copy.emptyValue,
                      )}
                    </dd>

                    <dt>{detailCopy.fields.updatedAt}</dt>
                    <dd className={styles.workspaceTimestampValue}>
                      {formatWorkspaceTimestamp(
                        detailState.detail.updatedAt,
                        language,
                        copy.emptyValue,
                      )}
                    </dd>
                  </dl>
                </section>
              </div>

              <div className={styles.onboardingModalFooter}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={handleCancelEdit}
                  disabled={isSaving}
                >
                  {editCopy.cancelBtn}
                </button>
                <button
                  type="submit"
                  className={styles.btnPrimary}
                  disabled={isSaving || isInspectingCurrent}
                  aria-busy={isSaving}
                >
                  {isSaving ? editCopy.savingBtn : editCopy.saveBtn}
                </button>
              </div>
            </form>
          ) : (
            <>
              <div
                className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
              >
                {isDetailLoading && (
                  <div
                    className={styles.workspaceStateBox}
                    role="status"
                    aria-live="polite"
                  >
                    <strong className={styles.workspaceStateTitle}>
                      {detailCopy.states.loadingTitle}
                    </strong>
                    <span className={styles.workspaceStateDesc}>
                      {detailCopy.states.loadingDesc}
                    </span>
                  </div>
                )}

                {detailState.status === "forbidden" && (
                  <div className={styles.workspaceStateBox} role="alert">
                    <ShieldAlert
                      size={22}
                      color="var(--high-text)"
                      aria-hidden="true"
                    />
                    <h3 className={styles.workspaceStateTitle}>
                      {detailCopy.states.forbiddenTitle}
                    </h3>
                    <p className={styles.workspaceStateDesc}>
                      {detailCopy.states.forbiddenDesc}
                    </p>
                  </div>
                )}

                {detailState.status === "not_found" && (
                  <div className={styles.workspaceStateBox} role="alert">
                    <AlertCircle
                      size={22}
                      color="var(--security-orange)"
                      aria-hidden="true"
                    />
                    <h3 className={styles.workspaceStateTitle}>
                      {detailCopy.states.notFoundTitle}
                    </h3>
                    <p className={styles.workspaceStateDesc}>
                      {detailCopy.states.notFoundDesc}
                    </p>
                  </div>
                )}

                {detailState.status === "error" && (
                  <div className={styles.workspaceStateBox} role="alert">
                    <AlertCircle
                      size={22}
                      color="var(--critical-text)"
                      aria-hidden="true"
                    />
                    <h3 className={styles.workspaceStateTitle}>
                      {detailCopy.states.errorTitle}
                    </h3>
                    <p className={styles.workspaceStateDesc}>
                      {detailCopy.states.errorDesc}
                    </p>
                    <div className={styles.workspaceStateActions}>
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={handleRetryDetail}
                      >
                        <RefreshCw size={14} aria-hidden="true" />
                        <span>{detailCopy.retryBtn}</span>
                      </button>
                    </div>
                  </div>
                )}

                {detailState.status === "ready" && detailState.detail && (
                  <>
                    {detailRefreshError && (
                      <div
                        className={styles.workspaceEditErrorBanner}
                        role="alert"
                      >
                        <div className={styles.workspaceBannerRow}>
                          <AlertCircle size={16} aria-hidden="true" />
                          <span>{detailRefreshError}</span>
                        </div>
                        <div className={styles.workspaceBannerActions}>
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            onClick={() =>
                              void refreshWorkspaceDetail(
                                detailState.workspaceId,
                                {
                                  openEditWhenReady:
                                    lastRefreshIntentEditRef.current,
                                },
                              )
                            }
                            disabled={isRefreshingDetail}
                            aria-busy={isRefreshingDetail}
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>
                              {isRefreshingDetail
                                ? editCopy.reloadingCurrentBtn
                                : detailCopy.retryBtn}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {!detailRefreshError &&
                      isRefreshingDetail &&
                      isDetailOutdated && (
                        <div
                          className={styles.workspaceNoticeBanner}
                          role="status"
                        >
                          <div className={styles.workspaceBannerRow}>
                            <RefreshCw size={16} aria-hidden="true" />
                            <span>{editCopy.refreshingBeforeEditNotice}</span>
                          </div>
                        </div>
                      )}

                    {viewNotice && (
                      <div
                        className={styles.workspaceNoticeBanner}
                        role="status"
                      >
                        <div className={styles.workspaceBannerRow}>
                          <CheckCircle2 size={16} aria-hidden="true" />
                          <span>{viewNotice}</span>
                        </div>
                      </div>
                    )}

                    <section className={styles.onboardingFormSection}>
                      <h3 className={styles.onboardingFormSectionTitle}>
                        <Building2
                          size={15}
                          style={{ color: "var(--security-blue)" }}
                          aria-hidden="true"
                        />
                        <span>{detailCopy.groups.enterprise}</span>
                      </h3>
                      <dl
                        className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                      >
                        <dt>{detailCopy.fields.workspaceKey}</dt>
                        <dd>
                          <code className={styles.workspaceKeyCode}>
                            {detailState.detail.workspaceKey}
                          </code>
                        </dd>

                        {isAdminViewer && (() => {
                          const detailLoginUrl = resolveWorkspaceLoginUrl(
                            detailState.detail.workspaceKey,
                          );
                          return (
                            <>
                              <dt>{detailCopy.fields.enterpriseLoginLink}</dt>
                              <dd>
                                {detailLoginUrl ? (
                                  <div className={styles.workspaceBannerActions}>
                                    <code className={styles.workspaceKeyCode}>
                                      {detailLoginUrl}
                                    </code>
                                    <button
                                      type="button"
                                      className={styles.btnSecondary}
                                      onClick={() =>
                                        void handleCopyEnterpriseLoginLink(
                                          detailLoginUrl,
                                          "detail",
                                        )
                                      }
                                    >
                                      {copiedLoginLinkTarget === "detail" ? (
                                        <Check size={14} aria-hidden="true" />
                                      ) : (
                                        <Copy size={14} aria-hidden="true" />
                                      )}
                                      <span>
                                        {copiedLoginLinkTarget === "detail"
                                          ? copy.create.success.copiedLoginLinkBtn
                                          : copy.create.success.copyLoginLinkBtn}
                                      </span>
                                    </button>
                                  </div>
                                ) : (
                                  <span className={styles.onboardingFormHint}>
                                    {copy.create.success.loginLinkUnavailable}
                                  </span>
                                )}
                                {copyLoginLinkErrorTarget === "detail" && (
                                  <p className={styles.authFieldError} role="alert">
                                    {copy.create.success.copyLoginLinkError}
                                  </p>
                                )}
                              </dd>
                            </>
                          );
                        })()}
                      </dl>
                    </section>

                    <section className={styles.onboardingFormSection}>
                      <h3 className={styles.onboardingFormSectionTitle}>
                        <User
                          size={15}
                          style={{ color: "var(--security-blue)" }}
                          aria-hidden="true"
                        />
                        <span>{detailCopy.groups.contact}</span>
                      </h3>
                      <dl
                        className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                      >
                        <dt>{detailCopy.fields.contactName}</dt>
                        <dd>
                          {renderDetailValue(detailState.detail.contactName)}
                        </dd>

                        <dt>{detailCopy.fields.contactEmail}</dt>
                        <dd>
                          {renderDetailValue(detailState.detail.contactEmail)}
                        </dd>

                        <dt>{detailCopy.fields.contactPhone}</dt>
                        <dd>
                          {renderDetailValue(detailState.detail.contactPhone)}
                        </dd>
                      </dl>
                    </section>

                    {isAdminViewer && (
                      <section className={styles.onboardingFormSection}>
                        <div className={styles.workspaceStaffSectionHeader}>
                          <h3 className={styles.onboardingFormSectionTitle}>
                            <ShieldCheck
                              size={15}
                              style={{ color: "var(--security-blue)" }}
                              aria-hidden="true"
                            />
                            <span>{detailCopy.groups.adminAccount}</span>
                          </h3>
                          {adminAccountState.status === "error" && (
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={() =>
                                void loadAdminAccount(detailState.workspaceId)
                              }
                            >
                              <RefreshCw size={14} aria-hidden="true" />
                              <span>{detailCopy.adminAccount.retryBtn}</span>
                            </button>
                          )}
                        </div>

                        {setupDeliveryBanner && (
                          <div
                            className={
                              setupDeliveryBanner.kind === "success"
                                ? styles.workspaceNoticeBanner
                                : styles.workspaceEditErrorBanner
                            }
                            role={
                              setupDeliveryBanner.kind === "error"
                                ? "alert"
                                : "status"
                            }
                          >
                            <div className={styles.workspaceBannerRow}>
                              {setupDeliveryBanner.kind === "success" ? (
                                <CheckCircle2 size={16} aria-hidden="true" />
                              ) : (
                                <AlertCircle size={16} aria-hidden="true" />
                              )}
                              <span>{setupDeliveryBanner.message}</span>
                            </div>
                          </div>
                        )}

                        {adminAccountState.status === "loading" && (
                          <p className={styles.onboardingFormHint} role="status">
                            {detailCopy.adminAccount.loading}
                          </p>
                        )}

                        {adminAccountState.status === "error" && (
                          <p className={styles.authFieldError} role="alert">
                            {detailCopy.adminAccount.error}
                          </p>
                        )}

                        {adminAccountState.status === "ready" &&
                          !adminAccountState.admin && (
                            <p className={styles.onboardingFormHint}>
                              {detailCopy.adminAccount.empty}
                            </p>
                          )}

                        {adminAccountState.status === "ready" &&
                          adminAccountState.admin && (() => {
                            const admin = adminAccountState.admin;
                            const isEligibleForFirstDelivery =
                              admin.enabled &&
                              admin.setupPending &&
                              admin.deliveryStatus === "PENDING";
                            const isEligibleForReissue =
                              admin.enabled &&
                              admin.setupPending &&
                              admin.deliveryStatus === "SENT";
                            const statusText = !admin.enabled
                              ? detailCopy.adminAccount.statuses.locked
                              : !admin.setupPending
                                ? detailCopy.adminAccount.statuses.completed
                                : admin.deliveryStatus === "SENT"
                                  ? detailCopy.adminAccount.statuses.sent
                                  : detailCopy.adminAccount.statuses.pending;
                            return (
                              <>
                                <dl
                                  className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                                >
                                  <dt>{detailCopy.adminAccount.displayNameLabel}</dt>
                                  <dd>{admin.displayName}</dd>

                                  <dt>{detailCopy.adminAccount.loginNameLabel}</dt>
                                  <dd>
                                    <code className={styles.workspaceKeyCode}>
                                      {admin.loginName}
                                    </code>
                                  </dd>

                                  <dt>
                                    {detailCopy.adminAccount.deliveryEmailLabel}
                                  </dt>
                                  <dd>{admin.contactEmail}</dd>

                                  <dt>{detailCopy.adminAccount.statusLabel}</dt>
                                  <dd>{statusText}</dd>

                                  {admin.setupExpiresAt && (
                                    <>
                                      <dt>
                                        {detailCopy.adminAccount.expiresAtLabel}
                                      </dt>
                                      <dd className={styles.workspaceTimestampValue}>
                                        {formatWorkspaceTimestamp(
                                          admin.setupExpiresAt,
                                          language,
                                          copy.emptyValue,
                                        )}
                                      </dd>
                                    </>
                                  )}
                                </dl>

                                {(isEligibleForFirstDelivery ||
                                  isEligibleForReissue) && (
                                  <div className={styles.workspaceBannerActions}>
                                    {isEligibleForFirstDelivery && (
                                      <button
                                        type="button"
                                        className={styles.btnPrimary}
                                        disabled={isSendingSetupDelivery}
                                        aria-busy={isSendingSetupDelivery}
                                        onClick={() =>
                                          setPendingSetupDeliveryConfirm({
                                            mode: isRetryDeliveryPreferred
                                              ? "retry_delivery"
                                              : "first_delivery",
                                            workspaceId: detailState.workspaceId,
                                            enterpriseName:
                                              detailState.detail?.enterpriseName ??
                                              detailState.fallbackTitle,
                                            admin,
                                          })
                                        }
                                      >
                                        <Send size={14} aria-hidden="true" />
                                        <span>
                                          {isSendingSetupDelivery
                                            ? isRetryDeliveryPreferred
                                              ? detailCopy.adminAccount
                                                  .retryingDeliveryBtn
                                              : detailCopy.adminAccount.sendingBtn
                                            : isRetryDeliveryPreferred
                                              ? detailCopy.adminAccount
                                                  .retryDeliveryBtn
                                              : detailCopy.adminAccount.sendBtn}
                                        </span>
                                      </button>
                                    )}
                                    {isEligibleForReissue && (
                                      <button
                                        type="button"
                                        className={styles.btnSecondary}
                                        disabled={isSendingSetupDelivery}
                                        aria-busy={isSendingSetupDelivery}
                                        onClick={() =>
                                          setPendingSetupDeliveryConfirm({
                                            mode: "reissue",
                                            workspaceId: detailState.workspaceId,
                                            enterpriseName:
                                              detailState.detail?.enterpriseName ??
                                              detailState.fallbackTitle,
                                            admin,
                                          })
                                        }
                                      >
                                        <RefreshCw size={14} aria-hidden="true" />
                                        <span>
                                          {isSendingSetupDelivery
                                            ? detailCopy.adminAccount.reissuingBtn
                                            : detailCopy.adminAccount.reissueBtn}
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                      </section>
                    )}

                    <section className={styles.onboardingFormSection}>
                      <h3 className={styles.onboardingFormSectionTitle}>
                        <Clock
                          size={15}
                          style={{ color: "var(--security-blue)" }}
                          aria-hidden="true"
                        />
                        <span>{detailCopy.groups.timestamps}</span>
                      </h3>
                      <dl
                        className={`${styles.onboardingInfoList} ${styles.workspaceDetailInfoList}`}
                      >
                        <dt>{detailCopy.fields.createdAt}</dt>
                        <dd className={styles.workspaceTimestampValue}>
                          {formatWorkspaceTimestamp(
                            detailState.detail.createdAt,
                            language,
                            copy.emptyValue,
                          )}
                        </dd>

                        <dt>{detailCopy.fields.updatedAt}</dt>
                        <dd className={styles.workspaceTimestampValue}>
                          {formatWorkspaceTimestamp(
                            detailState.detail.updatedAt,
                            language,
                            copy.emptyValue,
                          )}
                        </dd>
                      </dl>
                    </section>
                  </>
                )}
              </div>

              <div className={styles.onboardingModalFooter}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={handleCloseDetail}
                >
                  {detailCopy.closeBtn}
                </button>
                {canShowReadyActions && isAdminViewer && (
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={handleStartEdit}
                    disabled={isPreparingEdit}
                    aria-busy={isPreparingEdit}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    <span>
                      {isPreparingEdit
                        ? editCopy.reloadingCurrentBtn
                        : editCopy.editBtn}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  if (status === "forbidden") {
    return (
      <div className={styles.authWorkspaceStack}>
        <div className={styles.pageHeading}>
          <div>
            <h1>{pageTitle}</h1>
            <p>{pageSubtitle}</p>
          </div>
        </div>

        <section className={styles.panel} role="alert">
          <div className={styles.workspaceStateBox}>
            <ShieldAlert
              size={22}
              color="var(--high-text)"
              aria-hidden="true"
            />
            <h2 className={styles.workspaceStateTitle}>
              {copy.states.forbiddenTitle}
            </h2>
            <p className={styles.workspaceStateDesc}>
              {copy.states.forbiddenDesc}
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.onboardingContainer}>
      <div className={styles.pageHeading}>
        <div>
          <h1>{pageTitle}</h1>
          <p>{pageSubtitle}</p>
        </div>
        <div className={styles.workspaceDirectoryHeaderActions}>
          {isAdminViewer && (
            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => setCreateModalOpen(true)}
            >
              <Plus size={14} aria-hidden="true" />
              <span>{copy.create.openBtn}</span>
            </button>
          )}
          {isAdminViewer && (
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => setSubdomainModalOpen(true)}
            >
              <Globe size={14} aria-hidden="true" />
              <span>{copy.subdomainTool.openBtn}</span>
            </button>
          )}
          <button
            type="button"
            className={styles.button}
            onClick={handleRetryOrRefresh}
            disabled={isLoading}
            aria-busy={isLoading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{isLoading ? copy.refreshingBtn : copy.refreshBtn}</span>
          </button>
        </div>
      </div>

      <section
        className={`${styles.panel} ${styles.tablePanel}`}
        aria-busy={isLoading}
      >
        {isAdminViewer && createdProvisioned && (() => {
          const createdLoginUrl = resolveWorkspaceLoginUrl(
            createdProvisioned.enterprise.workspaceKey,
          );
          return (
            <div
              className={styles.workspaceCreateSuccessStrip}
              role="status"
              aria-live="polite"
            >
              <div className={styles.workspaceBannerRow}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <div className={styles.workspaceCreateSuccessBody}>
                  <strong>{copy.create.success.bannerTitle}</strong>
                  <p className={styles.workspaceCreateSuccessLine}>
                    <span>{copy.create.success.enterpriseSummaryLabel} </span>
                    <strong>{createdProvisioned.enterprise.enterpriseName}</strong>
                    <span> (</span>
                    <code className={styles.workspaceKeyCode}>
                      {createdProvisioned.enterprise.workspaceKey}
                    </code>
                    <span>) · {copy.create.success.adminLoginSummaryLabel} </span>
                    <code className={styles.workspaceKeyCode}>
                      {createdProvisioned.administrator.loginName}
                    </code>
                    <span> · {copy.create.success.deliveryEmailSummaryLabel} </span>
                    <span>{createdProvisioned.administrator.contactEmail}</span>
                  </p>
                  <p className={styles.workspaceCreateSuccessLine}>
                    <span>{copy.create.success.loginLinkLabel} </span>
                    {createdLoginUrl ? (
                      <code className={styles.workspaceKeyCode}>
                        {createdLoginUrl}
                      </code>
                    ) : (
                      <span>{copy.create.success.loginLinkUnavailable}</span>
                    )}
                  </p>
                  {copyLoginLinkErrorTarget === "banner" && (
                    <p className={styles.authFieldError} role="alert">
                      {copy.create.success.copyLoginLinkError}
                    </p>
                  )}
                  <p className={styles.workspaceCreateSuccessLine}>
                    {copy.create.success.nextStepHint}
                  </p>
                </div>
              </div>
              <div className={styles.workspaceBannerActions}>
                {createdLoginUrl && (
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() =>
                      void handleCopyEnterpriseLoginLink(createdLoginUrl, "banner")
                    }
                  >
                    {copiedLoginLinkTarget === "banner" ? (
                      <Check size={14} aria-hidden="true" />
                    ) : (
                      <Copy size={14} aria-hidden="true" />
                    )}
                    <span>
                      {copiedLoginLinkTarget === "banner"
                        ? copy.create.success.copiedLoginLinkBtn
                        : copy.create.success.copyLoginLinkBtn}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => handleOpenDetail(createdProvisioned.enterprise)}
                >
                  <Building2 size={14} aria-hidden="true" />
                  <span>{copy.create.success.openDetailBtn}</span>
                </button>
                <button
                  type="button"
                  className={styles.button}
                  aria-label={copy.create.success.dismissAria}
                  onClick={() => setCreatedProvisioned(null)}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })()}

        <div className={styles.workspaceDirectoryControls}>
          <form
            className={styles.workspaceSearchForm}
            onSubmit={handleSearchFormSubmit}
            role="search"
          >
            <div className={styles.onboardingSearchBox}>
              <Search size={16} aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                name="workspaceSearch"
                className={`${styles.onboardingSearchInput} ${styles.searchInput}`}
                aria-label={copy.searchLabel}
                placeholder={copy.searchPlaceholder}
                value={searchInput}
                maxLength={MAX_WORKSPACE_SEARCH_LENGTH}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                aria-invalid={Boolean(searchError)}
              />
            </div>

            {(searchInput.length > 0 || query.search.length > 0) && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleClearSearch}
              >
                <X size={14} aria-hidden="true" />
                <span>{copy.clearSearchBtn}</span>
              </button>
            )}
          </form>

          <div className={styles.workspaceDirectoryMetaGroup}>
            {status === "ready" && pageData && (
              <span className={styles.tabCount}>
                {copy.totalBadge.replace("{count}", String(totalElements))}
              </span>
            )}
            <select
              className={styles.control}
              aria-label={copy.pageSizeAria}
              value={currentPageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              disabled={isLoading}
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} {copy.perPageSuffix}
                </option>
              ))}
            </select>
          </div>
        </div>

        {searchError && (
          <div className={styles.workspaceInlineError} role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{searchError}</span>
          </div>
        )}

        {status === "error" ? (
          <div className={styles.workspaceStateBox} role="alert">
            <AlertCircle
              size={22}
              color="var(--critical-text)"
              aria-hidden="true"
            />
            <h2 className={styles.workspaceStateTitle}>
              {copy.states.errorTitle}
            </h2>
            <p className={styles.workspaceStateDesc}>{copy.states.errorDesc}</p>
            <div className={styles.workspaceStateActions}>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleRetryOrRefresh}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{copy.states.retryBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col" className={styles.workspaceIndexCell}>
                      {language === "vi" ? "STT" : "#"}
                    </th>
                    <th scope="col">{copy.columns.enterprise}</th>
                    <th scope="col">{copy.columns.workspaceKey}</th>
                    <th scope="col">{copy.columns.contact}</th>
                    <th scope="col">{copy.columns.updatedAt}</th>
                    <th scope="col" className={styles.workspaceActionCell}>
                      {copy.columns.actions}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && (
                    <tr>
                      <td colSpan={6} className={styles.workspaceStateCell}>
                        <div
                          className={styles.workspaceStateBox}
                          role="status"
                          aria-live="polite"
                        >
                          <strong className={styles.workspaceStateTitle}>
                            {copy.states.loadingTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {copy.states.loadingDesc}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    items.map((item, idx) => (
                      <tr key={item.id}>
                        <td className={styles.workspaceIndexCell}>
                          {currentZeroBasedPage * currentPageSize + idx + 1}
                        </td>
                        <td className={styles.workspaceWrapCell}>
                          {isAdminViewer ? (
                            <strong>{item.enterpriseName}</strong>
                          ) : (
                            <button
                              type="button"
                              className={styles.workspaceNameEnterpriseTrigger}
                              aria-label={
                                isStaffFeaturePage && staffFeatureCopy
                                  ? staffFeatureCopy.actionAria(item.enterpriseName)
                                  : detailCopy.openAria.replace(
                                      "{name}",
                                      item.enterpriseName,
                                    )
                              }
                              aria-haspopup="dialog"
                              onClick={(e) => handleOpenDetail(item, e?.currentTarget)}
                            >
                              {item.enterpriseName}
                            </button>
                          )}
                        </td>
                        <td className={styles.workspaceKeyCell}>
                          <code className={styles.workspaceKeyCode}>
                            {item.workspaceKey}
                          </code>
                        </td>
                        <td className={styles.workspaceWrapCell}>
                          {renderContactCell(item)}
                        </td>
                        <td className={styles.workspaceUpdatedCell}>
                          {formatWorkspaceTimestamp(
                            item.updatedAt,
                            language,
                            copy.emptyValue,
                          )}
                        </td>
                        <td className={styles.workspaceActionCell}>
                          {renderDetailButton(item)}
                        </td>
                      </tr>
                    ))}

                  {!isLoading && items.length === 0 && effectiveSearch === "" && (
                    <tr>
                      <td colSpan={6} className={styles.workspaceStateCell}>
                        <div className={styles.workspaceStateBox}>
                          <strong className={styles.workspaceStateTitle}>
                            {isAdminViewer
                              ? copy.states.emptyTitle
                              : copy.states.staffEmptyTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {isAdminViewer
                              ? copy.states.emptyDesc
                              : copy.states.staffEmptyDesc}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {!isLoading && items.length === 0 && effectiveSearch !== "" && (
                    <tr>
                      <td colSpan={6} className={styles.workspaceStateCell}>
                        <div className={styles.workspaceStateBox}>
                          <strong className={styles.workspaceStateTitle}>
                            {copy.states.noMatchesTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {copy.states.noMatchesDesc.replace(
                              "{query}",
                              effectiveSearch,
                            )}
                          </span>
                          <div className={styles.workspaceStateActions}>
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={handleClearSearch}
                            >
                              <X size={14} aria-hidden="true" />
                              <span>{copy.clearSearchBtn}</span>
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {status === "ready" && totalElements > 0 && (
              <div className={styles.pagination}>
                <span className={styles.paginationInfo}>{rangeText}</span>
                <div className={styles.paginationControls}>
                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() => handlePageChange(currentZeroBasedPage - 1)}
                    disabled={isLoading || currentZeroBasedPage <= 0}
                  >
                    {copy.pagination.previous}
                  </button>

                  {paginationTokens.map((token) =>
                    typeof token === "number" ? (
                      <button
                        key={token}
                        type="button"
                        className={`${styles.paginationBtn} ${
                          token === currentZeroBasedPage
                            ? styles.paginationBtnActive
                            : ""
                        }`}
                        aria-label={copy.pagination.goToPageAria.replace(
                          "{page}",
                          String(token + 1),
                        )}
                        aria-current={
                          token === currentZeroBasedPage ? "page" : undefined
                        }
                        onClick={() => handlePageChange(token)}
                        disabled={isLoading}
                      >
                        {token + 1}
                      </button>
                    ) : (
                      <span
                        key={token}
                        className={styles.workspacePaginationEllipsis}
                        aria-hidden="true"
                      >
                        ...
                      </span>
                    ),
                  )}

                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() => handlePageChange(currentZeroBasedPage + 1)}
                    disabled={
                      isLoading ||
                      totalPages === 0 ||
                      currentZeroBasedPage + 1 >= totalPages
                    }
                  >
                    {copy.pagination.next}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {isAdminViewer && createModalOpen && (
        <WorkspaceCreateModal
          open={true}
          onClose={() => setCreateModalOpen(false)}
          onCreated={(provisioned) => {
            setCreateModalOpen(false);
            setCreatedProvisioned(provisioned);
            setReloadNonce((n) => n + 1);
          }}
          onSessionExpired={onSessionExpired}
          onUnauthenticated={onUnauthenticated}
          submitCreate={provisionWorkspace}
          suggestSubdomain={suggestSubdomain}
          checkAvailability={checkSubdomainAvailability}
        />
      )}
      {isAdminViewer && subdomainModalOpen && (
        <WorkspaceSubdomainCheckModal
          open={true}
          onClose={() => setSubdomainModalOpen(false)}
          onSessionExpired={onSessionExpired}
          onUnauthenticated={onUnauthenticated}
        />
      )}
      {renderDetailModal()}
      {detailState.open && pendingSetupDeliveryConfirm && (() => {
        const confirmMode = pendingSetupDeliveryConfirm.mode;
        const confirmTitle =
          confirmMode === "reissue"
            ? detailCopy.adminAccount.confirmReissue.title
            : confirmMode === "retry_delivery"
              ? detailCopy.adminAccount.confirmRetry.title
              : detailCopy.adminAccount.confirm.title;
        const confirmPrompt = (
          confirmMode === "reissue"
            ? detailCopy.adminAccount.confirmReissue.prompt
            : confirmMode === "retry_delivery"
              ? detailCopy.adminAccount.confirmRetry.prompt
              : detailCopy.adminAccount.confirm.prompt
        ).replace("{enterprise}", pendingSetupDeliveryConfirm.enterpriseName);
        const confirmBtn =
          confirmMode === "reissue"
            ? detailCopy.adminAccount.confirmReissue.confirmBtn
            : confirmMode === "retry_delivery"
              ? detailCopy.adminAccount.confirmRetry.confirmBtn
              : detailCopy.adminAccount.confirm.confirmBtn;
        const confirmingBtn =
          confirmMode === "reissue"
            ? detailCopy.adminAccount.reissuingBtn
            : confirmMode === "retry_delivery"
              ? detailCopy.adminAccount.retryingDeliveryBtn
              : detailCopy.adminAccount.sendingBtn;
        return (
          <ActionConfirmDialog
            open={true}
            titleId="platform-workspace-setup-delivery-confirm-title"
            descId="platform-workspace-setup-delivery-confirm-desc"
            title={confirmTitle}
            prompt={confirmPrompt}
            changes={[
              {
                label: detailCopy.adminAccount.confirm.enterpriseLabel,
                after: pendingSetupDeliveryConfirm.enterpriseName,
              },
              {
                label: detailCopy.adminAccount.confirm.accountLabel,
                after: pendingSetupDeliveryConfirm.admin.loginName,
              },
              {
                label: detailCopy.adminAccount.confirm.recipientLabel,
                after: pendingSetupDeliveryConfirm.admin.contactEmail,
              },
            ]}
            cancelLabel={detailCopy.adminAccount.confirm.cancelBtn}
            confirmLabel={confirmBtn}
            confirmingLabel={confirmingBtn}
            isSubmitting={isSendingSetupDelivery}
            tone="primary"
            initialFocus="cancel"
            icon={
              confirmMode === "reissue" ? (
                <RefreshCw size={15} aria-hidden="true" />
              ) : (
                <Send size={15} aria-hidden="true" />
              )
            }
            onCancel={() => {
              if (!isSendingSetupDeliveryRef.current) {
                setPendingSetupDeliveryConfirm(null);
              }
            }}
            onConfirm={() => void handleConfirmSetupDelivery()}
          />
        );
      })()}
      {isAdminViewer && detailState.open && pendingEditConfirm && (
        <ActionConfirmDialog
          open={true}
          titleId="platform-workspace-edit-confirm-title"
          descId="platform-workspace-edit-confirm-desc"
          title={editCopy.confirm.title}
          prompt={editCopy.confirm.prompt.replace(
            "{enterprise}",
            pendingEditConfirm.enterpriseName,
          )}
          changes={pendingEditConfirm.changes}
          cancelLabel={editCopy.confirm.cancelBtn}
          confirmLabel={editCopy.confirm.confirmBtn}
          confirmingLabel={editCopy.savingBtn}
          isSubmitting={isSaving}
          tone="primary"
          initialFocus="cancel"
          icon={<Pencil size={15} aria-hidden="true" />}
          onCancel={() => {
            if (!isSavingRef.current) {
              setPendingEditConfirm(null);
            }
          }}
          onConfirm={() => void handleConfirmWorkspaceEdit()}
        />
      )}
      {!isAdminViewer && detailState.open && pendingSpecSaveConfirm && (
        <ActionConfirmDialog
          open={true}
          titleId="workspace-spec-save-confirm-title"
          descId="workspace-spec-save-confirm-desc"
          title={specificationCopy.edit.confirm.saveTitle}
          prompt={specificationCopy.edit.confirm.savePrompt.replace(
            "{enterprise}",
            pendingSpecSaveConfirm.enterpriseName,
          )}
          changes={pendingSpecSaveConfirm.changedSections}
          cancelLabel={specificationCopy.edit.confirm.saveCancelBtn}
          confirmLabel={specificationCopy.edit.confirm.saveConfirmBtn}
          confirmingLabel={editCopy.savingBtn}
          isSubmitting={isSavingSpec}
          tone="primary"
          initialFocus="cancel"
          icon={<FileText size={15} aria-hidden="true" />}
          onCancel={() => {
            if (!isSavingSpecRef.current) {
              setPendingSpecSaveConfirm(null);
            }
          }}
          onConfirm={() => void handleConfirmSpecificationSave()}
        />
      )}
      {!isAdminViewer && detailState.open && pendingSpecDiscardAction && (
        <ActionConfirmDialog
          open={true}
          titleId="workspace-spec-discard-confirm-title"
          descId="workspace-spec-discard-confirm-desc"
          title={specificationCopy.edit.confirm.discardTitle}
          prompt={specificationCopy.edit.confirm.discardPrompt.replace(
            "{enterprise}",
            detailState.detail?.enterpriseName ?? detailState.fallbackTitle,
          )}
          cancelLabel={specificationCopy.edit.confirm.discardCancelBtn}
          confirmLabel={specificationCopy.edit.confirm.discardConfirmBtn}
          isSubmitting={false}
          tone="danger"
          initialFocus="cancel"
          icon={<AlertCircle size={15} aria-hidden="true" />}
          onCancel={() => setPendingSpecDiscardAction(null)}
          onConfirm={handleConfirmSpecDiscard}
        />
      )}
      {isAdminViewer && detailState.open && pendingRemoval && (
        <StaffRemovalConfirmDialog
          pendingRemoval={pendingRemoval}
          isRemoving={isRemoving}
          removeCopy={staffCopy.remove}
          onCancel={handleCancelRemoveStaff}
          onConfirm={() => void handleConfirmRemoveStaff()}
        />
      )}
      {isAdminViewer && detailState.open && detailState.detail && replaceAdminConfirmOpen && (
        <ActionConfirmDialog
          open={true}
          titleId="replace-sme-admin-confirm-title"
          descId="replace-sme-admin-confirm-desc"
          title={
            language === "vi"
              ? "Xác nhận thay thế SME Admin?"
              : "Confirm SME Admin replacement?"
          }
          prompt={
            language === "vi"
              ? `Tài khoản SME Admin cũ sẽ bị khóa truy cập và thu hồi toàn bộ phiên đăng nhập ngay lập tức. Tài khoản mới (${replaceAdminDraft.username}) sẽ được tạo và gửi liên kết thiết lập mật khẩu tới ${replaceAdminDraft.deliveryEmail}.`
              : `The previous SME Admin account will be locked and all active sessions revoked immediately. The new account (${replaceAdminDraft.username}) will be created and sent a setup link to ${replaceAdminDraft.deliveryEmail}.`
          }
          cancelLabel={language === "vi" ? "Hủy" : "Cancel"}
          confirmLabel={
            language === "vi" ? "Thay thế SME Admin" : "Replace SME Admin"
          }
          confirmingLabel={
            language === "vi" ? "Đang xử lý..." : "Replacing..."
          }
          tone="danger"
          isSubmitting={isReplacingAdmin}
          onCancel={() => {
            if (!isReplacingAdmin) setReplaceAdminConfirmOpen(false);
          }}
          onConfirm={() => {
            const workspace = detailState.detail;
            const prevAdmin = enterprisePersonnelState.items.find(
              (m) => m.id === replaceAdminDraft.previousAdminId,
            );
            if (!workspace || !prevAdmin || isReplacingAdmin) return;
            setIsReplacingAdmin(true);
            setReplaceAdminError("");
            void replaceAdmin(workspace.id, {
              previousAdminId: prevAdmin.id,
              version: prevAdmin.version,
              username: replaceAdminDraft.username.trim().toLowerCase(),
              displayName: replaceAdminDraft.displayName.trim(),
              deliveryEmail: replaceAdminDraft.deliveryEmail.trim(),
              confirmationReference: replaceAdminDraft.confirmationReference.trim(),
            })
              .then((created) => {
                setIsReplacingAdmin(false);
                setReplaceAdminConfirmOpen(false);
                setReplaceAdminOpen(false);
                setReplaceAdminDraft({
                  previousAdminId: "",
                  username: "",
                  displayName: "",
                  deliveryEmail: "",
                  confirmationReference: "",
                });
                void loadEnterprisePersonnel(workspace.id);
                setPersonnelBanner({
                  kind: "success",
                  message:
                    language === "vi"
                      ? `Đã tạo SME Admin mới (${created.loginName}) và khóa tài khoản cũ. Trạng thái gửi email thiết lập: ${created.deliveryStatus}.`
                      : `Created new SME Admin (${created.loginName}) and locked the previous account. Setup email status: ${created.deliveryStatus}.`,
                });
              })
              .catch((err) => {
                setIsReplacingAdmin(false);
                setReplaceAdminConfirmOpen(false);
                if (isWorkspaceError(err) && err.status === 401) {
                  triggerAuthRedirect(
                    err.code === "UNAUTHENTICATED"
                      ? "UNAUTHENTICATED"
                      : "SESSION_EXPIRED",
                  );
                  return;
                }
                setReplaceAdminError(
                  err instanceof Error
                    ? err.message
                    : language === "vi"
                      ? "Không thể thay thế SME Admin."
                      : "Could not replace SME Admin.",
                );
              });
          }}
        />
      )}
    </div>
  );
}
