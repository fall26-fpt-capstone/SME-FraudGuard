"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  History,
  KeyRound,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  fetchMemberDetail,
  fetchMemberPage,
  type EnterpriseMember,
  type EnterpriseMemberPage,
} from "@/services/members";
import {
  MAX_CONFIRMATION_REFERENCE_LENGTH,
  WorkspaceServiceError,
  changeWorkspacePersonnel,
  deleteWorkspacePersonnel,
  fetchWorkspaceConfigurationDraft,
  fetchWorkspacePersonnel,
  fetchWorkspacePersonnelFieldPermissions,
  fetchWorkspacePersonnelHistory,
  unlockWorkspacePersonnel,
  updateWorkspacePersonnelFieldPermissions,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationDraft,
  WorkspaceConfigurationField,
  WorkspaceFieldPermissionsPayload,
  WorkspacePersonnelChangePayload,
  WorkspacePersonnelHistoryItem,
  WorkspacePersonnelItem,
  WorkspacePersonnelLifecyclePayload,
  WorkspaceProvisionablePersonnelRole,
} from "@/types/workspace";
import styles from "./EnterpriseMembersView.module.css";

interface Props {
  readonly workspaceId?: string | null;
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly loadPage?: (
    search: string,
    page: number,
    signal?: AbortSignal,
  ) => Promise<EnterpriseMemberPage>;
  readonly loadDetail?: (
    id: string,
    signal?: AbortSignal,
  ) => Promise<EnterpriseMember>;
  readonly loadPersonnel?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspacePersonnelItem[]>;
  readonly changePersonnel?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspacePersonnelChangePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly loadHistory?: (
    workspaceId: string,
    memberId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspacePersonnelHistoryItem[]>;
  readonly unlockPersonnel?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspacePersonnelLifecyclePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly deletePersonnel?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspacePersonnelLifecyclePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePersonnelItem>;
  readonly loadFieldPermissions?: (
    workspaceId: string,
    memberId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly string[]>;
  readonly saveFieldPermissions?: (
    workspaceId: string,
    memberId: string,
    payload: WorkspaceFieldPermissionsPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly string[]>;
  readonly loadConfigurationDraft?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationDraft>;
}

interface DetailErrorState {
  readonly message: string;
  readonly retryable: boolean;
}

type PendingManagementAction =
  | { readonly kind: "role"; readonly targetRole: WorkspaceProvisionablePersonnelRole }
  | { readonly kind: "lock" }
  | { readonly kind: "unlock" }
  | { readonly kind: "delete" };

function isWorkspaceServiceError(cause: unknown): cause is WorkspaceServiceError {
  return (
    cause instanceof WorkspaceServiceError ||
    Boolean(
      cause &&
        typeof cause === "object" &&
        (cause as { name?: unknown }).name === "WorkspaceServiceError" &&
        typeof (cause as { code?: unknown }).code === "string" &&
        typeof (cause as { status?: unknown }).status === "number",
    )
  );
}

function resolveMemberIdentity(
  member: EnterpriseMember,
  personnelById: ReadonlyMap<string, WorkspacePersonnelItem>,
  workspaceId: string | null,
): {
  readonly primary: string;
  readonly secondary: string | null;
  readonly accessible: string;
} {
  const p = workspaceId ? personnelById.get(member.id) : undefined;
  const validForWorkspace =
    p && p.workspaceId === workspaceId ? p : undefined;
  const displayName = validForWorkspace?.displayName?.trim() ?? "";
  if (displayName && displayName !== member.loginName.trim()) {
    return {
      primary: displayName,
      secondary: member.loginName,
      accessible: `${displayName} (${member.loginName})`,
    };
  }
  return {
    primary: member.loginName,
    secondary: null,
    accessible: member.loginName,
  };
}

function formatHistoryTimestamp(
  iso: string | null,
  vi: boolean,
): string {
  if (!iso) return vi ? "Không rõ thời gian" : "Unknown time";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat(vi ? "vi-VN" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed);
}

function formatHistoryAction(action: string, vi: boolean): string {
  switch (action) {
    case "ACCOUNT_PROVISIONED":
      return vi ? "Cấp mới tài khoản" : "Account provisioned";
    case "SETUP_REQUESTED":
      return vi ? "Yêu cầu liên kết thiết lập" : "Setup link requested";
    case "SETUP_SENT":
      return vi ? "Đã gửi liên kết thiết lập" : "Setup link sent";
    case "SETUP_COMPLETED":
      return vi ? "Hoàn tất thiết lập mật khẩu" : "Password setup completed";
    case "ROLE_CHANGED":
      return vi ? "Đổi vai trò" : "Role changed";
    case "ACCOUNT_LOCKED":
      return vi ? "Khóa tài khoản" : "Account locked";
    case "ACCOUNT_UNLOCKED":
      return vi ? "Mở khóa tài khoản" : "Account unlocked";
    case "ACCOUNT_DELETED":
      return vi ? "Xóa tài khoản" : "Account deleted";
    case "FIELD_PERMISSIONS_CHANGED":
      return vi ? "Cập nhật quyền trường dữ liệu" : "Field permissions updated";
    case "ADMINISTRATOR_REPLACED":
      return vi ? "Thay thế quản trị viên" : "Administrator replaced";
    default:
      return action;
  }
}

export function EnterpriseMembersView({
  workspaceId = null,
  onSessionExpired,
  onUnauthenticated,
  loadPage = fetchMemberPage,
  loadDetail = fetchMemberDetail,
  loadPersonnel = fetchWorkspacePersonnel,
  changePersonnel = changeWorkspacePersonnel,
  loadHistory = fetchWorkspacePersonnelHistory,
  unlockPersonnel = unlockWorkspacePersonnel,
  deletePersonnel = deleteWorkspacePersonnel,
  loadFieldPermissions = fetchWorkspacePersonnelFieldPermissions,
  saveFieldPermissions = updateWorkspacePersonnelFieldPermissions,
  loadConfigurationDraft = fetchWorkspaceConfigurationDraft,
}: Props) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterpriseMemberPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [personnelById, setPersonnelById] = useState<
    ReadonlyMap<string, WorkspacePersonnelItem>
  >(() => new Map());
  const [personnelLoading, setPersonnelLoading] = useState(false);
  const [personnelError, setPersonnelError] = useState("");

  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);
  const [selected, setSelected] = useState<EnterpriseMember | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<DetailErrorState | null>(null);

  const [historyStatus, setHistoryStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [historyItems, setHistoryItems] = useState<
    readonly WorkspacePersonnelHistoryItem[]
  >([]);
  const [historyError, setHistoryError] = useState("");

  const [pendingAction, setPendingAction] =
    useState<PendingManagementAction | null>(null);
  const [confirmationReference, setConfirmationReference] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [actionBanner, setActionBanner] = useState<{
    readonly kind: "success" | "error" | "info";
    readonly message: string;
  } | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [grantsStatus, setGrantsStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [grantedFields, setGrantedFields] = useState<readonly string[]>([]);
  const [draftFields, setDraftFields] = useState<readonly string[]>([]);
  const [grantsError, setGrantsError] = useState("");
  const [sensitiveCatalogStatus, setSensitiveCatalogStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [sensitiveCatalog, setSensitiveCatalog] = useState<
    readonly WorkspaceConfigurationField[]
  >([]);
  const [sensitiveCatalogError, setSensitiveCatalogError] = useState("");
  const [permissionsConfirmOpen, setPermissionsConfirmOpen] = useState(false);
  const [isSavingPermissions, setIsSavingPermissions] = useState(false);
  const [permissionsError, setPermissionsError] = useState("");

  const detailRequest = useRef<AbortController | null>(null);
  const detailRequestSeq = useRef(0);
  const detailMemberIdRef = useRef<string | null>(null);
  const personnelRequest = useRef<AbortController | null>(null);
  const personnelRequestSeq = useRef(0);
  const historyRequest = useRef<AbortController | null>(null);
  const historyRequestSeq = useRef(0);
  const grantsRequest = useRef<AbortController | null>(null);
  const grantsRequestSeq = useRef(0);
  const catalogRequest = useRef<AbortController | null>(null);
  const catalogRequestSeq = useRef(0);
  const actionRequest = useRef<AbortController | null>(null);
  const isSubmittingActionRef = useRef(false);
  const roleActionBtnRef = useRef<HTMLButtonElement | null>(null);
  const lockActionBtnRef = useRef<HTMLButtonElement | null>(null);
  const detailTriggerRefs = useRef<
    Map<string, HTMLButtonElement | HTMLAnchorElement>
  >(new Map());
  const lastDetailTriggerIdRef = useRef<string | null>(null);

  const closeDetail = useCallback(() => {
    const returnFocusId = lastDetailTriggerIdRef.current;
    lastDetailTriggerIdRef.current = null;
    detailRequestSeq.current += 1;
    detailRequest.current?.abort();
    detailRequest.current = null;
    detailMemberIdRef.current = null;
    historyRequestSeq.current += 1;
    historyRequest.current?.abort();
    historyRequest.current = null;
    grantsRequestSeq.current += 1;
    grantsRequest.current?.abort();
    grantsRequest.current = null;
    catalogRequestSeq.current += 1;
    catalogRequest.current?.abort();
    catalogRequest.current = null;
    actionRequest.current?.abort();
    actionRequest.current = null;
    isSubmittingActionRef.current = false;
    setDetailMemberId(null);
    setSelected(null);
    setDetailLoading(false);
    setDetailError(null);
    setHistoryStatus("idle");
    setHistoryItems([]);
    setHistoryError("");
    setPendingAction(null);
    setConfirmationReference("");
    setConfirmationError("");
    setActionBanner(null);
    setIsSubmittingAction(false);
    setDeleteConfirmOpen(false);
    setGrantsStatus("idle");
    setGrantedFields([]);
    setDraftFields([]);
    setGrantsError("");
    setSensitiveCatalogStatus("idle");
    setSensitiveCatalog([]);
    setSensitiveCatalogError("");
    setPermissionsConfirmOpen(false);
    setIsSavingPermissions(false);
    setPermissionsError("");
    if (returnFocusId && typeof queueMicrotask === "function") {
      queueMicrotask(() => {
        const trigger = detailTriggerRefs.current.get(returnFocusId);
        if (trigger && typeof trigger.focus === "function") {
          trigger.focus();
        }
      });
    }
  }, []);

  const isModalOpen =
    detailMemberId !== null || selected !== null || detailLoading || detailError !== null;
  const dialogRef = useDialogFocus(
    isModalOpen && !deleteConfirmOpen && !permissionsConfirmOpen,
    closeDetail,
  );

  const handleListError = useCallback(
    (cause: unknown) => {
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      const message =
        isWorkspaceServiceError(cause) && cause.status === 403
          ? vi
            ? "Bạn không có quyền xem thành viên."
            : "You cannot view members."
          : vi
            ? "Không tải được danh sách thành viên. Vui lòng thử lại."
            : "Could not load enterprise members. Please try again.";
      setError(message);
    },
    [onSessionExpired, onUnauthenticated, vi],
  );

  const handleDetailError = useCallback(
    (cause: unknown) => {
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 403) {
        setDetailError({
          message: vi
            ? "Bạn không có quyền xem thông tin thành viên này."
            : "You do not have permission to view this member.",
          retryable: false,
        });
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 404) {
        setDetailError({
          message: vi
            ? "Thành viên không còn tồn tại trong doanh nghiệp."
            : "This member no longer exists in the workspace.",
          retryable: false,
        });
        return;
      }
      setDetailError({
        message: vi
          ? "Không tải được chi tiết thành viên. Vui lòng thử lại."
          : "Could not load member details. Please try again.",
        retryable: true,
      });
    },
    [closeDetail, onSessionExpired, onUnauthenticated, vi],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadPage(search, page, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data);
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          handleListError(cause);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [workspaceId, search, page, revision, loadPage, handleListError]);

  useEffect(() => {
    personnelRequest.current?.abort();
    setPersonnelById(new Map());
    setPersonnelError("");
    if (!workspaceId) {
      setPersonnelLoading(false);
      return;
    }
    const controller = new AbortController();
    personnelRequest.current = controller;
    const seq = personnelRequestSeq.current + 1;
    personnelRequestSeq.current = seq;
    setPersonnelLoading(true);
    loadPersonnel(workspaceId, { signal: controller.signal })
      .then((items) => {
        if (controller.signal.aborted || personnelRequestSeq.current !== seq) {
          return;
        }
        const map = new Map<string, WorkspacePersonnelItem>();
        for (const item of items) {
          if (item.workspaceId === workspaceId) {
            map.set(item.id, item);
          }
        }
        setPersonnelById(map);
      })
      .catch((cause) => {
        if (controller.signal.aborted || personnelRequestSeq.current !== seq) {
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return;
        }
        setPersonnelError(
          vi
            ? "Không tải được phiên bản nhân sự từ máy chủ."
            : "Could not load personnel versions from the server.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted && personnelRequestSeq.current === seq) {
          setPersonnelLoading(false);
        }
      });
    return () => controller.abort();
  }, [workspaceId, revision, loadPersonnel, onSessionExpired, onUnauthenticated, vi]);

  useEffect(
    () => () => {
      detailRequest.current?.abort();
      personnelRequest.current?.abort();
      historyRequest.current?.abort();
      actionRequest.current?.abort();
    },
    [],
  );

  const refreshPersonnelVersions = useCallback(
    async (targetWorkspaceId: string): Promise<ReadonlyMap<string, WorkspacePersonnelItem> | null> => {
      personnelRequest.current?.abort();
      const controller = new AbortController();
      personnelRequest.current = controller;
      const seq = personnelRequestSeq.current + 1;
      personnelRequestSeq.current = seq;
      setPersonnelLoading(true);
      setPersonnelError("");
      try {
        const items = await loadPersonnel(targetWorkspaceId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || personnelRequestSeq.current !== seq) {
          return null;
        }
        const map = new Map<string, WorkspacePersonnelItem>();
        for (const item of items) {
          map.set(item.id, item);
        }
        setPersonnelById(map);
        return map;
      } catch (cause) {
        if (controller.signal.aborted || personnelRequestSeq.current !== seq) {
          return null;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          closeDetail();
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return null;
        }
        setPersonnelError(
          vi
            ? "Không tải được phiên bản hiện hành của nhân sự. Vui lòng thử lại."
            : "Could not load current personnel version. Please try again.",
        );
        return null;
      } finally {
        if (!controller.signal.aborted && personnelRequestSeq.current === seq) {
          setPersonnelLoading(false);
        }
      }
    },
    [closeDetail, loadPersonnel, onSessionExpired, onUnauthenticated, vi],
  );

  const fetchMemberHistory = useCallback(
    async (targetWorkspaceId: string, memberId: string) => {
      historyRequest.current?.abort();
      const controller = new AbortController();
      historyRequest.current = controller;
      const seq = historyRequestSeq.current + 1;
      historyRequestSeq.current = seq;
      setHistoryStatus("loading");
      setHistoryError("");
      try {
        const items = await loadHistory(targetWorkspaceId, memberId, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          historyRequestSeq.current !== seq ||
          detailMemberIdRef.current !== memberId
        ) {
          return;
        }
        setHistoryItems(items);
        setHistoryStatus("ready");
      } catch (cause) {
        if (
          controller.signal.aborted ||
          historyRequestSeq.current !== seq ||
          detailMemberIdRef.current !== memberId
        ) {
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          closeDetail();
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return;
        }
        setHistoryStatus("error");
        setHistoryError(
          isWorkspaceServiceError(cause) && cause.status === 404
            ? vi
              ? "Không tìm thấy lịch sử cho thành viên trong không gian làm việc này."
              : "History was not found for this member in the workspace."
            : vi
              ? "Không tải được lịch sử tài khoản. Vui lòng thử lại."
              : "Could not load account history. Please try again.",
        );
      }
    },
    [closeDetail, loadHistory, onSessionExpired, onUnauthenticated, vi],
  );

  const fetchMemberFieldPermissions = useCallback(
    async (wsId: string, memberId: string) => {
      grantsRequest.current?.abort();
      const controller = new AbortController();
      grantsRequest.current = controller;
      const requestSeq = grantsRequestSeq.current + 1;
      grantsRequestSeq.current = requestSeq;

      setGrantsStatus("loading");
      setGrantsError("");
      try {
        const fields = await loadFieldPermissions(wsId, memberId, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          grantsRequestSeq.current !== requestSeq ||
          detailMemberIdRef.current !== memberId
        ) {
          return;
        }
        const sorted = [...fields].sort();
        setGrantedFields(sorted);
        setDraftFields(sorted);
        setGrantsStatus("ready");
      } catch (cause) {
        if (
          controller.signal.aborted ||
          grantsRequestSeq.current !== requestSeq ||
          detailMemberIdRef.current !== memberId
        ) {
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          closeDetail();
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return;
        }
        setGrantsStatus("error");
        setGrantsError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải quyền xem trường nhạy cảm."
              : "Could not load sensitive field permissions.",
        );
      }
    },
    [closeDetail, loadFieldPermissions, onSessionExpired, onUnauthenticated, vi],
  );

  const fetchSensitiveFieldCatalog = useCallback(
    async (wsId: string) => {
      catalogRequest.current?.abort();
      const controller = new AbortController();
      catalogRequest.current = controller;
      const requestSeq = catalogRequestSeq.current + 1;
      catalogRequestSeq.current = requestSeq;

      setSensitiveCatalogStatus("loading");
      setSensitiveCatalogError("");
      try {
        const draft = await loadConfigurationDraft(wsId, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || catalogRequestSeq.current !== requestSeq) {
          return;
        }
        setSensitiveCatalog(draft.definition.fields.filter((f) => f.sensitive));
        setSensitiveCatalogStatus("ready");
      } catch (cause) {
        if (controller.signal.aborted || catalogRequestSeq.current !== requestSeq) {
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          closeDetail();
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return;
        }
        setSensitiveCatalogStatus("error");
        setSensitiveCatalogError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh mục trường nhạy cảm từ cấu hình hiện hành."
              : "Could not load sensitive fields from the active draft configuration.",
        );
      }
    },
    [closeDetail, loadConfigurationDraft, onSessionExpired, onUnauthenticated, vi],
  );

  const openDetail = useCallback(
    async (id: string) => {
      detailRequest.current?.abort();
      const controller = new AbortController();
      detailRequest.current = controller;
      const requestSeq = detailRequestSeq.current + 1;
      detailRequestSeq.current = requestSeq;

      detailMemberIdRef.current = id;
      lastDetailTriggerIdRef.current = id;
      setDetailMemberId(id);
      setSelected(null);
      setDetailError(null);
      setDetailLoading(true);
      setHistoryItems([]);
      setHistoryError("");
      setPendingAction(null);
      setConfirmationReference("");
      setConfirmationError("");
      setActionBanner(null);
      setDeleteConfirmOpen(false);
      setPermissionsConfirmOpen(false);
      setPermissionsError("");

      if (workspaceId) {
        void refreshPersonnelVersions(workspaceId);
        void fetchMemberHistory(workspaceId, id);
        void fetchMemberFieldPermissions(workspaceId, id);
        void fetchSensitiveFieldCatalog(workspaceId);
      }

      try {
        const member = await loadDetail(id, controller.signal);
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          setSelected(member);
        }
      } catch (cause) {
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          handleDetailError(cause);
        }
      } finally {
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          setDetailLoading(false);
        }
      }
    },
    [
      fetchMemberFieldPermissions,
      fetchMemberHistory,
      fetchSensitiveFieldCatalog,
      handleDetailError,
      loadDetail,
      refreshPersonnelVersions,
      workspaceId,
    ],
  );

  const handleConfirmSavePermissions = async () => {
    if (!workspaceId || !selected || isSavingPermissions) return;
    const currentPersonnel = personnelById.get(selected.id);
    if (!currentPersonnel) {
      setPermissionsError(
        vi
          ? "Chưa có phiên bản tài khoản hiện hành. Vui lòng tải lại dữ liệu."
          : "Current account version is not loaded. Reload data first.",
      );
      setPermissionsConfirmOpen(false);
      return;
    }
    setIsSavingPermissions(true);
    setPermissionsError("");
    try {
      const saved = await saveFieldPermissions(workspaceId, selected.id, {
        version: currentPersonnel.version,
        fields: draftFields,
      });
      const sorted = [...saved].sort();
      setGrantedFields(sorted);
      setDraftFields(sorted);
      setIsSavingPermissions(false);
      setPermissionsConfirmOpen(false);
      setActionBanner({
        kind: "success",
        message:
          sorted.length === 0
            ? vi
              ? `Đã thu hồi toàn bộ quyền xem trường nhạy cảm của ${selected.loginName}.`
              : `Revoked all sensitive field permissions for ${selected.loginName}.`
            : vi
              ? `Đã cập nhật ${sorted.length} quyền xem trường nhạy cảm cho ${selected.loginName}.`
              : `Updated ${sorted.length} sensitive field permissions for ${selected.loginName}.`,
      });
      await refreshPersonnelVersions(workspaceId);
      void fetchMemberHistory(workspaceId, selected.id);
    } catch (cause) {
      setIsSavingPermissions(false);
      setPermissionsConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setPermissionsError(
          vi
            ? "Phiên bản tài khoản đã thay đổi trên máy chủ (409). Danh sách bạn đang chọn vẫn được giữ lại; hãy tải lại phiên bản trước khi lưu."
            : "Account version changed on the server (409). Your selections are preserved; reload version before saving.",
        );
        return;
      }
      setPermissionsError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể lưu quyền xem trường nhạy cảm."
            : "Could not save sensitive field permissions.",
      );
    }
  };

  const handleConfirmManagementAction = async () => {
    if (
      !workspaceId ||
      !selected ||
      !pendingAction ||
      isSubmittingActionRef.current
    ) {
      return;
    }
    const trimmedRef = confirmationReference.trim();
    if (!trimmedRef) {
      setConfirmationError(
        vi
          ? "Vui lòng nhập căn cứ xác nhận trước khi thực hiện."
          : "Please enter a confirmation reference before proceeding.",
      );
      return;
    }
    if (trimmedRef.length > MAX_CONFIRMATION_REFERENCE_LENGTH) {
      setConfirmationError(
        vi
          ? "Căn cứ xác nhận không được vượt quá 2000 ký tự."
          : "Confirmation reference must be 2000 characters or fewer.",
      );
      return;
    }

    const currentPersonnel = personnelById.get(selected.id);
    if (!currentPersonnel) {
      setActionBanner({
        kind: "error",
        message: vi
          ? "Chưa có phiên bản tài khoản hiện hành. Vui lòng tải lại dữ liệu trước khi thao tác."
          : "Current account version is not loaded. Reload data before applying changes.",
      });
      return;
    }

    actionRequest.current?.abort();
    const controller = new AbortController();
    actionRequest.current = controller;
    isSubmittingActionRef.current = true;
    setIsSubmittingAction(true);
    setConfirmationError("");
    setActionBanner(null);

    const payload: WorkspacePersonnelChangePayload =
      pendingAction.kind === "lock"
        ? {
            version: currentPersonnel.version,
            role: null,
            lock: true,
            confirmationReference: trimmedRef,
          }
        : {
            version: currentPersonnel.version,
            role: pendingAction.kind === "role" ? pendingAction.targetRole : null,
            lock: false,
            confirmationReference: trimmedRef,
          };

    try {
      let updated: WorkspacePersonnelItem;
      if (pendingAction.kind === "unlock") {
        updated = await unlockPersonnel(
          workspaceId,
          selected.id,
          { version: currentPersonnel.version, confirmationReference: trimmedRef },
          { signal: controller.signal },
        );
      } else if (pendingAction.kind === "delete") {
        updated = await deletePersonnel(
          workspaceId,
          selected.id,
          { version: currentPersonnel.version, confirmationReference: trimmedRef },
          { signal: controller.signal },
        );
      } else {
        updated = await changePersonnel(workspaceId, selected.id, payload, {
          signal: controller.signal,
        });
      }
      if (controller.signal.aborted) {
        return;
      }
      isSubmittingActionRef.current = false;
      setIsSubmittingAction(false);
      setDeleteConfirmOpen(false);
      setPendingAction(null);
      setConfirmationReference("");
      setPersonnelById((prev) => {
        const next = new Map(prev);
        next.set(updated.id, updated);
        return next;
      });
      setSelected((prev) =>
        prev && prev.id === updated.id
          ? {
              ...prev,
              role: updated.role,
              enabled: updated.enabled,
            }
          : prev,
      );
      setActionBanner({
        kind: "success",
        message:
          pendingAction.kind === "unlock"
            ? vi
              ? `Đã mở khóa tài khoản ${updated.loginName}. Toàn bộ quyền xem trường nhạy cảm trước đó đã bị thu hồi.`
              : `Unlocked account ${updated.loginName}. All prior sensitive field permissions were revoked.`
            : pendingAction.kind === "delete"
              ? vi
                ? `Đã xóa tài khoản ${updated.loginName} và thu hồi mọi quyền trường nhạy cảm.`
                : `Deleted account ${updated.loginName} and revoked all sensitive field permissions.`
              : pendingAction.kind === "lock"
                ? vi
                  ? `Đã khóa tài khoản ${updated.loginName}, thu hồi phiên đăng nhập và quyền trường nhạy cảm.`
                  : `Locked account ${updated.loginName}, revoked sessions and field permissions.`
                : vi
                  ? `Đã đổi vai trò của ${updated.loginName} sang ${roleName(updated.role)} và đặt lại quyền trường.`
                  : `Changed ${updated.loginName} role to ${roleName(updated.role)} and cleared field permissions.`,
      });
      setRevision((v) => v + 1);
      void fetchMemberHistory(workspaceId, selected.id);
      void fetchMemberFieldPermissions(workspaceId, selected.id);
    } catch (cause) {
      if (controller.signal.aborted) {
        return;
      }
      isSubmittingActionRef.current = false;
      setIsSubmittingAction(false);

      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 401) {
          closeDetail();
          (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
          return;
        }
        if (cause.status === 409) {
          const isOpenCaseBlock = /active case|reassign/i.test(cause.message);
          if (isOpenCaseBlock) {
            setActionBanner({
              kind: "error",
              message: vi
                ? "Không thể đổi vai trò vì nhân sự này vẫn đang phụ trách hồ sơ chưa đóng. Hãy phân công lại hồ sơ trước khi đổi vai trò (vẫn có thể khóa tài khoản)."
                : `Cannot change role while active cases remain assigned (${cause.message}).`,
            });
            return;
          }
          setPendingAction(null);
          setActionBanner({
            kind: "info",
            message: vi
              ? "Dữ liệu tài khoản đã thay đổi trên máy chủ (xung đột phiên bản). Hệ thống vừa tải lại trạng thái mới nhất; vui lòng kiểm tra trước khi thao tác tiếp."
              : "Account state changed on the server (version conflict). Reloaded latest data; please review before trying again.",
          });
          const targetMemberId = selected.id;
          void refreshPersonnelVersions(workspaceId);
          void fetchMemberHistory(workspaceId, targetMemberId);
          detailRequest.current?.abort();
          const reloadDetailController = new AbortController();
          detailRequest.current = reloadDetailController;
          const reloadDetailSeq = detailRequestSeq.current + 1;
          detailRequestSeq.current = reloadDetailSeq;
          void loadDetail(targetMemberId, reloadDetailController.signal)
            .then((freshMember) => {
              if (
                !reloadDetailController.signal.aborted &&
                detailRequestSeq.current === reloadDetailSeq &&
                detailMemberIdRef.current === targetMemberId
              ) {
                setSelected(freshMember);
              }
            })
            .catch(() => {});
          setRevision((v) => v + 1);
          return;
        }
        if (cause.status === 404) {
          setActionBanner({
            kind: "error",
            message: vi
              ? "Không tìm thấy tài khoản trong không gian làm việc này."
              : "Account or workspace was not found.",
          });
          return;
        }
        if (cause.status === 403) {
          setActionBanner({
            kind: "error",
            message: vi
              ? "Bạn không có quyền thay đổi tài khoản này."
              : "You do not have permission to modify this account.",
          });
          return;
        }
      }
      setActionBanner({
        kind: "error",
        message: vi
          ? "Không thể cập nhật tài khoản lúc này. Vui lòng thử lại."
          : "Could not update account right now. Please try again.",
      });
    }
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(0);
  };

  const roleName = (role: EnterpriseMember["role"]) =>
    ({
      SME_ADMIN: vi ? "Quản trị doanh nghiệp" : "SME Admin",
      OPERATOR: "Operator",
      INVESTIGATOR: "Investigator",
    })[role];

  const statusName = (member: EnterpriseMember) =>
    member.enabled
      ? vi
        ? "Đang hoạt động"
        : "Active"
      : vi
        ? "Đã vô hiệu hóa"
        : "Disabled";

  const hasSearchOrInput = searchInput.length > 0 || search.length > 0;
  const totalPages = Math.max(result?.totalPages ?? 1, 1);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>
            {vi ? "Thành viên doanh nghiệp" : "Enterprise members"}
          </h1>
          <p className={styles.subtitle}>
            {vi
              ? "Tra cứu danh sách tài khoản, vai trò và trạng thái hoạt động trong không gian làm việc của doanh nghiệp."
              : "Browse accounts, roles, and account status within your enterprise workspace."}
          </p>
        </div>
      </div>

      <section className={styles.card} aria-busy={loading}>
        <div className={styles.toolbar}>
          <form
            role="search"
            className={styles.searchForm}
            onSubmit={(event) => {
              event.preventDefault();
              setPage(0);
              setSearch(searchInput.trim());
            }}
          >
            <div className={styles.searchField}>
              <label htmlFor="enterprise-member-search" className={styles.searchLabel}>
                {vi ? "Tìm theo tên đăng nhập" : "Search by login name"}
              </label>
              <div className={styles.searchInputWrap}>
                <Search size={15} className={styles.searchIcon} aria-hidden="true" />
                <input
                  id="enterprise-member-search"
                  type="search"
                  className={styles.searchInput}
                  maxLength={100}
                  placeholder={
                    vi
                      ? "Tìm theo tên đăng nhập (ví dụ: operator.an)..."
                      : "Search by login name (e.g. operator.an)..."
                  }
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>
            </div>

            <div className={styles.searchActions}>
              <button type="submit" className={styles.primaryBtn}>
                {vi ? "Tìm kiếm" : "Search"}
              </button>
              {hasSearchOrInput && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleClearSearch}
                >
                  <X size={14} aria-hidden="true" />
                  <span>{vi ? "Xóa tìm kiếm" : "Clear search"}</span>
                </button>
              )}
            </div>
          </form>

          {!loading && !error && result && (
            <span className={styles.countPill}>
              {result.totalElements} {vi ? "thành viên" : "members"}
            </span>
          )}
        </div>

        {loading && (
          <div className={styles.stateBox} role="status" aria-live="polite">
            <p className={styles.stateTitle}>
              {vi ? "Đang tải thành viên..." : "Loading members..."}
            </p>
            <p className={styles.stateDesc}>
              {vi
                ? "Đang truy vấn danh sách thành viên từ máy chủ."
                : "Fetching enterprise members from the server."}
            </p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.stateErrorBox} role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <p className={styles.stateErrorText}>{error}</p>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{vi ? "Thử lại" : "Retry"}</span>
            </button>
          </div>
        )}

        {!loading && !error && result && (
          <>
            {result.items.length === 0 ? (
              <div className={styles.stateBox}>
                <Users size={22} color="var(--security-muted)" aria-hidden="true" />
                {search ? (
                  <>
                    <p className={styles.stateTitle}>
                      {vi ? "Không tìm thấy thành viên phù hợp" : "No matching members found"}
                    </p>
                    <p className={styles.stateDesc}>
                      {vi
                        ? `Không có tài khoản nào khớp với từ khóa "${search}".`
                        : `No member accounts match "${search}".`}
                    </p>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={handleClearSearch}
                    >
                      <X size={14} aria-hidden="true" />
                      <span>{vi ? "Xóa tìm kiếm" : "Clear search"}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className={styles.stateTitle}>
                      {vi ? "Doanh nghiệp chưa có thành viên" : "No members yet"}
                    </p>
                    <p className={styles.stateDesc}>
                      {vi
                        ? "Danh sách sẽ hiển thị khi có tài khoản thành viên được cấp trong không gian làm việc này."
                        : "Members will appear here once accounts are provisioned for this workspace."}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">{vi ? "STT" : "#"}</th>
                      <th scope="col">{vi ? "Thành viên" : "Member"}</th>
                      <th scope="col">{vi ? "Vai trò" : "Role"}</th>
                      <th scope="col">{vi ? "Trạng thái" : "Status"}</th>
                      <th scope="col" className={styles.actionHeader}>
                        {vi ? "Thao tác" : "Actions"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((member, idx) => {
                      const identity = resolveMemberIdentity(
                        member,
                        personnelById,
                        workspaceId,
                      );
                      return (
                        <tr key={member.id}>
                          <td>{result.page * (result.size || 20) + idx + 1}</td>
                          <td className={styles.loginCell}>
                            <div className={styles.memberIdentityStack}>
                              <span className={styles.memberPrimaryName}>
                                {identity.primary}
                              </span>
                              {identity.secondary && (
                                <span className={styles.memberSecondaryLogin}>
                                  {identity.secondary}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className={styles.roleCell}>{roleName(member.role)}</td>
                          <td>
                            <span
                              className={`${styles.statusBadge} ${
                                member.enabled ? styles.statusActive : styles.statusDisabled
                              }`}
                            >
                              <span className={styles.statusDot} aria-hidden="true" />
                              <span>{statusName(member)}</span>
                            </span>
                          </td>
                          <td className={styles.actionCell}>
                            <DetailAction
                              ref={(el) => {
                                if (el) {
                                  detailTriggerRefs.current.set(member.id, el);
                                } else {
                                  detailTriggerRefs.current.delete(member.id);
                                }
                              }}
                              ariaHasPopup="dialog"
                              ariaLabel={
                                vi
                                  ? `Xem chi tiết thành viên ${identity.accessible}`
                                  : `View details for ${identity.accessible}`
                              }
                              onClick={() => void openDetail(member.id)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className={styles.pagination}>
              <p className={styles.paginationInfo}>
                {result.totalElements} {vi ? "thành viên" : "members"} ·{" "}
                {vi ? "Trang" : "Page"} {result.page + 1}/{totalPages}
              </p>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={page === 0}
                  onClick={() => setPage((value) => value - 1)}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={page + 1 >= result.totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {isModalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDetail();
            }
          }}
        >
          <div
            ref={dialogRef}
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-detail-title"
            aria-busy={detailLoading}
            tabIndex={-1}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleWrap}>
                <p className={styles.modalKicker}>
                  {vi ? "Chi tiết thành viên" : "Member details"}
                </p>
                <h2 id="member-detail-title" className={styles.modalTitle}>
                  {selected
                    ? resolveMemberIdentity(selected, personnelById, workspaceId)
                        .primary
                    : vi
                      ? "Đang xem tài khoản"
                      : "Account details"}
                </h2>
              </div>
              <button
                type="button"
                className={styles.modalCloseIconBtn}
                aria-label={vi ? "Đóng chi tiết thành viên" : "Close member details"}
                onClick={closeDetail}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.modalBody}>
              {detailLoading && (
                <div className={styles.stateBox} role="status" aria-live="polite">
                  <p className={styles.stateTitle}>
                    {vi ? "Đang tải chi tiết..." : "Loading details..."}
                  </p>
                </div>
              )}

              {!detailLoading && detailError && (
                <div className={styles.modalErrorBox} role="alert">
                  <p className={styles.stateErrorText}>{detailError.message}</p>
                  {detailError.retryable && detailMemberId && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void openDetail(detailMemberId)}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      <span>{vi ? "Thử lại" : "Retry"}</span>
                    </button>
                  )}
                </div>
              )}

              {!detailLoading && !detailError && selected && (() => {
                const personnelRecord = workspaceId
                  ? personnelById.get(selected.id) ?? null
                  : null;
                const isDeletedAccount = Boolean(personnelRecord?.deletedAt);
                const isPersonnelRole =
                  Boolean(workspaceId) &&
                  (selected.role === "OPERATOR" ||
                    selected.role === "INVESTIGATOR");
                const isManageablePersonnel =
                  isPersonnelRole && !isDeletedAccount;
                const alternateRole: WorkspaceProvisionablePersonnelRole =
                  selected.role === "OPERATOR" ? "INVESTIGATOR" : "OPERATOR";
                const sensitiveFieldNames = new Set(
                  sensitiveCatalog.map((f) => f.name),
                );
                const staleGrantedFields = grantedFields.filter(
                  (f) =>
                    sensitiveCatalogStatus === "ready" &&
                    !sensitiveFieldNames.has(f),
                );
                const targetDisplay = resolveMemberIdentity(
                  selected,
                  personnelById,
                  workspaceId,
                ).accessible;

                return (
                  <>
                    {actionBanner && (
                      <div
                        className={
                          actionBanner.kind === "error"
                            ? styles.modalErrorBox
                            : styles.noticeBox
                        }
                        role={actionBanner.kind === "error" ? "alert" : "status"}
                        style={{ marginBottom: 14 }}
                      >
                        <p
                          className={
                            actionBanner.kind === "error"
                              ? styles.stateErrorText
                              : undefined
                          }
                          style={{ margin: 0 }}
                        >
                          {actionBanner.message}
                        </p>
                      </div>
                    )}

                    <dl className={styles.detailList}>
                      <div className={styles.detailRow}>
                        <dt className={styles.detailTerm}>
                          {vi ? "Tên đăng nhập" : "Login name"}
                        </dt>
                        <dd className={styles.detailValue}>{selected.loginName}</dd>
                      </div>

                      {personnelRecord?.displayName && (
                        <div className={styles.detailRow}>
                          <dt className={styles.detailTerm}>
                            {vi ? "Họ tên hiển thị" : "Display name"}
                          </dt>
                          <dd className={styles.detailValue}>
                            {personnelRecord.displayName}
                          </dd>
                        </div>
                      )}

                      {personnelRecord?.contactEmail && (
                        <div className={styles.detailRow}>
                          <dt className={styles.detailTerm}>Email</dt>
                          <dd className={styles.detailValue}>
                            {personnelRecord.contactEmail}
                          </dd>
                        </div>
                      )}

                      <div className={styles.detailRow}>
                        <dt className={styles.detailTerm}>{vi ? "Vai trò" : "Role"}</dt>
                        <dd className={styles.detailValue}>{roleName(selected.role)}</dd>
                      </div>

                      <div className={styles.detailRow}>
                        <dt className={styles.detailTerm}>
                          {vi ? "Trạng thái tài khoản" : "Account status"}
                        </dt>
                        <dd className={styles.detailValue}>
                          <span
                            className={`${styles.statusBadge} ${
                              isDeletedAccount
                                ? styles.statusDisabled
                                : selected.enabled
                                  ? styles.statusActive
                                  : styles.statusDisabled
                            }`}
                          >
                            <span className={styles.statusDot} aria-hidden="true" />
                            <span>
                              {isDeletedAccount
                                ? vi
                                  ? "Đã xóa"
                                  : "Deleted"
                                : statusName(selected)}
                            </span>
                          </span>
                          {personnelRecord?.deletedAt && (
                            <p className={styles.detailHelper}>
                              {vi ? "Thời điểm xóa:" : "Deleted at:"}{" "}
                              {formatHistoryTimestamp(personnelRecord.deletedAt, vi)}
                            </p>
                          )}
                        </dd>
                      </div>

                      <div className={styles.detailRow}>
                        <dt className={styles.detailTerm}>
                          {vi ? "Yêu cầu đổi mật khẩu" : "Password change required"}
                        </dt>
                        <dd className={styles.detailValue}>
                          <span
                            className={`${styles.statusBadge} ${
                              selected.mustChangePassword
                                ? styles.passwordRequired
                                : styles.passwordNotRequired
                            }`}
                          >
                            {selected.mustChangePassword
                              ? vi
                                ? "Có, cần đổi mật khẩu lần đầu"
                                : "Yes, initial password change required"
                              : vi
                                ? "Không"
                                : "No"}
                          </span>
                          <p className={styles.detailHelper}>
                            {selected.mustChangePassword
                              ? vi
                                ? "Tài khoản vẫn có thể đang hoạt động nhưng cần đổi mật khẩu trước khi dùng đầy đủ tính năng."
                                : "An active account can still require a password change before full workspace access."
                              : vi
                                ? "Tài khoản không có yêu cầu đổi mật khẩu bắt buộc."
                                : "No mandatory password change is pending for this account."}
                          </p>
                        </dd>
                      </div>

                      {personnelRecord && (
                        <div className={styles.detailRow}>
                          <dt className={styles.detailTerm}>
                            {vi ? "Phiên bản bản ghi" : "Record version"}
                          </dt>
                          <dd className={styles.detailValue}>
                            v{personnelRecord.version}
                          </dd>
                        </div>
                      )}
                    </dl>

                    {isPersonnelRole && isDeletedAccount && (
                      <section className={styles.sectionDivider}>
                        <div className={styles.noticeBox} role="note">
                          <p style={{ margin: 0 }}>
                            {vi
                              ? "Tài khoản này đã bị xóa mềm và thu hồi toàn bộ quyền truy cập cũng như quyền trường nhạy cảm. Các thao tác quản lý không còn khả dụng."
                              : "This account has been soft-deleted with all sessions and sensitive field permissions revoked. Management actions are disabled."}
                          </p>
                        </div>
                      </section>
                    )}

                    {isManageablePersonnel && (
                      <section className={styles.sectionDivider}>
                        <div className={styles.sectionHeadingRow}>
                          <h3 className={styles.sectionTitle}>
                            <UserCog size={15} aria-hidden="true" />
                            <span>
                              {vi ? "Quản lý tài khoản" : "Account management"}
                            </span>
                          </h3>
                        </div>

                        {personnelError && (
                          <div className={styles.modalErrorBox} role="alert">
                            <p className={styles.stateErrorText}>{personnelError}</p>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() =>
                                workspaceId && void refreshPersonnelVersions(workspaceId)
                              }
                            >
                              <RefreshCw size={14} aria-hidden="true" />
                              <span>{vi ? "Tải lại phiên bản" : "Reload version"}</span>
                            </button>
                          </div>
                        )}

                        {!pendingAction ? (
                          <div className={styles.actionRow}>
                            {selected.enabled ? (
                              <>
                                <button
                                  ref={roleActionBtnRef}
                                  type="button"
                                  className={styles.secondaryBtn}
                                  disabled={personnelLoading || !personnelRecord}
                                  onClick={() => {
                                    setConfirmationError("");
                                    setActionBanner(null);
                                    setPendingAction({
                                      kind: "role",
                                      targetRole: alternateRole,
                                    });
                                  }}
                                >
                                  <UserCog size={14} aria-hidden="true" />
                                  <span>
                                    {vi
                                      ? `Đổi sang ${roleName(alternateRole)}`
                                      : `Switch to ${roleName(alternateRole)}`}
                                  </span>
                                </button>

                                <button
                                  ref={lockActionBtnRef}
                                  type="button"
                                  className={styles.dangerBtn}
                                  disabled={personnelLoading || !personnelRecord}
                                  onClick={() => {
                                    setConfirmationError("");
                                    setActionBanner(null);
                                    setPendingAction({ kind: "lock" });
                                  }}
                                >
                                  <Lock size={14} aria-hidden="true" />
                                  <span>
                                    {vi ? "Khóa tài khoản" : "Lock account"}
                                  </span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className={styles.primaryBtn}
                                  disabled={personnelLoading || !personnelRecord}
                                  onClick={() => {
                                    setConfirmationError("");
                                    setActionBanner(null);
                                    setPendingAction({ kind: "unlock" });
                                  }}
                                >
                                  <Unlock size={14} aria-hidden="true" />
                                  <span>
                                    {vi ? "Mở khóa tài khoản" : "Unlock account"}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  className={styles.dangerBtn}
                                  disabled={personnelLoading || !personnelRecord}
                                  onClick={() => {
                                    setConfirmationError("");
                                    setActionBanner(null);
                                    setPendingAction({ kind: "delete" });
                                  }}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>
                                    {vi ? "Xóa tài khoản" : "Delete account"}
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className={styles.confirmBox}>
                            <h4 className={styles.confirmTitle}>
                              {pendingAction.kind === "lock"
                                ? vi
                                  ? "Xác nhận khóa tài khoản"
                                  : "Confirm account lock"
                                : pendingAction.kind === "unlock"
                                  ? vi
                                    ? "Xác nhận mở khóa tài khoản"
                                    : "Confirm account unlock"
                                  : pendingAction.kind === "delete"
                                    ? vi
                                      ? "Xác nhận xóa tài khoản"
                                      : "Confirm account deletion"
                                    : vi
                                      ? "Xác nhận đổi vai trò"
                                      : "Confirm role change"}
                            </h4>

                            <p className={styles.confirmSummary}>
                              {pendingAction.kind === "lock"
                                ? vi
                                  ? `Bạn sắp khóa tài khoản ${targetDisplay}.`
                                  : `You are about to lock ${targetDisplay}.`
                                : pendingAction.kind === "unlock"
                                  ? vi
                                    ? `Bạn sắp mở khóa tài khoản ${targetDisplay}.`
                                    : `You are about to unlock ${targetDisplay}.`
                                  : pendingAction.kind === "delete"
                                    ? vi
                                      ? `Bạn sắp xóa tài khoản ${targetDisplay} (yêu cầu tài khoản đã khóa và không còn hồ sơ đang phụ trách chặn thao tác).`
                                      : `You are about to delete ${targetDisplay} (requires locked access and no blocking assigned cases).`
                                    : vi
                                      ? `Bạn sắp đổi vai trò của ${targetDisplay} từ ${roleName(selected.role)} sang ${roleName(pendingAction.targetRole)}.`
                                      : `You are about to change ${targetDisplay} from ${roleName(selected.role)} to ${roleName(pendingAction.targetRole)}.`}
                            </p>

                            <p className={styles.confirmImpact}>
                              {pendingAction.kind === "lock"
                                ? vi
                                  ? "Tác động phiên đăng nhập: toàn bộ phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi ngay lập tức và người dùng không thể đăng nhập lại. Quyền trường nhạy cảm cũng sẽ bị thu hồi."
                                  : "Session impact: all active sessions and sensitive field permissions for this account will be revoked immediately."
                                : pendingAction.kind === "unlock"
                                  ? vi
                                    ? "Tác động: mở khóa đăng nhập lại và tự động thu hồi mọi quyền trường nhạy cảm trước đó (cần cấp lại nếu cần)."
                                    : "Impact: re-enables sign-in and revokes all prior sensitive field permissions."
                                  : pendingAction.kind === "delete"
                                    ? vi
                                      ? "Tác động: xóa mềm tài khoản (lưu deletedAt), thu hồi toàn bộ phiên và quyền trường nhạy cảm."
                                      : "Impact: soft-deletes the account (sets deletedAt) and revokes all sessions and field permissions."
                                    : vi
                                      ? "Các phiên đăng nhập hiện tại và quyền truy cập trường nhạy cảm trước đó sẽ được đặt lại theo vai trò mới."
                                      : "Active sessions will be revoked and previous field permissions cleared for the new role."}
                            </p>

                            <div className={styles.fieldGroup}>
                              <label
                                htmlFor="member-action-confirmation-ref"
                                className={styles.fieldLabel}
                              >
                                {vi ? "Căn cứ xác nhận" : "Confirmation reference"}
                              </label>
                              <textarea
                                id="member-action-confirmation-ref"
                                className={styles.textarea}
                                maxLength={MAX_CONFIRMATION_REFERENCE_LENGTH}
                                value={confirmationReference}
                                disabled={isSubmittingAction}
                                placeholder={
                                  vi
                                    ? "Ví dụ: Yêu cầu điều chuyển nhân sự số #12"
                                    : "Example: Personnel change request #12"
                                }
                                onChange={(e) => {
                                  setConfirmationReference(e.target.value);
                                  setConfirmationError("");
                                }}
                              />
                              {confirmationError && (
                                <p className={styles.fieldError} role="alert">
                                  {confirmationError}
                                </p>
                              )}
                            </div>

                            <div className={styles.actionRow}>
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                disabled={isSubmittingAction}
                                onClick={() => {
                                  const cancelledKind = pendingAction.kind;
                                  setPendingAction(null);
                                  setConfirmationReference("");
                                  setConfirmationError("");
                                  queueMicrotask(() => {
                                    const targetBtn =
                                      cancelledKind === "lock"
                                        ? lockActionBtnRef.current
                                        : roleActionBtnRef.current;
                                    if (targetBtn && typeof targetBtn.focus === "function") {
                                      targetBtn.focus();
                                    }
                                  });
                                }}
                              >
                                {vi ? "Hủy" : "Cancel"}
                              </button>
                              <button
                                type="button"
                                className={
                                  pendingAction.kind === "lock" ||
                                  pendingAction.kind === "delete"
                                    ? styles.dangerBtn
                                    : styles.primaryBtn
                                }
                                disabled={isSubmittingAction}
                                aria-busy={isSubmittingAction}
                                onClick={() => {
                                  if (pendingAction.kind === "delete") {
                                    if (!confirmationReference.trim()) {
                                      setConfirmationError(
                                        vi
                                          ? "Vui lòng nhập căn cứ xác nhận trước khi xóa."
                                          : "Enter a confirmation reference before deleting.",
                                      );
                                      return;
                                    }
                                    setDeleteConfirmOpen(true);
                                    return;
                                  }
                                  void handleConfirmManagementAction();
                                }}
                              >
                                {pendingAction.kind === "lock"
                                  ? isSubmittingAction
                                    ? vi
                                      ? "Đang khóa..."
                                      : "Locking..."
                                    : vi
                                      ? "Xác nhận khóa tài khoản"
                                      : "Confirm lock"
                                  : pendingAction.kind === "unlock"
                                    ? isSubmittingAction
                                      ? vi
                                        ? "Đang mở khóa..."
                                        : "Unlocking..."
                                      : vi
                                        ? "Xác nhận mở khóa"
                                        : "Confirm unlock"
                                    : pendingAction.kind === "delete"
                                      ? vi
                                        ? "Tiếp tục xóa..."
                                        : "Proceed to delete..."
                                      : isSubmittingAction
                                        ? vi
                                          ? "Đang cập nhật..."
                                          : "Updating..."
                                        : vi
                                          ? "Xác nhận đổi vai trò"
                                          : "Confirm role change"}
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    {isPersonnelRole && selected.enabled && !isDeletedAccount && workspaceId && (
                      <section className={styles.sectionDivider}>
                        <div className={styles.sectionHeadingRow}>
                          <h3 className={styles.sectionTitle}>
                            <KeyRound size={15} aria-hidden="true" />
                            <span>
                              {vi
                                ? "Quyền xem trường nhạy cảm"
                                : "Sensitive field permissions"}
                            </span>
                          </h3>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            disabled={
                              grantsStatus === "loading" ||
                              sensitiveCatalogStatus === "loading"
                            }
                            onClick={() => {
                              void fetchMemberFieldPermissions(
                                workspaceId,
                                selected.id,
                              );
                              void fetchSensitiveFieldCatalog(workspaceId);
                            }}
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>{vi ? "Làm mới" : "Refresh"}</span>
                          </button>
                        </div>

                        <p className={styles.detailHelper}>
                          {vi
                            ? "Đây là quyền cho phép nhân sự yêu cầu xem giá trị các trường nhạy cảm (sensitive) từ cấu hình bản nháp hiện hành; điều kiện truy cập giao dịch và hồ sơ điều tra vẫn do máy chủ kiểm soát."
                            : "Permits requesting sensitive field values declared in the current configuration draft; transaction and case access rules remain enforced by the backend."}
                        </p>

                        {permissionsError && (
                          <div className={styles.modalErrorBox} role="alert">
                            <p className={styles.stateErrorText}>{permissionsError}</p>
                            <button
                              type="button"
                              className={styles.secondaryBtn}
                              onClick={() => {
                                void refreshPersonnelVersions(workspaceId);
                                void fetchMemberFieldPermissions(
                                  workspaceId,
                                  selected.id,
                                );
                              }}
                            >
                              <RefreshCw size={14} aria-hidden="true" />
                              <span>{vi ? "Tải lại phiên bản" : "Reload version"}</span>
                            </button>
                          </div>
                        )}

                        {staleGrantedFields.length > 0 && (
                          <div className={styles.modalErrorBox} role="note">
                            <p className={styles.stateErrorText}>
                              {vi
                                ? `Các quyền cũ không còn trong danh mục nhạy cảm hiện tại: ${staleGrantedFields.join(", ")}. Lưu thay đổi sẽ cập nhật lại tập quyền theo danh mục hiện hành.`
                                : `Prior grants not in current sensitive catalogue: ${staleGrantedFields.join(", ")}. Saving replaces grants with the current selection.`}
                            </p>
                          </div>
                        )}

                        {grantsStatus === "loading" ||
                        sensitiveCatalogStatus === "loading" ? (
                          <p className={styles.detailHelper} role="status">
                            {vi
                              ? "Đang tải quyền và danh mục trường nhạy cảm..."
                              : "Loading permissions and sensitive field catalogue..."}
                          </p>
                        ) : grantsStatus === "error" ||
                          sensitiveCatalogStatus === "error" ? (
                          <div className={styles.modalErrorBox} role="alert">
                            <p className={styles.stateErrorText}>
                              {grantsError || sensitiveCatalogError}
                            </p>
                          </div>
                        ) : sensitiveCatalog.length === 0 ? (
                          <p className={styles.detailHelper}>
                            {vi
                              ? "Cấu hình bản nháp hiện hành chưa khai báo trường nhạy cảm (sensitive) nào."
                              : "No sensitive fields are declared in the current configuration draft."}
                          </p>
                        ) : (
                          <>
                            <div className={styles.historyList}>
                              {sensitiveCatalog.map((field) => {
                                const checked = draftFields.includes(field.name);
                                return (
                                  <label
                                    key={field.name}
                                    className={styles.historyItem}
                                    style={{
                                      display: "flex",
                                      alignItems: "flex-start",
                                      gap: 10,
                                      cursor: "pointer",
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        const isChecked = e.target.checked;
                                        setDraftFields((prev) =>
                                          isChecked
                                            ? Array.from(
                                                new Set([...prev, field.name]),
                                              ).sort()
                                            : prev.filter((x) => x !== field.name),
                                        );
                                      }}
                                    />
                                    <div>
                                      <div className={styles.historyAction}>
                                        {field.name}
                                      </div>
                                      {field.description && (
                                        <div className={styles.historyMeta}>
                                          {field.description}
                                        </div>
                                      )}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                            <div
                              className={styles.actionRow}
                              style={{ marginTop: 12 }}
                            >
                              <button
                                type="button"
                                className={styles.secondaryBtn}
                                disabled={
                                  isSavingPermissions ||
                                  draftFields.length === 0
                                }
                                onClick={() => setDraftFields([])}
                              >
                                {vi ? "Bỏ chọn tất cả" : "Clear all"}
                              </button>
                              <button
                                type="button"
                                className={styles.primaryBtn}
                                disabled={
                                  isSavingPermissions ||
                                  !personnelRecord ||
                                  JSON.stringify(draftFields) ===
                                    JSON.stringify(grantedFields)
                                }
                                onClick={() => setPermissionsConfirmOpen(true)}
                              >
                                <KeyRound size={14} aria-hidden="true" />
                                <span>
                                  {vi ? "Lưu quyền trường" : "Save field permissions"}
                                </span>
                              </button>
                            </div>
                          </>
                        )}
                      </section>
                    )}

                    {workspaceId && (
                      <section className={styles.sectionDivider}>
                        <div className={styles.sectionHeadingRow}>
                          <h3 className={styles.sectionTitle}>
                            <History size={15} aria-hidden="true" />
                            <span>
                              {vi ? "Lịch sử tài khoản" : "Account history"}
                            </span>
                          </h3>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            disabled={historyStatus === "loading"}
                            onClick={() =>
                              void fetchMemberHistory(workspaceId, selected.id)
                            }
                          >
                            <RefreshCw size={14} aria-hidden="true" />
                            <span>{vi ? "Làm mới" : "Refresh"}</span>
                          </button>
                        </div>

                        {historyStatus === "loading" && (
                          <p className={styles.detailHelper} role="status">
                            {vi
                              ? "Đang tải lịch sử tài khoản..."
                              : "Loading account history..."}
                          </p>
                        )}

                        {historyStatus === "error" && (
                          <div className={styles.modalErrorBox} role="alert">
                            <p className={styles.stateErrorText}>{historyError}</p>
                          </div>
                        )}

                        {historyStatus === "ready" && historyItems.length === 0 && (
                          <p className={styles.detailHelper}>
                            {vi
                              ? "Chưa có sự kiện nào được ghi nhận cho tài khoản này."
                              : "No history events recorded for this account yet."}
                          </p>
                        )}

                        {historyStatus === "ready" && historyItems.length > 0 && (
                          <div className={styles.historyList}>
                            {historyItems.map((entry) => {
                              const actorAccount = entry.actorId
                                ? personnelById.get(entry.actorId) ?? null
                                : null;
                              return (
                                <article
                                  key={entry.id}
                                  className={styles.historyItem}
                                >
                                  <div className={styles.historyHeader}>
                                    <span className={styles.historyAction}>
                                      {formatHistoryAction(entry.action, vi)}
                                    </span>
                                    <span className={styles.historyTime}>
                                      {formatHistoryTimestamp(entry.occurredAt, vi)}
                                    </span>
                                  </div>
                                  <p className={styles.historyMeta}>
                                    {roleName(entry.role)} ·{" "}
                                    {entry.enabled
                                      ? vi
                                        ? "Đang hoạt động"
                                        : "Active"
                                      : vi
                                        ? "Đã khóa"
                                        : "Locked"}{" "}
                                    · v{entry.accountVersion}
                                  </p>
                                  {entry.actorId && (
                                    <p className={styles.historyMeta}>
                                      {vi ? "Người thực hiện:" : "Performed by:"}{" "}
                                      {actorAccount ? (
                                        `${actorAccount.displayName} (${actorAccount.loginName})`
                                      ) : (
                                        <code
                                          className={styles.historyActorCode}
                                          title={entry.actorId}
                                        >
                                          {entry.actorId.slice(0, 8)}...
                                        </code>
                                      )}
                                    </p>
                                  )}
                                  {entry.requester && (
                                    <p className={styles.historyMeta}>
                                      {vi ? "Người yêu cầu:" : "Requested by:"}{" "}
                                      {entry.requester}
                                    </p>
                                  )}
                                  {entry.confirmationReference && (
                                    <p className={styles.historyMeta}>
                                      {vi ? "Căn cứ xác nhận:" : "Reference:"}{" "}
                                      {entry.confirmationReference}
                                    </p>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                );
              })()}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={closeDetail}
              >
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
      {selected && (
        <ActionConfirmDialog
          open={deleteConfirmOpen}
          titleId="member-delete-confirm-title"
          descId="member-delete-confirm-desc"
          title={vi ? "Xác nhận xóa tài khoản nhân sự?" : "Delete personnel account?"}
          prompt={
            vi
              ? `Xác nhận xóa tài khoản ${selected.loginName} theo căn cứ "${confirmationReference.trim()}"? Hệ thống sẽ đánh dấu deletedAt, thu hồi phiên và toàn bộ quyền trường nhạy cảm.`
              : `Confirm deleting ${selected.loginName} with reference "${confirmationReference.trim()}"? This sets deletedAt and revokes all sessions and sensitive field permissions.`
          }
          cancelLabel={vi ? "Hủy" : "Cancel"}
          confirmLabel={vi ? "Xóa tài khoản" : "Delete account"}
          confirmingLabel={vi ? "Đang xóa..." : "Deleting..."}
          tone="danger"
          isSubmitting={isSubmittingAction}
          onCancel={() => {
            if (!isSubmittingAction) setDeleteConfirmOpen(false);
          }}
          onConfirm={() => void handleConfirmManagementAction()}
        />
      )}
      {selected && (
        <ActionConfirmDialog
          open={permissionsConfirmOpen}
          titleId="member-permissions-confirm-title"
          descId="member-permissions-confirm-desc"
          title={
            vi
              ? "Xác nhận cập nhật quyền trường nhạy cảm?"
              : "Confirm sensitive field permissions update?"
          }
          prompt={
            draftFields.length === 0
              ? vi
                ? `Thao tác PUT sẽ thay toàn bộ tập quyền hiện tại của ${selected.loginName} thành RỖNG (thu hồi toàn bộ quyền xem trường nhạy cảm).`
                : `This PUT request replaces ${selected.loginName}'s entire permission set with EMPTY (revoking all sensitive field grants).`
              : vi
                ? `Thao tác PUT sẽ thay toàn bộ tập quyền của ${selected.loginName} thành: ${draftFields.join(", ")}.`
                : `This PUT request replaces ${selected.loginName}'s entire permission set with: ${draftFields.join(", ")}.`
          }
          cancelLabel={vi ? "Hủy" : "Cancel"}
          confirmLabel={vi ? "Lưu quyền trường" : "Save permissions"}
          confirmingLabel={vi ? "Đang lưu..." : "Saving..."}
          tone="primary"
          isSubmitting={isSavingPermissions}
          onCancel={() => {
            if (!isSavingPermissions) setPermissionsConfirmOpen(false);
          }}
          onConfirm={() => void handleConfirmSavePermissions()}
        />
      )}
    </div>
  );
}
