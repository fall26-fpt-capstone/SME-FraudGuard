"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Zap } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  fetchPlatformAiConnection,
  fetchPlatformOperations,
  isWorkspaceServiceError,
  updatePlatformAiConnection,
} from "@/services/workspaces";
import type {
  PlatformAiConnection,
  PlatformAiConnectionUpdatePayload,
  PlatformOperationsSnapshot,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const MAX_OPERATIONS_DAYS = 31;

export interface PlatformOperationsViewProps {
  readonly accountId: string;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadOperations?: (
    from: string,
    to: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<PlatformOperationsSnapshot>;
  readonly loadAiConnection?: (options?: {
    readonly signal?: AbortSignal;
  }) => Promise<PlatformAiConnection>;
  readonly submitAiConnection?: (
    payload: PlatformAiConnectionUpdatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<PlatformAiConnection>;
}

function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultMonitoringRange(): { readonly startDate: string; readonly endDate: string } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return {
    startDate: toLocalDateInputValue(start),
    endDate: toLocalDateInputValue(end),
  };
}

export function buildUtcMonitoringRangeFromLocalDates(
  startDate: string,
  endDate: string,
):
  | { readonly ok: true; readonly from: string; readonly to: string; readonly dayCount: number }
  | { readonly ok: false; readonly field: "start" | "end"; readonly reason: "REQUIRED" | "ORDER" | "MAX_DAYS" } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    return { ok: false, field: "start", reason: "REQUIRED" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, field: "end", reason: "REQUIRED" };
  }
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const startLocal = new Date(sy, sm - 1, sd, 0, 0, 0, 0);
  const endExclusiveLocal = new Date(ey, em - 1, ed + 1, 0, 0, 0, 0);
  if (toLocalDateInputValue(startLocal) !== startDate) {
    return { ok: false, field: "start", reason: "REQUIRED" };
  }
  if (toLocalDateInputValue(new Date(ey, em - 1, ed, 0, 0, 0, 0)) !== endDate) {
    return { ok: false, field: "end", reason: "REQUIRED" };
  }
  const diffMs = endExclusiveLocal.getTime() - startLocal.getTime();
  if (diffMs <= 0) {
    return { ok: false, field: "end", reason: "ORDER" };
  }
  const dayCount = Math.round(diffMs / (24 * 60 * 60 * 1000));
  if (dayCount > MAX_OPERATIONS_DAYS) {
    return { ok: false, field: "end", reason: "MAX_DAYS" };
  }
  return {
    ok: true,
    from: startLocal.toISOString(),
    to: endExclusiveLocal.toISOString(),
    dayCount,
  };
}

function getServiceStatusLabel(kind: "database" | "ai" | "email", status: string, vi: boolean): string {
  if (kind === "database") {
    return status === "AVAILABLE" ? (vi ? "Khả dụng" : "Available") : status;
  }
  if (kind === "ai") {
    return status === "UNKNOWN"
      ? vi
        ? "Không thăm dò trực tiếp"
        : "Not live-probed"
      : status;
  }
  if (status === "CONFIGURED") return vi ? "Đã cấu hình" : "Configured";
  if (status === "PAUSED") return vi ? "Tạm dừng" : "Paused";
  if (status === "DISABLED") return vi ? "Đang tắt" : "Disabled";
  return status;
}

function getAiStateLabel(state: string, vi: boolean): string {
  switch (state) {
    case "READY":
      return vi ? "Sẵn sàng (READY)" : "Ready (READY)";
    case "DISABLED":
      return vi ? "Đang tắt (DISABLED)" : "Disabled (DISABLED)";
    case "NOT_CONFIGURED":
      return vi ? "Chưa cấu hình (NOT_CONFIGURED)" : "Not configured (NOT_CONFIGURED)";
    case "UNAVAILABLE":
      return vi ? "Không khả dụng (UNAVAILABLE)" : "Unavailable (UNAVAILABLE)";
    default:
      return state;
  }
}

function getAiStateBadgeClass(state: string): string {
  if (state === "READY") return draftStyles.badgeEnabled;
  if (state === "DISABLED") return draftStyles.badgeDisabled;
  if (state === "UNAVAILABLE") return draftStyles.badgeFail;
  return draftStyles.badgeSensitive;
}

function getCountLabel(key: string, vi: boolean): { readonly label: string; readonly scope: string } {
  switch (key) {
    case "completedImports":
      return {
        label: vi ? "Đợt nhập dữ liệu hoàn tất" : "Completed imports",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "processingImports":
      return {
        label: vi ? "Đợt nhập đang xử lý" : "Processing imports",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "failedImports":
      return {
        label: vi ? "Đợt nhập thất bại" : "Failed imports",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "aiAttempts":
      return {
        label: vi ? "Lượt đánh giá bằng AI" : "AI evaluation attempts",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "ruleAttempts":
      return {
        label: vi ? "Lượt đánh giá bằng quy tắc" : "Rule evaluation attempts",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "fallbackAttempts":
      return {
        label: vi ? "Lượt chuyển sang quy tắc dự phòng" : "Rule fallback attempts",
        scope: vi ? "Trong khoảng chọn" : "In selected period",
      };
    case "recentHttpErrors":
      return {
        label: vi ? "Lỗi HTTP ghi nhận trên bộ nhớ" : "In-memory HTTP failures",
        scope: vi ? "Từ telemetryStartedAt trong khoảng chọn" : "Since telemetryStartedAt in period",
      };
    case "enterprises":
      return {
        label: vi ? "Tổng doanh nghiệp" : "Total enterprises",
        scope: vi ? "Trạng thái hiện tại" : "Current total",
      };
    case "activeEnterprises":
      return {
        label: vi ? "Doanh nghiệp đã kích hoạt" : "Activated enterprises",
        scope: vi ? "Trạng thái hiện tại" : "Current total",
      };
    case "onboardingEnterprises":
      return {
        label: vi ? "Doanh nghiệp đang triển khai" : "Onboarding enterprises",
        scope: vi ? "Trạng thái hiện tại" : "Current total",
      };
    default:
      return { label: key, scope: "-" };
  }
}

function formatDateTime(value: string | null | undefined, vi: boolean): string {
  if (!value) return "-";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString(vi ? "vi-VN" : "en-US");
}

export function PlatformOperationsView({
  accountId,
  onSessionExpired,
  onUnauthenticated,
  loadOperations = fetchPlatformOperations,
  loadAiConnection = fetchPlatformAiConnection,
  submitAiConnection = updatePlatformAiConnection,
}: PlatformOperationsViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const defaults = useMemo(() => getDefaultMonitoringRange(), []);
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const initialRange = useMemo(
    () => buildUtcMonitoringRangeFromLocalDates(defaults.startDate, defaults.endDate),
    [defaults.startDate, defaults.endDate],
  );
  const [appliedRange, setAppliedRange] = useState<{
    readonly from: string;
    readonly to: string;
  }>(() =>
    initialRange.ok
      ? { from: initialRange.from, to: initialRange.to }
      : {
          from: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString(),
          to: new Date().toISOString(),
        },
  );

  const [opsData, setOpsData] = useState<PlatformOperationsSnapshot | null>(null);
  const [opsLoading, setOpsLoading] = useState(true);
  const [opsError, setOpsError] = useState("");
  const [opsNonce, setOpsNonce] = useState(0);

  const [aiData, setAiData] = useState<PlatformAiConnection | null>(null);
  const [aiLoading, setAiLoading] = useState(true);
  const [aiError, setAiError] = useState("");
  const [aiNonce, setAiNonce] = useState(0);

  const [pendingTargetEnabled, setPendingTargetEnabled] = useState<boolean | null>(null);
  const [aiSubmitting, setAiSubmitting] = useState(false);
  const [aiMutationError, setAiMutationError] = useState("");
  const [aiConflict, setAiConflict] = useState(false);
  const [aiSuccess, setAiSuccess] = useState("");

  const mountedRef = useRef(true);
  const opsAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const opsSeqRef = useRef(0);
  const aiSeqRef = useRef(0);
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
      opsAbortRef.current?.abort();
      aiAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    opsAbortRef.current?.abort();
    aiAbortRef.current?.abort();
    opsSeqRef.current += 1;
    aiSeqRef.current += 1;
    setOpsData(null);
    setAiData(null);
    setOpsError("");
    setAiError("");
    setPendingTargetEnabled(null);
    setAiMutationError("");
    setAiConflict(false);
    setAiSuccess("");
  }, [accountId]);

  useEffect(() => {
    opsAbortRef.current?.abort();
    const controller = new AbortController();
    opsAbortRef.current = controller;
    const seq = opsSeqRef.current + 1;
    opsSeqRef.current = seq;
    setOpsLoading(true);
    setOpsError("");

    void loadOperations(appliedRange.from, appliedRange.to, { signal: controller.signal })
      .then((res) => {
        if (!mountedRef.current || controller.signal.aborted || opsSeqRef.current !== seq) {
          return;
        }
        setOpsData(res);
        setOpsLoading(false);
      })
      .catch((cause) => {
        if (!mountedRef.current || controller.signal.aborted || opsSeqRef.current !== seq) {
          return;
        }
        setOpsLoading(false);
        if (handleAuth(cause)) return;
        setOpsError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải dữ liệu giám sát nền tảng."
              : "Unable to load platform operations.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, appliedRange.from, appliedRange.to, opsNonce, loadOperations, handleAuth, vi]);

  useEffect(() => {
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    const seq = aiSeqRef.current + 1;
    aiSeqRef.current = seq;
    setAiLoading(true);
    setAiError("");

    void loadAiConnection({ signal: controller.signal })
      .then((res) => {
        if (!mountedRef.current || controller.signal.aborted || aiSeqRef.current !== seq) {
          return;
        }
        setAiData(res);
        setAiLoading(false);
      })
      .catch((cause) => {
        if (!mountedRef.current || controller.signal.aborted || aiSeqRef.current !== seq) {
          return;
        }
        setAiLoading(false);
        if (handleAuth(cause)) return;
        setAiError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải trạng thái kết nối AI."
              : "Unable to load AI connection status.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, aiNonce, loadAiConnection, handleAuth, vi]);

  const parsedRange = useMemo(
    () => buildUtcMonitoringRangeFromLocalDates(startDate, endDate),
    [startDate, endDate],
  );

  function handleApplyRange(e: React.FormEvent) {
    e.preventDefault();
    if (!parsedRange.ok) return;
    setAppliedRange({ from: parsedRange.from, to: parsedRange.to });
  }

  async function handleConfirmAiToggle() {
    if (pendingTargetEnabled === null || !aiData || aiSubmitting) return;
    setAiSubmitting(true);
    setAiMutationError("");
    setAiSuccess("");
    try {
      const updated = await submitAiConnection({
        enabled: pendingTargetEnabled,
        version: aiData.version,
      });
      if (!mountedRef.current) return;
      setPendingTargetEnabled(null);
      setAiData(updated);
      setAiConflict(false);
      setAiSuccess(
        updated.enabled
          ? vi
            ? "Đã bật sử dụng AI toàn nền tảng."
            : "Platform AI usage enabled."
          : vi
            ? "Đã tắt sử dụng AI toàn nền tảng; các doanh nghiệp dùng gói trả phí sẽ đánh giá qua quy tắc dự phòng."
            : "Platform AI usage disabled; subscription evaluations will use rules fallback.",
      );
      setOpsNonce((n) => n + 1);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (handleAuth(cause)) return;
      setPendingTargetEnabled(null);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setAiConflict(true);
        setAiMutationError(
          vi
            ? "Cấu hình AI đã thay đổi ở phiên khác (409). Đã tải lại trạng thái mới nhất; hãy kiểm tra lại trước khi xác nhận."
            : "AI connection changed elsewhere (409). Latest state reloaded; review before confirming again.",
        );
        setAiNonce((n) => n + 1);
      } else {
        setAiMutationError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể cập nhật cấu hình kết nối AI."
              : "Unable to update AI connection setting.",
        );
      }
    } finally {
      if (mountedRef.current) setAiSubmitting(false);
    }
  }

  const orderedCounts = opsData
    ? Object.entries(opsData.counts).sort(([a], [b]) => a.localeCompare(b))
    : [];

  return (
    <div className={subStyles.container} data-testid="platform-operations-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Tình trạng hệ thống & kết nối AI" : "Platform health & AI connection"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Theo dõi sức khỏe dịch vụ, số liệu vận hành theo khoảng (tối đa 31 ngày) và điều khiển công tắc AI toàn nền tảng."
              : "Monitor service health, operational metrics (max 31-day period), and platform-wide AI toggle."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            disabled={opsLoading || aiLoading}
            onClick={() => {
              setOpsNonce((n) => n + 1);
              setAiNonce((n) => n + 1);
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />{" "}
            {vi ? "Làm mới" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Service Health */}
      {opsError ? (
        <div className={draftStyles.bannerError} role="alert">
          <span>{opsError}</span>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setOpsNonce((n) => n + 1)}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      {opsData ? (
        <section className={draftStyles.sectionCard} data-testid="platform-ops-status-section">
          <div className={draftStyles.sectionHeader}>
            <h2 className={draftStyles.sectionTitle}>
              {vi ? "Trạng thái dịch vụ hiện tại" : "Current service status"}
            </h2>
            <span className={draftStyles.countPill}>
              {vi ? "Quan sát lúc" : "Observed at"}: {formatDateTime(opsData.observedAt, vi)}
            </span>
          </div>
          <div className={draftStyles.sectionBody}>
            <p className={draftStyles.fieldHint}>
              {vi
                ? `Số liệu theo kỳ đang hiển thị cho khoảng: ${formatDateTime(opsData.from, vi)} - ${formatDateTime(opsData.to, vi)}. Bộ đếm lỗi HTTP bắt đầu từ: ${formatDateTime(opsData.telemetryStartedAt, vi)}.`
                : `Period metrics reflect: ${formatDateTime(opsData.from, vi)} - ${formatDateTime(opsData.to, vi)}. In-memory error telemetry started at: ${formatDateTime(opsData.telemetryStartedAt, vi)}.`}
            </p>

            <div className={subStyles.grid}>
              <div className={subStyles.statCard}>
                <span className={subStyles.statLabel}>{vi ? "Cơ sở dữ liệu" : "Database"}</span>
                <div>
                  <span className={draftStyles.badgeEnabled}>
                    {getServiceStatusLabel("database", opsData.database, vi)}
                  </span>
                </div>
              </div>
              <div className={subStyles.statCard}>
                <span className={subStyles.statLabel}>
                  {vi ? "Thăm dò AI trực tiếp" : "Live AI probe"}
                </span>
                <div>
                  <span className={draftStyles.badgeSensitive}>
                    {getServiceStatusLabel("ai", opsData.ai, vi)}
                  </span>
                </div>
              </div>
              <div className={subStyles.statCard}>
                <span className={subStyles.statLabel}>
                  {vi ? "Bộ điều phối email" : "Email dispatcher"}
                </span>
                <div>
                  <span
                    className={
                      opsData.emailDispatcher === "CONFIGURED"
                        ? draftStyles.badgeEnabled
                        : draftStyles.badgeDisabled
                    }
                  >
                    {getServiceStatusLabel("email", opsData.emailDispatcher, vi)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : opsLoading ? (
        <div className={draftStyles.stateBox}>
          {vi ? "Đang tải trạng thái hệ thống..." : "Loading platform operations..."}
        </div>
      ) : null}

      {/* Platform AI Connection */}
      <section className={draftStyles.sectionCard} data-testid="platform-ai-connection-section">
        <div className={draftStyles.sectionHeader}>
          <div>
            <h2 className={draftStyles.sectionTitle}>
              <Zap size={15} aria-hidden="true" />{" "}
              {vi ? "Kết nối AI toàn nền tảng" : "Platform-wide AI connection"}
            </h2>
            <p className={draftStyles.fieldHint}>
              {vi
                ? "Thiết lập này áp dụng cho toàn bộ nền tảng. API hiện tại chỉ điều khiển bật/tắt công tắc AI; cấu hình endpoint/token do môi trường máy chủ quản lý."
                : "This setting applies across the entire platform. The API controls the AI enablement toggle only; URL/token settings are managed by server environment config."}
            </p>
          </div>
          {aiData ? (
            <span className={getAiStateBadgeClass(aiData.state)}>
              {getAiStateLabel(aiData.state, vi)}
            </span>
          ) : null}
        </div>

        <div className={draftStyles.sectionBody}>
          {aiError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{aiError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setAiNonce((n) => n + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          ) : aiLoading && !aiData ? (
            <div className={draftStyles.mutedText}>
              {vi ? "Đang tải trạng thái AI..." : "Loading AI connection..."}
            </div>
          ) : aiData ? (
            <>
              <div className={subStyles.grid}>
                <div className={subStyles.statCard}>
                  <span className={subStyles.statLabel}>
                    {vi ? "Đã bật sử dụng AI" : "AI enabled"}
                  </span>
                  <strong>{aiData.enabled ? (vi ? "Có" : "Yes") : vi ? "Không" : "No"}</strong>
                </div>
                <div className={subStyles.statCard}>
                  <span className={subStyles.statLabel}>
                    {vi ? "Trạng thái cấu hình" : "AI configured"}
                  </span>
                  <strong>
                    {aiData.configured ? (vi ? "Đã cấu hình" : "Configured") : vi ? "Chưa cấu hình" : "Not configured"}
                  </strong>
                </div>
                <div className={subStyles.statCard}>
                  <span className={subStyles.statLabel}>
                    {vi ? "Mức khả dụng" : "AI available"}
                  </span>
                  <strong>
                    {aiData.available ? (vi ? "Khả dụng" : "Available") : vi ? "Không khả dụng" : "Unavailable"}
                  </strong>
                </div>
              </div>

              <div className={draftStyles.mutedText}>
                {vi ? "Phiên bản mô hình" : "Model version"}:{" "}
                <strong>{aiData.modelVersion || "-"}</strong> ·{" "}
                {vi ? "Cập nhật lúc" : "Updated at"}: {formatDateTime(aiData.updatedAt, vi)}
              </div>

              {aiSuccess ? (
                <div className={draftStyles.bannerSuccess}>
                  {aiSuccess}
                </div>
              ) : null}

              {aiMutationError ? (
                <div className={draftStyles.bannerError} role="alert">
                  {aiMutationError}
                </div>
              ) : null}

              <div className={subStyles.formActions}>
                <button
                  type="button"
                  className={aiData.enabled ? draftStyles.dangerButton : draftStyles.primaryButton}
                  disabled={aiSubmitting || aiLoading}
                  onClick={() => {
                    setAiConflict(false);
                    setAiMutationError("");
                    setPendingTargetEnabled(!aiData.enabled);
                  }}
                >
                  {aiData.enabled
                    ? vi
                      ? "Tắt sử dụng AI"
                      : "Disable AI"
                    : vi
                      ? "Bật sử dụng AI"
                      : "Enable AI"}
                </button>
                {aiConflict ? (
                  <span className={draftStyles.mutedText}>
                    {vi
                      ? "Đã tải lại trạng thái mới nhất; bấm nút để xác nhận lại nếu vẫn muốn thay đổi."
                      : "Reloaded latest state; click the button to confirm again if needed."}
                  </span>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </section>

      {/* Period Filter for period-scoped metrics & failures */}
      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "Khoảng thời gian giám sát (tối đa 31 ngày)" : "Monitoring period (max 31 days)"}
          </h2>
        </div>
        <div className={draftStyles.sectionBody}>
          <form className={draftStyles.editorForm} onSubmit={handleApplyRange}>
            <div className={draftStyles.editorGrid}>
              <div className={draftStyles.formField}>
                <label className={draftStyles.formLabel} htmlFor="ops-start-date">
                  {vi ? "Từ ngày" : "From date"}
                </label>
                <input
                  id="ops-start-date"
                  type="date"
                  className={draftStyles.input}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className={draftStyles.formField}>
                <label className={draftStyles.formLabel} htmlFor="ops-end-date">
                  {vi ? "Đến hết ngày" : "To date (inclusive)"}
                </label>
                <input
                  id="ops-end-date"
                  type="date"
                  className={draftStyles.input}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
              <div className={subStyles.formActions} style={{ alignSelf: "end" }}>
                <button
                  type="submit"
                  className={draftStyles.primaryButton}
                  disabled={!parsedRange.ok || opsLoading}
                >
                  {vi ? "Áp dụng khoảng thời gian" : "Apply period"}
                </button>
              </div>
            </div>
            {!parsedRange.ok ? (
              <div className={draftStyles.bannerError}>
                {parsedRange.reason === "MAX_DAYS"
                  ? vi
                    ? "Khoảng giám sát tối đa là 31 ngày."
                    : "Monitoring period cannot exceed 31 days."
                  : parsedRange.reason === "ORDER"
                    ? vi
                      ? "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu."
                      : "End date must be on or after start date."
                    : vi
                      ? "Vui lòng chọn ngày hợp lệ."
                      : "Please select valid dates."}
              </div>
            ) : null}
          </form>
        </div>
      </section>

      {/* Operational Counts & Coverage */}
      {opsData ? (
        <>
          <section className={draftStyles.sectionCard}>
            <div className={draftStyles.sectionHeader}>
              <h2 className={draftStyles.sectionTitle}>
                {vi ? "Số liệu vận hành & phạm vi" : "Operational metrics & coverage"}
              </h2>
            </div>
            <div className={draftStyles.tableWrap}>
              <table className={draftStyles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "Chỉ số" : "Metric"}</th>
                    <th>{vi ? "Phạm vi dữ liệu" : "Scope"}</th>
                    <th>{vi ? "Số lượng" : "Count"}</th>
                  </tr>
                </thead>
                <tbody>
                  {orderedCounts.map(([key, value]) => {
                    const meta = getCountLabel(key, vi);
                    return (
                      <tr key={key}>
                        <td>{meta.label}</td>
                        <td className={draftStyles.mutedText}>{meta.scope}</td>
                        <td>
                          <strong>{value.toLocaleString(vi ? "vi-VN" : "en-US")}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={draftStyles.sectionBody}>
              <details>
                <summary className={draftStyles.mutedText}>
                  {vi ? "Giải thích phạm vi (coverage từ máy chủ)" : "Server coverage notes"}
                </summary>
                <ul className={draftStyles.rulesList} style={{ marginTop: 8 }}>
                  {Object.entries(opsData.coverage).map(([k, v]) => (
                    <li key={k} className={draftStyles.mutedText}>
                      <strong>{k}</strong>: {v}
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </section>

          <section className={draftStyles.sectionCard}>
            <div className={draftStyles.sectionHeader}>
              <h2 className={draftStyles.sectionTitle}>
                {vi ? "Sự cố vận hành gần đây" : "Recent operational failures"}
              </h2>
            </div>
            {opsData.recentFailures.length === 0 ? (
              <div className={draftStyles.stateBox}>
                {vi
                  ? "Không có sự cố nào được ghi nhận trong khoảng chọn."
                  : "No operational failures recorded in the selected period."}
              </div>
            ) : (
              <div className={draftStyles.tableWrap}>
                <table className={draftStyles.table}>
                  <thead>
                    <tr>
                      <th>{vi ? "Thời điểm" : "Occurred at"}</th>
                      <th>{vi ? "Phân loại" : "Category"}</th>
                      <th>{vi ? "Mã trạng thái" : "Status"}</th>
                      <th>{vi ? "Mã tham chiếu" : "Reference"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opsData.recentFailures.map((f, idx) => (
                      <tr key={`${f.occurredAt}-${idx}`}>
                        <td>{formatDateTime(f.occurredAt, vi)}</td>
                        <td>{f.category}</td>
                        <td>{f.status}</td>
                        <td className={draftStyles.mono}>{f.reference || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      <ActionConfirmDialog
        open={pendingTargetEnabled !== null}
        titleId="ai-connection-confirm-title"
        descId="ai-connection-confirm-desc"
        tone={pendingTargetEnabled === false ? "danger" : "primary"}
        title={
          pendingTargetEnabled
            ? vi
              ? "Xác nhận bật AI toàn nền tảng"
              : "Confirm enabling platform AI"
            : vi
              ? "Xác nhận tắt AI toàn nền tảng"
              : "Confirm disabling platform AI"
        }
        prompt={
          pendingTargetEnabled
            ? vi
              ? "Thay đổi này áp dụng toàn nền tảng: hệ thống sẽ sử dụng bộ phân loại AI khi máy chủ AI đã cấu hình và khả dụng. Tiếp tục cập nhật?"
              : "This change applies platform-wide: AI scoring will be used when configured and available. Proceed?"
            : vi
              ? "Thay đổi này áp dụng toàn nền tảng: tất cả doanh nghiệp sẽ không gọi bộ phân loại AI và chuyển sang đánh giá bằng quy tắc dự phòng. Tiếp tục tắt AI?"
              : "This change applies platform-wide: all enterprises will fall back to rule-based evaluation instead of calling AI. Disable AI?"
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận cập nhật" : "Confirm update"}
        confirmingLabel={vi ? "Đang cập nhật..." : "Updating..."}
        isSubmitting={aiSubmitting}
        onCancel={() => {
          if (!aiSubmitting) setPendingTargetEnabled(null);
        }}
        onConfirm={() => void handleConfirmAiToggle()}
      />
    </div>
  );
}
