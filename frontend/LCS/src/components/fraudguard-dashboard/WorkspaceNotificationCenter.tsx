"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Mail, RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  fetchWorkspaceNotificationEmail,
  fetchWorkspaceNotifications,
  isWorkspaceServiceError,
  markWorkspaceNotificationRead,
  retryWorkspaceNotificationEmail,
  validateWorkspaceId,
} from "@/services/workspaces";
import type {
  WorkspaceEmailDelivery,
  WorkspaceEmailRetryPayload,
  WorkspaceNotification,
  WorkspaceNotificationPageResponse,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./SecurityDashboard.module.css";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const PAGE_SIZE = 20;

const CASE_NOTIFICATION_KINDS = new Set([
  "CASE_OPENED",
  "INVESTIGATOR_ASSIGNED",
  "SELF_INVESTIGATION_STARTED",
  "FINDINGS_SAVED",
  "REPORT_SUBMITTED",
  "CASE_CLOSED",
  "ADDITIONAL_WORK_REQUESTED",
]);

export interface WorkspaceNotificationCenterProps {
  readonly accountId: string;
  readonly viewerRole: string;
  readonly theme?: "dark" | "light";
  readonly onNavigateToAlert?: (alertId: string) => void;
  readonly onNavigateToCase?: (caseId: string) => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadNotifications?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceNotificationPageResponse>;
  readonly markRead?: (
    notificationId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceNotification>;
  readonly loadEmailDelivery?: (
    notificationId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceEmailDelivery>;
  readonly retryEmailDelivery?: (
    notificationId: string,
    payload: WorkspaceEmailRetryPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceEmailDelivery>;
}

function getNotificationKindLabel(kind: string, vi: boolean): string {
  switch (kind) {
    case "ALERT_CREATED":
      return vi ? "Cảnh báo gian lận mới" : "New fraud alert created";
    case "CASE_OPENED":
      return vi ? "Hồ sơ điều tra mới mở" : "Investigation case opened";
    case "INVESTIGATOR_ASSIGNED":
      return vi ? "Được phân công điều tra hồ sơ" : "Assigned to investigation case";
    case "SELF_INVESTIGATION_STARTED":
      return vi ? "Operator tự đảm nhận điều tra" : "Self-investigation started";
    case "FINDINGS_SAVED":
      return vi ? "Cập nhật ghi nhận điều tra" : "Investigation findings saved";
    case "REPORT_SUBMITTED":
      return vi ? "Đã gửi báo cáo điều tra chờ duyệt" : "Investigation report submitted for review";
    case "CASE_CLOSED":
      return vi ? "Hồ sơ điều tra đã đóng" : "Investigation case closed";
    case "ADDITIONAL_WORK_REQUESTED":
      return vi ? "Yêu cầu bổ sung báo cáo điều tra" : "Additional investigation work requested";
    default:
      return vi ? "Thông báo hệ thống" : "System notification";
  }
}

function getEmailStatusLabel(status: string, vi: boolean): string {
  switch (status) {
    case "PENDING":
      return vi ? "Đang chờ gửi" : "Pending dispatch";
    case "RETRY":
      return vi ? "Đang chờ thử lại tự động" : "Scheduled for automatic retry";
    case "SUBMITTED":
      return vi
        ? "Đã bàn giao cho máy chủ email (SMTP)"
        : "Submitted to mail server (SMTP)";
    case "FAILED":
      return vi ? "Gửi thất bại" : "Delivery failed";
    case "CANCELLED":
      return vi ? "Đã hủy gửi" : "Delivery cancelled";
    default:
      return status;
  }
}

function getEmailStatusBadgeClass(status: string): string {
  if (status === "SUBMITTED") return draftStyles.badgeEnabled;
  if (status === "FAILED") return draftStyles.badgeFail;
  if (status === "CANCELLED") return draftStyles.badgeDisabled;
  return draftStyles.badgeSensitive;
}

function getEmailFailureDescription(code: string | null, vi: boolean): string {
  if (!code) return "";
  switch (code) {
    case "DELIVERY_FAILED":
      return vi
        ? "Máy chủ không thể bàn giao email (tính năng gửi email có thể chưa cấu hình hoặc kết nối SMTP thất bại)."
        : "Mail server submission failed (email delivery may be disabled or SMTP connection failed).";
    case "RECIPIENT_UNAVAILABLE":
      return vi
        ? "Người nhận không khả dụng (tài khoản bị khóa hoặc chưa hoàn tất đặt mật khẩu)."
        : "Recipient unavailable (account disabled or password setup pending).";
    default:
      return code;
  }
}

function formatDateTime(value: string | null | undefined, vi: boolean): string {
  if (!value) return "-";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatRelativeTime(value: string, vi: boolean): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  const diffSec = Math.round((Date.now() - ms) / 1000);
  if (diffSec < 60) return vi ? "Vừa xong" : "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return vi ? `${diffMin} phút trước` : `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return vi ? `${diffHour} giờ trước` : `${diffHour}h ago`;
  return formatDateTime(value, vi);
}

export function WorkspaceNotificationCenter({
  accountId,
  viewerRole,
  theme = "light",
  onNavigateToAlert,
  onNavigateToCase,
  onSessionExpired,
  onUnauthenticated,
  loadNotifications = fetchWorkspaceNotifications,
  markRead = markWorkspaceNotificationRead,
  loadEmailDelivery = fetchWorkspaceNotificationEmail,
  retryEmailDelivery = retryWorkspaceNotificationEmail,
}: WorkspaceNotificationCenterProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [listNonce, setListNonce] = useState(0);
  const [pageData, setPageData] = useState<WorkspaceNotificationPageResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [readBusyId, setReadBusyId] = useState<string | null>(null);
  const [readError, setReadError] = useState("");

  const [emailLoading, setEmailLoading] = useState(false);
  const [emailData, setEmailData] = useState<WorkspaceEmailDelivery | null>(null);
  const [emailMissing, setEmailMissing] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailNonce, setEmailNonce] = useState(0);

  const [retryConfirmOpen, setRetryConfirmOpen] = useState(false);
  const [retrySubmitting, setRetrySubmitting] = useState(false);
  const [retryError, setRetryError] = useState("");
  const [retryConflict, setRetryConflict] = useState(false);
  const [retrySuccess, setRetrySuccess] = useState("");

  const mountedRef = useRef(true);
  const listAbortRef = useRef<AbortController | null>(null);
  const emailAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const emailSeqRef = useRef(0);
  const openRef = useRef(open);
  openRef.current = open;
  const activeSelectedIdRef = useRef<string | null>(selectedId);
  activeSelectedIdRef.current = selectedId;

  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;

  const handleAuth = useCallback((cause: unknown): boolean => {
    if (!isWorkspaceServiceError(cause)) return false;
    if (cause.status === 401) {
      onUnauthenticatedRef.current?.();
      return true;
    }
    if (cause.status === 403 && cause.code === "SESSION_EXPIRED") {
      onSessionExpiredRef.current?.();
      return true;
    }
    return false;
  }, []);

  const closeModal = useCallback(() => {
    if (retryConfirmOpen) return;
    emailAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    emailSeqRef.current += 1;
    setOpen(false);
    setSelectedId(null);
    setEmailData(null);
    setEmailMissing(false);
    setEmailError("");
    setReadError("");
    setRetryConfirmOpen(false);
    setRetryError("");
    setRetryConflict(false);
    setRetrySuccess("");
  }, [retryConfirmOpen]);

  const modalRef = useDialogFocus(open && !retryConfirmOpen, closeModal);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listAbortRef.current?.abort();
      emailAbortRef.current?.abort();
      mutateAbortRef.current?.abort();
    };
  }, []);

  // Reset state cleanly when authenticated account changes
  useEffect(() => {
    listAbortRef.current?.abort();
    emailAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    listSeqRef.current += 1;
    emailSeqRef.current += 1;
    setOpen(false);
    setPage(0);
    setPageData(null);
    setListError("");
    setSelectedId(null);
    setEmailData(null);
    setEmailMissing(false);
    setEmailError("");
    setReadError("");
    setRetryConfirmOpen(false);
    setRetryError("");
    setRetryConflict(false);
    setRetrySuccess("");
  }, [accountId]);

  useEffect(() => {
    if (typeof loadNotifications !== "function") {
      setListLoading(false);
      return;
    }
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    setListLoading(true);
    setListError("");

    void loadNotifications(page, PAGE_SIZE, { signal: controller.signal })
      .then((res) => {
        if (!mountedRef.current || controller.signal.aborted || listSeqRef.current !== seq) {
          return;
        }
        setPageData(res);
        setListLoading(false);
      })
      .catch((cause) => {
        if (!mountedRef.current || controller.signal.aborted || listSeqRef.current !== seq) {
          return;
        }
        setListLoading(false);
        if (handleAuth(cause)) return;
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách thông báo."
              : "Unable to load notifications.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, page, listNonce, loadNotifications, handleAuth, vi]);

  useEffect(() => {
    if (!open || !selectedId) return;
    emailAbortRef.current?.abort();
    const controller = new AbortController();
    emailAbortRef.current = controller;
    const seq = emailSeqRef.current + 1;
    emailSeqRef.current = seq;
    const targetId = selectedId;

    setEmailLoading(true);
    setEmailData(null);
    setEmailMissing(false);
    setEmailError("");
    setRetryError("");
    setRetryConflict(false);

    void loadEmailDelivery(targetId, { signal: controller.signal })
      .then((delivery) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          !openRef.current ||
          emailSeqRef.current !== seq ||
          activeSelectedIdRef.current !== targetId
        ) {
          return;
        }
        setEmailData(delivery);
        setEmailLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          !openRef.current ||
          emailSeqRef.current !== seq ||
          activeSelectedIdRef.current !== targetId
        ) {
          return;
        }
        setEmailLoading(false);
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 404) {
          setEmailMissing(true);
          return;
        }
        setEmailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải trạng thái gửi email."
              : "Unable to load email delivery status.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [open, selectedId, emailNonce, loadEmailDelivery, handleAuth, vi]);

  const items = pageData?.items ?? [];
  const selectedItem = items.find((item) => item.id === selectedId) ?? null;
  const unreadOnPage = items.filter((item) => item.readAt === null).length;
  const singlePageOnly = (pageData?.totalPages ?? 0) <= 1;

  async function handleMarkRead(notification: WorkspaceNotification) {
    if (notification.readAt !== null || readBusyId === notification.id) return;
    setReadBusyId(notification.id);
    setReadError("");
    try {
      const updated = await markRead(notification.id);
      if (!mountedRef.current) return;
      setPageData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
            }
          : prev,
      );
    } catch (cause) {
      if (!mountedRef.current) return;
      if (handleAuth(cause)) return;
      setReadError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể đánh dấu thông báo đã đọc."
            : "Unable to mark notification as read.",
      );
    } finally {
      if (mountedRef.current) setReadBusyId(null);
    }
  }

  function handleSelectNotification(notification: WorkspaceNotification) {
    setSelectedId(notification.id);
    setReadError("");
    setRetrySuccess("");
    if (notification.readAt === null) {
      void handleMarkRead(notification);
    }
  }

  async function handleConfirmRetry() {
    if (!selectedId || !emailData || retrySubmitting) return;
    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    const targetId = selectedId;

    setRetrySubmitting(true);
    setRetryError("");
    setRetrySuccess("");

    try {
      const updated = await retryEmailDelivery(
        targetId,
        { version: emailData.version },
        { signal: controller.signal },
      );
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        !openRef.current ||
        activeSelectedIdRef.current !== targetId
      ) {
        return;
      }
      setRetryConfirmOpen(false);
      setEmailData(updated);
      setRetryConflict(false);
      setRetrySuccess(
        vi
          ? "Đã đưa yêu cầu gửi lại email vào hàng đợi xử lý."
          : "Email delivery retry queued.",
      );
      setEmailNonce((n) => n + 1);
    } catch (cause) {
      if (!mountedRef.current || controller.signal.aborted) return;
      if (handleAuth(cause)) return;
      setRetryConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setRetryConflict(true);
        setRetryError(
          vi
            ? "Trạng thái gửi email đã thay đổi trên máy chủ (409). Vui lòng tải lại trạng thái email trước khi thử lại."
            : "Email delivery state changed on server (409). Reload email status before retrying.",
        );
      } else {
        setRetryError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể gửi lại yêu cầu email."
              : "Unable to retry email delivery.",
        );
      }
    } finally {
      if (mountedRef.current) setRetrySubmitting(false);
    }
  }

  function handleOpenAlert(notification: WorkspaceNotification) {
    if (!onNavigateToAlert) return;
    if (notification.readAt === null) {
      void handleMarkRead(notification);
    }
    closeModal();
    onNavigateToAlert(notification.referenceId);
  }

  function handleOpenCase(notification: WorkspaceNotification) {
    if (!onNavigateToCase) return;
    const validCaseId = validateWorkspaceId(notification.referenceId);
    if (!validCaseId) return;
    closeModal();
    onNavigateToCase(validCaseId);
  }

  const bellAriaLabel = singlePageOnly
    ? vi
      ? `Thông báo: ${unreadOnPage} chưa đọc`
      : `Notifications: ${unreadOnPage} unread`
    : vi
      ? unreadOnPage > 0
        ? "Thông báo: có mục chưa đọc trên trang hiện tại"
        : "Thông báo"
      : unreadOnPage > 0
        ? "Notifications: unread items on current page"
        : "Notifications";

  const canOpenAlertTarget =
    selectedItem?.kind === "ALERT_CREATED" &&
    Boolean(onNavigateToAlert) &&
    (viewerRole === "OPERATOR" || viewerRole === "SME_ADMIN");

  const isCaseNotification = Boolean(
    selectedItem && CASE_NOTIFICATION_KINDS.has(selectedItem.kind),
  );
  const validCaseReferenceId =
    isCaseNotification && selectedItem
      ? validateWorkspaceId(selectedItem.referenceId)
      : null;
  const canOpenCaseTarget =
    isCaseNotification &&
    Boolean(validCaseReferenceId) &&
    Boolean(onNavigateToCase) &&
    (viewerRole === "OPERATOR" ||
      viewerRole === "INVESTIGATOR" ||
      viewerRole === "SME_ADMIN");

  const dialogContent = open ? (
    <div
      data-theme={theme}
      className={draftStyles.releaseBackdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <section
        ref={modalRef}
        className={draftStyles.releaseDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-notifications-title"
        tabIndex={-1}
      >
        <div className={draftStyles.releaseDialogHeader}>
          <div>
            <h2 id="workspace-notifications-title" className={draftStyles.sectionTitle}>
              {vi ? "Thông báo & trạng thái gửi email" : "Notifications & email delivery"}
            </h2>
            {pageData ? (
              <div className={draftStyles.mutedText}>
                {singlePageOnly
                  ? vi
                    ? `${unreadOnPage} chưa đọc / ${pageData.totalElements} thông báo`
                    : `${unreadOnPage} unread / ${pageData.totalElements} total`
                  : vi
                    ? `Trang ${pageData.page + 1}: ${unreadOnPage} chưa đọc · Tổng ${pageData.totalElements} thông báo`
                    : `Page ${pageData.page + 1}: ${unreadOnPage} unread · ${pageData.totalElements} total`}
              </div>
            ) : null}
          </div>
          <div className={subStyles.formActions}>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              disabled={listLoading}
              onClick={() => setListNonce((n) => n + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />{" "}
              {vi ? "Làm mới" : "Refresh"}
            </button>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              onClick={closeModal}
              aria-label={vi ? "Đóng" : "Close"}
            >
              <X size={16} aria-hidden="true" />{" "}
              {vi ? "Đóng" : "Close"}
            </button>
          </div>
        </div>

        <div className={draftStyles.releaseDialogBody}>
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

          {readError ? (
            <div className={draftStyles.bannerError} role="alert">
              {readError}
            </div>
          ) : null}

          <div className={draftStyles.sectionCard}>
            <h3 className={draftStyles.sectionTitle}>
              {vi ? "Danh sách thông báo" : "Notification list"}
            </h3>

            {listLoading && !pageData ? (
              <div className={draftStyles.mutedText}>
                {vi ? "Đang tải thông báo..." : "Loading notifications..."}
              </div>
            ) : items.length === 0 ? (
              <div className={draftStyles.mutedText}>
                {vi ? "Bạn chưa có thông báo nào." : "You have no notifications."}
              </div>
            ) : (
              <ul className={draftStyles.rulesList}>
                {items.map((item) => {
                  const isUnread = item.readAt === null;
                  const isSelected = item.id === selectedId;
                  const label = getNotificationKindLabel(item.kind, vi);
                  return (
                    <li
                      key={item.id}
                      className={draftStyles.ruleCard}
                      style={
                        isSelected
                          ? { borderColor: "var(--security-blue)" }
                          : undefined
                      }
                    >
                      <div className={draftStyles.ruleHeader}>
                        <div>
                          <strong>{label}</strong>
                          <div className={draftStyles.mutedText}>
                            <time dateTime={item.createdAt}>
                              {formatRelativeTime(item.createdAt, vi)}
                            </time>
                            {" · "}
                            {formatDateTime(item.createdAt, vi)}
                          </div>
                        </div>
                        <span
                          className={
                            isUnread ? draftStyles.badgeSensitive : draftStyles.badgeEnabled
                          }
                        >
                          {isUnread
                            ? vi
                              ? "Chưa đọc"
                              : "Unread"
                            : vi
                              ? "Đã đọc"
                              : "Read"}
                        </span>
                      </div>

                      <div className={subStyles.formActions}>
                        <DetailAction
                          ariaLabel={
                            vi
                              ? `Xem chi tiết thông báo ${label} ${item.id}`
                              : `View notification details ${label} ${item.id}`
                          }
                          onClick={() => handleSelectNotification(item)}
                        />
                        {isUnread ? (
                          <button
                            type="button"
                            className={draftStyles.secondaryButton}
                            disabled={readBusyId === item.id}
                            onClick={() => void handleMarkRead(item)}
                          >
                            {readBusyId === item.id
                              ? vi
                                ? "Đang cập nhật..."
                                : "Updating..."
                              : vi
                                ? "Đánh dấu đã đọc"
                                : "Mark as read"}
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {pageData && pageData.totalPages > 1 ? (
              <div className={subStyles.formActions}>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={listLoading || pageData.page <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  {vi ? "Trang trước" : "Previous"}
                </button>
                <span className={draftStyles.mutedText}>
                  {vi
                    ? `Trang ${pageData.page + 1} / ${pageData.totalPages}`
                    : `Page ${pageData.page + 1} / ${pageData.totalPages}`}
                </span>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={listLoading || pageData.page + 1 >= pageData.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {vi ? "Trang sau" : "Next"}
                </button>
              </div>
            ) : null}
          </div>

          {selectedItem ? (
            <>
              <div className={draftStyles.sectionCard}>
                <h3 className={draftStyles.sectionTitle}>
                  {vi ? "Chi tiết thông báo" : "Notification details"}
                </h3>
                <div className={draftStyles.mutedText}>
                  <strong>{getNotificationKindLabel(selectedItem.kind, vi)}</strong> ({selectedItem.kind})
                </div>
                <div className={draftStyles.mutedText}>
                  {vi ? "Mã thông báo" : "Notification ID"}:{" "}
                  <span className={draftStyles.mono}>{selectedItem.id}</span>
                </div>
                <div className={draftStyles.mutedText}>
                  {vi ? "Mã tham chiếu" : "Reference ID"}:{" "}
                  <span className={draftStyles.mono}>{selectedItem.referenceId}</span>
                </div>
                <div className={draftStyles.mutedText}>
                  {vi ? "Tạo lúc" : "Created at"}: {formatDateTime(selectedItem.createdAt, vi)}
                </div>
                <div className={draftStyles.mutedText}>
                  {vi ? "Trạng thái đọc thông báo" : "Notification read status"}:{" "}
                  {selectedItem.readAt
                    ? vi
                      ? `Đã đọc lúc ${formatDateTime(selectedItem.readAt, vi)}`
                      : `Read at ${formatDateTime(selectedItem.readAt, vi)}`
                    : vi
                      ? "Chưa đọc"
                      : "Unread"}
                </div>

                {canOpenAlertTarget ? (
                  <div className={subStyles.formActions}>
                    <button
                      type="button"
                      className={draftStyles.primaryButton}
                      onClick={() => handleOpenAlert(selectedItem)}
                    >
                      {vi ? "Mở cảnh báo liên quan" : "Open related alert"}
                    </button>
                  </div>
                ) : canOpenCaseTarget ? (
                  <div className={subStyles.formActions}>
                    <button
                      type="button"
                      className={draftStyles.primaryButton}
                      onClick={() => handleOpenCase(selectedItem)}
                    >
                      {vi ? "Mở hồ sơ liên quan" : "Open related case"}
                    </button>
                  </div>
                ) : isCaseNotification && !validCaseReferenceId ? (
                  <div className={draftStyles.bannerInfo}>
                    {vi
                      ? "Mã hồ sơ đính kèm thông báo không hợp lệ."
                      : "The case reference ID on this notification is invalid."}
                  </div>
                ) : isCaseNotification ? (
                  <div className={draftStyles.bannerInfo}>
                    {vi
                      ? "Vai trò hiện tại không có quyền mở màn hình hồ sơ điều tra."
                      : "Your current role cannot open the investigation cases screen."}
                  </div>
                ) : selectedItem.kind !== "ALERT_CREATED" ? (
                  <div className={draftStyles.bannerInfo}>
                    {vi
                      ? "Thông báo này chưa có màn hình đích tương ứng."
                      : "No destination screen is configured for this notification type yet."}
                  </div>
                ) : null}
              </div>

              <div className={draftStyles.sectionCard}>
                <div className={draftStyles.ruleHeader}>
                  <h3 className={draftStyles.sectionTitle}>
                    <Mail size={15} aria-hidden="true" />{" "}
                    {vi ? "Trạng thái gửi email" : "Email delivery status"}
                  </h3>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    disabled={emailLoading}
                    onClick={() => setEmailNonce((n) => n + 1)}
                  >
                    {vi ? "Tải lại trạng thái email" : "Reload email status"}
                  </button>
                </div>

                <div className={draftStyles.mutedText}>
                  {vi
                    ? "Trạng thái đọc thông báo trên hệ thống độc lập với trạng thái gửi email thông báo."
                    : "In-app notification read status is independent from email delivery status."}
                </div>

                {emailLoading ? (
                  <div className={draftStyles.mutedText}>
                    {vi ? "Đang tải trạng thái gửi email..." : "Loading email delivery status..."}
                  </div>
                ) : emailError ? (
                  <div className={draftStyles.bannerError} role="alert">
                    <span>{emailError}</span>
                    <button
                      type="button"
                      className={draftStyles.secondaryButton}
                      onClick={() => setEmailNonce((n) => n + 1)}
                    >
                      {vi ? "Thử lại" : "Retry"}
                    </button>
                  </div>
                ) : emailMissing ? (
                  <div className={draftStyles.bannerInfo}>
                    {vi
                      ? "Thông báo này chưa có bản ghi gửi email hoặc tính năng gửi email chưa được tạo cho mục này."
                      : "No email delivery record exists for this notification."}
                  </div>
                ) : emailData ? (
                  <>
                    <div className={draftStyles.ruleHeader}>
                      <span className={getEmailStatusBadgeClass(emailData.status)}>
                        {getEmailStatusLabel(emailData.status, vi)}
                      </span>
                      <span className={draftStyles.mutedText}>
                        {vi ? "Số lần thử" : "Attempts"}: {emailData.attempts}
                      </span>
                    </div>

                    {emailData.status === "SUBMITTED" ? (
                      <div className={draftStyles.bannerSuccess}>
                        {vi
                          ? "Máy chủ ứng dụng đã bàn giao email cho máy chủ SMTP thành công. Trạng thái này chỉ xác nhận đã gửi tới máy chủ thư, không bảo đảm hộp thư đến của người nhận."
                          : "The backend handed off this message to the SMTP server. This confirms SMTP submission only, not final inbox delivery."}
                      </div>
                    ) : null}

                    {emailData.submittedAt ? (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Thời điểm bàn giao SMTP" : "Submitted at"}:{" "}
                        {formatDateTime(emailData.submittedAt, vi)}
                      </div>
                    ) : null}

                    {emailData.nextAttemptAt ? (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Lần thử tiếp theo" : "Next attempt at"}:{" "}
                        {formatDateTime(emailData.nextAttemptAt, vi)}
                      </div>
                    ) : null}

                    {emailData.failureCode ? (
                      <div className={draftStyles.bannerWarning}>
                        {vi ? "Mã lỗi" : "Failure code"}: {emailData.failureCode}
                        {": "}
                        {getEmailFailureDescription(emailData.failureCode, vi)}
                      </div>
                    ) : null}

                    {retrySuccess ? (
                      <div className={draftStyles.bannerSuccess}>{retrySuccess}</div>
                    ) : null}

                    {retryError ? (
                      <div className={draftStyles.bannerError} role="alert">
                        {retryError}
                      </div>
                    ) : null}

                    {emailData.status === "FAILED" ? (
                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.primaryButton}
                          disabled={retrySubmitting || retryConflict || emailLoading}
                          onClick={() => setRetryConfirmOpen(true)}
                        >
                          {vi ? "Gửi lại email" : "Retry email"}
                        </button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </section>
    </div>
  ) : null;

  const confirmDialogNode = (
    <div data-theme={theme}>
      <ActionConfirmDialog
        open={retryConfirmOpen}
        titleId="notification-email-retry-title"
        descId="notification-email-retry-desc"
        title={vi ? "Xác nhận gửi lại email" : "Confirm email retry"}
        prompt={
          vi
            ? "Gửi yêu cầu thử gửi lại email thông báo này về máy chủ? Thao tác chỉ hợp lệ khi bản ghi đang ở trạng thái thất bại và đúng phiên bản hiện tại."
            : "Queue a retry for this failed email notification using its current server version?"
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận gửi lại" : "Confirm retry"}
        confirmingLabel={vi ? "Đang gửi yêu cầu..." : "Submitting..."}
        isSubmitting={retrySubmitting}
        onCancel={() => {
          if (!retrySubmitting) setRetryConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmRetry()}
      />
    </div>
  );

  const portalContent =
    open || retryConfirmOpen ? (
      <>
        {dialogContent}
        {confirmDialogNode}
      </>
    ) : null;

  return (
    <>
      <button
        type="button"
        className={styles.button}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={bellAriaLabel}
        onClick={() => setOpen(true)}
      >
        <Bell size={17} aria-hidden="true" />
        {singlePageOnly && unreadOnPage > 0 ? (
          <span>{unreadOnPage}</span>
        ) : !singlePageOnly && unreadOnPage > 0 ? (
          <span aria-hidden="true">*</span>
        ) : null}
      </button>

      {portalContent && typeof document !== "undefined"
        ? createPortal(portalContent, document.body)
        : portalContent}
    </>
  );
}
