"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, AlertTriangle, Briefcase, Clock, CreditCard, RefreshCw } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  fetchWorkspaceReportingOverview,
  isWorkspaceServiceError,
} from "@/services/workspaces";
import type { WorkspaceReportingOverview } from "@/types/workspace";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

export interface WorkspaceReportingOverviewViewProps {
  readonly accountId: string;
  readonly viewerRole?: "SME_ADMIN" | "OPERATOR";
  readonly onNavigateToReports?: () => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadOverview?: (options?: {
    readonly signal?: AbortSignal;
  }) => Promise<WorkspaceReportingOverview>;
}

const DETECTION_ORDER = ["attempts", "abnormalAttempts", "alerts"] as const;
const CASE_ORDER = ["open", "investigating", "pendingReview", "closed"] as const;

function getDetectionMetricLabel(key: string, vi: boolean): string {
  switch (key) {
    case "attempts":
      return vi ? "Lượt đánh giá giao dịch" : "Evaluation attempts";
    case "abnormalAttempts":
      return vi ? "Lượt đánh giá bất thường" : "Abnormal attempts";
    case "alerts":
      return vi ? "Cảnh báo đã tạo" : "Generated alerts";
    default:
      return key;
  }
}

function getCaseMetricLabel(key: string, vi: boolean): string {
  switch (key) {
    case "open":
      return vi ? "Mở mới (OPEN)" : "Open (OPEN)";
    case "investigating":
      return vi ? "Đang điều tra (INVESTIGATING)" : "Investigating";
    case "pendingReview":
      return vi ? "Chờ Operator duyệt (PENDING_REVIEW)" : "Pending review";
    case "closed":
      return vi ? "Đã đóng (CLOSED)" : "Closed";
    default:
      return key;
  }
}

function getPlanLabel(planType: string, vi: boolean): string {
  if (planType === "FREE") return vi ? "Gói miễn phí (FREE)" : "Free (FREE)";
  if (planType === "SUBSCRIPTION") {
    return vi ? "Gói trả phí (SUBSCRIPTION)" : "Subscription (SUBSCRIPTION)";
  }
  return planType;
}

function formatDateTime(value: string, vi: boolean): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString(vi ? "vi-VN" : "en-US");
}

function orderedEntries(
  map: Readonly<Record<string, number>>,
  preferredOrder: readonly string[],
): readonly (readonly [string, number])[] {
  const seen = new Set<string>();
  const out: [string, number][] = [];
  for (const key of preferredOrder) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      out.push([key, map[key]]);
      seen.add(key);
    }
  }
  for (const [key, value] of Object.entries(map)) {
    if (!seen.has(key)) out.push([key, value]);
  }
  return out;
}

export function WorkspaceReportingOverviewView({
  accountId,
  viewerRole = "SME_ADMIN",
  onNavigateToReports,
  onSessionExpired,
  onUnauthenticated,
  loadOverview = fetchWorkspaceReportingOverview,
}: WorkspaceReportingOverviewViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [overview, setOverview] = useState<WorkspaceReportingOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nonce, setNonce] = useState(0);

  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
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

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setLoading(true);
    setError("");

    void loadOverview({ signal: controller.signal })
      .then((res) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setOverview(res);
        setLoading(false);
      })
      .catch((cause) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setLoading(false);
        if (handleAuth(cause)) return;
        setOverview(null);
        setError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải tổng quan doanh nghiệp."
              : "Unable to load enterprise overview.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, nonce, loadOverview, handleAuth, vi]);

  const detectionItems = overview ? orderedEntries(overview.detection, DETECTION_ORDER) : [];
  const caseItems = overview ? orderedEntries(overview.cases, CASE_ORDER) : [];
  const isAllZero =
    overview !== null &&
    overview.transactions === 0 &&
    detectionItems.every(([, val]) => val === 0) &&
    caseItems.every(([, val]) => val === 0);

  return (
    <div className={subStyles.container} data-testid="workspace-reporting-overview-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {viewerRole === "OPERATOR"
              ? vi
                ? "Giám sát rủi ro"
                : "Risk monitoring"
              : vi
                ? "Tổng quan doanh nghiệp"
                : "Enterprise overview"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Số liệu tổng hợp hiện tại (lũy kế toàn thời gian) của doanh nghiệp tính đến thời điểm cập nhật từ máy chủ."
              : "Current cumulative enterprise totals across all recorded data up to the server snapshot timestamp."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          {onNavigateToReports ? (
            <button
              type="button"
              className={draftStyles.primaryButton}
              onClick={onNavigateToReports}
            >
              {vi ? "Tạo báo cáo theo kỳ" : "Generate period report"}
            </button>
          ) : null}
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

      {loading && !overview ? (
        <div className={draftStyles.stateBox}>
          {vi ? "Đang tải số liệu tổng quan..." : "Loading overview metrics..."}
        </div>
      ) : null}

      {overview ? (
        <>
          {isAllZero ? (
            <div className={draftStyles.bannerInfo}>
              {vi
                ? "Doanh nghiệp chưa phát sinh giao dịch, cảnh báo hay hồ sơ điều tra nào tính đến thời điểm hiện tại."
                : "No transactions, alerts, or investigation cases have been recorded for this enterprise yet."}
            </div>
          ) : null}

          <div className={subStyles.grid}>
            <div className={`${subStyles.statCard} ${subStyles.statCardBlue}`}>
              <div className={subStyles.statCardHeader}>
                <span className={subStyles.statLabel}>
                  {vi ? "Tổng giao dịch đã tiếp nhận" : "Total accepted transactions"}
                </span>
                <Activity size={16} className={subStyles.statCardIcon} aria-hidden="true" />
              </div>
              <span className={subStyles.statValue}>
                {overview.transactions.toLocaleString(vi ? "vi-VN" : "en-US")}
              </span>
            </div>

            <div className={`${subStyles.statCard} ${subStyles.statCardIndigo}`}>
              <div className={subStyles.statCardHeader}>
                <span className={subStyles.statLabel}>
                  {vi ? "Loại gói hiện tại" : "Current plan type"}
                </span>
                <CreditCard size={16} className={subStyles.statCardIcon} aria-hidden="true" />
              </div>
              <span className={subStyles.statValue}>
                {getPlanLabel(overview.planType, vi)}
              </span>
            </div>

            <div className={`${subStyles.statCard} ${subStyles.statCardTeal}`}>
              <div className={subStyles.statCardHeader}>
                <span className={subStyles.statLabel}>
                  {vi ? "Cập nhật tính đến" : "Snapshot as of"}
                </span>
                <Clock size={16} className={subStyles.statCardIcon} aria-hidden="true" />
              </div>
              <span className={subStyles.statValue}>
                {formatDateTime(overview.asOf, vi)}
              </span>
              <span className={subStyles.statMeta}>
                {vi ? "Phạm vi: Lũy kế toàn thời gian" : "Scope: All-time cumulative"}
              </span>
            </div>
          </div>

          <div className={subStyles.grid}>
            <section className={`${draftStyles.sectionCard} ${subStyles.sectionCardAmber}`}>
              <div className={`${draftStyles.sectionHeader} ${subStyles.sectionHeaderAmber}`}>
                <h2 className={`${draftStyles.sectionTitle} ${subStyles.sectionTitleRow}`}>
                  <AlertTriangle
                    size={16}
                    className={subStyles.sectionTitleIcon}
                    aria-hidden="true"
                  />
                  <span>{vi ? "Số liệu phát hiện & cảnh báo" : "Detection & alerts"}</span>
                </h2>
              </div>
              <div className={draftStyles.tableWrap}>
                <table className={draftStyles.table}>
                  <thead>
                    <tr>
                      <th>{vi ? "Chỉ số" : "Metric"}</th>
                      <th>{vi ? "Số lượng" : "Count"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detectionItems.map(([key, value]) => (
                      <tr key={key}>
                        <td>{getDetectionMetricLabel(key, vi)}</td>
                        <td>
                          <strong>{value.toLocaleString(vi ? "vi-VN" : "en-US")}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={`${draftStyles.sectionCard} ${subStyles.sectionCardIndigo}`}>
              <div className={`${draftStyles.sectionHeader} ${subStyles.sectionHeaderIndigo}`}>
                <h2 className={`${draftStyles.sectionTitle} ${subStyles.sectionTitleRow}`}>
                  <Briefcase
                    size={16}
                    className={subStyles.sectionTitleIcon}
                    aria-hidden="true"
                  />
                  <span>{vi ? "Số liệu hồ sơ điều tra" : "Investigation cases"}</span>
                </h2>
              </div>
              <div className={draftStyles.tableWrap}>
                <table className={draftStyles.table}>
                  <thead>
                    <tr>
                      <th>{vi ? "Trạng thái hồ sơ" : "Case status"}</th>
                      <th>{vi ? "Số lượng" : "Count"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {caseItems.map(([key, value]) => (
                      <tr key={key}>
                        <td>{getCaseMetricLabel(key, vi)}</td>
                        <td>
                          <strong>{value.toLocaleString(vi ? "vi-VN" : "en-US")}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : null}
    </div>
  );
}
