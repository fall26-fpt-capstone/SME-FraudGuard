"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { fetchMemberPage } from "@/services/members";
import {
  fetchEnterpriseAuditEvents,
  isWorkspaceServiceError,
} from "@/services/workspaces";
import type {
  EnterpriseAuditEvent,
  EnterpriseAuditEventPageResponse,
} from "@/types/workspace";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const PAGE_SIZE = 20;

export interface EnterpriseAuditEventsViewProps {
  readonly accountId: string;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadAuditEvents?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<EnterpriseAuditEventPageResponse>;
  readonly loadMemberNames?: (options?: {
    readonly signal?: AbortSignal;
  }) => Promise<Readonly<Record<string, string>>>;
}

function getAuditActionLabel(action: string, vi: boolean): string {
  const map: Record<string, readonly [string, string]> = {
    RULE_LIBRARY_CREATED: ["Tạo quy tắc thư viện", "Rule library item created"],
    RULE_LIBRARY_UPDATED: ["Cập nhật quy tắc thư viện", "Rule library item updated"],
    RULE_LIBRARY_DELETED: ["Xóa quy tắc thư viện", "Rule library item deleted"],
    RULE_ALERT_REVIEWED: ["Đánh dấu theo dõi cảnh báo", "Rule alert reviewed"],
    DETECTION_PROCESSED: ["Đánh giá giao dịch", "Transaction evaluated"],
    AI_RECOVERY_PROCESSED: ["Đánh giá lại sau phục hồi AI", "AI recovery evaluated"],
    IMPORT_COMPLETED: ["Nhập dữ liệu hoàn tất", "Data import completed"],
    IMPORT_FAILED: ["Nhập dữ liệu thất bại", "Data import failed"],
    ACCOUNT_PROVISIONED: ["Cấp tài khoản nhân sự", "Member account provisioned"],
    ADMINISTRATOR_REPLACED: ["Thay thế SME Admin", "SME Administrator replaced"],
    ACCOUNT_LOCKED: ["Khóa tài khoản nhân sự", "Member account locked"],
    ACCOUNT_UNLOCKED: ["Mở khóa tài khoản nhân sự", "Member account unlocked"],
    ACCOUNT_DELETED: ["Xóa tài khoản nhân sự", "Member account deleted"],
    ROLE_CHANGED: ["Đổi vai trò nhân sự", "Member role changed"],
    FIELD_PERMISSIONS_CHANGED: ["Cập nhật quyền xem trường", "Field permissions updated"],
    ENTERPRISE_REPORT_GENERATED: ["Tạo báo cáo doanh nghiệp", "Enterprise report generated"],
    ENTERPRISE_REPORT_EXPORTED: ["Xuất CSV báo cáo doanh nghiệp", "Enterprise report exported"],
    CASE_REPORT_EXPORTED: ["Xuất CSV báo cáo hồ sơ", "Case report exported"],
    ONBOARDING_DOCUMENT_UPLOADED: ["Tải lên tài liệu triển khai", "Onboarding document uploaded"],
    ONBOARDING_DOCUMENT_DOWNLOADED: ["Tải xuống tài liệu triển khai", "Onboarding document downloaded"],
    CASE_OPENED: ["Mở hồ sơ điều tra", "Investigation case opened"],
    INVESTIGATOR_ASSIGNED: ["Phân công Investigator", "Investigator assigned"],
    SELF_INVESTIGATION_STARTED: ["Operator tự đảm nhận điều tra", "Self-investigation started"],
    FINDINGS_SAVED: ["Lưu ghi nhận điều tra", "Investigation findings saved"],
    REPORT_SUBMITTED: ["Gửi báo cáo điều tra", "Investigation report submitted"],
    CASE_CLOSED: ["Đóng hồ sơ điều tra", "Investigation case closed"],
    ADDITIONAL_WORK_REQUESTED: ["Yêu cầu bổ sung điều tra", "Additional work requested"],
  };
  const hit = map[action];
  if (hit) return vi ? hit[0] : hit[1];
  return action;
}

function formatDateTime(value: string, vi: boolean): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString(vi ? "vi-VN" : "en-US");
}

async function defaultLoadMemberNames(options?: {
  readonly signal?: AbortSignal;
}): Promise<Readonly<Record<string, string>>> {
  const res = await fetchMemberPage("", 0, options?.signal);
  const map: Record<string, string> = {};
  for (const m of res.items) {
    map[m.id] = m.loginName;
  }
  return map;
}

export function EnterpriseAuditEventsView({
  accountId,
  onSessionExpired,
  onUnauthenticated,
  loadAuditEvents = fetchEnterpriseAuditEvents,
  loadMemberNames = defaultLoadMemberNames,
}: EnterpriseAuditEventsViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [page, setPage] = useState(0);
  const [nonce, setNonce] = useState(0);
  const [data, setData] = useState<EnterpriseAuditEventPageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actorNames, setActorNames] = useState<Readonly<Record<string, string>>>({});
  const [pageFilter, setPageFilter] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<EnterpriseAuditEvent | null>(null);

  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;

  const closeDetail = useCallback(() => setSelectedEvent(null), []);
  const detailRef = useDialogFocus(Boolean(selectedEvent), closeDetail);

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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
    seqRef.current += 1;
    setPage(0);
    setData(null);
    setError("");
    setActorNames({});
    setSelectedEvent(null);
    setPageFilter("");
  }, [accountId]);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setLoading(true);
    setError("");

    void loadAuditEvents(page, PAGE_SIZE, { signal: controller.signal })
      .then((res) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setData(res);
        setLoading(false);
      })
      .catch((cause) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setLoading(false);
        if (handleAuth(cause)) return;
        setError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải nhật ký kiểm toán doanh nghiệp."
              : "Unable to load enterprise audit events.",
        );
      });

    void loadMemberNames({ signal: controller.signal })
      .then((names) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setActorNames(names);
      })
      .catch(() => {
        // Optional lookup; fall back to UUID cleanly
      });

    return () => {
      controller.abort();
    };
  }, [accountId, page, nonce, loadAuditEvents, loadMemberNames, handleAuth, vi]);

  const formatActor = useCallback(
    (actorId: string | null, compact = false): string => {
      if (!actorId) return vi ? "Hệ thống" : "System";
      const resolved = actorNames[actorId];
      if (resolved) return compact ? resolved : `${resolved} (${actorId})`;
      return compact ? `${actorId.slice(0, 8)}...` : actorId;
    },
    [actorNames, vi],
  );

  const visibleItems = useMemo(() => {
    const items = data?.items ?? [];
    const q = pageFilter.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const actionLabel = getAuditActionLabel(item.action, vi).toLowerCase();
      const actorText = formatActor(item.actorId).toLowerCase();
      const obj = (item.objectId ?? "").toLowerCase();
      return (
        item.action.toLowerCase().includes(q) ||
        actionLabel.includes(q) ||
        actorText.includes(q) ||
        obj.includes(q)
      );
    });
  }, [data, pageFilter, vi, formatActor]);

  return (
    <div className={subStyles.container} data-testid="enterprise-audit-events-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Nhật ký hoạt động doanh nghiệp" : "Enterprise audit trail"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Danh sách chỉ đọc các sự kiện kiểm toán trong phạm vi doanh nghiệp hiện tại (theo phiên SME Admin)."
              : "Read-only audit events scoped to the authenticated SME Admin's enterprise."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            disabled={loading}
            onClick={() => setNonce((n) => n + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />{" "}
            {vi ? "Làm mới" : "Refresh"}
          </button>
        </div>
      </div>

      {error ? (
        <div className={draftStyles.bannerError} role="alert">
          <span>{error}</span>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setNonce((n) => n + 1)}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionToolbar}>
          <div className={draftStyles.formField} style={{ flex: "1 1 320px" }}>
            <label className={draftStyles.formLabel} htmlFor="audit-page-filter">
              {vi
                ? "Lọc nhanh trên trang hiện tại (chỉ lọc các dòng đã tải ở trang này)"
                : "Filter current page (applies to loaded page only)"}
            </label>
            <input
              id="audit-page-filter"
              className={draftStyles.input}
              value={pageFilter}
              onChange={(e) => setPageFilter(e.target.value)}
              placeholder={
                vi ? "Nhập tên sự kiện, người thực hiện hoặc mã đối tượng..." : "Search action, actor, or ID..."
              }
            />
          </div>
        </div>

        {loading && !data ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Đang tải nhật ký..." : "Loading audit events..."}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Chưa có sự kiện nào phù hợp." : "No audit events found."}
          </div>
        ) : (
          <div className={draftStyles.tableWrap}>
            <table className={draftStyles.table}>
              <thead>
                <tr>
                  <th>{vi ? "STT" : "#"}</th>
                  <th>{vi ? "Sự kiện" : "Event"}</th>
                  <th>{vi ? "Người thực hiện" : "Actor"}</th>
                  <th>{vi ? "Đối tượng" : "Object"}</th>
                  <th>{vi ? "Thời gian" : "Occurred at"}</th>
                  <th>{vi ? "Chi tiết" : "Details"}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item, idx) => (
                  <tr key={item.id}>
                    <td>
                      {pageFilter.trim()
                        ? idx + 1
                        : (data?.page ?? 0) * (data?.size || PAGE_SIZE) + idx + 1}
                    </td>
                    <td>
                      <div>
                        <strong>{getAuditActionLabel(item.action, vi)}</strong>
                      </div>
                      <div className={draftStyles.fieldHint}>{item.action}</div>
                    </td>
                    <td title={item.actorId || undefined}>
                      {formatActor(item.actorId, true)}
                    </td>
                    <td className={draftStyles.mono} title={item.objectId || undefined}>
                      {item.objectId ? `${item.objectId.slice(0, 8)}...` : "-"}
                    </td>
                    <td>{formatDateTime(item.occurredAt, vi)}</td>
                    <td>
                      <DetailAction
                        ariaLabel={
                          vi
                            ? `Xem chi tiết sự kiện ${item.action} ${item.id}`
                            : `View audit event ${item.action} ${item.id}`
                        }
                        onClick={() => setSelectedEvent(item)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.totalPages > 1 ? (
          <div className={draftStyles.paginationRow}>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              disabled={loading || data.page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              {vi ? "Trang trước" : "Previous"}
            </button>
            <span className={draftStyles.mutedText}>
              {vi
                ? `Trang ${data.page + 1} / ${data.totalPages} (${data.totalElements} sự kiện)`
                : `Page ${data.page + 1} / ${data.totalPages} (${data.totalElements} total)`}
            </span>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              disabled={loading || data.page + 1 >= data.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {vi ? "Trang sau" : "Next"}
            </button>
          </div>
        ) : null}
      </section>

      {selectedEvent ? (
        <div
          className={draftStyles.releaseBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDetail();
          }}
        >
          <section
            ref={detailRef}
            className={draftStyles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-detail-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="audit-detail-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Chi tiết sự kiện kiểm toán" : "Audit event details"}
              </h2>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={closeDetail}
                aria-label={vi ? "Đóng" : "Close"}
              >
                <X size={16} aria-hidden="true" /> {vi ? "Đóng" : "Close"}
              </button>
            </div>
            <div className={draftStyles.releaseDialogBody}>
              <div className={draftStyles.sectionCard}>
                <dl className={draftStyles.receiptDl}>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Sự kiện" : "Event"}</dt>
                    <dd>{getAuditActionLabel(selectedEvent.action, vi)}</dd>
                  </div>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Mã hành động" : "Action code"}</dt>
                    <dd className={draftStyles.mono}>{selectedEvent.action}</dd>
                  </div>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Người thực hiện" : "Actor"}</dt>
                    <dd>{formatActor(selectedEvent.actorId, false)}</dd>
                  </div>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Thời gian" : "Occurred at"}</dt>
                    <dd>{formatDateTime(selectedEvent.occurredAt, vi)}</dd>
                  </div>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Mã sự kiện" : "Event ID"}</dt>
                    <dd className={draftStyles.mono}>{selectedEvent.id}</dd>
                  </div>
                  <div className={draftStyles.receiptDlItem}>
                    <dt>{vi ? "Mã đối tượng" : "Object ID"}</dt>
                    <dd className={draftStyles.mono}>{selectedEvent.objectId || "-"}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
