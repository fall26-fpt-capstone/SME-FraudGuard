"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  downloadWorkspaceReportCsv,
  fetchWorkspaceEnterpriseReport,
  generateWorkspaceEnterpriseReport,
  isWorkspaceServiceError,
  validateWorkspaceId,
} from "@/services/workspaces";
import type {
  WorkspaceEnterpriseReport,
  WorkspaceGenerateReportPayload,
  WorkspaceReportCategory,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const MAX_REPORT_DAYS = 366;

export interface WorkspaceReportsViewProps {
  readonly accountId: string;
  readonly initialReportId?: string | null;
  readonly onSyncReportIdUrl?: (reportId: string | null) => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly generateReport?: (
    payload: WorkspaceGenerateReportPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceEnterpriseReport>;
  readonly loadReport?: (
    reportId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceEnterpriseReport>;
  readonly exportReportCsv?: (
    reportId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<{ readonly blob: Blob; readonly filename: string }>;
}

function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultDateRange(): { readonly startDate: string; readonly endDate: string } {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  return {
    startDate: toLocalDateInputValue(start),
    endDate: toLocalDateInputValue(end),
  };
}

export function buildUtcRangeFromLocalDates(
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
  const startCheck = toLocalDateInputValue(startLocal);
  if (startCheck !== startDate) {
    return { ok: false, field: "start", reason: "REQUIRED" };
  }
  const endCheck = toLocalDateInputValue(new Date(ey, em - 1, ed, 0, 0, 0, 0));
  if (endCheck !== endDate) {
    return { ok: false, field: "end", reason: "REQUIRED" };
  }
  const diffMs = endExclusiveLocal.getTime() - startLocal.getTime();
  if (diffMs <= 0) {
    return { ok: false, field: "end", reason: "ORDER" };
  }
  const dayCount = Math.round(diffMs / (24 * 60 * 60 * 1000));
  if (dayCount > MAX_REPORT_DAYS) {
    return { ok: false, field: "end", reason: "MAX_DAYS" };
  }
  return {
    ok: true,
    from: startLocal.toISOString(),
    to: endExclusiveLocal.toISOString(),
    dayCount,
  };
}

function getCategoryLabel(category: WorkspaceReportCategory, vi: boolean): string {
  switch (category) {
    case "DETECTION":
      return vi ? "Phát hiện & cảnh báo (DETECTION)" : "Detection (DETECTION)";
    case "INVESTIGATION":
      return vi ? "Hồ sơ điều tra (INVESTIGATION)" : "Investigation (INVESTIGATION)";
    case "ALL":
      return vi ? "Tổng hợp tất cả (ALL)" : "All metrics (ALL)";
  }
}

function getReportCountLabel(key: string, vi: boolean): string {
  switch (key) {
    case "acceptedTransactions":
      return vi ? "Giao dịch đã tiếp nhận trong kỳ" : "Accepted transactions in period";
    case "attempts":
      return vi ? "Lượt đánh giá giao dịch trong kỳ" : "Evaluation attempts in period";
    case "abnormalAttempts":
      return vi ? "Lượt đánh giá bất thường trong kỳ" : "Abnormal attempts in period";
    case "openedCases":
      return vi ? "Hồ sơ điều tra mở trong kỳ" : "Cases opened in period";
    case "currentlyClosedCases":
      return vi
        ? "Hồ sơ mở trong kỳ hiện đã đóng"
        : "Cases opened in period now closed";
    default:
      return key;
  }
}

function formatDateTime(value: string, vi: boolean): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleString(vi ? "vi-VN" : "en-US");
}

function getLocalTimezoneLabel(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "local";
  } catch {
    return "local";
  }
}

export function WorkspaceReportsView({
  accountId,
  initialReportId = null,
  onSyncReportIdUrl,
  onSessionExpired,
  onUnauthenticated,
  generateReport = generateWorkspaceEnterpriseReport,
  loadReport = fetchWorkspaceEnterpriseReport,
  exportReportCsv = downloadWorkspaceReportCsv,
}: WorkspaceReportsViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const defaults = useMemo(() => getDefaultDateRange(), []);
  const [startDate, setStartDate] = useState(defaults.startDate);
  const [endDate, setEndDate] = useState(defaults.endDate);
  const [category, setCategory] = useState<WorkspaceReportCategory>("ALL");

  const [lookupIdInput, setLookupIdInput] = useState(initialReportId ?? "");
  const [lookupError, setLookupError] = useState("");

  const [activeReport, setActiveReport] = useState<WorkspaceEnterpriseReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [loadReportError, setLoadReportError] = useState("");

  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");

  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportError, setExportError] = useState("");

  const mountedRef = useRef(true);
  const loadAbortRef = useRef<AbortController | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;
  const onSyncUrlRef = useRef(onSyncReportIdUrl);
  onSyncUrlRef.current = onSyncReportIdUrl;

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
      loadAbortRef.current?.abort();
      exportAbortRef.current?.abort();
    };
  }, []);

  // Reset state when switching authenticated account
  useEffect(() => {
    loadAbortRef.current?.abort();
    exportAbortRef.current?.abort();
    loadSeqRef.current += 1;
    setActiveReport(null);
    setLoadReportError("");
    setGenerateError("");
    setExportError("");
    setConfirmGenerateOpen(false);
  }, [accountId]);

  const fetchReportById = useCallback(
    async (rawId: string) => {
      const validId = validateWorkspaceId(rawId.trim());
      if (!validId) {
        setLookupError(
          vi
            ? "Mã báo cáo không đúng định dạng UUID."
            : "Report ID must be a valid UUID.",
        );
        return;
      }
      setLookupError("");
      setLoadReportError("");
      setExportError("");
      loadAbortRef.current?.abort();
      const controller = new AbortController();
      loadAbortRef.current = controller;
      const seq = loadSeqRef.current + 1;
      loadSeqRef.current = seq;
      setLoadingReport(true);

      try {
        const fetched = await loadReport(validId, { signal: controller.signal });
        if (!mountedRef.current || controller.signal.aborted || loadSeqRef.current !== seq) {
          return;
        }
        setActiveReport(fetched);
        setLoadingReport(false);
        onSyncUrlRef.current?.(fetched.id);
      } catch (cause) {
        if (!mountedRef.current || controller.signal.aborted || loadSeqRef.current !== seq) {
          return;
        }
        setLoadingReport(false);
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 404) {
          setLoadReportError(
            vi
              ? "Không tìm thấy báo cáo theo mã đã yêu cầu trong doanh nghiệp này."
              : "Report not found for this enterprise.",
          );
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setLoadReportError(
            vi
              ? "Tài khoản không có quyền truy cập báo cáo này."
              : "You do not have permission to view this report.",
          );
          return;
        }
        setLoadReportError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải báo cáo."
              : "Unable to load report.",
        );
      }
    },
    [loadReport, handleAuth, vi],
  );

  // Open report from URL ?reportId=... on initial mount / F5
  useEffect(() => {
    if (!initialReportId) return;
    setLookupIdInput(initialReportId);
    void fetchReportById(initialReportId);
  }, [accountId, initialReportId, fetchReportById]);

  const parsedRange = useMemo(
    () => buildUtcRangeFromLocalDates(startDate, endDate),
    [startDate, endDate],
  );

  const rangeFieldError = useMemo(() => {
    if (parsedRange.ok) return null;
    if (parsedRange.reason === "REQUIRED") {
      return {
        field: parsedRange.field,
        message: vi ? "Vui lòng chọn ngày hợp lệ." : "Please select a valid date.",
      };
    }
    if (parsedRange.reason === "ORDER") {
      return {
        field: "end" as const,
        message: vi
          ? "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu."
          : "End date must be on or after start date.",
      };
    }
    return {
      field: "end" as const,
      message: vi
        ? "Khoảng thời gian báo cáo tối đa là 366 ngày."
        : "Report period cannot exceed 366 days.",
    };
  }, [parsedRange, vi]);

  function handleOpenGenerateConfirm(e: React.FormEvent) {
    e.preventDefault();
    setGenerateError("");
    if (!parsedRange.ok) return;
    setConfirmGenerateOpen(true);
  }

  async function handleConfirmGenerate() {
    if (!parsedRange.ok || generating) return;
    setGenerating(true);
    setGenerateError("");
    setExportError("");
    loadSeqRef.current += 1;
    const seq = loadSeqRef.current;

    try {
      const created = await generateReport({
        from: parsedRange.from,
        to: parsedRange.to,
        category,
      });
      if (!mountedRef.current || loadSeqRef.current !== seq) return;
      setConfirmGenerateOpen(false);
      setActiveReport(created);
      setLookupIdInput(created.id);
      setLoadReportError("");
      onSyncUrlRef.current?.(created.id);
    } catch (cause) {
      if (!mountedRef.current) return;
      setConfirmGenerateOpen(false);
      if (handleAuth(cause)) return;
      setGenerateError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tạo báo cáo thống kê. Thông số đang nhập được giữ nguyên; vui lòng kiểm tra và thử lại thủ công."
            : "Unable to generate report. Your inputs are preserved; please review and retry manually.",
      );
    } finally {
      if (mountedRef.current) setGenerating(false);
    }
  }

  async function handleDownloadCsv() {
    if (!activeReport || exportingCsv) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExportingCsv(true);
    setExportError("");

    try {
      const { blob, filename } = await exportReportCsv(activeReport.id, {
        signal: controller.signal,
      });
      if (!mountedRef.current || controller.signal.aborted) return;
      if (typeof URL !== "undefined" && typeof document !== "undefined") {
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(objectUrl);
      }
    } catch (cause) {
      if (!mountedRef.current || controller.signal.aborted) return;
      if (handleAuth(cause)) return;
      setExportError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tải tệp CSV cho báo cáo này."
            : "Unable to download CSV for this report.",
      );
    } finally {
      if (mountedRef.current) setExportingCsv(false);
    }
  }

  const filterDiffersFromActive =
    activeReport !== null &&
    parsedRange.ok &&
    (activeReport.category !== category ||
      Date.parse(activeReport.from) !== Date.parse(parsedRange.from) ||
      Date.parse(activeReport.to) !== Date.parse(parsedRange.to));

  const sortedCountEntries = activeReport
    ? Object.entries(activeReport.counts).sort(([a], [b]) => a.localeCompare(b))
    : [];

  const tzLabel = useMemo(() => getLocalTimezoneLabel(), []);

  return (
    <div className={subStyles.container} data-testid="workspace-reports-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Báo cáo thống kê doanh nghiệp" : "Enterprise reports"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Tạo báo cáo theo khoảng thời gian và loại chỉ số, hoặc mở lại báo cáo đã tạo qua mã báo cáo (hiện chưa có API danh sách lịch sử báo cáo)."
              : "Generate period reports by category or reopen an existing report by ID (a report history list endpoint is not yet provided by the backend)."}
          </p>
        </div>
      </div>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "Tạo báo cáo mới" : "Generate new report"}
          </h2>
        </div>
        <div className={draftStyles.sectionBody}>
          <form className={draftStyles.editorForm} onSubmit={handleOpenGenerateConfirm}>
            <div className={draftStyles.editorGrid}>
              <div className={draftStyles.formField}>
                <label className={draftStyles.formLabel} htmlFor="report-start-date">
                  {vi ? "Từ ngày (tính từ 00:00)" : "Start date (from 00:00)"}
                </label>
                <input
                  id="report-start-date"
                  type="date"
                  className={draftStyles.input}
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setGenerateError("");
                  }}
                />
                {rangeFieldError?.field === "start" ? (
                  <div className={draftStyles.bannerError}>{rangeFieldError.message}</div>
                ) : null}
              </div>

              <div className={draftStyles.formField}>
                <label className={draftStyles.formLabel} htmlFor="report-end-date">
                  {vi ? "Đến hết ngày (bao gồm cuối ngày)" : "End date (inclusive)"}
                </label>
                <input
                  id="report-end-date"
                  type="date"
                  className={draftStyles.input}
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setGenerateError("");
                  }}
                />
                {rangeFieldError?.field === "end" ? (
                  <div className={draftStyles.bannerError}>{rangeFieldError.message}</div>
                ) : null}
              </div>

              <div className={draftStyles.formField}>
                <label className={draftStyles.formLabel} htmlFor="report-category">
                  {vi ? "Loại báo cáo" : "Report category"}
                </label>
                <select
                  id="report-category"
                  className={draftStyles.select}
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value as WorkspaceReportCategory);
                    setGenerateError("");
                  }}
                >
                  <option value="ALL">{getCategoryLabel("ALL", vi)}</option>
                  <option value="DETECTION">{getCategoryLabel("DETECTION", vi)}</option>
                  <option value="INVESTIGATION">{getCategoryLabel("INVESTIGATION", vi)}</option>
                </select>
              </div>
            </div>

            <p className={draftStyles.fieldHint}>
              {vi
                ? `Quy ước biên thời gian: tính trọn các ngày đã chọn theo múi giờ ${tzLabel} và quy đổi sang khoảng nửa mở [from, to) UTC (tối đa 366 ngày) để không bỏ sót dữ liệu cuối ngày.`
                : `Boundary note: covers the full selected calendar days in ${tzLabel}, converted to UTC half-open [from, to) (max 366 days) so end-of-day records are included.`}
            </p>

            {generateError ? (
              <div className={draftStyles.bannerError} role="alert">
                {generateError}
              </div>
            ) : null}

            <div className={subStyles.formActions}>
              <button
                type="submit"
                className={draftStyles.primaryButton}
                disabled={!parsedRange.ok || generating}
              >
                <FileText size={15} aria-hidden="true" />{" "}
                {generating
                  ? vi
                    ? "Đang tạo báo cáo..."
                    : "Generating..."
                  : vi
                    ? "Tạo báo cáo"
                    : "Generate report"}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "Mở lại báo cáo theo mã" : "Open report by ID"}
          </h2>
          <span className={draftStyles.countPill}>
            {vi ? "Thao tác phụ" : "Secondary lookup"}
          </span>
        </div>
        <div className={draftStyles.sectionBody}>
          <div className={draftStyles.editorGrid}>
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="report-lookup-id">
                {vi ? "Mã báo cáo (UUID)" : "Report ID (UUID)"}
              </label>
              <input
                id="report-lookup-id"
                className={draftStyles.input}
                value={lookupIdInput}
                onChange={(e) => {
                  setLookupIdInput(e.target.value);
                  setLookupError("");
                }}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
              {lookupError ? (
                <div className={draftStyles.bannerError}>{lookupError}</div>
              ) : null}
            </div>
            <div className={subStyles.formActions} style={{ alignSelf: "end" }}>
              <button
                id="report-lookup-submit"
                type="button"
                className={draftStyles.secondaryButton}
                disabled={!lookupIdInput.trim()}
                onClick={() => void fetchReportById(lookupIdInput)}
              >
                {loadingReport
                  ? vi
                    ? "Đang tải..."
                    : "Loading..."
                  : vi
                    ? "Mở báo cáo"
                    : "Open report"}
              </button>
            </div>
          </div>
          {loadReportError ? (
            <div className={draftStyles.bannerError} role="alert">
              {loadReportError}
            </div>
          ) : null}
        </div>
      </section>

      {activeReport ? (
        <section className={draftStyles.sectionCard} data-testid="active-enterprise-report">
          <div className={draftStyles.sectionHeader}>
            <div>
              <h2 className={draftStyles.sectionTitle}>
                {vi ? "Kết quả báo cáo đang mở" : "Active report"}
              </h2>
              <div className={draftStyles.mutedText}>
                {getCategoryLabel(activeReport.category, vi)} ·{" "}
                <span className={draftStyles.badgeEnabled}>{activeReport.status}</span>
              </div>
            </div>
            <button
              type="button"
              className={draftStyles.primaryButton}
              disabled={exportingCsv || loadingReport}
              onClick={() => void handleDownloadCsv()}
            >
              <Download size={15} aria-hidden="true" />{" "}
              {exportingCsv
                ? vi
                  ? "Đang tải CSV..."
                  : "Downloading CSV..."
                : vi
                  ? "Tải CSV"
                  : "Download CSV"}
            </button>
          </div>

          <div className={draftStyles.sectionBody}>
            {filterDiffersFromActive ? (
              <div className={draftStyles.bannerInfo}>
                {vi
                  ? "Bộ lọc phía trên đang khác với thông số của báo cáo đang hiển thị. Bấm \"Tạo báo cáo\" nếu bạn muốn sinh báo cáo mới theo bộ lọc vừa chỉnh."
                  : "The filter inputs above differ from this displayed report. Click \"Generate report\" to create a new report for the updated range."}
              </div>
            ) : null}

            {exportError ? (
              <div className={draftStyles.bannerError} role="alert">
                {exportError}
              </div>
            ) : null}

            <div className={draftStyles.mutedText}>
              <div>
                {vi ? "Khoảng thời gian báo cáo" : "Report interval"}:{" "}
                <strong>
                  {formatDateTime(activeReport.from, vi)} - {formatDateTime(activeReport.to, vi)}
                </strong>
              </div>
              <div>
                {vi ? "Thời điểm tạo" : "Generated at"}:{" "}
                {formatDateTime(activeReport.generatedAt, vi)}
              </div>
            </div>
          </div>

          <div className={draftStyles.tableWrap}>
            <table className={draftStyles.table}>
              <thead>
                <tr>
                  <th>{vi ? "Chỉ số" : "Metric"}</th>
                  <th>{vi ? "Khóa dữ liệu" : "Key"}</th>
                  <th>{vi ? "Giá trị" : "Count"}</th>
                </tr>
              </thead>
              <tbody>
                {sortedCountEntries.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      {vi ? "Không có chỉ số nào trong báo cáo." : "No metrics returned."}
                    </td>
                  </tr>
                ) : (
                  sortedCountEntries.map(([key, value]) => (
                    <tr key={key}>
                      <td>{getReportCountLabel(key, vi)}</td>
                      <td className={draftStyles.mono}>{key}</td>
                      <td>
                        <strong>{value.toLocaleString(vi ? "vi-VN" : "en-US")}</strong>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <details style={{ marginTop: 12 }}>
            <summary className={draftStyles.mutedText}>
              {vi ? "Thông tin kỹ thuật đối chiếu" : "Technical reference details"}
            </summary>
            <div className={draftStyles.mutedText} style={{ marginTop: 6 }}>
              <div>
                reportId: <span className={draftStyles.mono}>{activeReport.id}</span>
              </div>
              <div>
                workspaceId:{" "}
                <span className={draftStyles.mono}>{activeReport.workspaceId}</span>
              </div>
              <div>
                generatedBy:{" "}
                <span className={draftStyles.mono}>{activeReport.generatedBy}</span>
              </div>
              <div>
                UTC from/to:{" "}
                <span className={draftStyles.mono}>
                  {activeReport.from} .. {activeReport.to}
                </span>
              </div>
            </div>
          </details>
        </section>
      ) : !loadingReport && !loadReportError ? (
        <section className={draftStyles.stateBox}>
          <span>
            {vi
              ? "Chưa có báo cáo nào đang mở. Chọn khoảng thời gian và loại báo cáo ở trên rồi bấm \"Tạo báo cáo\", hoặc nhập mã báo cáo để mở lại."
              : "No report is currently open. Choose a date range and category above to generate one, or enter a report ID to open it."}
          </span>
        </section>
      ) : null}

      <ActionConfirmDialog
        open={confirmGenerateOpen}
        titleId="generate-report-confirm-title"
        descId="generate-report-confirm-desc"
        title={vi ? "Xác nhận tạo báo cáo" : "Confirm report generation"}
        prompt={
          parsedRange.ok
            ? vi
              ? `Tạo báo cáo ${getCategoryLabel(category, true)} cho khoảng ngày ${startDate} đến ${endDate} (${parsedRange.dayCount} ngày, UTC: ${parsedRange.from} -> ${parsedRange.to})?`
              : `Generate ${getCategoryLabel(category, false)} report for ${startDate} to ${endDate} (${parsedRange.dayCount} days, UTC: ${parsedRange.from} -> ${parsedRange.to})?`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận tạo báo cáo" : "Confirm generate"}
        confirmingLabel={vi ? "Đang tạo báo cáo..." : "Generating..."}
        isSubmitting={generating}
        onCancel={() => {
          if (!generating) setConfirmGenerateOpen(false);
        }}
        onConfirm={() => void handleConfirmGenerate()}
      />
    </div>
  );
}
