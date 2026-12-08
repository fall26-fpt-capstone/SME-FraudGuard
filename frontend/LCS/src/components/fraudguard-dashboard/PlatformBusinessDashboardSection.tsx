"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CreditCard,
  Layers,
  Minus,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLanguage } from "@/context/LanguageContext";
import {
  addCalendarDays,
  buildDashboardQueryFromInclusiveDates,
  DEFAULT_PLATFORM_DASHBOARD_CURRENCY,
  fetchPlatformDashboard,
  formatDecimalMoneyString,
  formatVietnamAxisDate,
  formatVietnamCalendarDate,
  getDashboardPresetDates,
  getVietnamTodayIso,
  isDecimalZero,
  toSafeChartNumber,
  type PlatformDashboardPreset,
} from "@/services/platform-dashboard";
import { isWorkspaceServiceError } from "@/services/workspaces";
import type {
  PlatformDashboardGranularity,
  PlatformDashboardQuery,
  PlatformDashboardSnapshot,
} from "@/types/platform-dashboard";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import styles from "./PlatformBusinessDashboardSection.module.css";

export interface PlatformBusinessDashboardSectionProps {
  readonly accountId: string;
  readonly refreshNonce?: number;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly onGeneratedAtChange?: (generatedAt: string | null) => void;
  readonly loadDashboard?: (
    query: PlatformDashboardQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<PlatformDashboardSnapshot>;
}

function getSourceLabel(source: string, vi: boolean): string {
  switch (source) {
    case "PLATFORM_ALLOCATION":
      return vi ? "Cấp gói ban đầu" : "Initial plan allocation";
    case "VNPAY":
      return vi ? "Thanh toán VNPay" : "VNPay payment";
    default:
      return vi ? `Nguồn khác (${source})` : `Other source (${source})`;
  }
}

function formatCompactYAxis(value: number, vi: boolean): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString(vi ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })}${vi ? " tỷ" : "B"}`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString(vi ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })}${vi ? " tr" : "M"}`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toLocaleString(vi ? "vi-VN" : "en-US", { maximumFractionDigits: 1 })}k`;
  }
  return value.toLocaleString(vi ? "vi-VN" : "en-US");
}

function classifyChangePercent(
  changePercent: string | null,
): "none" | "positive" | "negative" | "zero" {
  if (changePercent === null) return "none";
  if (isDecimalZero(changePercent)) return "zero";
  return changePercent.trim().startsWith("-") ? "negative" : "positive";
}

export function PlatformBusinessDashboardSection({
  accountId,
  refreshNonce = 0,
  onSessionExpired,
  onUnauthenticated,
  onGeneratedAtChange,
  loadDashboard = fetchPlatformDashboard,
}: PlatformBusinessDashboardSectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const initialPreset = useMemo(() => getDashboardPresetDates("30d", getVietnamTodayIso()), []);
  const [startDate, setStartDate] = useState(initialPreset.startDate);
  const [endDate, setEndDate] = useState(initialPreset.endDate);
  const [granularity, setGranularity] = useState<PlatformDashboardGranularity>(
    initialPreset.granularity,
  );
  const [currency, setCurrency] = useState(DEFAULT_PLATFORM_DASHBOARD_CURRENCY);
  const [activePreset, setActivePreset] = useState<PlatformDashboardPreset | null>("30d");

  const [appliedQuery, setAppliedQuery] = useState<PlatformDashboardQuery>(() => {
    const built = buildDashboardQueryFromInclusiveDates(
      initialPreset.startDate,
      initialPreset.endDate,
      initialPreset.granularity,
      DEFAULT_PLATFORM_DASHBOARD_CURRENCY,
    );
    return built.ok
      ? built.query
      : {
          from: initialPreset.startDate,
          to: addCalendarDays(initialPreset.endDate, 1),
          granularity: "DAY",
          currency: DEFAULT_PLATFORM_DASHBOARD_CURRENCY,
        };
  });

  const [data, setData] = useState<PlatformDashboardSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [localRetryNonce, setLocalRetryNonce] = useState(0);

  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;
  const onGeneratedAtChangeRef = useRef(onGeneratedAtChange);
  onGeneratedAtChangeRef.current = onGeneratedAtChange;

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
    setData(null);
    setError("");
    onGeneratedAtChangeRef.current?.(null);
  }, [accountId]);

  useEffect(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    setLoading(true);
    setError("");

    void loadDashboard(appliedQuery, { signal: controller.signal })
      .then((snapshot) => {
        if (!mountedRef.current || controller.signal.aborted || seqRef.current !== seq) {
          return;
        }
        setData(snapshot);
        setLoading(false);
        onGeneratedAtChangeRef.current?.(snapshot.generatedAt);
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
              ? "Không thể tải dữ liệu tổng quan doanh thu nền tảng."
              : "Unable to load platform business dashboard.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, appliedQuery, refreshNonce, localRetryNonce, loadDashboard, handleAuth, vi]);

  const draftValidation = useMemo(
    () => buildDashboardQueryFromInclusiveDates(startDate, endDate, granularity, currency),
    [startDate, endDate, granularity, currency],
  );

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftValidation.ok) return;
    setAppliedQuery(draftValidation.query);
  };

  const handleSelectPreset = (preset: PlatformDashboardPreset) => {
    const dates = getDashboardPresetDates(preset, getVietnamTodayIso());
    setStartDate(dates.startDate);
    setEndDate(dates.endDate);
    setGranularity(dates.granularity);
    setActivePreset(preset);
    const built = buildDashboardQueryFromInclusiveDates(
      dates.startDate,
      dates.endDate,
      dates.granularity,
      currency,
    );
    if (built.ok) {
      setAppliedQuery(built.query);
    }
  };

  const canRenderCharts = typeof window !== "undefined";

  const seriesAdapter = useMemo(() => {
    if (!data) {
      return { rows: [], hasUnsafeNumber: false, allZero: true };
    }
    let hasUnsafeNumber = false;
    let allZero = true;
    const rows = data.revenue.series.map((pt) => {
      const safe = toSafeChartNumber(pt.amount);
      if (!safe.ok) {
        hasUnsafeNumber = true;
      }
      if (!isDecimalZero(pt.amount)) {
        allZero = false;
      }
      return {
        date: pt.date,
        axisLabel: formatVietnamAxisDate(pt.date, data.period.granularity, vi),
        fullDateLabel: formatVietnamCalendarDate(pt.date, data.period.granularity, vi),
        amountStr: pt.amount,
        formattedAmount: formatDecimalMoneyString(pt.amount, data.revenue.currency, vi),
        chartValue: safe.ok ? safe.value : 0,
        recognitionCount: pt.recognitionCount,
      };
    });
    return { rows, hasUnsafeNumber, allZero };
  }, [data, vi]);

  const sourcesAdapter = useMemo(() => {
    if (!data) {
      return { rows: [], hasUnsafeNumber: false, allZero: true };
    }
    let hasUnsafeNumber = false;
    let allZero = true;
    const rows = data.revenue.sources.map((src) => {
      const safe = toSafeChartNumber(src.amount);
      if (!safe.ok) {
        hasUnsafeNumber = true;
      }
      if (!isDecimalZero(src.amount)) {
        allZero = false;
      }
      const fill =
        src.source === "VNPAY"
          ? "var(--security-blue)"
          : src.source === "PLATFORM_ALLOCATION"
            ? "var(--security-purple)"
            : "var(--security-orange)";
      return {
        source: src.source,
        label: getSourceLabel(src.source, vi),
        amountStr: src.amount,
        formattedAmount: formatDecimalMoneyString(src.amount, data.revenue.currency, vi),
        chartValue: safe.ok ? safe.value : 0,
        recognitionCount: src.recognitionCount,
        fill,
      };
    });
    return { rows, hasUnsafeNumber, allZero };
  }, [data, vi]);

  const donutData = useMemo(() => {
    if (!data || data.enterprises.activated <= 0) return [];
    return [
      {
        key: "subscription",
        name: "Subscription",
        value: data.enterprises.subscription,
        pct: Math.round((data.enterprises.subscription / data.enterprises.activated) * 1000) / 10,
        fill: "var(--security-blue)",
      },
      {
        key: "free",
        name: "Free",
        value: data.enterprises.free,
        pct: Math.round((data.enterprises.free / data.enterprises.activated) * 1000) / 10,
        fill: "var(--security-green)",
      },
    ];
  }, [data]);

  const appliedInclusiveEnd = data ? addCalendarDays(data.period.to, -1) : null;
  const previousInclusiveEnd = data ? addCalendarDays(data.period.previousTo, -1) : null;
  const isShowingDifferentPeriodWhileLoading = Boolean(
    loading &&
      data &&
      (data.period.from !== appliedQuery.from ||
        data.period.to !== appliedQuery.to ||
        data.period.granularity !== appliedQuery.granularity ||
        data.revenue.currency !== appliedQuery.currency),
  );

  const changeKind = data ? classifyChangePercent(data.revenue.changePercent) : "none";

  return (
    <div className={styles.sectionStack} data-testid="platform-business-dashboard-section">
      {/* B. Revenue Period Filter */}
      <section className={styles.filterCard} aria-label={vi ? "Bộ lọc doanh thu" : "Revenue filter"}>
        <div className={styles.filterTopRow}>
          <div className={styles.filterTitleGroup}>
            <h2 className={styles.filterHeading}>
              {vi ? "Tổng quan kinh doanh & doanh thu ghi nhận" : "Business & recognized revenue overview"}
            </h2>
            <p className={styles.filterMeta}>
              {data && appliedInclusiveEnd && previousInclusiveEnd
                ? vi
                  ? `Kỳ đang áp dụng (${data.timezone}): ${formatVietnamCalendarDate(data.period.from, "DAY", true)} - ${formatVietnamCalendarDate(appliedInclusiveEnd, "DAY", true)} (${data.period.granularity === "MONTH" ? "Theo tháng" : "Theo ngày"}, ${data.revenue.currency}) · Kỳ so sánh liền trước: ${formatVietnamCalendarDate(data.period.previousFrom, "DAY", true)} - ${formatVietnamCalendarDate(previousInclusiveEnd, "DAY", true)}.`
                  : `Applied period (${data.timezone}): ${data.period.from} to ${appliedInclusiveEnd} (${data.period.granularity}, ${data.revenue.currency}) · Comparison period: ${data.period.previousFrom} to ${previousInclusiveEnd}.`
                : vi
                  ? "Kỳ doanh thu tính theo ngày lịch Việt Nam (Asia/Ho_Chi_Minh), tối đa 366 ngày."
                  : "Revenue period uses Vietnam calendar dates (Asia/Ho_Chi_Minh), up to 366 days."}
            </p>
          </div>
          <div className={styles.presetRow}>
            {(
              [
                { id: "7d", label: vi ? "7 ngày qua" : "Last 7 days" },
                { id: "30d", label: vi ? "30 ngày qua" : "Last 30 days" },
                { id: "this_month", label: vi ? "Tháng này" : "This month" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`${styles.presetBtn} ${
                  activePreset === preset.id ? styles.presetBtnActive : ""
                }`}
                disabled={loading}
                onClick={() => handleSelectPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleApplyFilter} noValidate>
          <div className={styles.filterGrid}>
            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="dashboard-from-date">
                {vi ? "Từ ngày" : "From date"}
              </label>
              <input
                id="dashboard-from-date"
                type="date"
                className={styles.filterControl}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setActivePreset(null);
                }}
              />
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="dashboard-to-date">
                {vi ? "Đến hết ngày" : "To date (inclusive)"}
              </label>
              <input
                id="dashboard-to-date"
                type="date"
                className={styles.filterControl}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setActivePreset(null);
                }}
              />
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="dashboard-granularity">
                {vi ? "Gộp theo" : "Granularity"}
              </label>
              <select
                id="dashboard-granularity"
                className={styles.filterControl}
                value={granularity}
                onChange={(e) => {
                  setGranularity(e.target.value as PlatformDashboardGranularity);
                  setActivePreset(null);
                }}
              >
                <option value="DAY">{vi ? "Theo ngày" : "Daily"}</option>
                <option value="MONTH">{vi ? "Theo tháng" : "Monthly"}</option>
              </select>
            </div>

            <div className={styles.filterField}>
              <label className={styles.filterLabel} htmlFor="dashboard-currency">
                {vi ? "Tiền tệ" : "Currency"}
              </label>
              <select
                id="dashboard-currency"
                className={styles.filterControl}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="VND">VND</option>
              </select>
            </div>

            <div>
              <button
                type="submit"
                className={draftStyles.primaryButton}
                disabled={!draftValidation.ok || loading}
              >
                {vi ? "Áp dụng" : "Apply"}
              </button>
            </div>
          </div>

          {!draftValidation.ok ? (
            <div className={`${draftStyles.bannerError} ${styles.validationBanner}`} role="alert">
              {draftValidation.reason === "MAX_DAYS"
                ? vi
                  ? "Khoảng doanh thu tối đa là 366 ngày."
                  : "Revenue period cannot exceed 366 days."
                : draftValidation.reason === "ORDER"
                  ? vi
                    ? "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu."
                    : "End date must be on or after start date."
                  : vi
                    ? "Vui lòng chọn ngày và tiền tệ hợp lệ."
                    : "Please enter valid dates and currency."}
            </div>
          ) : null}
        </form>

        {isShowingDifferentPeriodWhileLoading && data && appliedInclusiveEnd ? (
          <div className={styles.stalePeriodBadge} role="status" aria-live="polite">
            {vi
              ? `Đang tải kỳ mới... Số liệu bên dưới vẫn thuộc kỳ ${formatVietnamCalendarDate(data.period.from, "DAY", true)} - ${formatVietnamCalendarDate(appliedInclusiveEnd, "DAY", true)}.`
              : `Loading new period... Figures below still reflect ${data.period.from} to ${appliedInclusiveEnd}.`}
          </div>
        ) : null}
      </section>

      {error ? (
        <div className={draftStyles.bannerError} role="alert">
          <span>{error}</span>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setLocalRetryNonce((n) => n + 1)}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className={draftStyles.stateBox} role="status" aria-live="polite">
          {vi ? "Đang tải tổng quan doanh thu nền tảng..." : "Loading platform business overview..."}
        </div>
      ) : null}

      {data ? (
        <>
          {/* C. 4 KPI Cards */}
          <div className={styles.kpiGrid}>
            <div className={`${styles.kpiCard} ${styles.kpiCardRevenue}`}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>
                  {vi ? "Doanh thu ghi nhận trong kỳ" : "Recognized revenue in period"}
                </span>
                <Wallet size={16} className={styles.kpiIcon} aria-hidden="true" />
              </div>
              <div className={styles.kpiValue}>
                {formatDecimalMoneyString(data.revenue.recognizedAmount, data.revenue.currency, vi)}
              </div>
              <div className={styles.deltaRow}>
                {changeKind === "none" ? (
                  <span className={styles.deltaBadgeNeutral}>
                    <Minus size={13} aria-hidden="true" />
                    <span>{vi ? "Chưa có cơ sở so sánh" : "No comparison baseline"}</span>
                  </span>
                ) : changeKind === "positive" ? (
                  <span className={styles.deltaBadgePositive}>
                    <TrendingUp size={13} aria-hidden="true" />
                    <span>
                      +{data.revenue.changePercent}% {vi ? "so với kỳ trước" : "vs previous"}
                    </span>
                  </span>
                ) : changeKind === "negative" ? (
                  <span className={styles.deltaBadgeNegative}>
                    <TrendingDown size={13} aria-hidden="true" />
                    <span>
                      {data.revenue.changePercent}% {vi ? "so với kỳ trước" : "vs previous"}
                    </span>
                  </span>
                ) : (
                  <span className={styles.deltaBadgeNeutral}>
                    <Minus size={13} aria-hidden="true" />
                    <span>0% {vi ? "so với kỳ trước" : "vs previous"}</span>
                  </span>
                )}
              </div>
              <p className={styles.kpiMeta}>
                {vi ? "Kỳ trước:" : "Previous period:"}{" "}
                <strong>
                  {formatDecimalMoneyString(data.revenue.previousAmount, data.revenue.currency, vi)}
                </strong>{" "}
                · {data.revenue.recognitionCount.toLocaleString(vi ? "vi-VN" : "en-US")}{" "}
                {vi ? "lần ghi nhận" : "events"}
              </p>
            </div>

            <div className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>
                  {vi ? "Tổng doanh nghiệp hiện tại" : "Total enterprises"}
                </span>
                <Building2 size={16} className={styles.kpiIcon} aria-hidden="true" />
              </div>
              <div className={styles.kpiValue}>
                {data.enterprises.total.toLocaleString(vi ? "vi-VN" : "en-US")}
              </div>
              <p className={styles.kpiMeta}>
                {vi
                  ? `Snapshot hiện tại · ${data.enterprises.activated} đã kích hoạt · ${data.enterprises.onboarding} đang triển khai`
                  : `Current snapshot · ${data.enterprises.activated} activated · ${data.enterprises.onboarding} onboarding`}
              </p>
            </div>

            <div className={`${styles.kpiCard} ${styles.kpiCardTeal}`}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>
                  {vi ? "Doanh nghiệp có Subscription hiệu lực" : "Active Subscription enterprises"}
                </span>
                <CreditCard size={16} className={styles.kpiIcon} aria-hidden="true" />
              </div>
              <div className={styles.kpiValue}>
                {data.enterprises.subscription.toLocaleString(vi ? "vi-VN" : "en-US")}
              </div>
              <p className={styles.kpiMeta}>
                {vi
                  ? "Snapshot hiện tại · độc lập kỳ doanh thu"
                  : "Current snapshot · independent of revenue period"}
              </p>
            </div>

            <div className={`${styles.kpiCard} ${styles.kpiCardAmber}`}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>
                  {vi ? "Số gói đang cung cấp" : "Available plan offers"}
                </span>
                <Layers size={16} className={styles.kpiIcon} aria-hidden="true" />
              </div>
              <div className={styles.kpiValue}>
                {data.availableOffers.toLocaleString(vi ? "vi-VN" : "en-US")}
              </div>
              <p className={styles.kpiMeta}>
                {vi
                  ? "Snapshot hiện tại · gói đang mở bán"
                  : "Current snapshot · active catalog offers"}
              </p>
            </div>
          </div>

          {/* D & E. Main 2/3 Revenue Chart + 1/3 Enterprise Donut */}
          <div className={styles.primaryChartsRow}>
            <section
              className={styles.chartCard}
              aria-label={vi ? "Biểu đồ doanh thu ghi nhận theo thời gian" : "Recognized revenue over time chart"}
            >
              <div className={styles.chartHeader}>
                <div>
                  <h3 className={styles.chartTitle}>
                    {vi ? "Doanh thu ghi nhận theo thời gian" : "Recognized revenue over time"}
                  </h3>
                  <p className={styles.chartSubtitle}>
                    {data.period.granularity === "MONTH"
                      ? vi
                        ? `Đơn vị: ${data.revenue.currency} · Gộp theo tháng (tháng đầu/cuối có thể là một phần tháng theo khoảng chọn).`
                        : `Unit: ${data.revenue.currency} · Monthly buckets (first/last month may be partial).`
                      : vi
                        ? `Đơn vị: ${data.revenue.currency} · Dữ liệu theo ngày lịch Việt Nam (${data.timezone}).`
                        : `Unit: ${data.revenue.currency} · Daily Vietnam calendar buckets (${data.timezone}).`}
                  </p>
                </div>
              </div>

              {seriesAdapter.hasUnsafeNumber ? (
                <div className={styles.emptyStateBox}>
                  {vi
                    ? "Giá trị tiền vượt phạm vi hiển thị số học an toàn của biểu đồ. Vui lòng xem số tiền chính xác trong bảng đối chiếu bên dưới."
                    : "Monetary values exceed safe chart precision. Refer to exact decimal amounts in the table below."}
                </div>
              ) : (
                <>
                  {seriesAdapter.allZero ? (
                    <div className={styles.emptyStateBox}>
                      {vi
                        ? "Chưa có sự kiện ghi nhận doanh thu trong kỳ chọn (tất cả mốc bằng 0). Kỳ bằng 0 chỉ phản ánh chưa có sự kiện ghi nhận trong dữ liệu hiện tại."
                        : "No revenue recognition events recorded in this period (all buckets are 0). Zero reflects absence of recorded events."}
                    </div>
                  ) : null}
                  {canRenderCharts && seriesAdapter.rows.length > 0 ? (
                    <div className={styles.revenueChartCanvas}>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={seriesAdapter.rows}
                          margin={{ top: 10, right: 16, left: 8, bottom: 6 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--security-border)" />
                          <XAxis
                            dataKey="axisLabel"
                            interval="preserveStartEnd"
                            minTickGap={28}
                            tick={{ fontSize: 12, fill: "var(--security-muted)" }}
                            axisLine={{ stroke: "var(--security-border)" }}
                            tickLine={{ stroke: "var(--security-border)" }}
                          />
                          <YAxis
                            width={74}
                            tickFormatter={(val: number) => formatCompactYAxis(val, vi)}
                            tick={{ fontSize: 12, fill: "var(--security-text-secondary)" }}
                            axisLine={{ stroke: "var(--security-border)" }}
                            tickLine={false}
                          />
                          <ReferenceLine y={0} stroke="var(--security-border-strong)" />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) return null;
                              const row = payload[0]?.payload as (typeof seriesAdapter.rows)[number];
                              if (!row) return null;
                              return (
                                <div className={styles.tooltipBox}>
                                  <span className={styles.tooltipTitle}>{row.fullDateLabel}</span>
                                  <span className={styles.tooltipValue}>{row.formattedAmount}</span>
                                  <span className={styles.tooltipMeta}>
                                    {row.recognitionCount.toLocaleString(vi ? "vi-VN" : "en-US")}{" "}
                                    {vi ? "lần ghi nhận" : "recognition events"}
                                  </span>
                                </div>
                              );
                            }}
                          />
                          <Area
                            type="linear"
                            dataKey="chartValue"
                            stroke="var(--security-blue)"
                            strokeWidth={2.2}
                            fill="var(--security-blue)"
                            fillOpacity={0.14}
                            dot={{
                              r: seriesAdapter.rows.length === 1 ? 5 : 2.5,
                              fill: "var(--security-blue)",
                              strokeWidth: 0,
                            }}
                            activeDot={{ r: 5 }}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : null}
                </>
              )}

              <details>
                <summary className={styles.detailsSummary}>
                  {vi ? "Xem bảng số liệu theo mốc thời gian" : "View period data table"}
                </summary>
                <div className={styles.fallbackTableWrap}>
                  <table className={draftStyles.table}>
                    <thead>
                      <tr>
                        <th>{vi ? "Mốc thời gian" : "Period bucket"}</th>
                        <th>{vi ? "Số tiền ghi nhận" : "Recognized amount"}</th>
                        <th>{vi ? "Số lần ghi nhận" : "Events"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seriesAdapter.rows.map((row) => (
                        <tr key={row.date}>
                          <td>{row.fullDateLabel}</td>
                          <td>
                            <strong>{row.formattedAmount}</strong>
                          </td>
                          <td>{row.recognitionCount.toLocaleString(vi ? "vi-VN" : "en-US")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </section>

            {/* E. Activated Enterprise Composition Donut */}
            <section
              className={styles.chartCard}
              aria-label={vi ? "Cơ cấu doanh nghiệp đã kích hoạt" : "Activated enterprise breakdown"}
            >
              <div className={styles.chartHeader}>
                <div>
                  <h3 className={styles.chartTitle}>
                    {vi ? "Cơ cấu doanh nghiệp đã kích hoạt" : "Activated enterprise mix"}
                  </h3>
                  <p className={styles.chartSubtitle}>
                    {vi
                      ? "Snapshot hiện tại · Chỉ tính nhóm đã kích hoạt (Free + Subscription)."
                      : "Current snapshot · Activated enterprises only (Free + Subscription)."}
                  </p>
                </div>
              </div>

              {data.enterprises.activated === 0 ? (
                <div className={styles.emptyStateBox}>
                  {vi
                    ? "Chưa có doanh nghiệp đã kích hoạt (0) để tính tỷ lệ Free / Subscription."
                    : "No activated enterprises (0) to compute Free / Subscription split."}
                </div>
              ) : (
                <>
                  {canRenderCharts ? (
                    <div className={styles.donutWrap}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={donutData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius="58%"
                            outerRadius="82%"
                            paddingAngle={2}
                            isAnimationActive={false}
                          >
                            {donutData.map((entry) => (
                              <Cell key={entry.key} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload || payload.length === 0) return null;
                              const row = payload[0]?.payload as (typeof donutData)[number];
                              if (!row) return null;
                              return (
                                <div className={styles.tooltipBox}>
                                  <span className={styles.tooltipTitle}>{row.name}</span>
                                  <span className={styles.tooltipValue}>
                                    {row.value.toLocaleString(vi ? "vi-VN" : "en-US")}{" "}
                                    {vi ? "doanh nghiệp" : "enterprises"} ({row.pct}%)
                                  </span>
                                </div>
                              );
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className={styles.donutCenter}>
                        <span className={styles.donutCenterValue}>
                          {data.enterprises.activated.toLocaleString(vi ? "vi-VN" : "en-US")}
                        </span>
                        <span className={styles.donutCenterLabel}>
                          {vi ? "Đã kích hoạt" : "Activated"}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <ul className={styles.legendList}>
                    {donutData.map((item) => (
                      <li key={item.key} className={styles.legendItem}>
                        <span className={styles.legendName}>
                          <span
                            className={
                              item.key === "subscription"
                                ? styles.legendDotBlue
                                : styles.legendDotGreen
                            }
                            aria-hidden="true"
                          />
                          <span>{item.name}</span>
                        </span>
                        <span className={styles.legendValue}>
                          {item.value.toLocaleString(vi ? "vi-VN" : "en-US")} ({item.pct}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <div className={styles.donutFootnoteBox}>
                <div className={styles.donutFootnoteRow}>
                  <span>{vi ? "Đang triển khai (Onboarding)" : "Onboarding (not yet activated)"}</span>
                  <strong>{data.enterprises.onboarding.toLocaleString(vi ? "vi-VN" : "en-US")}</strong>
                </div>
                <div className={styles.donutFootnoteRow}>
                  <span>
                    {vi
                      ? "Subscription đã hết hạn (thuộc nhóm Free)"
                      : "Expired Subscription (subset of Free)"}
                  </span>
                  <strong>
                    {data.enterprises.expiredSubscription.toLocaleString(vi ? "vi-VN" : "en-US")}
                  </strong>
                </div>
              </div>
            </section>
          </div>

          {/* F. Revenue Sources */}
          <section
            className={styles.chartCard}
            aria-label={vi ? "Nguồn doanh thu ghi nhận" : "Recognized revenue sources"}
          >
            <div className={styles.chartHeader}>
              <div>
                <h3 className={styles.chartTitle}>
                  {vi ? "Nguồn doanh thu ghi nhận" : "Recognized revenue by source"}
                </h3>
                <p className={styles.chartSubtitle}>
                  {vi
                    ? "Gồm Cấp gói ban đầu (có thể không phát sinh thu tiền trực tuyến) và Thanh toán VNPay."
                    : "Includes Initial plan allocation (may not involve online payment) and VNPay payment."}
                </p>
              </div>
            </div>

            <div className={styles.sourcesGrid}>
              <div>
                {sourcesAdapter.hasUnsafeNumber ? (
                  <div className={styles.emptyStateBox}>
                    {vi
                      ? "Giá trị vượt phạm vi số học an toàn của biểu đồ; xem số chính xác ở bảng kế bên."
                      : "Values exceed safe chart precision; see exact amounts in the adjacent table."}
                  </div>
                ) : canRenderCharts && sourcesAdapter.rows.length > 0 ? (
                  <div className={styles.sourceChartCanvas}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={sourcesAdapter.rows}
                        layout="vertical"
                        margin={{ top: 6, right: 20, left: 10, bottom: 6 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--security-border)" />
                        <XAxis
                          type="number"
                          tickFormatter={(val: number) => formatCompactYAxis(val, vi)}
                          tick={{ fontSize: 12, fill: "var(--security-muted)" }}
                          axisLine={{ stroke: "var(--security-border)" }}
                          tickLine={{ stroke: "var(--security-border)" }}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={150}
                          tick={{ fontSize: 12, fill: "var(--security-text-secondary)" }}
                          axisLine={{ stroke: "var(--security-border)" }}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: "var(--security-row-hover)" }}
                          content={({ active, payload }) => {
                            if (!active || !payload || payload.length === 0) return null;
                            const row = payload[0]?.payload as (typeof sourcesAdapter.rows)[number];
                            if (!row) return null;
                            return (
                              <div className={styles.tooltipBox}>
                                <span className={styles.tooltipTitle}>{row.label}</span>
                                <span className={styles.tooltipValue}>{row.formattedAmount}</span>
                                <span className={styles.tooltipMeta}>
                                  {row.recognitionCount.toLocaleString(vi ? "vi-VN" : "en-US")}{" "}
                                  {vi ? "lần ghi nhận" : "recognition events"}
                                </span>
                              </div>
                            );
                          }}
                        />
                        <Bar dataKey="chartValue" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                          {sourcesAdapter.rows.map((entry) => (
                            <Cell key={entry.source} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : null}
              </div>

              <div className={draftStyles.tableWrap}>
                <table className={draftStyles.table}>
                  <thead>
                    <tr>
                      <th>{vi ? "Nguồn ghi nhận" : "Source"}</th>
                      <th>{vi ? "Số lần" : "Events"}</th>
                      <th>{vi ? "Số tiền ghi nhận" : "Recognized amount"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sourcesAdapter.rows.map((row) => (
                      <tr key={row.source}>
                        <td>{row.label}</td>
                        <td>{row.recognitionCount.toLocaleString(vi ? "vi-VN" : "en-US")}</td>
                        <td>
                          <strong>{row.formattedAmount}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
