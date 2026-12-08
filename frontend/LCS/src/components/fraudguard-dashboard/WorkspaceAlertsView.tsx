"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  createWorkspaceCase,
  fetchWorkspaceAlertDetail,
  fetchWorkspaceAlertReviewHistory,
  fetchWorkspaceAlerts,
  fetchWorkspaceTransactionDetail,
  isWorkspaceServiceError,
  MAX_CASE_NOTE_LENGTH,
  MAX_CASE_TITLE_LENGTH,
  reviewWorkspaceRuleAlert,
} from "@/services/workspaces";
import type {
  WorkspaceAlertReviewHistoryPageResponse,
  WorkspaceAlertReviewPayload,
  WorkspaceCaseCreatePayload,
  WorkspaceDetectionAlert,
  WorkspaceDetectionAlertPageResponse,
  WorkspaceInvestigationCase,
  WorkspaceTransactionDetail,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

export interface WorkspaceAlertsViewProps {
  readonly viewerRole: "OPERATOR" | "SME_ADMIN";
  readonly initialSelectedAlertId?: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly onCaseCreated?: (created: WorkspaceInvestigationCase) => void;
  readonly submitCreateCase?: (
    payload: WorkspaceCaseCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
  readonly loadAlerts?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDetectionAlertPageResponse>;
  readonly loadAlertDetail?: (
    alertId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDetectionAlert>;
  readonly loadReviewHistory?: (
    alertId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceAlertReviewHistoryPageResponse>;
  readonly loadTransactionDetail?: (
    transactionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionDetail>;
  readonly submitReview?: (
    alertId: string,
    payload: WorkspaceAlertReviewPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDetectionAlert>;
}

const ALERTS_PAGE_SIZE = 20;

function formatDateTime(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa có" : "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatExpectedValue(value: unknown, vi: boolean): string {
  if (value === "[REDACTED]") {
    return vi ? "[Đã che dữ liệu nhạy cảm]" : "[REDACTED]";
  }
  if (value === null || value === undefined) {
    return vi ? "Không có" : "None";
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  return String(value);
}

function getSourceLabel(
  source: string,
  attemptSource: string | null,
  vi: boolean,
): string {
  if (attemptSource === "RULE_FALLBACK") {
    return vi ? "Quy tắc (dự phòng AI)" : "Rule (AI fallback)";
  }
  if (source === "AI") {
    return "AI";
  }
  if (source === "RULE") {
    return vi ? "Quy tắc" : "Rule";
  }
  return source;
}

export function WorkspaceAlertsView({
  viewerRole,
  initialSelectedAlertId = null,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  onCaseCreated,
  submitCreateCase = createWorkspaceCase,
  loadAlerts = fetchWorkspaceAlerts,
  loadAlertDetail = fetchWorkspaceAlertDetail,
  loadReviewHistory = fetchWorkspaceAlertReviewHistory,
  loadTransactionDetail = fetchWorkspaceTransactionDetail,
  submitReview = reviewWorkspaceRuleAlert,
}: WorkspaceAlertsViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [page, setPage] = useState(0);
  const [alertsData, setAlertsData] =
    useState<WorkspaceDetectionAlertPageResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [listNonce, setListNonce] = useState(0);

  const [sourceFilter, setSourceFilter] = useState<"ALL" | "RULE" | "AI">("ALL");
  const [flaggedFilter, setFlaggedFilter] = useState<
    "ALL" | "FLAGGED" | "UNFLAGGED"
  >("ALL");
  const [sortOrder, setSortOrder] = useState<"DESC" | "ASC">("DESC");

  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);
  const [alertDetail, setAlertDetail] =
    useState<WorkspaceDetectionAlert | null>(null);
  const [transactionDetail, setTransactionDetail] =
    useState<WorkspaceTransactionDetail | null>(null);
  const [historyData, setHistoryData] =
    useState<WorkspaceAlertReviewHistoryPageResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [txError, setTxError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [detailNonce, setDetailNonce] = useState(0);

  const [reviewConfirmOpen, setReviewConfirmOpen] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewConflict, setReviewConflict] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState("");

  const [selectedAiAlertIds, setSelectedAiAlertIds] = useState<readonly string[]>([]);
  const [createCaseOpen, setCreateCaseOpen] = useState(false);
  const [caseTitle, setCaseTitle] = useState("");
  const [caseDescription, setCaseDescription] = useState("");
  const [caseFormError, setCaseFormError] = useState("");
  const [caseConfirmOpen, setCaseConfirmOpen] = useState(false);
  const [isCreatingCase, setIsCreatingCase] = useState(false);
  const [caseCreateError, setCaseCreateError] = useState("");
  const [caseCreateConflict, setCaseCreateConflict] = useState(false);
  const isCreatingCaseRef = useRef(false);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const reviewAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const isReviewingRef = useRef(false);
  const activeAlertIdRef = useRef<string | null>(selectedAlertId);
  activeAlertIdRef.current = selectedAlertId;
  const mountedRef = useRef(true);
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

  const closeDetailModal = useCallback(() => {
    detailAbortRef.current?.abort();
    reviewAbortRef.current?.abort();
    detailSeqRef.current += 1;
    isReviewingRef.current = false;
    setSelectedAlertId(null);
    setAlertDetail(null);
    setTransactionDetail(null);
    setHistoryData(null);
    setDetailError("");
    setTxError("");
    setHistoryError("");
    setDetailLoading(false);
    setReviewConfirmOpen(false);
    setIsReviewing(false);
    setReviewError("");
    setReviewConflict(false);
    setReviewSuccess("");
  }, []);

  const detailDialogRef = useDialogFocus(
    Boolean(selectedAlertId),
    closeDetailModal,
  );
  const createCaseDialogRef = useDialogFocus(createCaseOpen, () => {
    if (!isCreatingCaseRef.current) setCreateCaseOpen(false);
  });

  const handleConfirmCreateCase = async () => {
    if (isCreatingCaseRef.current || selectedAiAlertIds.length === 0) return;
    isCreatingCaseRef.current = true;
    setIsCreatingCase(true);
    setCaseCreateError("");
    setCaseCreateConflict(false);
    try {
      const created = await submitCreateCase({
        title: caseTitle.trim(),
        description: caseDescription.trim(),
        alertIds: selectedAiAlertIds,
      });
      if (!mountedRef.current) return;
      setCaseConfirmOpen(false);
      setCreateCaseOpen(false);
      setSelectedAiAlertIds([]);
      setCaseTitle("");
      setCaseDescription("");
      setListNonce((prev) => prev + 1);
      onCaseCreated?.(created);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (handleAuth(cause)) {
        setCaseConfirmOpen(false);
        return;
      }
      setCaseConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setCaseCreateConflict(true);
        setCaseCreateError(
          cause.message ||
            (vi
              ? "Một hoặc nhiều cảnh báo AI đã thuộc hồ sơ khác (409). Hãy tải lại danh sách cảnh báo để kiểm tra."
              : "One or more AI alerts already belong to another case (409). Reload alerts to review."),
        );
      } else if (
        !isWorkspaceServiceError(cause) ||
        cause.status >= 500 ||
        cause.code === "UPSTREAM_ERROR"
      ) {
        setCaseCreateError(
          vi
            ? "Không nhận được phản hồi rõ ràng từ máy chủ. Vui lòng kiểm tra danh sách hồ sơ trước khi thử tạo lại."
            : "Uncertain server response after submit. Inspect the case list before retrying.",
        );
      } else {
        setCaseCreateError(
          cause.message ||
            (vi
              ? "Không thể tạo hồ sơ điều tra."
              : "Could not create investigation case."),
        );
      }
    } finally {
      if (mountedRef.current) {
        isCreatingCaseRef.current = false;
        setIsCreatingCase(false);
      }
    }
  };

  useEffect(() => {
    if (initialSelectedAlertId) {
      setSelectedAlertId(initialSelectedAlertId);
    }
  }, [initialSelectedAlertId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      reviewAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;

    setListLoading(true);
    setListError("");

    void loadAlerts(page, ALERTS_PAGE_SIZE, { signal: controller.signal })
      .then((loaded) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq
        ) {
          return;
        }
        setAlertsData(loaded);
        setListLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq
        ) {
          return;
        }
        setListLoading(false);
        if (handleAuth(cause)) return;
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách cảnh báo."
              : "Could not load alerts.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [page, listNonce, loadAlerts, handleAuth, vi]);

  useEffect(() => {
    if (!selectedAlertId) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetAlertId = selectedAlertId;

    setDetailLoading(true);
    setDetailError("");
    setTxError("");
    setHistoryError("");
    setAlertDetail(null);
    setTransactionDetail(null);
    setHistoryData(null);
    setReviewError("");
    setReviewConflict(false);
    setReviewSuccess("");

    void loadAlertDetail(targetAlertId, { signal: controller.signal })
      .then((loadedAlert) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeAlertIdRef.current !== targetAlertId
        ) {
          return;
        }
        setAlertDetail(loadedAlert);
        setDetailLoading(false);

        void loadTransactionDetail(loadedAlert.transactionId, {
          signal: controller.signal,
        })
          .then((tx) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeAlertIdRef.current !== targetAlertId
            ) {
              return;
            }
            setTransactionDetail(tx);
          })
          .catch((cause) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeAlertIdRef.current !== targetAlertId
            ) {
              return;
            }
            if (handleAuth(cause)) return;
            setTxError(
              cause instanceof Error
                ? cause.message
                : vi
                  ? "Không thể tải chi tiết giao dịch."
                  : "Could not load transaction details.",
            );
          });

        void loadReviewHistory(targetAlertId, 0, 20, {
          signal: controller.signal,
        })
          .then((hist) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeAlertIdRef.current !== targetAlertId
            ) {
              return;
            }
            setHistoryData(hist);
          })
          .catch((cause) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeAlertIdRef.current !== targetAlertId
            ) {
              return;
            }
            if (handleAuth(cause)) return;
            setHistoryError(
              cause instanceof Error
                ? cause.message
                : vi
                  ? "Không thể tải lịch sử theo dõi."
                  : "Could not load follow-up history.",
            );
          });
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeAlertIdRef.current !== targetAlertId
        ) {
          return;
        }
        setDetailLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết cảnh báo."
              : "Could not load alert details.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    selectedAlertId,
    detailNonce,
    loadAlertDetail,
    loadTransactionDetail,
    loadReviewHistory,
    handleAuth,
    vi,
  ]);

  const visibleItems = useMemo(() => {
    if (!alertsData) return [];
    const filtered = alertsData.items.filter((item) => {
      if (sourceFilter !== "ALL" && item.source !== sourceFilter) return false;
      if (flaggedFilter === "FLAGGED" && !item.flagged) return false;
      if (flaggedFilter === "UNFLAGGED" && item.flagged) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const ta = Date.parse(a.createdAt);
      const tb = Date.parse(b.createdAt);
      const cmp =
        Number.isFinite(ta) && Number.isFinite(tb)
          ? ta - tb
          : a.createdAt.localeCompare(b.createdAt);
      return sortOrder === "DESC" ? -cmp : cmp;
    });
  }, [alertsData, sourceFilter, flaggedFilter, sortOrder]);

  const matchedAttemptSource = useMemo(() => {
    if (!alertDetail || !transactionDetail) return null;
    const found = transactionDetail.attempts.find(
      (a) => a.id === alertDetail.attemptId,
    );
    return found?.source ?? null;
  }, [alertDetail, transactionDetail]);

  const canToggleRuleFollowUp =
    viewerRole === "OPERATOR" &&
    alertDetail !== null &&
    alertDetail.source === "RULE";

  const handleConfirmReview = async () => {
    if (!alertDetail || !canToggleRuleFollowUp || isReviewingRef.current) return;
    reviewAbortRef.current?.abort();
    const controller = new AbortController();
    reviewAbortRef.current = controller;
    isReviewingRef.current = true;
    setIsReviewing(true);
    setReviewError("");
    setReviewConflict(false);
    setReviewSuccess("");

    const targetAlertId = alertDetail.id;
    const nextFlagged = !alertDetail.flagged;

    try {
      const updated = await submitReview(
        targetAlertId,
        {
          version: alertDetail.version,
          flagged: nextFlagged,
        },
        { signal: controller.signal },
      );
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        activeAlertIdRef.current !== targetAlertId
      ) {
        return;
      }
      setReviewConfirmOpen(false);
      setAlertDetail(updated);
      setAlertsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === updated.id ? updated : item,
          ),
        };
      });
      setReviewSuccess(
        updated.flagged
          ? vi
            ? "Đã đánh dấu theo dõi cảnh báo quy tắc."
            : "Rule alert marked for follow-up."
          : vi
            ? "Đã bỏ theo dõi cảnh báo quy tắc."
            : "Rule alert follow-up cleared.",
      );
      void loadReviewHistory(targetAlertId, 0, 20, {
        signal: controller.signal,
      })
        .then((hist) => {
          if (
            mountedRef.current &&
            !controller.signal.aborted &&
            activeAlertIdRef.current === targetAlertId
          ) {
            setHistoryData(hist);
          }
        })
        .catch(() => {});
    } catch (cause) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        activeAlertIdRef.current !== targetAlertId
      ) {
        return;
      }
      if (handleAuth(cause)) {
        setReviewConfirmOpen(false);
        return;
      }
      setReviewConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setReviewConflict(true);
        setReviewError(
          vi
            ? "Cảnh báo đã thay đổi trên máy chủ (409). Hãy tải lại dữ liệu mới nhất trước khi thao tác tiếp."
            : "Alert changed on the server (409). Reload the latest alert before continuing.",
        );
      } else {
        setReviewError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể cập nhật cờ theo dõi cảnh báo."
              : "Could not update alert follow-up flag.",
        );
      }
    } finally {
      if (mountedRef.current && activeAlertIdRef.current === targetAlertId) {
        isReviewingRef.current = false;
        setIsReviewing(false);
      }
    }
  };

  return (
    <div className={subStyles.container} data-testid="workspace-alerts-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Cảnh báo phát hiện" : "Detection alerts"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Danh sách cảnh báo thật từ máy chủ. Cảnh báo quy tắc dùng theo dõi; Operator có thể tạo hồ sơ điều tra từ cảnh báo AI."
              : "Live alerts from backend detection. Rule alerts use follow-up flags; Operators may open investigation cases from AI alerts."}
          </p>
        </div>
        <div className={draftStyles.headerActions}>
          {viewerRole === "OPERATOR" ? (
            <button
              type="button"
              className={draftStyles.primaryButton}
              disabled={selectedAiAlertIds.length === 0}
              onClick={() => {
                setCaseFormError("");
                setCaseCreateError("");
                setCaseCreateConflict(false);
                setCreateCaseOpen(true);
              }}
            >
              {vi
                ? `Tạo hồ sơ điều tra (${selectedAiAlertIds.length})`
                : `Create case (${selectedAiAlertIds.length})`}
            </button>
          ) : null}
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setListNonce((prev) => prev + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {vi ? "Làm mới" : "Refresh"}
          </button>
        </div>
      </div>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionBody} style={{ borderBottom: "1px solid var(--security-border)" }}>
          <div className={draftStyles.editorGrid}>
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="alerts-source-filter">
                {vi ? "Lọc nguồn (trang hiện tại)" : "Source filter (current page)"}
              </label>
              <select
                id="alerts-source-filter"
                className={draftStyles.select}
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as "ALL" | "RULE" | "AI")
                }
              >
                <option value="ALL">{vi ? "Tất cả nguồn" : "All sources"}</option>
                <option value="RULE">{vi ? "Quy tắc (RULE)" : "Rule (RULE)"}</option>
                <option value="AI">AI</option>
              </select>
            </div>

            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="alerts-flagged-filter">
                {vi ? "Lọc theo dõi (trang hiện tại)" : "Follow-up filter (current page)"}
              </label>
              <select
                id="alerts-flagged-filter"
                className={draftStyles.select}
                value={flaggedFilter}
                onChange={(e) =>
                  setFlaggedFilter(
                    e.target.value as "ALL" | "FLAGGED" | "UNFLAGGED",
                  )
                }
              >
                <option value="ALL">{vi ? "Tất cả" : "All"}</option>
                <option value="FLAGGED">{vi ? "Đang theo dõi" : "Flagged"}</option>
                <option value="UNFLAGGED">{vi ? "Chưa theo dõi" : "Not flagged"}</option>
              </select>
            </div>

            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="alerts-sort-order">
                {vi ? "Sắp xếp thời gian (trang hiện tại)" : "Time sort (current page)"}
              </label>
              <select
                id="alerts-sort-order"
                className={draftStyles.select}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as "DESC" | "ASC")}
              >
                <option value="DESC">{vi ? "Mới nhất trước" : "Newest first"}</option>
                <option value="ASC">{vi ? "Cũ nhất trước" : "Oldest first"}</option>
              </select>
            </div>
          </div>

          <div className={draftStyles.bannerInfo}>
            {alertsData
              ? vi
                ? `Bộ lọc và sắp xếp chỉ áp dụng trên trang đang hiển thị (${visibleItems.length}/${alertsData.items.length} cảnh báo trên trang). Tổng số cảnh báo toàn doanh nghiệp: ${alertsData.totalElements}. Nguồn RULE_FALLBACK chỉ phân biệt được trong chi tiết giao dịch.`
                : `Filters apply only to the loaded page (${visibleItems.length}/${alertsData.items.length} on this page). Enterprise total: ${alertsData.totalElements}. RULE_FALLBACK is distinguishable inside alert transaction details.`
              : vi
                ? "Đang đồng bộ danh sách cảnh báo theo phân trang máy chủ."
                : "Synchronizing paginated alerts from backend."}
          </div>
        </div>

        {listLoading && !alertsData ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Đang tải danh sách cảnh báo..." : "Loading alerts..."}
          </div>
        ) : null}

        {listError ? (
          <div className={draftStyles.sectionBody}>
            <div className={draftStyles.bannerError} role="alert">
              <span>{listError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setListNonce((prev) => prev + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          </div>
        ) : null}

        {!listLoading && !listError && visibleItems.length === 0 ? (
          <div className={draftStyles.stateBox}>
            {alertsData && alertsData.items.length > 0
              ? vi
                ? "Không có cảnh báo phù hợp với bộ lọc trên trang hiện tại."
                : "No alerts match the current page filters."
              : vi
                ? "Chưa có cảnh báo nào được ghi nhận cho doanh nghiệp."
                : "No alerts recorded for this enterprise yet."}
          </div>
        ) : null}

        {visibleItems.length > 0 ? (
          <div className={draftStyles.tableWrap}>
            <table className={draftStyles.table}>
              <thead>
                <tr>
                  <th>{vi ? "STT" : "#"}</th>
                  {viewerRole === "OPERATOR" ? <th>{vi ? "Chọn AI" : "AI"}</th> : null}
                  <th>{vi ? "Thời điểm" : "Detected at"}</th>
                  <th>{vi ? "Nguồn" : "Source"}</th>
                  <th>{vi ? "Quy tắc khớp" : "Matched rules"}</th>
                  <th>{vi ? "Theo dõi" : "Follow-up"}</th>
                  <th>{vi ? "Phiên bản" : "Version"}</th>
                  <th>{vi ? "Thao tác" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((alert, idx) => (
                  <tr key={alert.id}>
                    <td>
                      {sourceFilter !== "ALL" ||
                      flaggedFilter !== "ALL" ||
                      sortOrder !== "DESC"
                        ? idx + 1
                        : (alertsData?.page ?? 0) *
                            (alertsData?.size || ALERTS_PAGE_SIZE) +
                          idx +
                          1}
                    </td>
                    {viewerRole === "OPERATOR" ? (
                      <td>
                        {alert.source === "AI" ? (
                          <input
                            type="checkbox"
                            aria-label={
                              vi
                                ? "Chọn cảnh báo AI để mở hồ sơ"
                                : "Select AI alert for case"
                            }
                            checked={selectedAiAlertIds.includes(alert.id)}
                            onChange={(e) => {
                              setSelectedAiAlertIds((prev) =>
                                e.target.checked
                                  ? [...prev, alert.id]
                                  : prev.filter((id) => id !== alert.id),
                              );
                            }}
                          />
                        ) : null}
                      </td>
                    ) : null}
                    <td>{formatDateTime(alert.createdAt, vi)}</td>
                    <td>
                      <span
                        className={
                          alert.source === "AI"
                            ? draftStyles.badgeSensitive
                            : draftStyles.badgeYes
                        }
                      >
                        {getSourceLabel(alert.source, null, vi)}
                      </span>
                    </td>
                    <td>
                      {alert.rules.length > 0
                        ? alert.rules.map((r) => r.name).join(", ")
                        : alert.source === "AI"
                          ? vi
                            ? "Phát hiện từ mô hình AI"
                            : "AI detection"
                          : vi
                            ? "Không có chi tiết quy tắc"
                            : "No rule evidence"}
                    </td>
                    <td>
                      {alert.source === "RULE" ? (
                        <span
                          className={
                            alert.flagged
                              ? draftStyles.badgeSensitive
                              : draftStyles.badgeDisabled
                          }
                        >
                          {alert.flagged
                            ? vi
                              ? "Đang theo dõi"
                              : "Flagged"
                            : vi
                              ? "Chưa theo dõi"
                              : "Not flagged"}
                        </span>
                      ) : (
                        <span className={draftStyles.mutedText}>
                          {vi ? "Không áp dụng" : "N/A"}
                        </span>
                      )}
                    </td>
                    <td className={draftStyles.mono}>v{alert.version}</td>
                    <td>
                      <DetailAction
                        ariaHasPopup="dialog"
                        ariaLabel={
                          vi
                            ? `Xem chi tiết cảnh báo ${alert.id}`
                            : `View alert ${alert.id}`
                        }
                        onClick={() => setSelectedAlertId(alert.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {alertsData ? (
          <div className={draftStyles.paginationRow}>
            <span className={draftStyles.mutedText}>
              {alertsData.totalElements} {vi ? "cảnh báo" : "alerts"} ·{" "}
              {vi ? "Trang" : "Page"} {alertsData.page + 1}/
              {Math.max(alertsData.totalPages, 1)}
            </span>
            <div className={draftStyles.headerActions}>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                {vi ? "Trước" : "Previous"}
              </button>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                disabled={page + 1 >= alertsData.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {vi ? "Sau" : "Next"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {selectedAlertId ? (
        <div
          className={draftStyles.releaseBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDetailModal();
          }}
        >
          <div
            ref={detailDialogRef}
            className={draftStyles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="alert-detail-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="alert-detail-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Chi tiết cảnh báo" : "Alert details"}
              </h2>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={closeDetailModal}
              >
                <X size={15} aria-hidden="true" />
                {vi ? "Đóng" : "Close"}
              </button>
            </div>

            <div className={draftStyles.releaseDialogBody}>
              {detailLoading && !alertDetail ? (
                <div className={draftStyles.mutedText}>
                  {vi ? "Đang tải chi tiết cảnh báo..." : "Loading alert details..."}
                </div>
              ) : null}

              {detailError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{detailError}</span>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    onClick={() => setDetailNonce((prev) => prev + 1)}
                  >
                    {vi ? "Thử lại" : "Retry"}
                  </button>
                </div>
              ) : null}

              {reviewSuccess ? (
                <div className={draftStyles.bannerSuccess} role="status">
                  {reviewSuccess}
                </div>
              ) : null}

              {reviewError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{reviewError}</span>
                  {reviewConflict ? (
                    <button
                      type="button"
                      className={draftStyles.secondaryButton}
                      onClick={() => {
                        setDetailNonce((prev) => prev + 1);
                        setListNonce((prev) => prev + 1);
                      }}
                    >
                      {vi ? "Tải lại cảnh báo" : "Reload alert"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {alertDetail ? (
                <>
                  <dl className={draftStyles.receiptDl}>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Nguồn phát hiện" : "Source"}</dt>
                      <dd>
                        {getSourceLabel(
                          alertDetail.source,
                          matchedAttemptSource,
                          vi,
                        )}
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Thời điểm phát hiện" : "Created at"}</dt>
                      <dd>{formatDateTime(alertDetail.createdAt, vi)}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Trạng thái theo dõi" : "Follow-up flag"}</dt>
                      <dd>
                        {alertDetail.source === "RULE"
                          ? alertDetail.flagged
                            ? vi
                              ? "Đang theo dõi"
                              : "Flagged"
                            : vi
                              ? "Chưa theo dõi"
                              : "Not flagged"
                          : vi
                            ? "Không áp dụng cho AI"
                            : "Not applicable to AI"}
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Phiên bản" : "Version"}</dt>
                      <dd className={draftStyles.mono}>v{alertDetail.version}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã cảnh báo" : "Alert ID"}</dt>
                      <dd className={draftStyles.mono}>{alertDetail.id}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã giao dịch" : "Transaction ID"}</dt>
                      <dd className={draftStyles.mono}>{alertDetail.transactionId}</dd>
                    </div>
                  </dl>

                  {viewerRole === "OPERATOR" && alertDetail.source === "AI" ? (
                    <div className={subStyles.formActions}>
                      <button
                        type="button"
                        className={draftStyles.primaryButton}
                        onClick={() => {
                          setSelectedAiAlertIds([alertDetail.id]);
                          setCaseFormError("");
                          setCaseCreateError("");
                          setCaseCreateConflict(false);
                          closeDetailModal();
                          setCreateCaseOpen(true);
                        }}
                      >
                        {vi ? "Tạo hồ sơ từ cảnh báo AI này" : "Create case from this AI alert"}
                      </button>
                    </div>
                  ) : null}

                  {canToggleRuleFollowUp ? (
                    <div className={subStyles.formActions}>
                      <button
                        type="button"
                        className={draftStyles.primaryButton}
                        disabled={isReviewing}
                        onClick={() => {
                          setReviewError("");
                          setReviewConflict(false);
                          setReviewConfirmOpen(true);
                        }}
                      >
                        {alertDetail.flagged
                          ? vi
                            ? "Bỏ theo dõi"
                            : "Clear follow-up"
                          : vi
                            ? "Đánh dấu theo dõi"
                            : "Mark for follow-up"}
                      </button>
                    </div>
                  ) : null}

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi ? "Bằng chứng quy tắc" : "Rule evidence"}
                    </h3>
                    {alertDetail.rules.length === 0 ? (
                      <div className={draftStyles.mutedText}>
                        {vi
                          ? "Không có bằng chứng quy tắc kèm theo cảnh báo này."
                          : "No rule evidence attached to this alert."}
                      </div>
                    ) : (
                      <ul className={draftStyles.rulesList}>
                        {alertDetail.rules.map((rule) => (
                          <li key={rule.id} className={draftStyles.ruleCard}>
                            <div className={draftStyles.ruleHeader}>
                              <strong>{rule.name}</strong>
                              <span className={draftStyles.mono}>{rule.id}</span>
                            </div>
                            {rule.description ? (
                              <p className={draftStyles.fieldDesc}>{rule.description}</p>
                            ) : null}
                            {rule.conditions.length > 0 ? (
                              <div className={draftStyles.tableWrap}>
                                <table className={draftStyles.table}>
                                  <thead>
                                    <tr>
                                      <th>{vi ? "Trường" : "Field"}</th>
                                      <th>{vi ? "Phép so sánh" : "Operator"}</th>
                                      <th>{vi ? "Giá trị kỳ vọng" : "Expected"}</th>
                                      <th>{vi ? "Kết quả" : "Matched"}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {rule.conditions.map((cond, idx) => (
                                      <tr key={`${rule.id}-c-${idx}`}>
                                        <td className={draftStyles.mono}>{cond.field}</td>
                                        <td>{cond.operator}</td>
                                        <td className={draftStyles.mono}>
                                          {formatExpectedValue(cond.expected, vi)}
                                        </td>
                                        <td>
                                          <span
                                            className={
                                              cond.matched
                                                ? draftStyles.badgeFail
                                                : draftStyles.badgeDisabled
                                            }
                                          >
                                            {cond.matched
                                              ? vi
                                                ? "Khớp"
                                                : "Matched"
                                              : vi
                                                ? "Không khớp"
                                                : "Not matched"}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi ? "Chi tiết giao dịch" : "Transaction details"}
                    </h3>
                    {txError ? (
                      <div className={draftStyles.bannerError} role="alert">
                        {txError}
                      </div>
                    ) : transactionDetail ? (
                      <>
                        <dl className={draftStyles.receiptDl}>
                          <div className={draftStyles.receiptDlItem}>
                            <dt>{vi ? "Kênh tiếp nhận" : "Channel"}</dt>
                            <dd>{transactionDetail.channel}</dd>
                          </div>
                          <div className={draftStyles.receiptDlItem}>
                            <dt>{vi ? "Thời gian phát sinh" : "Occurred at"}</dt>
                            <dd>{formatDateTime(transactionDetail.occurredAt, vi)}</dd>
                          </div>
                          <div className={draftStyles.receiptDlItem}>
                            <dt>{vi ? "Thời gian tiếp nhận" : "Accepted at"}</dt>
                            <dd>{formatDateTime(transactionDetail.acceptedAt, vi)}</dd>
                          </div>
                          <div className={draftStyles.receiptDlItem}>
                            <dt>{vi ? "Bản phát hành" : "Release ID"}</dt>
                            <dd className={draftStyles.mono}>
                              {transactionDetail.releaseId}
                            </dd>
                          </div>
                        </dl>
                        <div className={draftStyles.tableWrap}>
                          <table className={draftStyles.table}>
                            <thead>
                              <tr>
                                <th>{vi ? "Trường dữ liệu" : "Field"}</th>
                                <th>{vi ? "Giá trị" : "Value"}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {Object.entries(transactionDetail.values).map(
                                ([key, val]) => (
                                  <tr key={key}>
                                    <td className={draftStyles.mono}>{key}</td>
                                    <td className={draftStyles.mono}>
                                      {formatExpectedValue(val, vi)}
                                    </td>
                                  </tr>
                                ),
                              )}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className={draftStyles.mutedText}>
                        {vi
                          ? "Đang tải chi tiết giao dịch..."
                          : "Loading transaction details..."}
                      </div>
                    )}
                  </div>

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi ? "Lịch sử theo dõi quy tắc" : "Rule follow-up history"}
                    </h3>
                    {historyError ? (
                      <div className={draftStyles.bannerError} role="alert">
                        {historyError}
                      </div>
                    ) : historyData ? (
                      historyData.items.length === 0 ? (
                        <div className={draftStyles.mutedText}>
                          {vi
                            ? "Chưa có thay đổi cờ theo dõi nào."
                            : "No follow-up changes recorded yet."}
                        </div>
                      ) : (
                        <div className={draftStyles.tableWrap}>
                          <table className={draftStyles.table}>
                            <thead>
                              <tr>
                                <th>{vi ? "Sự kiện" : "Event"}</th>
                                <th>{vi ? "Người thực hiện (ID)" : "Actor ID"}</th>
                                <th>{vi ? "Ngày / giờ" : "Occurred at"}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {historyData.items.map((ev) => (
                                <tr key={ev.id}>
                                  <td>
                                    {ev.flagged
                                      ? vi
                                        ? "Đánh dấu theo dõi"
                                        : "Marked for follow-up"
                                      : vi
                                        ? "Bỏ theo dõi"
                                        : "Cleared follow-up"}{" "}
                                    (v{ev.version})
                                  </td>
                                  <td className={draftStyles.mono}>{ev.actorId}</td>
                                  <td>{formatDateTime(ev.occurredAt, vi)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )
                    ) : (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Đang tải lịch sử..." : "Loading history..."}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmDialog
        open={reviewConfirmOpen && Boolean(alertDetail)}
        titleId="rule-alert-review-confirm-title"
        descId="rule-alert-review-confirm-desc"
        title={
          alertDetail?.flagged
            ? vi
              ? "Xác nhận bỏ theo dõi cảnh báo"
              : "Confirm clearing follow-up"
            : vi
              ? "Xác nhận đánh dấu theo dõi"
              : "Confirm marking for follow-up"
        }
        prompt={
          alertDetail
            ? alertDetail.flagged
              ? vi
                ? `Xác nhận bỏ theo dõi cảnh báo quy tắc (v${alertDetail.version})?`
                : `Confirm clearing follow-up flag on rule alert (v${alertDetail.version})?`
              : vi
                ? `Xác nhận đánh dấu theo dõi cảnh báo quy tắc (v${alertDetail.version})?`
                : `Confirm marking rule alert for follow-up (v${alertDetail.version})?`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={
          alertDetail?.flagged
            ? vi
              ? "Bỏ theo dõi"
              : "Clear follow-up"
            : vi
              ? "Đánh dấu theo dõi"
              : "Mark for follow-up"
        }
        confirmingLabel={vi ? "Đang lưu..." : "Saving..."}
        isSubmitting={isReviewing}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isReviewing) setReviewConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmReview()}
      />

      {createCaseOpen ? (
        <div
          className={draftStyles.releaseBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isCreatingCase) {
              setCreateCaseOpen(false);
            }
          }}
        >
          <div
            ref={createCaseDialogRef}
            className={draftStyles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-case-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="create-case-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Tạo hồ sơ điều tra từ cảnh báo AI" : "Create investigation case"}
              </h2>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                disabled={isCreatingCase}
                onClick={() => setCreateCaseOpen(false)}
              >
                <X size={15} aria-hidden="true" />
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
            <div className={draftStyles.releaseDialogBody}>
              <div className={draftStyles.mutedText}>
                {vi ? "Cảnh báo AI đã chọn" : "Selected AI alerts"}:{" "}
                <span className={draftStyles.mono}>
                  {selectedAiAlertIds.join(", ")}
                </span>
              </div>

              {caseCreateError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{caseCreateError}</span>
                  {caseCreateConflict ? (
                    <button
                      type="button"
                      className={draftStyles.secondaryButton}
                      onClick={() => setListNonce((prev) => prev + 1)}
                    >
                      {vi ? "Tải lại cảnh báo" : "Reload alerts"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <form
                id="create-case-form"
                className={draftStyles.editorForm}
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!caseTitle.trim() || caseTitle.trim().length > MAX_CASE_TITLE_LENGTH) {
                    setCaseFormError(
                      vi
                        ? "Vui lòng nhập tiêu đề hồ sơ (tối đa 255 ký tự)."
                        : "Enter a case title (max 255 characters).",
                    );
                    return;
                  }
                  if (!caseDescription.trim() || caseDescription.trim().length > MAX_CASE_NOTE_LENGTH) {
                    setCaseFormError(
                      vi
                        ? "Vui lòng nhập mô tả ban đầu (tối đa 2000 ký tự)."
                        : "Enter an initial description (max 2000 characters).",
                    );
                    return;
                  }
                  setCaseFormError("");
                  setCaseConfirmOpen(true);
                }}
              >
                <div className={draftStyles.formField}>
                  <label className={draftStyles.formLabel} htmlFor="create-case-title">
                    {vi ? "Tiêu đề hồ sơ" : "Case title"}
                  </label>
                  <input
                    id="create-case-title"
                    className={draftStyles.input}
                    maxLength={MAX_CASE_TITLE_LENGTH}
                    value={caseTitle}
                    disabled={isCreatingCase}
                    onChange={(e) => setCaseTitle(e.target.value)}
                  />
                </div>
                <div className={draftStyles.formField}>
                  <label className={draftStyles.formLabel} htmlFor="create-case-description">
                    {vi ? "Mô tả ban đầu" : "Description"}
                  </label>
                  <textarea
                    id="create-case-description"
                    className={draftStyles.textarea}
                    rows={4}
                    maxLength={MAX_CASE_NOTE_LENGTH}
                    value={caseDescription}
                    disabled={isCreatingCase}
                    onChange={(e) => setCaseDescription(e.target.value)}
                  />
                </div>
                {caseFormError ? (
                  <div className={draftStyles.errorText} role="alert">
                    {caseFormError}
                  </div>
                ) : null}
                <div className={subStyles.formActions}>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    disabled={isCreatingCase}
                    onClick={() => setCreateCaseOpen(false)}
                  >
                    {vi ? "Hủy" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    className={draftStyles.primaryButton}
                    disabled={isCreatingCase || selectedAiAlertIds.length === 0}
                  >
                    {vi ? "Tạo hồ sơ" : "Create case"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmDialog
        open={caseConfirmOpen}
        titleId="create-case-confirm-title"
        descId="create-case-confirm-desc"
        title={vi ? "Xác nhận tạo hồ sơ điều tra" : "Confirm case creation"}
        prompt={
          vi
            ? `Tạo hồ sơ "${caseTitle.trim()}" từ ${selectedAiAlertIds.length} cảnh báo AI đã chọn?`
            : `Create case "${caseTitle.trim()}" from ${selectedAiAlertIds.length} selected AI alert(s)?`
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận tạo hồ sơ" : "Create case"}
        confirmingLabel={vi ? "Đang tạo..." : "Creating..."}
        isSubmitting={isCreatingCase}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isCreatingCase) setCaseConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmCreateCase()}
      />
    </div>
  );
}
