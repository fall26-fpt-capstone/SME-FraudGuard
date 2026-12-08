"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  createWorkspaceWooCommerceConnection,
  fetchWorkspaceWooCommerceConnectionDetail,
  fetchWorkspaceWooCommerceConnections,
  isWorkspaceServiceError,
  MAX_WOOCOMMERCE_LABEL_LENGTH,
  MAX_WOOCOMMERCE_SOURCE_URL_LENGTH,
  parseWorkspaceWooCommerceCreatePayload,
  rotateWorkspaceWooCommerceConnectionSecret,
  updateWorkspaceWooCommerceConnectionStatus,
} from "@/services/workspaces";
import type {
  WorkspaceWooCommerceConnection,
  WorkspaceWooCommerceConnectionState,
  WorkspaceWooCommerceCreatePayload,
  WorkspaceWooCommerceIssuedSecret,
  WorkspaceWooCommerceRotatePayload,
  WorkspaceWooCommerceStatusPayload,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const PAGE_SIZE = 20;

export interface WorkspaceWooCommerceConnectionsPanelProps {
  readonly workspaceId: string;
  readonly accountId?: string;
  readonly canWrite: boolean;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadConnections?: (
    workspaceId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceWooCommerceConnection[]>;
  readonly loadConnectionDetail?: (
    workspaceId: string,
    connectionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceWooCommerceConnection>;
  readonly createConnection?: (
    workspaceId: string,
    payload: WorkspaceWooCommerceCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceWooCommerceIssuedSecret>;
  readonly updateConnectionStatus?: (
    workspaceId: string,
    connectionId: string,
    payload: WorkspaceWooCommerceStatusPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceWooCommerceConnection>;
  readonly rotateConnectionSecret?: (
    workspaceId: string,
    connectionId: string,
    payload: WorkspaceWooCommerceRotatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceWooCommerceIssuedSecret>;
}

function formatDateTime(value: string | null, vi: boolean): string {
  if (!value) return vi ? "Chưa có" : "None";
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  return new Date(parsed).toLocaleString(vi ? "vi-VN" : "en-US");
}

function getConnectionStateLabel(
  state: WorkspaceWooCommerceConnectionState,
  vi: boolean,
): string {
  switch (state) {
    case "VERIFIED":
      return vi ? "Đã xác minh chữ ký" : "Verified";
    case "REACHABLE_UNVERIFIED":
      return vi ? "Đã ping (chưa xác minh)" : "Reachable (unverified)";
    case "DISABLED":
      return vi ? "Đã tắt" : "Disabled";
    case "AWAITING_SETUP":
    default:
      return vi ? "Chờ cấu hình" : "Awaiting setup";
  }
}

function getConnectionStateDescription(
  state: WorkspaceWooCommerceConnectionState,
  vi: boolean,
): string {
  switch (state) {
    case "VERIFIED":
      return vi
        ? "Đã xử lý thành công ít nhất một sự kiện đơn hàng có chữ ký hợp lệ bằng secret hiện tại."
        : "At least one signed order event was successfully handled using the current secret.";
    case "REACHABLE_UNVERIFIED":
      return vi
        ? "Đã nhận ping kiểm tra kết nối chưa ký từ WooCommerce, nhưng chưa có sự kiện đơn hàng có chữ ký được xác minh."
        : "An unsigned reachability ping reached the endpoint, but no signed order event has been verified yet.";
    case "DISABLED":
      return vi
        ? "Kết nối đang tắt; mọi ping và webhook mới đều bị từ chối cho tới khi bật lại."
        : "Connection is disabled; new pings and webhook deliveries are rejected until re-enabled.";
    case "AWAITING_SETUP":
    default:
      return vi
        ? "Đang bật nhưng chưa nhận ping hoặc sự kiện có chữ ký nào kể từ khi tạo hoặc đổi secret."
        : "Enabled, waiting for a setup ping or signed delivery since creation or secret rotation.";
  }
}

function getConnectionStateBadgeClass(
  state: WorkspaceWooCommerceConnectionState,
): string {
  switch (state) {
    case "VERIFIED":
      return draftStyles.badgeSuccess;
    case "REACHABLE_UNVERIFIED":
      return draftStyles.badgeWarning;
    case "DISABLED":
      return draftStyles.badgeDanger;
    default:
      return draftStyles.badgeNeutral;
  }
}

export function WorkspaceWooCommerceConnectionsPanel({
  workspaceId,
  accountId = "",
  canWrite,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadConnections = fetchWorkspaceWooCommerceConnections,
  loadConnectionDetail = fetchWorkspaceWooCommerceConnectionDetail,
  createConnection = createWorkspaceWooCommerceConnection,
  updateConnectionStatus = updateWorkspaceWooCommerceConnectionStatus,
  rotateConnectionSecret = rotateWorkspaceWooCommerceConnectionSecret,
}: WorkspaceWooCommerceConnectionsPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [page, setPage] = useState(0);
  const [items, setItems] = useState<readonly WorkspaceWooCommerceConnection[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [listNonce, setListNonce] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<WorkspaceWooCommerceConnection | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailNonce, setDetailNonce] = useState(0);

  const [labelInput, setLabelInput] = useState("");
  const [sourceUrlInput, setSourceUrlInput] = useState("");
  const [createError, setCreateError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // One-time handover state: held strictly in memory while open, cleared on dismiss / workspace switch / account switch / unmount.
  const [issuedHandover, setIssuedHandover] = useState<{
    readonly connection: WorkspaceWooCommerceConnection;
    readonly secret: string;
    readonly reason: "created" | "rotated";
  } | null>(null);
  const [copiedField, setCopiedField] = useState<null | "webhook" | "secret" | "detail_webhook">(null);
  const [copyError, setCopyError] = useState("");

  const [actionError, setActionError] = useState("");
  const [actionConflict, setActionConflict] = useState(false);
  const [actionSuccess, setActionSuccess] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<
    | null
    | { readonly kind: "toggle_status"; readonly nextEnabled: boolean }
    | { readonly kind: "rotate_secret" }
  >(null);
  const [isMutating, setIsMutating] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const mutateSeqRef = useRef(0);
  const mutationInFlightRef = useRef(false);
  const pendingConflictReloadRef = useRef<string | null>(null);
  const mountedRef = useRef(true);
  const activeWorkspaceRef = useRef(workspaceId);
  activeWorkspaceRef.current = workspaceId;
  const activeAccountRef = useRef(accountId);
  activeAccountRef.current = accountId;
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;

  const handleAuth = useCallback((cause: unknown): boolean => {
    if (isWorkspaceServiceError(cause) && cause.status === 401) {
      (cause.code === "UNAUTHENTICATED"
        ? onUnauthenticatedRef.current
        : onSessionExpiredRef.current)();
      return true;
    }
    return false;
  }, []);

  const handleAuthRef = useRef(handleAuth);
  handleAuthRef.current = handleAuth;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      mutateAbortRef.current?.abort();
      setIssuedHandover(null);
    };
  }, []);

  // Clear one-time secrets, selection, and in-flight requests on workspace or account change.
  useEffect(() => {
    listAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    listSeqRef.current += 1;
    detailSeqRef.current += 1;
    mutateSeqRef.current += 1;
    mutationInFlightRef.current = false;
    pendingConflictReloadRef.current = null;
    setPage(0);
    setItems([]);
    setListError("");
    setSelectedId(null);
    setDetail(null);
    setDetailError("");
    setLabelInput("");
    setSourceUrlInput("");
    setCreateError("");
    setIsCreating(false);
    setIssuedHandover(null);
    setCopiedField(null);
    setCopyError("");
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");
    setPendingConfirm(null);
    setIsMutating(false);
  }, [workspaceId, accountId]);

  useEffect(() => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    const targetWorkspace = workspaceId;
    const targetAccount = accountId;

    setListLoading(true);
    setListError("");

    void loadConnections(targetWorkspace, page, PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        setItems(loaded);
        setListLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        setListLoading(false);
        if (handleAuthRef.current(cause)) return;
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách kết nối WooCommerce."
              : "Could not load WooCommerce connections.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, accountId, page, listNonce, loadConnections, vi]);

  useEffect(() => {
    if (!selectedId) {
      detailAbortRef.current?.abort();
      detailSeqRef.current += 1;
      pendingConflictReloadRef.current = null;
      setDetail(null);
      setDetailError("");
      setDetailLoading(false);
      setPendingConfirm(null);
      return;
    }
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetWorkspace = workspaceId;
    const targetAccount = accountId;
    const targetConnectionId = selectedId;

    setDetail(null);
    setDetailLoading(true);
    setDetailError("");
    setPendingConfirm(null);

    void loadConnectionDetail(targetWorkspace, targetConnectionId, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount ||
          selectedIdRef.current !== targetConnectionId
        ) {
          return;
        }
        setDetail(loaded);
        setDetailLoading(false);
        if (pendingConflictReloadRef.current === targetConnectionId) {
          pendingConflictReloadRef.current = null;
          setActionConflict(false);
          setActionError(
            vi
              ? "Phiên bản kết nối đã thay đổi trên máy chủ (409). Đã tải lại thông tin mới nhất; hãy kiểm tra lại trước khi xác nhận lần nữa."
              : "Connection version changed on server (409). Latest metadata has been reloaded; review before confirming again.",
          );
        }
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount ||
          selectedIdRef.current !== targetConnectionId
        ) {
          return;
        }
        setDetail(null);
        setDetailLoading(false);
        if (handleAuthRef.current(cause)) return;
        if (pendingConflictReloadRef.current === targetConnectionId) {
          setActionError(
            vi
              ? "Phiên bản kết nối đã thay đổi trên máy chủ (409), nhưng không thể tải lại dữ liệu mới nhất."
              : "Connection version changed on server (409), and reloading latest metadata failed.",
          );
        }
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết kết nối WooCommerce."
              : "Could not load WooCommerce connection details.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    workspaceId,
    accountId,
    selectedId,
    detailNonce,
    loadConnectionDetail,
    vi,
  ]);

  const handleCopyValue = async (
    value: string,
    field: "webhook" | "secret" | "detail_webhook",
  ) => {
    setCopyError("");
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("CLIPBOARD_UNAVAILABLE");
      }
      await navigator.clipboard.writeText(value);
      if (mountedRef.current) {
        setCopiedField(field);
      }
    } catch {
      if (mountedRef.current) {
        setCopyError(
          vi
            ? "Trình duyệt không cho phép sao chép tự động; hãy sao chép thủ công."
            : "Clipboard copy failed; please copy the value manually.",
        );
      }
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || mutationInFlightRef.current) return;

    const validated = parseWorkspaceWooCommerceCreatePayload({
      label: labelInput,
      sourceUrl: sourceUrlInput,
    });
    if (!validated) {
      setCreateError(
        vi
          ? "Nhập tên kết nối (1-120 ký tự) và URL cửa hàng hợp lệ (HTTPS, hoặc HTTP loopback/Docker ở local; không chứa thông tin đăng nhập, query hay fragment)."
          : "Enter a connection label (1-120 chars) and valid shop URL (HTTPS, or local loopback/Docker HTTP; no credentials, query, or fragment).",
      );
      return;
    }

    const controller = new AbortController();
    mutateAbortRef.current = controller;
    const seq = mutateSeqRef.current + 1;
    mutateSeqRef.current = seq;
    const targetWorkspace = workspaceId;
    const targetAccount = accountId;

    mutationInFlightRef.current = true;
    setIsCreating(true);
    setCreateError("");
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");

    try {
      const issued = await createConnection(targetWorkspace, validated, {
        signal: controller.signal,
      });
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        mutateSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspace ||
        activeAccountRef.current !== targetAccount
      ) {
        return;
      }
      setLabelInput("");
      setSourceUrlInput("");
      setIssuedHandover({
        connection: issued.connection,
        secret: issued.secret,
        reason: "created",
      });
      if (selectedIdRef.current === null || selectedIdRef.current === issued.connection.id) {
        setSelectedId(issued.connection.id);
        setDetail(issued.connection);
      }
      setListNonce((n) => n + 1);
    } catch (cause) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        mutateSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspace ||
        activeAccountRef.current !== targetAccount
      ) {
        return;
      }
      if (handleAuth(cause)) return;
      setCreateError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tạo kết nối WooCommerce."
            : "Could not create WooCommerce connection.",
      );
    } finally {
      if (
        mountedRef.current &&
        activeWorkspaceRef.current === targetWorkspace &&
        activeAccountRef.current === targetAccount
      ) {
        mutationInFlightRef.current = false;
        setIsCreating(false);
      }
    }
  };

  const handleConfirmMutation = async () => {
    if (
      !pendingConfirm ||
      !detail ||
      detail.id !== selectedId ||
      detailLoading ||
      Boolean(detailError) ||
      actionConflict ||
      !canWrite ||
      mutationInFlightRef.current
    ) {
      return;
    }

    const controller = new AbortController();
    mutateAbortRef.current = controller;
    const seq = mutateSeqRef.current + 1;
    mutateSeqRef.current = seq;
    const targetWorkspace = workspaceId;
    const targetAccount = accountId;
    const targetConnection = detail;
    const action = pendingConfirm;

    mutationInFlightRef.current = true;
    setIsMutating(true);
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");

    try {
      if (action.kind === "toggle_status") {
        const updated = await updateConnectionStatus(
          targetWorkspace,
          targetConnection.id,
          { version: targetConnection.version, enabled: action.nextEnabled },
          { signal: controller.signal },
        );
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          mutateSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        setPendingConfirm(null);
        setListNonce((n) => n + 1);
        if (selectedIdRef.current === targetConnection.id) {
          setDetail(updated);
          setActionSuccess(
            updated.enabled
              ? vi
                ? "Đã bật lại kết nối WooCommerce."
                : "WooCommerce connection enabled."
              : vi
                ? "Đã tắt kết nối WooCommerce; webhook mới sẽ bị từ chối."
                : "WooCommerce connection disabled; new deliveries will be rejected.",
          );
        }
      } else {
        const issued = await rotateConnectionSecret(
          targetWorkspace,
          targetConnection.id,
          { version: targetConnection.version },
          { signal: controller.signal },
        );
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          mutateSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspace ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        setPendingConfirm(null);
        // Preserve rotated handover for connection A even if user switched to B or closed details.
        setIssuedHandover({
          connection: issued.connection,
          secret: issued.secret,
          reason: "rotated",
        });
        setListNonce((n) => n + 1);
        if (selectedIdRef.current === targetConnection.id) {
          setDetail(issued.connection);
          setActionSuccess(
            vi
              ? "Đã cấp secret mới. Hãy cập nhật cả hai webhook Order created và Order updated trên WooCommerce."
              : "New secret issued. Update both Order created and Order updated webhooks in WooCommerce.",
          );
        }
      }
    } catch (cause) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        mutateSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspace ||
        activeAccountRef.current !== targetAccount
      ) {
        return;
      }
      setPendingConfirm(null);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        if (selectedIdRef.current === targetConnection.id) {
          pendingConflictReloadRef.current = targetConnection.id;
          setActionConflict(true);
          setDetail(null);
          setDetailLoading(true);
          setDetailNonce((n) => n + 1);
          setActionError(
            vi
              ? "Phiên bản kết nối đã thay đổi trên máy chủ (409). Đang tải lại thông tin mới nhất..."
              : "Connection version changed on server (409). Reloading latest metadata...",
          );
        }
        setListNonce((n) => n + 1);
      } else if (selectedIdRef.current === targetConnection.id) {
        setActionError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể cập nhật kết nối WooCommerce."
              : "Could not update WooCommerce connection.",
        );
      }
    } finally {
      if (
        mountedRef.current &&
        activeWorkspaceRef.current === targetWorkspace &&
        activeAccountRef.current === targetAccount
      ) {
        mutationInFlightRef.current = false;
        setIsMutating(false);
      }
    }
  };

  const isAnyMutation = isCreating || isMutating;
  const canMutateDetail =
    canWrite &&
    detail !== null &&
    detail.id === selectedId &&
    !detailLoading &&
    !detailError &&
    !actionConflict &&
    !isAnyMutation;

  return (
    <div className={draftStyles.root}>
      <div className={draftStyles.sectionHeader}>
        <div>
          <h3 className={draftStyles.sectionTitle}>
            {vi ? "Kết nối WooCommerce" : "WooCommerce connections"}
          </h3>
          <p className={draftStyles.mutedText}>
            {vi
              ? "Mỗi URL cửa hàng thuộc doanh nghiệp có một kết nối ổn định với webhookUrl và secret dùng một lần."
              : "Each shop URL per enterprise uses one stable connection with a webhookUrl and one-time secret."}
          </p>
        </div>
        <button
          type="button"
          className={draftStyles.secondaryButton}
          disabled={listLoading}
          onClick={() => setListNonce((n) => n + 1)}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {vi ? "Tải lại" : "Reload"}
        </button>
      </div>

      {!canWrite ? (
        <div className={draftStyles.bannerInfo}>
          {vi
            ? "Chế độ chỉ xem: chỉ Implementation Staff được phân công mới có quyền tạo kết nối, bật/tắt hoặc đổi secret."
            : "Read-only mode: only assigned Implementation Staff may create connections, toggle status, or rotate secrets."}
        </div>
      ) : null}

      {issuedHandover ? (
        <div className={draftStyles.sectionCard} role="region" aria-label={vi ? "Bàn giao webhook và secret" : "Webhook and secret handover"}>
          <div className={draftStyles.sectionHeader}>
            <h4 className={draftStyles.sectionTitle}>
              <KeyRound size={15} aria-hidden="true" />{" "}
              {issuedHandover.reason === "created"
                ? vi
                  ? "Thông tin bàn giao kết nối mới (chỉ hiển thị một lần)"
                  : "New connection handover credentials (shown once)"
                : vi
                  ? "Secret mới đã được cấp (chỉ hiển thị một lần)"
                  : "New rotated secret (shown once)"}
            </h4>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              onClick={() => {
                setIssuedHandover(null);
                setCopiedField(null);
              }}
            >
              <X size={14} aria-hidden="true" />
              {vi ? "Đóng thông tin bàn giao" : "Dismiss handover"}
            </button>
          </div>
          <div className={draftStyles.bannerWarning}>
            <ShieldAlert size={15} aria-hidden="true" />{" "}
            {vi
              ? "Secret chỉ trả về đúng một lần ở phản hồi này và không thể tải lại sau khi đóng. Nếu làm mất secret, phải thực hiện đổi secret mới."
              : "This secret is returned only once in this response and cannot be retrieved again after closing. Rotate the secret if it is lost."}
          </div>
          <dl className={draftStyles.receiptDl}>
            <div className={draftStyles.receiptDlItem}>
              <dt>{vi ? "Cửa hàng" : "Shop"}</dt>
              <dd>
                {issuedHandover.connection.label} ({issuedHandover.connection.sourceUrl})
              </dd>
            </div>
            <div className={draftStyles.receiptDlItem}>
              <dt>webhookUrl</dt>
              <dd className={draftStyles.mono}>
                {issuedHandover.connection.webhookUrl}{" "}
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  onClick={() =>
                    void handleCopyValue(
                      issuedHandover.connection.webhookUrl,
                      "webhook",
                    )
                  }
                >
                  {copiedField === "webhook" ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  {copiedField === "webhook"
                    ? vi
                      ? "Đã sao chép URL"
                      : "Copied URL"
                    : vi
                      ? "Sao chép webhookUrl"
                      : "Copy webhookUrl"}
                </button>
              </dd>
            </div>
            <div className={draftStyles.receiptDlItem}>
              <dt>{vi ? "Secret dùng một lần" : "One-time secret"}</dt>
              <dd className={draftStyles.mono}>
                {issuedHandover.secret}{" "}
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  onClick={() =>
                    void handleCopyValue(issuedHandover.secret, "secret")
                  }
                >
                  {copiedField === "secret" ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  {copiedField === "secret"
                    ? vi
                      ? "Đã sao chép secret"
                      : "Copied secret"
                    : vi
                      ? "Sao chép secret"
                      : "Copy secret"}
                </button>
              </dd>
            </div>
          </dl>
          {copyError ? (
            <div className={draftStyles.bannerError} role="alert">
              {copyError}
            </div>
          ) : null}
          <div className={draftStyles.mutedText}>
            {vi
              ? "Hướng dẫn cấu hình WooCommerce: tạo đủ hai webhook native là Order created và Order updated (API v3) cùng dùng chung Delivery URL (webhookUrl) và Secret ở trên, bật trạng thái Active rồi lưu. Lưu webhook chỉ gửi ping kiểm tra kết nối (REACHABLE_UNVERIFIED); trạng thái chỉ chuyển sang Đã xác minh (VERIFIED) khi hệ thống xử lý thành công một sự kiện đơn hàng có chữ ký hợp lệ."
              : "WooCommerce setup guide: create both native Order created and Order updated webhooks (API v3) with the same Delivery URL (webhookUrl) and Secret above, enable and save them. Saving sends an unsigned reachability ping (REACHABLE_UNVERIFIED); state becomes VERIFIED only after a signed order event is handled."}
          </div>
        </div>
      ) : null}

      {canWrite ? (
        <form className={draftStyles.sectionCard} onSubmit={(e) => void handleCreateSubmit(e)} noValidate>
          <h4 className={draftStyles.sectionTitle}>
            <Plus size={15} aria-hidden="true" />{" "}
            {vi ? "Tạo kết nối WooCommerce mới" : "Create WooCommerce connection"}
          </h4>
          {createError ? (
            <div className={draftStyles.bannerError} role="alert">
              {createError}
            </div>
          ) : null}
          <div className={draftStyles.editorGrid}>
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="wc-conn-label">
                {vi ? "Tên kết nối" : "Connection label"}
              </label>
              <input
                id="wc-conn-label"
                className={draftStyles.input}
                maxLength={MAX_WOOCOMMERCE_LABEL_LENGTH}
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder={vi ? "Ví dụ: MiuMart Store" : "e.g. MiuMart Store"}
              />
            </div>
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="wc-conn-source-url">
                {vi ? "URL cửa hàng (sourceUrl)" : "Shop URL (sourceUrl)"}
              </label>
              <input
                id="wc-conn-source-url"
                className={draftStyles.input}
                maxLength={MAX_WOOCOMMERCE_SOURCE_URL_LENGTH}
                value={sourceUrlInput}
                onChange={(e) => setSourceUrlInput(e.target.value)}
                placeholder="https://shop.example/"
              />
            </div>
          </div>
          <div className={subStyles.formActions}>
            <button
              type="submit"
              className={draftStyles.primaryButton}
              disabled={isAnyMutation}
            >
              {isCreating
                ? vi
                  ? "Đang tạo kết nối..."
                  : "Creating connection..."
                : vi
                  ? "Tạo kết nối & cấp secret"
                  : "Create connection & issue secret"}
            </button>
          </div>
        </form>
      ) : null}

      {listError ? (
        <div className={draftStyles.bannerError} role="alert">
          <span>{listError}</span>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setListNonce((n) => n + 1)}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      <div className={draftStyles.sectionCard}>
        <h4 className={draftStyles.sectionTitle}>
          {vi ? "Danh sách kết nối" : "Configured connections"}
        </h4>
        {listLoading && items.length === 0 ? (
          <div className={draftStyles.mutedText}>
            {vi ? "Đang tải danh sách kết nối..." : "Loading connections..."}
          </div>
        ) : items.length === 0 ? (
          <div className={draftStyles.mutedText}>
            {vi
              ? "Doanh nghiệp chưa có kết nối WooCommerce nào."
              : "No WooCommerce connections configured for this enterprise yet."}
          </div>
        ) : (
          <div className={draftStyles.tableWrap}>
            <table className={draftStyles.table}>
              <thead>
                <tr>
                  <th>{vi ? "STT" : "#"}</th>
                  <th>{vi ? "Tên kết nối" : "Label"}</th>
                  <th>{vi ? "URL cửa hàng" : "Shop URL"}</th>
                  <th>{vi ? "Bật / tắt" : "Enabled"}</th>
                  <th>{vi ? "Xác minh" : "Verification"}</th>
                  <th>{vi ? "Cập nhật" : "Updated"}</th>
                  <th>{vi ? "Thao tác" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((conn, idx) => (
                  <tr key={conn.id}>
                    <td>{page * PAGE_SIZE + idx + 1}</td>
                    <td>{conn.label}</td>
                    <td className={draftStyles.mono}>{conn.sourceUrl}</td>
                    <td>
                      <span
                        className={
                          conn.enabled
                            ? draftStyles.badgeSuccess
                            : draftStyles.badgeDanger
                        }
                      >
                        {conn.enabled
                          ? vi
                            ? "Đang bật"
                            : "Enabled"
                          : vi
                            ? "Đang tắt"
                            : "Disabled"}
                      </span>
                    </td>
                    <td>
                      <span className={getConnectionStateBadgeClass(conn.state)}>
                        {getConnectionStateLabel(conn.state, vi)}
                      </span>
                    </td>
                    <td>{formatDateTime(conn.updatedAt, vi)}</td>
                    <td>
                      <DetailAction
                        ariaLabel={
                          vi
                            ? `Chi tiết kết nối ${conn.label}`
                            : `Connection details for ${conn.label}`
                        }
                        onClick={() => {
                          if (conn.id !== selectedId) {
                            pendingConflictReloadRef.current = null;
                            setDetail(null);
                            setDetailError("");
                            setDetailLoading(true);
                            setPendingConfirm(null);
                            setActionError("");
                            setActionConflict(false);
                            setActionSuccess("");
                            setSelectedId(conn.id);
                          }
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            disabled={listLoading || page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            {vi ? "Trang trước" : "Previous"}
          </button>
          <span className={draftStyles.mutedText}>
            {vi ? `Trang ${page + 1}` : `Page ${page + 1}`}
          </span>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            disabled={listLoading || items.length < PAGE_SIZE}
            onClick={() => setPage((p) => p + 1)}
          >
            {vi ? "Trang sau" : "Next"}
          </button>
        </div>
      </div>

      {selectedId ? (
        <div className={draftStyles.sectionCard}>
          <div className={draftStyles.sectionHeader}>
            <h4 className={draftStyles.sectionTitle}>
              {vi ? "Chi tiết kết nối WooCommerce" : "WooCommerce connection details"}
            </h4>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              onClick={() => {
                detailAbortRef.current?.abort();
                detailSeqRef.current += 1;
                pendingConflictReloadRef.current = null;
                setSelectedId(null);
                setDetail(null);
                setDetailError("");
                setDetailLoading(false);
                setPendingConfirm(null);
                setActionError("");
                setActionConflict(false);
                setActionSuccess("");
              }}
            >
              <X size={14} aria-hidden="true" />
              {vi ? "Đóng chi tiết" : "Close details"}
            </button>
          </div>

          {detailLoading && !detail ? (
            <div className={draftStyles.mutedText}>
              {vi ? "Đang tải chi tiết kết nối..." : "Loading connection details..."}
            </div>
          ) : null}

          {detailError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{detailError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setDetailNonce((n) => n + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          ) : null}

          {actionSuccess ? (
            <div className={draftStyles.bannerSuccess} role="status">
              {actionSuccess}
            </div>
          ) : null}

          {actionError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{actionError}</span>
              {actionConflict ? (
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  onClick={() => setDetailNonce((n) => n + 1)}
                >
                  {vi ? "Tải lại kết nối" : "Reload connection"}
                </button>
              ) : null}
            </div>
          ) : null}

          {detail ? (
            <>
              <div className={draftStyles.bannerInfo}>
                <strong>{getConnectionStateLabel(detail.state, vi)}:</strong>{" "}
                {getConnectionStateDescription(detail.state, vi)}
              </div>
              <dl className={draftStyles.receiptDl}>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Tên kết nối" : "Label"}</dt>
                  <dd>
                    {detail.label} (v{detail.version})
                  </dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "URL cửa hàng" : "Shop URL"}</dt>
                  <dd className={draftStyles.mono}>{detail.sourceUrl}</dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>webhookUrl</dt>
                  <dd className={draftStyles.mono}>
                    {detail.webhookUrl}{" "}
                    <button
                      type="button"
                      className={draftStyles.secondaryButton}
                      onClick={() =>
                        void handleCopyValue(detail.webhookUrl, "detail_webhook")
                      }
                    >
                      {copiedField === "detail_webhook" ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        <Copy size={13} aria-hidden="true" />
                      )}
                      {copiedField === "detail_webhook"
                        ? vi
                          ? "Đã sao chép"
                          : "Copied"
                        : vi
                          ? "Sao chép"
                          : "Copy"}
                    </button>
                  </dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Trạng thái bật/tắt" : "Enabled"}</dt>
                  <dd>
                    {detail.enabled
                      ? vi
                        ? "Đang bật"
                        : "Enabled"
                      : vi
                        ? "Đang tắt"
                        : "Disabled"}
                  </dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Ping gần nhất" : "Last ping at"}</dt>
                  <dd>{formatDateTime(detail.lastPingAt, vi)}</dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Xác minh chữ ký lúc" : "Verified at"}</dt>
                  <dd>{formatDateTime(detail.verifiedAt, vi)}</dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Nhận sự kiện gần nhất" : "Last received at"}</dt>
                  <dd>{formatDateTime(detail.lastReceivedAt, vi)}</dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Kết quả gần nhất" : "Last outcome"}</dt>
                  <dd className={draftStyles.mono}>
                    {detail.lastOutcome ?? (vi ? "Chưa có" : "None")}
                  </dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Tạo lúc / Cập nhật lúc" : "Created / Updated"}</dt>
                  <dd>
                    {formatDateTime(detail.createdAt, vi)} ·{" "}
                    {formatDateTime(detail.updatedAt, vi)}
                  </dd>
                </div>
                <div className={draftStyles.receiptDlItem}>
                  <dt>{vi ? "Mã kết nối / Người tạo" : "Connection ID / Created by"}</dt>
                  <dd className={draftStyles.mono}>
                    {detail.id} · {detail.createdBy}
                  </dd>
                </div>
              </dl>

              {canWrite ? (
                <div className={subStyles.formActions}>
                  <button
                    type="button"
                    className={
                      detail.enabled
                        ? draftStyles.dangerButton
                        : draftStyles.primaryButton
                    }
                    disabled={!canMutateDetail}
                    onClick={() =>
                      setPendingConfirm({
                        kind: "toggle_status",
                        nextEnabled: !detail.enabled,
                      })
                    }
                  >
                    {detail.enabled
                      ? vi
                        ? "Tắt kết nối"
                        : "Disable connection"
                      : vi
                        ? "Bật lại kết nối"
                        : "Enable connection"}
                  </button>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    disabled={!canMutateDetail}
                    onClick={() => setPendingConfirm({ kind: "rotate_secret" })}
                  >
                    <KeyRound size={14} aria-hidden="true" />
                    {vi ? "Đổi secret" : "Rotate secret"}
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      <ActionConfirmDialog
        open={Boolean(pendingConfirm && detail)}
        titleId="wc-conn-confirm-title"
        descId="wc-conn-confirm-desc"
        title={
          pendingConfirm?.kind === "rotate_secret"
            ? vi
              ? "Xác nhận đổi secret kết nối WooCommerce"
              : "Confirm WooCommerce secret rotation"
            : pendingConfirm?.kind === "toggle_status" && !pendingConfirm.nextEnabled
              ? vi
                ? "Xác nhận tắt kết nối WooCommerce"
                : "Confirm disabling WooCommerce connection"
              : vi
                ? "Xác nhận bật lại kết nối WooCommerce"
                : "Confirm enabling WooCommerce connection"
        }
        prompt={
          pendingConfirm?.kind === "rotate_secret"
            ? vi
              ? `Đổi secret cho "${detail?.label ?? ""}" (v${detail?.version ?? 0})? Secret cũ sẽ ngừng hoạt động ngay lập tức và xóa trạng thái xác minh hiện tại; bạn phải cập nhật secret mới ở cả hai webhook Order created và Order updated phía WooCommerce.`
              : `Rotate secret for "${detail?.label ?? ""}" (v${detail?.version ?? 0})? The old secret stops working immediately and current verification clears; you must update both Order created and Order updated webhooks in WooCommerce.`
            : pendingConfirm?.kind === "toggle_status" && !pendingConfirm.nextEnabled
              ? vi
                ? `Tắt kết nối "${detail?.label ?? ""}" (v${detail?.version ?? 0})? Hệ thống sẽ từ chối ngay các ping và webhook mới từ cửa hàng này.`
                : `Disable "${detail?.label ?? ""}" (v${detail?.version ?? 0})? New pings and webhook deliveries from this shop will be rejected.`
              : vi
                ? `Bật lại kết nối "${detail?.label ?? ""}" (v${detail?.version ?? 0})?`
                : `Re-enable "${detail?.label ?? ""}" (v${detail?.version ?? 0})?`
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={
          pendingConfirm?.kind === "rotate_secret"
            ? vi
              ? "Xác nhận đổi secret"
              : "Rotate secret"
            : pendingConfirm?.kind === "toggle_status" && !pendingConfirm.nextEnabled
              ? vi
                ? "Tắt kết nối"
                : "Disable"
              : vi
                ? "Bật lại"
                : "Enable"
        }
        confirmingLabel={vi ? "Đang xử lý..." : "Processing..."}
        isSubmitting={isMutating}
        tone={
          pendingConfirm?.kind === "toggle_status" && !pendingConfirm.nextEnabled
            ? "danger"
            : "primary"
        }
        initialFocus="cancel"
        onCancel={() => {
          if (!isMutating) setPendingConfirm(null);
        }}
        onConfirm={() => void handleConfirmMutation()}
      />
    </div>
  );
}
