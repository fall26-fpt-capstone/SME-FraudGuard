"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, Upload, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  fetchWorkspaceImportDetail,
  fetchWorkspaceImports,
  importWorkspaceCsv,
  importWorkspaceExcel,
  isWorkspaceServiceError,
  MAX_IMPORT_COLUMN_NAME_LENGTH,
  MAX_IMPORT_CSV_CHARS,
  MAX_IMPORT_EXCEL_BYTES,
  validateWorkspaceImportExcelFile,
} from "@/services/workspaces";
import type {
  WorkspaceCsvImportPayload,
  WorkspaceImportResponse,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

export interface OperatorDataImportViewProps {
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly submitCsv?: (
    payload: WorkspaceCsvImportPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceImportResponse>;
  readonly submitExcel?: (
    file: File,
    idColumn: string,
    timeColumn: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceImportResponse>;
  readonly loadHistory?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceImportResponse[]>;
  readonly loadDetail?: (
    importId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceImportResponse>;
}

const HISTORY_PAGE_SIZE = 10;

function formatDateTime(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa hoàn tất" : "Not completed";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function getBatchStatusLabel(status: string, vi: boolean): string {
  switch (status) {
    case "COMPLETED":
      return vi ? "Hoàn tất" : "Completed";
    case "PROCESSING":
      return vi ? "Đang xử lý" : "Processing";
    case "FAILED":
      return vi ? "Thất bại giữa chừng" : "Failed";
    default:
      return status;
  }
}

function getBatchStatusClass(status: string): string {
  switch (status) {
    case "COMPLETED":
      return draftStyles.badgeYes;
    case "PROCESSING":
      return draftStyles.badgeSensitive;
    case "FAILED":
      return draftStyles.badgeFail;
    default:
      return draftStyles.badgeDisabled;
  }
}

function getRowStatusLabel(status: string, vi: boolean): string {
  switch (status) {
    case "PROCESSED":
      return vi ? "Tiếp nhận" : "Accepted";
    case "DUPLICATE":
      return vi ? "Trùng lặp" : "Duplicate";
    case "CONFLICT":
      return vi ? "Xung đột dữ liệu" : "Conflict";
    case "INVALID":
      return vi ? "Lỗi dòng" : "Invalid";
    default:
      return status;
  }
}

function getRowStatusClass(status: string): string {
  switch (status) {
    case "PROCESSED":
      return draftStyles.badgeYes;
    case "DUPLICATE":
      return draftStyles.badgeDisabled;
    case "INVALID":
    case "CONFLICT":
      return draftStyles.badgeFail;
    default:
      return draftStyles.badgeSensitive;
  }
}

function renderBatchSummaryCards(
  batch: WorkspaceImportResponse,
  vi: boolean,
) {
  return (
    <>
      <div className={subStyles.summaryGrid}>
        <div className={subStyles.statCard}>
          <span className={subStyles.statLabel}>{vi ? "Tổng số dòng" : "Total rows"}</span>
          <span className={subStyles.statValue}>{batch.total}</span>
        </div>
        <div className={subStyles.statCard}>
          <span className={subStyles.statLabel}>{vi ? "Được tiếp nhận" : "Accepted"}</span>
          <span className={subStyles.statValue}>{batch.accepted}</span>
        </div>
        <div className={subStyles.statCard}>
          <span className={subStyles.statLabel}>{vi ? "Trùng lặp" : "Duplicates"}</span>
          <span className={subStyles.statValue}>{batch.duplicates}</span>
        </div>
        <div className={subStyles.statCard}>
          <span className={subStyles.statLabel}>{vi ? "Dòng lỗi" : "Row errors"}</span>
          <span className={subStyles.statValue}>{batch.errors}</span>
        </div>
      </div>

      {batch.status === "FAILED" ? (
        <div className={draftStyles.bannerWarning} role="status">
          {vi
            ? "Lô nhập kết thúc ở trạng thái thất bại. Các dòng đã lưu thành công trước thời điểm lỗi vẫn được giữ nguyên; khi nhập lại cùng dữ liệu, hệ thống sẽ tự động kiểm tra trùng lặp."
            : "This batch ended with FAILED status. Rows already persisted before the failure remain saved; re-importing the same data will be checked for duplicates."}
        </div>
      ) : null}

      {batch.rows.length > 0 ? (
        <div className={draftStyles.tableWrap}>
          <table className={draftStyles.table}>
            <thead>
              <tr>
                <th>{vi ? "Dòng" : "Row"}</th>
                <th>{vi ? "Kết quả" : "Outcome"}</th>
                <th>{vi ? "Mã giao dịch hệ thống" : "Transaction ID"}</th>
                <th>{vi ? "Thông báo lỗi" : "Error"}</th>
              </tr>
            </thead>
            <tbody>
              {batch.rows.map((rowItem) => (
                <tr key={`${batch.id}-row-${rowItem.row}`}>
                  <td>{rowItem.row}</td>
                  <td>
                    <span className={getRowStatusClass(rowItem.status)}>
                      {getRowStatusLabel(rowItem.status, vi)}
                    </span>
                  </td>
                  <td className={draftStyles.mono}>
                    {rowItem.transactionId ?? (vi ? "Không có" : "None")}
                  </td>
                  <td>{rowItem.error ?? (vi ? "Không có" : "None")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={draftStyles.mutedText}>
          {vi
            ? "Chưa có chi tiết từng dòng cho lô nhập này."
            : "No per-row results available for this batch."}
        </div>
      )}
    </>
  );
}

export function OperatorDataImportView({
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  submitCsv = importWorkspaceCsv,
  submitExcel = importWorkspaceExcel,
  loadHistory = fetchWorkspaceImports,
  loadDetail = fetchWorkspaceImportDetail,
}: OperatorDataImportViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [format, setFormat] = useState<"CSV" | "EXCEL">("CSV");
  const [csvText, setCsvText] = useState("");
  const [csvFileName, setCsvFileName] = useState("");
  const [isReadingCsv, setIsReadingCsv] = useState(false);
  const [readingCsvFileName, setReadingCsvFileName] = useState("");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [idColumn, setIdColumn] = useState("");
  const [timeColumn, setTimeColumn] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    file?: string;
    idColumn?: string;
    timeColumn?: string;
  }>({});

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [latestResult, setLatestResult] =
    useState<WorkspaceImportResponse | null>(null);

  const [historyPage, setHistoryPage] = useState(0);
  const [historyItems, setHistoryItems] = useState<
    readonly WorkspaceImportResponse[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNonce, setHistoryNonce] = useState(0);

  const [selectedImportId, setSelectedImportId] = useState<string | null>(null);
  const [detailData, setDetailData] =
    useState<WorkspaceImportResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const submitAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const csvReadSeqRef = useRef(0);
  const isSubmittingRef = useRef(false);
  const mountedRef = useRef(true);

  const handleAuth = useCallback(
    (cause: unknown): boolean => {
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return true;
      }
      return false;
    },
    [onSessionExpired, onUnauthenticated],
  );

  const closeDetailModal = useCallback(() => {
    detailAbortRef.current?.abort();
    detailSeqRef.current += 1;
    setSelectedImportId(null);
    setDetailData(null);
    setDetailError("");
    setDetailLoading(false);
  }, []);

  const detailDialogRef = useDialogFocus(
    Boolean(selectedImportId),
    closeDetailModal,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      csvReadSeqRef.current += 1;
      submitAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      detailAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;
    const seq = historySeqRef.current + 1;
    historySeqRef.current = seq;

    setHistoryLoading(true);
    setHistoryError("");

    void loadHistory(historyPage, HISTORY_PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((items) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          historySeqRef.current !== seq
        ) {
          return;
        }
        setHistoryItems(items);
        setHistoryLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          historySeqRef.current !== seq
        ) {
          return;
        }
        setHistoryLoading(false);
        if (handleAuth(cause)) return;
        setHistoryError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải lịch sử nhập dữ liệu."
              : "Could not load import history.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [historyPage, historyNonce, loadHistory, handleAuth, vi]);

  const hasProcessing = historyItems.some((item) => item.status === "PROCESSING");
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setTimeout(() => {
      setHistoryNonce((prev) => prev + 1);
    }, 5000);
    return () => {
      clearTimeout(timer);
    };
  }, [hasProcessing, historyItems]);

  useEffect(() => {
    if (!selectedImportId) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetId = selectedImportId;

    setDetailLoading(true);
    setDetailError("");

    void loadDetail(targetId, { signal: controller.signal })
      .then((loaded) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq
        ) {
          return;
        }
        setDetailData(loaded);
        setDetailLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq
        ) {
          return;
        }
        setDetailLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết lô nhập."
              : "Could not load import batch details.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [selectedImportId, historyNonce, loadDetail, handleAuth, vi]);

  const validateForm = (): boolean => {
    const nextErrors: typeof fieldErrors = {};
    const trimmedId = idColumn.trim();
    const trimmedTime = timeColumn.trim();

    if (!trimmedId || trimmedId.length > MAX_IMPORT_COLUMN_NAME_LENGTH) {
      nextErrors.idColumn = vi
        ? "Vui lòng nhập tên cột mã giao dịch (tối đa 100 ký tự)."
        : "Enter the transaction ID column name (max 100 characters).";
    }
    if (!trimmedTime || trimmedTime.length > MAX_IMPORT_COLUMN_NAME_LENGTH) {
      nextErrors.timeColumn = vi
        ? "Vui lòng nhập tên cột thời gian phát sinh (tối đa 100 ký tự)."
        : "Enter the timestamp column name (max 100 characters).";
    }

    if (format === "CSV") {
      if (!csvText.trim()) {
        nextErrors.file = vi
          ? "Vui lòng chọn tệp CSV hoặc dán nội dung CSV."
          : "Select a CSV file or paste CSV content.";
      } else if (csvText.length > MAX_IMPORT_CSV_CHARS) {
        nextErrors.file = vi
          ? `Nội dung CSV vượt quá giới hạn ${MAX_IMPORT_CSV_CHARS} ký tự.`
          : `CSV content exceeds ${MAX_IMPORT_CSV_CHARS} characters.`;
      }
    } else {
      if (!excelFile) {
        nextErrors.file = vi
          ? "Vui lòng chọn tệp Excel (.xls hoặc .xlsx)."
          : "Select an Excel file (.xls or .xlsx).";
      } else {
        const check = validateWorkspaceImportExcelFile(excelFile);
        if (!check.ok) {
          nextErrors.file =
            check.reason === "too_large"
              ? vi
                ? "Tệp Excel vượt quá giới hạn 1 MiB."
                : "Excel file exceeds 1 MiB limit."
              : check.reason === "empty"
                ? vi
                  ? "Tệp Excel rỗng."
                  : "Excel file is empty."
                : vi
                  ? "Chỉ chấp nhận tệp .xls hoặc .xlsx."
                  : "Only .xls or .xlsx files are supported.";
        }
      }
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleConfirmImport = async () => {
    if (isSubmittingRef.current) return;
    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");

    const trimmedId = idColumn.trim();
    const trimmedTime = timeColumn.trim();

    try {
      const result =
        format === "CSV"
          ? await submitCsv(
              {
                csv: csvText,
                idColumn: trimmedId,
                timeColumn: trimmedTime,
              },
              { signal: controller.signal },
            )
          : await submitExcel(excelFile!, trimmedId, trimmedTime, {
              signal: controller.signal,
            });
      if (!mountedRef.current || controller.signal.aborted) return;
      setConfirmOpen(false);
      setLatestResult(result);
      setHistoryPage(0);
      setHistoryNonce((prev) => prev + 1);
    } catch (cause) {
      if (!mountedRef.current || controller.signal.aborted) return;
      if (handleAuth(cause)) {
        setConfirmOpen(false);
        return;
      }
      setConfirmOpen(false);
      if (
        !isWorkspaceServiceError(cause) ||
        cause.status >= 500 ||
        cause.code === "UPSTREAM_ERROR"
      ) {
        setSubmitError(
          vi
            ? "Yêu cầu nhập gặp lỗi kết nối hoặc máy chủ chưa phản hồi kịp. Hệ thống không tự gửi lại POST; vui lòng tải lại lịch sử nhập để kiểm tra trước khi quyết định nhập lại."
            : "The import request encountered a network or server error. The UI did not auto-retry POST; refresh import history before deciding to re-import.",
        );
      } else {
        setSubmitError(
          cause.message ||
            (vi
              ? "Không thể thực hiện nhập dữ liệu. Vui lòng kiểm tra cấu hình và dữ liệu đầu vào."
              : "Import failed. Check workspace readiness and input format."),
        );
      }
    } finally {
      if (mountedRef.current) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className={subStyles.container} data-testid="operator-data-import-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Nhập dữ liệu giao dịch" : "Transaction data import"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Tải lên tệp CSV hoặc Excel theo cấu hình đã được chấp nhận và theo dõi kết quả từng dòng từ máy chủ."
              : "Upload CSV or Excel batches matching your accepted workspace configuration and review row-level outcomes."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setHistoryNonce((prev) => prev + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {vi ? "Làm mới lịch sử" : "Refresh history"}
          </button>
        </div>
      </div>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "1. Nhập lô dữ liệu mới" : "1. New data import"}
          </h2>
          <div className={draftStyles.channelTabs} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={format === "CSV"}
              className={`${draftStyles.channelTab} ${
                format === "CSV" ? draftStyles.channelTabActive : ""
              }`}
              disabled={isSubmitting}
              onClick={() => {
                csvReadSeqRef.current += 1;
                setIsReadingCsv(false);
                setReadingCsvFileName("");
                setFormat("CSV");
                setFieldErrors({});
                setSubmitError("");
              }}
            >
              CSV
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={format === "EXCEL"}
              className={`${draftStyles.channelTab} ${
                format === "EXCEL" ? draftStyles.channelTabActive : ""
              }`}
              disabled={isSubmitting}
              onClick={() => {
                csvReadSeqRef.current += 1;
                setIsReadingCsv(false);
                setReadingCsvFileName("");
                setFormat("EXCEL");
                setFieldErrors({});
                setSubmitError("");
              }}
            >
              Excel (.xls / .xlsx)
            </button>
          </div>
        </div>

        <div className={draftStyles.sectionBody}>
          <div className={draftStyles.bannerInfo}>
          {format === "CSV"
            ? vi
              ? "CSV tối đa 262.144 ký tự. Thời gian phát sinh phải theo chuẩn ISO có múi giờ/offset (ví dụ 2026-12-07T10:00:00Z). Các cột nghiệp vụ khác phải khớp ánh xạ CSV của bản cấu hình đang vận hành."
              : "CSV max 262,144 characters. Timestamps must be ISO with timezone/offset (e.g. 2026-12-07T10:00:00Z). Business columns must match your active CSV mapping."
            : vi
              ? "Excel tối đa 1 MiB, đúng 1 sheet, 1 đến 200 dòng dữ liệu và tối đa 100 cột. Dùng định dạng Text cho timestamp ISO có offset và mã giao dịch dài; không dùng ô công thức (formula) hoặc ô lỗi."
              : "Excel max 1 MiB, 1 sheet only, 1-200 data rows and max 100 columns. Format timestamps (ISO with offset) and long IDs as text; formulas and error cells are rejected."}
        </div>

        <form
          className={draftStyles.editorForm}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (isReadingCsv || isSubmitting) return;
            setSubmitError("");
            if (validateForm()) {
              setConfirmOpen(true);
            }
          }}
        >
          <div className={draftStyles.editorGrid}>
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="import-id-column">
                {vi ? "Cột mã giao dịch" : "Transaction ID column"}
              </label>
              <input
                id="import-id-column"
                className={draftStyles.input}
                maxLength={MAX_IMPORT_COLUMN_NAME_LENGTH}
                value={idColumn}
                disabled={isSubmitting}
                onChange={(e) => {
                  setIdColumn(e.target.value);
                  if (fieldErrors.idColumn) {
                    setFieldErrors((prev) => ({ ...prev, idColumn: undefined }));
                  }
                }}
                placeholder={vi ? "Ví dụ: transaction_id" : "e.g. transaction_id"}
              />
              <span className={draftStyles.mutedText}>
                {vi
                  ? "Nhập chính xác tên tiêu đề cột mã giao dịch trong tệp."
                  : "Enter the exact header name for transaction ID in your file."}
              </span>
              {fieldErrors.idColumn ? (
                <span className={draftStyles.errorText} role="alert">
                  {fieldErrors.idColumn}
                </span>
              ) : null}
            </div>

            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="import-time-column">
                {vi ? "Cột thời gian phát sinh" : "Occurred timestamp column"}
              </label>
              <input
                id="import-time-column"
                className={draftStyles.input}
                maxLength={MAX_IMPORT_COLUMN_NAME_LENGTH}
                value={timeColumn}
                disabled={isSubmitting}
                onChange={(e) => {
                  setTimeColumn(e.target.value);
                  if (fieldErrors.timeColumn) {
                    setFieldErrors((prev) => ({ ...prev, timeColumn: undefined }));
                  }
                }}
                placeholder={vi ? "Ví dụ: occurred_at" : "e.g. occurred_at"}
              />
              <span className={draftStyles.mutedText}>
                {vi
                  ? "Nhập chính xác tên tiêu đề cột thời gian (ISO có offset) trong tệp."
                  : "Enter the exact header name for ISO timestamp with offset."}
              </span>
              {fieldErrors.timeColumn ? (
                <span className={draftStyles.errorText} role="alert">
                  {fieldErrors.timeColumn}
                </span>
              ) : null}
            </div>
          </div>

          {format === "CSV" ? (
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="import-csv-file">
                {vi ? "Chọn tệp CSV hoặc dán nội dung" : "Select CSV file or paste content"}
              </label>
              <input
                id="import-csv-file"
                type="file"
                accept=".csv,text/csv"
                disabled={isSubmitting}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (e.target && "value" in e.target) {
                    try {
                      e.target.value = "";
                    } catch {
                      // Ignore read-only input value in synthetic test events
                    }
                  }
                  if (!file) return;
                  const seq = csvReadSeqRef.current + 1;
                  csvReadSeqRef.current = seq;
                  setIsReadingCsv(true);
                  setReadingCsvFileName(file.name);
                  setFieldErrors((prev) => ({ ...prev, file: undefined }));
                  setSubmitError("");
                  void file
                    .text()
                    .then((content) => {
                      if (!mountedRef.current || csvReadSeqRef.current !== seq) {
                        return;
                      }
                      setCsvFileName(file.name);
                      setCsvText(content);
                      setReadingCsvFileName("");
                      setIsReadingCsv(false);
                    })
                    .catch(() => {
                      if (!mountedRef.current || csvReadSeqRef.current !== seq) {
                        return;
                      }
                      setCsvFileName("");
                      setCsvText("");
                      setReadingCsvFileName("");
                      setIsReadingCsv(false);
                      setFieldErrors((prev) => ({
                        ...prev,
                        file: vi
                          ? "Không thể đọc tệp CSV đã chọn. Vui lòng chọn lại tệp hợp lệ."
                          : "Could not read the selected CSV file. Please select a valid file again.",
                      }));
                    });
                }}
              />
              {isReadingCsv ? (
                <span className={draftStyles.mutedText} role="status">
                  {vi
                    ? `Đang đọc tệp CSV (${readingCsvFileName})...`
                    : `Reading CSV file (${readingCsvFileName})...`}
                </span>
              ) : csvFileName ? (
                <span className={draftStyles.mutedText}>
                  {vi ? "Tệp đã chọn" : "Selected file"}: {csvFileName}
                </span>
              ) : null}
              <textarea
                id="import-csv-content"
                className={draftStyles.textarea}
                rows={6}
                value={csvText}
                disabled={isSubmitting}
                onChange={(e) => {
                  csvReadSeqRef.current += 1;
                  setIsReadingCsv(false);
                  setReadingCsvFileName("");
                  setCsvFileName("");
                  setCsvText(e.target.value);
                  if (fieldErrors.file) {
                    setFieldErrors((prev) => ({ ...prev, file: undefined }));
                  }
                }}
                placeholder={
                  vi
                    ? "transaction_id,occurred_at,amount\ntx-001,2026-12-07T10:00:00Z,500000"
                    : "transaction_id,occurred_at,amount\ntx-001,2026-12-07T10:00:00Z,500000"
                }
              />
              <span className={draftStyles.mutedText}>
                {csvText.length}/{MAX_IMPORT_CSV_CHARS} {vi ? "ký tự" : "chars"}
              </span>
              {fieldErrors.file ? (
                <span className={draftStyles.errorText} role="alert">
                  {fieldErrors.file}
                </span>
              ) : null}
            </div>
          ) : (
            <div className={draftStyles.formField}>
              <label className={draftStyles.formLabel} htmlFor="import-excel-file">
                {vi ? "Chọn tệp Excel (.xls / .xlsx)" : "Select Excel file (.xls / .xlsx)"}
              </label>
              <input
                id="import-excel-file"
                type="file"
                accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={isSubmitting}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setExcelFile(file);
                  setFieldErrors((prev) => ({ ...prev, file: undefined }));
                }}
              />
              {excelFile ? (
                <span className={draftStyles.mutedText}>
                  {excelFile.name} ({excelFile.size} bytes / {MAX_IMPORT_EXCEL_BYTES} max)
                </span>
              ) : null}
              {fieldErrors.file ? (
                <span className={draftStyles.errorText} role="alert">
                  {fieldErrors.file}
                </span>
              ) : null}
            </div>
          )}

          {submitError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{submitError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setHistoryNonce((prev) => prev + 1)}
              >
                {vi ? "Tải lại lịch sử" : "Reload history"}
              </button>
            </div>
          ) : null}

          <div className={subStyles.formActions}>
            <button
              type="submit"
              className={draftStyles.primaryButton}
              disabled={isSubmitting || isReadingCsv}
            >
              <Upload size={15} aria-hidden="true" />
              {isSubmitting
                ? vi
                  ? "Đang nhập dữ liệu..."
                  : "Importing..."
                : vi
                  ? "Nhập dữ liệu"
                  : "Import data"}
            </button>
          </div>
        </form>
        </div>
      </section>

      {latestResult ? (
        <section className={draftStyles.sectionCard} data-testid="latest-import-result">
          <div className={draftStyles.sectionHeader}>
            <h2 className={draftStyles.sectionTitle}>
              {vi ? "2. Kết quả lô vừa nhập" : "2. Latest import outcome"}
            </h2>
            <span className={getBatchStatusClass(latestResult.status)}>
              {getBatchStatusLabel(latestResult.status, vi)}
            </span>
          </div>
          <div className={draftStyles.sectionBody}>
            {renderBatchSummaryCards(latestResult, vi)}
          </div>
        </section>
      ) : null}

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "Lịch sử nhập dữ liệu" : "Import history"}
          </h2>
        </div>

        {historyLoading && historyItems.length === 0 ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Đang tải lịch sử nhập..." : "Loading import history..."}
          </div>
        ) : null}

        {historyError ? (
          <div className={draftStyles.sectionBody}>
            <div className={draftStyles.bannerError} role="alert">
              <span>{historyError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setHistoryNonce((prev) => prev + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          </div>
        ) : null}

        {!historyLoading && !historyError && historyItems.length === 0 ? (
          <div className={draftStyles.stateBox}>
            {historyPage > 0
              ? vi
                ? "Không còn lô nhập nào ở trang này."
                : "No import batches on this page."
              : vi
                ? "Chưa có lịch sử nhập dữ liệu nào."
                : "No import batches recorded yet."}
          </div>
        ) : null}

        {historyItems.length > 0 ? (
          <div className={draftStyles.tableWrap}>
            <table className={draftStyles.table}>
              <thead>
                <tr>
                  <th>{vi ? "STT" : "#"}</th>
                  <th>{vi ? "Thời điểm" : "Created at"}</th>
                  <th>{vi ? "Trạng thái" : "Status"}</th>
                  <th>{vi ? "Tổng" : "Total"}</th>
                  <th>{vi ? "Tiếp nhận" : "Accepted"}</th>
                  <th>{vi ? "Trùng" : "Duplicates"}</th>
                  <th>{vi ? "Lỗi" : "Errors"}</th>
                  <th>{vi ? "Thao tác" : "Actions"}</th>
                </tr>
              </thead>
              <tbody>
                {historyItems.map((batch, idx) => (
                  <tr key={batch.id}>
                    <td>{historyPage * HISTORY_PAGE_SIZE + idx + 1}</td>
                    <td>{formatDateTime(batch.createdAt, vi)}</td>
                    <td>
                      <span className={getBatchStatusClass(batch.status)}>
                        {getBatchStatusLabel(batch.status, vi)}
                      </span>
                    </td>
                    <td>{batch.total}</td>
                    <td>{batch.accepted}</td>
                    <td>{batch.duplicates}</td>
                    <td>{batch.errors}</td>
                    <td>
                      <DetailAction
                        ariaHasPopup="dialog"
                        ariaLabel={
                          vi
                            ? `Xem chi tiết lô nhập ${batch.id}`
                            : `View import batch ${batch.id}`
                        }
                        onClick={() => setSelectedImportId(batch.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <div className={draftStyles.paginationRow}>
          <span className={draftStyles.mutedText}>
            {vi ? "Trang" : "Page"} {historyPage + 1}
          </span>
          <div className={draftStyles.headerActions}>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              disabled={historyPage === 0}
              onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
            >
              {vi ? "Trước" : "Previous"}
            </button>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              disabled={historyItems.length < HISTORY_PAGE_SIZE}
              onClick={() => setHistoryPage((p) => p + 1)}
            >
              {vi ? "Sau" : "Next"}
            </button>
          </div>
        </div>
      </section>

      <ActionConfirmDialog
        open={confirmOpen}
        titleId="operator-import-confirm-title"
        descId="operator-import-confirm-desc"
        title={vi ? "Xác nhận nhập dữ liệu" : "Confirm data import"}
        prompt={
          vi
            ? `Xác nhận gửi dữ liệu ${format === "CSV" ? `CSV (${csvFileName || `${csvText.length} ký tự`})` : `Excel (${excelFile?.name ?? ""})`} với cột mã giao dịch "${idColumn.trim()}" và cột thời gian "${timeColumn.trim()}"?`
            : `Confirm importing ${format === "CSV" ? `CSV (${csvFileName || `${csvText.length} chars`})` : `Excel (${excelFile?.name ?? ""})`} using ID column "${idColumn.trim()}" and time column "${timeColumn.trim()}"?`
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Bắt đầu nhập" : "Start import"}
        confirmingLabel={vi ? "Đang nhập..." : "Importing..."}
        isSubmitting={isSubmitting}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isSubmitting) setConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmImport()}
      />

      {selectedImportId ? (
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
            aria-labelledby="import-detail-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="import-detail-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Chi tiết lô nhập dữ liệu" : "Import batch details"}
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
              {detailLoading && !detailData ? (
                <div className={draftStyles.mutedText}>
                  {vi ? "Đang tải chi tiết lô nhập..." : "Loading batch details..."}
                </div>
              ) : null}
              {detailError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{detailError}</span>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    onClick={() => setHistoryNonce((prev) => prev + 1)}
                  >
                    {vi ? "Thử lại" : "Retry"}
                  </button>
                </div>
              ) : null}
              {detailData ? (
                <>
                  <dl className={draftStyles.receiptDl}>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã lô nhập" : "Batch ID"}</dt>
                      <dd className={draftStyles.mono}>{detailData.id}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Bản phát hành cấu hình" : "Configuration release"}</dt>
                      <dd className={draftStyles.mono}>{detailData.releaseId}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Trạng thái" : "Status"}</dt>
                      <dd>
                        <span className={getBatchStatusClass(detailData.status)}>
                          {getBatchStatusLabel(detailData.status, vi)}
                        </span>
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Thời điểm tạo / hoàn tất" : "Created / completed"}</dt>
                      <dd>
                        {formatDateTime(detailData.createdAt, vi)} /{" "}
                        {formatDateTime(detailData.completedAt, vi)}
                      </dd>
                    </div>
                  </dl>
                  {renderBatchSummaryCards(detailData, vi)}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
