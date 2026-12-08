"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, Play, RefreshCw } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  fetchWorkspaceConfigurationReceipt,
  fetchWorkspaceConfigurationTests,
  isWorkspaceServiceError,
  previewWorkspaceConfiguration,
  testWorkspaceConfiguration,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationChannel,
  WorkspaceConfigurationEvalRow,
  WorkspaceConfigurationExpectedOutcome,
  WorkspaceConfigurationPreviewResponse,
  WorkspaceConfigurationReceiptPageResponse,
  WorkspaceConfigurationSamplesPayload,
  WorkspaceConfigurationTestReceipt,
  WorkspaceConfigurationTestResponse,
  WorkspaceHistoryQuery,
} from "@/types/workspace";
import { DetailAction } from "./DetailAction";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface WorkspaceConfigurationSampleTestSectionProps {
  readonly workspaceId: string;
  readonly draftVersion: number | null;
  readonly isEditingDraft: boolean;
  readonly canRunTests: boolean;
  readonly onReloadDraft: () => void;
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly previewSamples?: (
    workspaceId: string,
    payload: WorkspaceConfigurationSamplesPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationPreviewResponse>;
  readonly runTests?: (
    workspaceId: string,
    payload: WorkspaceConfigurationSamplesPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationTestResponse>;
  readonly loadHistory?: (
    workspaceId: string,
    query: WorkspaceHistoryQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationReceiptPageResponse>;
  readonly loadReceipt?: (
    workspaceId: string,
    testId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationTestReceipt>;
  readonly initialTestId?: string | null;
  readonly onSelectedTestIdChange?: (testId: string | null) => void;
  readonly onTestCompleted?: () => void;
}

const SAMPLE_TEST_HISTORY_PAGE_SIZE = 10;

function formatDateTime(iso: string, vi: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function parseExpectedInput(
  raw: string,
  vi: boolean,
):
  | { readonly ok: true; readonly expected?: readonly WorkspaceConfigurationExpectedOutcome[] }
  | { readonly ok: false; readonly message: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, expected: undefined };
  const tokens = trimmed
    .split(/[\s,]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const out: WorkspaceConfigurationExpectedOutcome[] = [];
  for (const token of tokens) {
    if (token !== "NORMAL" && token !== "ABNORMAL") {
      return {
        ok: false,
        message: vi
          ? "Nhãn kỳ vọng chỉ chấp nhận NORMAL hoặc ABNORMAL, phân cách bởi dấu phẩy hoặc xuống dòng."
          : "Expected labels may only contain NORMAL or ABNORMAL, separated by commas or newlines.",
      };
    }
    out.push(token);
  }
  return { ok: true, expected: out };
}

function readInitialTestIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const val = new URLSearchParams(window.location.search).get("testId");
  return val && val.trim() ? val.trim() : null;
}

function syncTestIdInUrl(testId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (testId) {
      url.searchParams.set("testId", testId);
    } else {
      url.searchParams.delete("testId");
    }
    window.history.replaceState(window.history.state, "", url.toString());
  } catch {
    // Ignore history errors in restricted environments.
  }
}

export function WorkspaceConfigurationSampleTestSection({
  workspaceId,
  draftVersion,
  isEditingDraft,
  canRunTests,
  onReloadDraft,
  onSessionExpired,
  onUnauthenticated,
  previewSamples = previewWorkspaceConfiguration,
  runTests = testWorkspaceConfiguration,
  loadHistory = fetchWorkspaceConfigurationTests,
  loadReceipt = fetchWorkspaceConfigurationReceipt,
  initialTestId,
  onSelectedTestIdChange,
  onTestCompleted,
}: WorkspaceConfigurationSampleTestSectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [channel, setChannel] = useState<WorkspaceConfigurationChannel>("JSON");
  const [jsonInput, setJsonInput] = useState("");
  const [csvInput, setCsvInput] = useState("");
  const [expectedInput, setExpectedInput] = useState("");

  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState("");
  const [conflictReloadNeeded, setConflictReloadNeeded] = useState(false);
  const [previewResult, setPreviewResult] =
    useState<WorkspaceConfigurationPreviewResponse | null>(null);
  const [testResult, setTestResult] =
    useState<WorkspaceConfigurationTestResponse | null>(null);

  const [historyPage, setHistoryPage] = useState(0);
  const [historyData, setHistoryData] =
    useState<WorkspaceConfigurationReceiptPageResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNonce, setHistoryNonce] = useState(0);

  const [selectedTestId, setSelectedTestId] = useState<string | null>(
    () => initialTestId ?? readInitialTestIdFromUrl(),
  );
  const [receiptDetail, setReceiptDetail] =
    useState<WorkspaceConfigurationTestReceipt | null>(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState("");

  const runAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const receiptAbortRef = useRef<AbortController | null>(null);
  const runSeqRef = useRef(0);
  const historySeqRef = useRef(0);
  const receiptSeqRef = useRef(0);
  const isRunningRef = useRef(false);
  const activeWorkspaceRef = useRef(workspaceId);
  activeWorkspaceRef.current = workspaceId;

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

  // Clear sample inputs, results, history, and selected receipt immediately when workspaceId changes.
  useEffect(() => {
    runAbortRef.current?.abort();
    historyAbortRef.current?.abort();
    receiptAbortRef.current?.abort();
    runSeqRef.current += 1;
    historySeqRef.current += 1;
    receiptSeqRef.current += 1;
    isRunningRef.current = false;

    setJsonInput("");
    setCsvInput("");
    setExpectedInput("");
    setIsRunning(false);
    setRunError("");
    setConflictReloadNeeded(false);
    setPreviewResult(null);
    setTestResult(null);
    setHistoryPage(0);
    setHistoryData(null);
    setHistoryError("");
    setSelectedTestId(null);
    setReceiptDetail(null);
    setReceiptError("");
    setReceiptLoading(false);
  }, [workspaceId]);

  useEffect(() => {
    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;
    const seq = historySeqRef.current + 1;
    historySeqRef.current = seq;
    const targetWs = workspaceId;

    setHistoryLoading(true);
    setHistoryError("");

    loadHistory(
      targetWs,
      { page: historyPage, size: SAMPLE_TEST_HISTORY_PAGE_SIZE },
      { signal: controller.signal },
    )
      .then((res) => {
        if (
          controller.signal.aborted ||
          historySeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setHistoryData(res);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          historySeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setHistoryError(
            vi
              ? "Bạn không có quyền xem lịch sử chạy thử của doanh nghiệp này."
              : "You do not have permission to view test history for this workspace.",
          );
          return;
        }
        setHistoryError(
          vi
            ? "Không tải được lịch sử chạy thử cấu hình."
            : "Could not load configuration test history.",
        );
      })
      .finally(() => {
        if (
          !controller.signal.aborted &&
          historySeqRef.current === seq &&
          activeWorkspaceRef.current === targetWs
        ) {
          setHistoryLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspaceId, historyPage, historyNonce, loadHistory, handleAuth, vi]);

  useEffect(() => {
    if (!selectedTestId) {
      setReceiptDetail(null);
      setReceiptError("");
      setReceiptLoading(false);
      return;
    }
    receiptAbortRef.current?.abort();
    const controller = new AbortController();
    receiptAbortRef.current = controller;
    const seq = receiptSeqRef.current + 1;
    receiptSeqRef.current = seq;
    const targetWs = workspaceId;

    setReceiptLoading(true);
    setReceiptError("");

    loadReceipt(targetWs, selectedTestId, { signal: controller.signal })
      .then((receipt) => {
        if (
          controller.signal.aborted ||
          receiptSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setReceiptDetail(receipt);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          receiptSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        setReceiptDetail(null);
        setReceiptError(
          isWorkspaceServiceError(cause) && cause.status === 404
            ? vi
              ? "Không tìm thấy biên nhận chạy thử trong doanh nghiệp này."
              : "Test receipt was not found in this workspace."
            : vi
              ? "Không tải được chi tiết biên nhận chạy thử."
              : "Could not load test receipt details.",
        );
      })
      .finally(() => {
        if (
          !controller.signal.aborted &&
          receiptSeqRef.current === seq &&
          activeWorkspaceRef.current === targetWs
        ) {
          setReceiptLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspaceId, selectedTestId, loadReceipt, handleAuth, vi]);

  useEffect(
    () => () => {
      runAbortRef.current?.abort();
      historyAbortRef.current?.abort();
      receiptAbortRef.current?.abort();
    },
    [],
  );

  const openReceipt = (testId: string | null) => {
    setSelectedTestId(testId);
    if (onSelectedTestIdChange) {
      onSelectedTestIdChange(testId);
    } else {
      syncTestIdInUrl(testId);
    }
  };

  const executeSampleAction = async (mode: "preview" | "test") => {
    if (isRunningRef.current || draftVersion === null || isEditingDraft) {
      return;
    }
    const expectedRes = parseExpectedInput(expectedInput, vi);
    if (!expectedRes.ok) {
      setRunError(expectedRes.message);
      return;
    }

    const payload: WorkspaceConfigurationSamplesPayload = {
      version: draftVersion,
      channel,
      ...(channel === "JSON" ? { rowsJson: jsonInput } : { csv: csvInput }),
      ...(expectedRes.expected !== undefined
        ? { expected: expectedRes.expected }
        : {}),
    };

    runAbortRef.current?.abort();
    const controller = new AbortController();
    runAbortRef.current = controller;
    const seq = runSeqRef.current + 1;
    runSeqRef.current = seq;
    const targetWs = workspaceId;

    isRunningRef.current = true;
    setIsRunning(true);
    setRunError("");
    setConflictReloadNeeded(false);

    try {
      if (mode === "preview") {
        const res = await previewSamples(targetWs, payload, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          runSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setPreviewResult(res);
        setTestResult(null);
      } else {
        const res = await runTests(targetWs, payload, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          runSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setTestResult(res);
        setPreviewResult(null);
        onTestCompleted?.();
        if (historyPage !== 0) {
          setHistoryPage(0);
        } else {
          setHistoryNonce((prev) => prev + 1);
        }
      }
    } catch (cause) {
      if (
        controller.signal.aborted ||
        runSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWs
      ) {
        return;
      }
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 409) {
          setConflictReloadNeeded(true);
          setRunError(
            cause.detail ||
              (vi
                ? "Bản nháp hoặc đặc tả đã thay đổi (409). Vui lòng tải bản mới nhất trước khi chạy lại."
                : "Draft or specification changed (409). Reload the latest draft before running again."),
          );
          return;
        }
        if (cause.detail) {
          setRunError(cause.detail);
          return;
        }
      }
      setRunError(
        vi
          ? "Không thực hiện được kiểm thử mẫu. Vui lòng thử lại."
          : "Could not execute sample evaluation. Please try again.",
      );
    } finally {
      if (
        !controller.signal.aborted &&
        runSeqRef.current === seq &&
        activeWorkspaceRef.current === targetWs
      ) {
        isRunningRef.current = false;
        setIsRunning(false);
      }
    }
  };

  const renderEvalRows = (rows: readonly WorkspaceConfigurationEvalRow[]) => (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{vi ? "Dòng" : "Row"}</th>
            <th>{vi ? "Trạng thái" : "Outcome"}</th>
            <th>{vi ? "Dữ liệu chuẩn hóa" : "Normalized data"}</th>
            <th>{vi ? "Quy tắc / Lỗi" : "Rules / Error"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`eval-row-${row.row}`}>
              <td className={styles.mono}>{row.row}</td>
              <td>
                <span
                  className={
                    row.outcome === "ABNORMAL" || row.outcome === "INVALID"
                      ? styles.badgeFail
                      : styles.badgeEnabled
                  }
                >
                  {row.outcome}
                </span>
              </td>
              <td className={styles.mono}>
                {JSON.stringify(row.normalized)}
              </td>
              <td>
                {row.error ? (
                  <span className={styles.errorText}>{row.error}</span>
                ) : row.rules.length === 0 ? (
                  <span className={styles.mutedText}>
                    {vi ? "Chưa chạy rule (Xem trước)" : "Rules not run (Preview)"}
                  </span>
                ) : (
                  <ul className={styles.conditionList}>
                    {row.rules.map((r) => (
                      <li key={`${row.row}-${r.ruleId}`}>
                        <strong>{r.name}</strong>{" "}
                        <span className={styles.mono}>({r.ruleId})</span>:{" "}
                        <span
                          className={
                            r.matched ? styles.badgeFail : styles.badgeDisabled
                          }
                        >
                          {r.matched
                            ? vi
                              ? "Khớp"
                              : "Matched"
                            : vi
                              ? "Không khớp"
                              : "Not matched"}
                        </span>
                        {r.conditions.length > 0 && (
                          <div className={styles.mutedText}>
                            {r.conditions
                              .map(
                                (c) =>
                                  `${c.field} ${c.operator}: ${
                                    c.matched ? "true" : "false"
                                  }`,
                              )
                              .join(" | ")}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className={styles.container}>
      {canRunTests && (
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              {vi
                ? "Xem trước và chạy thử mẫu dữ liệu"
                : "Sample data preview and rule testing"}
            </h3>
            {draftVersion !== null && (
              <span className={styles.countPill}>v{draftVersion}</span>
            )}
          </div>

          {draftVersion === null ? (
            <div className={styles.stateBox}>
              {vi
                ? "Cần lưu bản nháp cấu hình trước khi xem trước hoặc chạy thử mẫu."
                : "Save a configuration draft before previewing or testing samples."}
            </div>
          ) : isEditingDraft ? (
            <div className={styles.stateBox}>
              {vi
                ? "Bạn đang chỉnh sửa bản nháp. Vui lòng lưu hoặc hủy chỉnh sửa trước khi xem trước hoặc chạy thử trên phiên bản đã lưu."
                : "You are editing the draft. Save or cancel edits before running preview or sample tests against the saved version."}
            </div>
          ) : (
            <div className={styles.editorItemCard}>
              <div className={styles.channelTabs} role="tablist">
                {(["JSON", "CSV"] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    role="tab"
                    aria-selected={channel === ch}
                    className={`${styles.channelTab} ${
                      channel === ch ? styles.channelTabActive : ""
                    }`}
                    onClick={() => {
                      setChannel(ch);
                      setRunError("");
                    }}
                  >
                    {ch}
                  </button>
                ))}
              </div>

              {channel === "JSON" ? (
                <label className={styles.formField}>
                  <span className={styles.formLabel}>
                    {vi
                      ? "Mảng JSON mẫu (1-200 dòng, giữ nguyên số thập phân)"
                      : "JSON sample array (1-200 rows, exact decimals preserved)"}
                  </span>
                  <textarea
                    className={styles.textarea}
                    value={jsonInput}
                    placeholder='[{"total": 100}, {"total": 900000}]'
                    onChange={(e) => setJsonInput(e.target.value)}
                  />
                </label>
              ) : (
                <label className={styles.formField}>
                  <span className={styles.formLabel}>
                    {vi
                      ? "Dữ liệu CSV mẫu (dòng tiêu đề và 1-200 dòng dữ liệu)"
                      : "CSV sample text (header row and 1-200 data rows)"}
                  </span>
                  <textarea
                    className={styles.textarea}
                    value={csvInput}
                    placeholder={"Total\n100\n900000"}
                    onChange={(e) => setCsvInput(e.target.value)}
                  />
                </label>
              )}

              <label className={styles.formField}>
                <span className={styles.formLabel}>
                  {vi
                    ? "Nhãn kỳ vọng theo thứ tự dòng (tùy chọn: NORMAL, ABNORMAL)"
                    : "Expected outcomes in row order (optional: NORMAL, ABNORMAL)"}
                </span>
                <input
                  className={styles.input}
                  value={expectedInput}
                  placeholder="NORMAL, ABNORMAL"
                  onChange={(e) => setExpectedInput(e.target.value)}
                />
              </label>

              {runError && (
                <div className={styles.bannerError} role="alert">
                  <span>{runError}</span>
                  {conflictReloadNeeded && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={onReloadDraft}
                    >
                      {vi ? "Tải bản mới nhất" : "Reload latest draft"}
                    </button>
                  )}
                </div>
              )}

              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={isRunning}
                  onClick={() => void executeSampleAction("preview")}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>
                    {vi ? "Xem trước dữ liệu" : "Preview data"}
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={isRunning}
                  onClick={() => void executeSampleAction("test")}
                >
                  <Play size={14} aria-hidden="true" />
                  <span>
                    {vi ? "Chạy thử quy tắc" : "Run rule test"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {previewResult && (
            <div className={styles.editorItemCard}>
              <strong>
                {vi
                  ? `Kết quả xem trước (${previewResult.channel}, chưa chạy rule)`
                  : `Preview results (${previewResult.channel}, rules not executed)`}
              </strong>
              {renderEvalRows(previewResult.rows)}
            </div>
          )}

          {testResult && (
            <div className={styles.editorItemCard}>
              <div className={styles.editorItemHeader}>
                <strong>
                  {vi ? "Kết quả chạy thử quy tắc" : "Rule test results"}
                </strong>
                <span
                  className={
                    testResult.receipt.passed
                      ? styles.badgeEnabled
                      : styles.badgeFail
                  }
                >
                  {testResult.receipt.passed
                    ? vi
                      ? "Đạt"
                      : "Passed"
                    : vi
                      ? "Chưa đạt"
                      : "Failed"}
                </span>
              </div>
              <div className={styles.mutedText}>
                {vi
                  ? `Bản nháp v${testResult.receipt.draftVersion} · Tổng ${testResult.receipt.total} dòng · Lỗi ${testResult.receipt.errors} · Bất thường ${testResult.receipt.abnormal} · Gán nhãn ${testResult.receipt.labeled} · Sai lệch ${testResult.receipt.mismatches}`
                  : `Draft v${testResult.receipt.draftVersion} · Total ${testResult.receipt.total} · Errors ${testResult.receipt.errors} · Abnormal ${testResult.receipt.abnormal} · Labeled ${testResult.receipt.labeled} · Mismatches ${testResult.receipt.mismatches}`}
              </div>
              {renderEvalRows(testResult.rows)}
            </div>
          )}
        </div>
      )}

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>
            {selectedTestId
              ? vi
                ? "Chi tiết biên nhận chạy thử"
                : "Test receipt summary"
              : vi
                ? "Lịch sử chạy thử cấu hình"
                : "Configuration test history"}
          </h3>
          <div className={styles.headerActions}>
            {selectedTestId ? (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => openReceipt(null)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>{vi ? "Quay lại lịch sử" : "Back to history"}</span>
              </button>
            ) : (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={historyLoading}
                onClick={() => setHistoryNonce((prev) => prev + 1)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{vi ? "Làm mới" : "Refresh"}</span>
              </button>
            )}
          </div>
        </div>

        {selectedTestId ? (
          receiptLoading ? (
            <div className={styles.stateBox} role="status">
              {vi
                ? "Đang tải chi tiết biên nhận..."
                : "Loading test receipt..."}
            </div>
          ) : receiptError ? (
            <div className={styles.stateBox} role="alert">
              <span className={styles.errorText}>{receiptError}</span>
            </div>
          ) : receiptDetail ? (
            <dl className={styles.receiptDl}>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Mã biên nhận" : "Receipt ID"}</dt>
                <dd className={styles.mono}>{receiptDetail.id}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Kết quả tổng thể" : "Overall result"}</dt>
                <dd>
                  <span
                    className={
                      receiptDetail.passed
                        ? styles.badgeEnabled
                        : styles.badgeFail
                    }
                  >
                    {receiptDetail.passed
                      ? vi
                        ? "Đạt"
                        : "Passed"
                      : vi
                        ? "Chưa đạt"
                        : "Failed"}
                  </span>
                </dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Kênh" : "Channel"}</dt>
                <dd>{receiptDetail.channel}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Phiên bản bản nháp" : "Draft version"}</dt>
                <dd>v{receiptDetail.draftVersion}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Phiên bản đặc tả" : "Specification version"}</dt>
                <dd>v{receiptDetail.specificationVersion}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Tổng số dòng" : "Total rows"}</dt>
                <dd>{receiptDetail.total}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Số dòng lỗi" : "Errors"}</dt>
                <dd>{receiptDetail.errors}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Số dòng bất thường" : "Abnormal"}</dt>
                <dd>{receiptDetail.abnormal}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Số dòng gán nhãn" : "Labeled"}</dt>
                <dd>{receiptDetail.labeled}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Số dòng sai lệch" : "Mismatches"}</dt>
                <dd>{receiptDetail.mismatches}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Bộ đánh giá" : "Evaluator version"}</dt>
                <dd className={styles.mono}>{receiptDetail.evaluatorVersion}</dd>
              </div>
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Thời điểm chạy" : "Executed at"}</dt>
                <dd>{formatDateTime(receiptDetail.createdAt, vi)}</dd>
              </div>
            </dl>
          ) : null
        ) : historyLoading ? (
          <div className={styles.stateBox} role="status">
            {vi
              ? "Đang tải lịch sử chạy thử..."
              : "Loading test history..."}
          </div>
        ) : historyError ? (
          <div className={styles.stateBox} role="alert">
            <span className={styles.errorText}>{historyError}</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setHistoryNonce((prev) => prev + 1)}
            >
              {vi ? "Thử lại" : "Retry"}
            </button>
          </div>
        ) : !historyData || historyData.items.length === 0 ? (
          <div className={styles.stateBox}>
            {vi
              ? "Chưa có lần chạy thử cấu hình nào."
              : "No configuration test runs yet."}
          </div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "STT" : "#"}</th>
                    <th>{vi ? "Thời điểm" : "Time"}</th>
                    <th>{vi ? "Kênh" : "Channel"}</th>
                    <th>{vi ? "Bản nháp" : "Draft"}</th>
                    <th>{vi ? "Tổng dòng" : "Total"}</th>
                    <th>{vi ? "Lỗi / Bất thường" : "Errors / Abnormal"}</th>
                    <th>{vi ? "Kết quả" : "Result"}</th>
                    <th>{vi ? "Thao tác" : "Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {historyData.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        {historyData.page *
                          (historyData.size || SAMPLE_TEST_HISTORY_PAGE_SIZE) +
                          idx +
                          1}
                      </td>
                      <td>{formatDateTime(item.createdAt, vi)}</td>
                      <td className={styles.mono}>{item.channel}</td>
                      <td>v{item.draftVersion}</td>
                      <td>{item.total}</td>
                      <td>
                        {item.errors} / {item.abnormal}
                      </td>
                      <td>
                        <span
                          className={
                            item.passed
                              ? styles.badgeEnabled
                              : styles.badgeFail
                          }
                        >
                          {item.passed
                            ? vi
                              ? "Đạt"
                              : "Passed"
                            : vi
                              ? "Chưa đạt"
                              : "Failed"}
                        </span>
                      </td>
                      <td>
                        <DetailAction
                          ariaLabel={
                            vi
                              ? `Xem chi tiết biên nhận ${item.id}`
                              : `View receipt ${item.id}`
                          }
                          onClick={() => openReceipt(item.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className={styles.paginationRow}>
              <span>
                {vi
                  ? `${historyData.totalElements} lần chạy · Trang ${historyData.page + 1} / ${Math.max(1, historyData.totalPages)}`
                  : `${historyData.totalElements} runs · Page ${historyData.page + 1} / ${Math.max(1, historyData.totalPages)}`}
              </span>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={historyPage === 0 || historyLoading}
                  onClick={() => setHistoryPage((p) => Math.max(0, p - 1))}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={
                    historyPage + 1 >= historyData.totalPages || historyLoading
                  }
                  onClick={() => setHistoryPage((p) => p + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
