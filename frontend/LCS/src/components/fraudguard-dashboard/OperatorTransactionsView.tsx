"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  fetchWorkspaceTransactionDetail,
  fetchWorkspaceTransactions,
  isWorkspaceServiceError,
  recoverWorkspaceTransactionAi,
  revealWorkspaceTransactionFields,
} from "@/services/workspaces";
import type {
  WorkspaceDetectionAttempt,
  WorkspaceTransactionDetail,
  WorkspaceTransactionRecoveryReceipt,
  WorkspaceTransactionRevealPayload,
  WorkspaceTransactionsPageResponse,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

const PAGE_SIZE = 20;

function formatTimestamp(iso: string | null | undefined, vi: boolean): string {
  if (!iso) return vi ? "Không có" : "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined) return "-";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function describeDetectionAttempt(
  attempt: WorkspaceDetectionAttempt | null | undefined,
  vi: boolean,
): string {
  if (!attempt) return vi ? "Chưa xử lý" : "Not evaluated";
  return `${attempt.source} · ${attempt.outcome}`;
}

export interface OperatorTransactionsViewProps {
  readonly accountId?: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly onAiRecovered?: () => void;
  readonly loadTransactions?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionsPageResponse>;
  readonly loadTransactionDetail?: (
    transactionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionDetail>;
  readonly revealFields?: (
    transactionId: string,
    payload: WorkspaceTransactionRevealPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<Record<string, unknown>>;
  readonly recoverAi?: (
    transactionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionRecoveryReceipt>;
}

export function OperatorTransactionsView({
  accountId = null,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  onAiRecovered,
  loadTransactions = fetchWorkspaceTransactions,
  loadTransactionDetail = fetchWorkspaceTransactionDetail,
  revealFields = revealWorkspaceTransactionFields,
  recoverAi = recoverWorkspaceTransactionAi,
}: OperatorTransactionsViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const detailTitleId = useId();
  const confirmTitleId = useId();
  const confirmDescId = useId();

  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<
    "loading" | "ready" | "empty" | "forbidden" | "error"
  >("loading");
  const [pageData, setPageData] =
    useState<WorkspaceTransactionsPageResponse | null>(null);
  const [listError, setListError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  // Detail modal state; revealedValues is kept strictly in memory for the open detail only.
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detail, setDetail] = useState<WorkspaceTransactionDetail | null>(null);

  const [selectedRevealFields, setSelectedRevealFields] = useState<
    readonly string[]
  >([]);
  const [revealedValues, setRevealedValues] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [revealError, setRevealError] = useState("");
  const [isRevealing, setIsRevealing] = useState(false);

  const [recoverError, setRecoverError] = useState("");
  const [recoverNotice, setRecoverNotice] = useState("");
  const [isRecovering, setIsRecovering] = useState(false);

  const [pendingConfirm, setPendingConfirm] = useState<
    null | "reveal" | "recover"
  >(null);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const revealAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const revealSeqRef = useRef(0);
  const activeAccountRef = useRef<string | null>(accountId);
  activeAccountRef.current = accountId;
  const activeTxRef = useRef<string | null>(selectedTxId);
  activeTxRef.current = selectedTxId;

  const handleAuth = useCallback(
    (cause: unknown): boolean => {
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        (cause.code === "UNAUTHENTICATED"
          ? onUnauthenticated
          : onSessionExpired)();
        return true;
      }
      return false;
    },
    [onSessionExpired, onUnauthenticated],
  );

  // Clear everything including in-memory revealed values when account changes or unmounts.
  useEffect(() => {
    listAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    revealAbortRef.current?.abort();
    listSeqRef.current += 1;
    detailSeqRef.current += 1;
    revealSeqRef.current += 1;
    setPage(0);
    setPageData(null);
    setSelectedTxId(null);
    setDetail(null);
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setRecoverError("");
    setRecoverNotice("");
    setPendingConfirm(null);
    return () => {
      setRevealedValues(null);
    };
  }, [accountId]);

  useEffect(() => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    const targetAccount = accountId;

    setStatus("loading");
    setListError("");

    void loadTransactions(page, PAGE_SIZE, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        setPageData(loaded);
        setStatus(loaded.items.length > 0 ? "ready" : "empty");
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeAccountRef.current !== targetAccount
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setStatus("forbidden");
          setListError(
            cause.detail ||
              (vi
                ? "Chỉ tài khoản Operator của doanh nghiệp mới có quyền xem giao dịch."
                : "Only an enterprise Operator can view workspace transactions."),
          );
          return;
        }
        setStatus("error");
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách giao dịch."
              : "Could not load transactions.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [accountId, page, reloadNonce, loadTransactions, handleAuth, vi]);

  const closeDetail = useCallback(() => {
    if (isRecovering) return;
    activeTxRef.current = null;
    detailAbortRef.current?.abort();
    revealAbortRef.current?.abort();
    detailSeqRef.current += 1;
    revealSeqRef.current += 1;
    setSelectedTxId(null);
    setDetail(null);
    setDetailLoading(false);
    setDetailError("");
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setIsRevealing(false);
    setRecoverError("");
    setRecoverNotice("");
    setPendingConfirm(null);
  }, [isRecovering]);

  const detailDialogRef = useDialogFocus(
    selectedTxId !== null && pendingConfirm === null,
    closeDetail,
  );

  const openTransactionDetail = useCallback(
    async (txId: string, preserveRecoverNotice = false) => {
      detailAbortRef.current?.abort();
      revealAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      const seq = detailSeqRef.current + 1;
      detailSeqRef.current = seq;
      revealSeqRef.current += 1;
      activeTxRef.current = txId;

      setSelectedTxId(txId);
      setDetail(null);
      setDetailLoading(true);
      setDetailError("");
      setSelectedRevealFields([]);
      setRevealedValues(null);
      setRevealError("");
      setRecoverError("");
      if (!preserveRecoverNotice) {
        setRecoverNotice("");
      }
      setPendingConfirm(null);

      try {
        const loaded = await loadTransactionDetail(txId, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeTxRef.current !== txId
        ) {
          return;
        }
        setDetail(loaded);
        setDetailLoading(false);
      } catch (cause) {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeTxRef.current !== txId
        ) {
          return;
        }
        setDetailLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết giao dịch."
              : "Could not load transaction details.",
        );
      }
    },
    [loadTransactionDetail, handleAuth, vi],
  );

  const redactedFieldNames = useMemo(() => {
    if (!detail) return [];
    return Object.entries(detail.values)
      .filter(([, val]) => val === "[REDACTED]")
      .map(([key]) => key);
  }, [detail]);

  const canAttemptRecovery = useMemo(() => {
    if (!detail) return false;
    const hasFallback = detail.attempts.some(
      (a) => a.source === "RULE_FALLBACK",
    );
    const hasAi = detail.attempts.some((a) => a.source === "AI");
    return hasFallback && !hasAi;
  }, [detail]);

  const handleConfirmReveal = async () => {
    if (!detail || selectedRevealFields.length === 0 || isRevealing) return;
    revealAbortRef.current?.abort();
    const controller = new AbortController();
    revealAbortRef.current = controller;
    const seq = revealSeqRef.current + 1;
    revealSeqRef.current = seq;
    const targetTxId = detail.id;

    setIsRevealing(true);
    setRevealError("");
    try {
      const result = await revealFields(
        targetTxId,
        { fields: selectedRevealFields },
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        revealSeqRef.current !== seq ||
        activeTxRef.current !== targetTxId
      ) {
        return;
      }
      setRevealedValues(result);
      setIsRevealing(false);
      setPendingConfirm(null);
    } catch (cause) {
      if (
        controller.signal.aborted ||
        revealSeqRef.current !== seq ||
        activeTxRef.current !== targetTxId
      ) {
        return;
      }
      setIsRevealing(false);
      setPendingConfirm(null);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause) && cause.status === 403) {
        setRevealError(
          vi
            ? "Bạn chưa được SME Admin cấp quyền xem các trường nhạy cảm đã chọn (403)."
            : "You have not been granted permission to view the selected sensitive fields (403).",
        );
        return;
      }
      setRevealError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể giải mã giá trị nhạy cảm."
            : "Could not reveal sensitive field values.",
      );
    }
  };

  const handleConfirmRecoverAi = async () => {
    if (!detail || isRecovering) return;
    const targetTxId = detail.id;
    setIsRecovering(true);
    setRecoverError("");
    setRecoverNotice("");
    try {
      const receipt = await recoverAi(targetTxId);
      if (activeTxRef.current !== targetTxId) return;
      setIsRecovering(false);
      setPendingConfirm(null);
      setRecoverNotice(
        receipt.detection
          ? vi
            ? `Thao tác khôi phục hoàn tất (${receipt.status}). Kết quả xử lý thực tế: ${receipt.detection.source} / ${receipt.detection.outcome}.`
            : `Recovery action completed (${receipt.status}). Actual evaluation: ${receipt.detection.source} / ${receipt.detection.outcome}.`
          : vi
            ? `Thao tác khôi phục hoàn tất (${receipt.status}).`
            : `Recovery action completed (${receipt.status}).`,
      );
      void openTransactionDetail(targetTxId, true);
      setReloadNonce((n) => n + 1);
      onAiRecovered?.();
    } catch (cause) {
      if (activeTxRef.current !== targetTxId) return;
      setIsRecovering(false);
      setPendingConfirm(null);
      if (handleAuth(cause)) return;
      if (
        isWorkspaceServiceError(cause) &&
        cause.code === "BACKEND_UNAVAILABLE"
      ) {
        setRecoverError(
          vi
            ? "Lỗi kết nối khi khôi phục xử lý AI. Vui lòng tải lại lịch sử xử lý của giao dịch trước khi thử lại."
            : "Network error during AI recovery. Reload transaction attempts before retrying.",
        );
        return;
      }
      setRecoverError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể khôi phục xử lý AI."
            : "Could not recover AI processing.",
      );
    }
  };

  return (
    <div className={subStyles.container}>
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Giao dịch doanh nghiệp" : "Enterprise transactions"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Theo dõi giao dịch đã tiếp nhận, phân biệt thời điểm phát sinh/tiếp nhận/xử lý, xem trường nhạy cảm được cấp quyền và khôi phục phân tích AI khi đủ điều kiện."
              : "Review ingested transactions, distinguish occurred/accepted/evaluated times, reveal permitted sensitive fields, and trigger AI recovery when eligible."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={status === "loading"}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>
      </div>

      <section className={styles.sectionCard}>
        {status === "loading" ? (
          <div className={styles.stateBox} aria-busy="true">
            <span>
              {vi ? "Đang tải danh sách giao dịch..." : "Loading transactions..."}
            </span>
          </div>
        ) : status === "forbidden" ? (
          <div className={styles.bannerWarning} role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{listError}</span>
          </div>
        ) : status === "error" ? (
          <div className={styles.stateBox}>
            <span className={styles.errorText}>{listError}</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{vi ? "Thử lại" : "Retry"}</span>
            </button>
          </div>
        ) : status === "empty" || !pageData ? (
          <div className={styles.stateBox}>
            <span>
              {vi
                ? "Chưa có giao dịch nào được tiếp nhận."
                : "No transactions have been ingested yet."}
            </span>
          </div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "STT" : "#"}</th>
                    <th>{vi ? "Thời điểm phát sinh" : "Occurred at"}</th>
                    <th>{vi ? "Thời điểm tiếp nhận" : "Accepted at"}</th>
                    <th>{vi ? "Kênh" : "Channel"}</th>
                    <th>{vi ? "Xử lý gần nhất" : "Latest evaluation"}</th>
                    <th>{vi ? "Chi tiết" : "Details"}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageData.items.map((tx, idx) => {
                    const latestAttempt = tx.attempts.at(-1) ?? tx.attempts[0];
                    return (
                      <tr key={tx.id}>
                        <td>{pageData.page * (pageData.size || PAGE_SIZE) + idx + 1}</td>
                        <td>{formatTimestamp(tx.occurredAt, vi)}</td>
                        <td>{formatTimestamp(tx.acceptedAt, vi)}</td>
                        <td className={styles.mono}>{tx.channel}</td>
                        <td>
                          <div>{describeDetectionAttempt(latestAttempt, vi)}</div>
                          {latestAttempt && (
                            <div className={styles.fieldDesc}>
                              {formatTimestamp(latestAttempt.createdAt, vi)}
                            </div>
                          )}
                        </td>
                        <td>
                          <DetailAction
                            ariaLabel={
                              vi
                                ? `Chi tiết giao dịch ${tx.id}`
                                : `View transaction ${tx.id}`
                            }
                            ariaHasPopup="dialog"
                            onClick={() => void openTransactionDetail(tx.id)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className={styles.paginationRow}>
              <span className={styles.fieldHint}>
                {vi
                  ? `Trang ${pageData.page + 1} / ${Math.max(1, pageData.totalPages)} · Tổng ${pageData.totalElements} giao dịch`
                  : `Page ${pageData.page + 1} of ${Math.max(1, pageData.totalPages)} · Total ${pageData.totalElements} transactions`}
              </span>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={pageData.page <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>{vi ? "Trang trước" : "Previous"}</span>
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <span>{vi ? "Trang sau" : "Next"}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {selectedTxId !== null && (
        <div
          className={styles.releaseBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeDetail();
          }}
        >
          <div
            ref={detailDialogRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={detailTitleId}
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <h2 id={detailTitleId} className={styles.sectionTitle}>
                {vi ? "Chi tiết giao dịch" : "Transaction details"}
              </h2>
              <button
                type="button"
                className={styles.secondaryButton}
                aria-label={vi ? "Đóng chi tiết" : "Close details"}
                onClick={closeDetail}
                disabled={isRevealing || isRecovering}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.releaseDialogBody}>
              {detailLoading ? (
                <div className={styles.stateBox} aria-busy="true">
                  <span>
                    {vi
                      ? "Đang tải chi tiết giao dịch..."
                      : "Loading transaction details..."}
                  </span>
                </div>
              ) : detailError ? (
                <div className={styles.bannerError} role="alert">
                  <span>{detailError}</span>
                </div>
              ) : (
                detail && (
                  <>
                    {/* 1. Thông tin giao dịch */}
                    <div className={styles.editorItemCard}>
                      <strong>
                        {vi ? "Thông tin giao dịch" : "Transaction metadata"}
                      </strong>
                      <div className={styles.metaGrid} style={{ marginTop: 8 }}>
                        <div className={styles.metaItem}>
                          <span className={styles.metaLabel}>ID</span>
                          <span className={`${styles.metaValue} ${styles.mono}`}>
                            {detail.id}
                          </span>
                        </div>
                        <div className={styles.metaItem}>
                          <span className={styles.metaLabel}>
                            {vi ? "Kênh tiếp nhận" : "Channel"}
                          </span>
                          <span className={`${styles.metaValue} ${styles.mono}`}>
                            {detail.channel}
                          </span>
                        </div>
                        <div className={styles.metaItem}>
                          <span className={styles.metaLabel}>
                            {vi ? "Thời điểm phát sinh" : "Occurred at"}
                          </span>
                          <span className={styles.metaValue}>
                            {formatTimestamp(detail.occurredAt, vi)}
                          </span>
                        </div>
                        <div className={styles.metaItem}>
                          <span className={styles.metaLabel}>
                            {vi ? "Thời điểm tiếp nhận" : "Accepted at"}
                          </span>
                          <span className={styles.metaValue}>
                            {formatTimestamp(detail.acceptedAt, vi)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 2. Dữ liệu nghiệp vụ & Xem giá trị nhạy cảm */}
                    <div className={styles.editorItemCard}>
                      <strong>
                        {vi ? "Dữ liệu nghiệp vụ" : "Business values"}
                      </strong>
                      {revealError && (
                        <div
                          className={styles.bannerError}
                          role="alert"
                          style={{ marginTop: 8 }}
                        >
                          <AlertTriangle size={16} aria-hidden="true" />
                          <span>{revealError}</span>
                        </div>
                      )}
                      <div className={styles.tableWrap} style={{ marginTop: 8 }}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>{vi ? "Trường" : "Field"}</th>
                              <th>{vi ? "Giá trị" : "Value"}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Object.entries(detail.values).map(
                              ([fieldName, val]) => {
                                const hasRevealed =
                                  revealedValues !== null &&
                                  Object.prototype.hasOwnProperty.call(
                                    revealedValues,
                                    fieldName,
                                  );
                                const isRedacted = val === "[REDACTED]";
                                return (
                                  <tr key={fieldName}>
                                    <td className={styles.mono}>{fieldName}</td>
                                    <td className={styles.mono}>
                                      {hasRevealed
                                        ? formatValue(revealedValues[fieldName])
                                        : isRedacted
                                          ? vi
                                            ? "[ĐÃ CHE]"
                                            : "[REDACTED]"
                                          : formatValue(val)}
                                    </td>
                                  </tr>
                                );
                              },
                            )}
                          </tbody>
                        </table>
                      </div>

                      {redactedFieldNames.length > 0 && (
                        <div style={{ marginTop: 12 }}>
                          <div className={styles.formLabel}>
                            {vi
                              ? "Chọn trường nhạy cảm cần xem giá trị thật (máy chủ kiểm tra quyền thực tế):"
                              : "Select sensitive fields to reveal (backend verifies your field permissions):"}
                          </div>
                          <div
                            className={styles.checkboxRow}
                            style={{ marginTop: 6 }}
                          >
                            {redactedFieldNames.map((fname) => (
                              <label
                                key={fname}
                                className={styles.checkboxLabel}
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedRevealFields.includes(fname)}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setSelectedRevealFields((prev) =>
                                      checked
                                        ? [...prev, fname]
                                        : prev.filter((x) => x !== fname),
                                    );
                                  }}
                                />
                                <span className={styles.mono}>{fname}</span>
                              </label>
                            ))}
                          </div>
                          <div style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              disabled={
                                isRevealing || selectedRevealFields.length === 0
                              }
                              onClick={() => setPendingConfirm("reveal")}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>
                                {vi
                                  ? "Xem giá trị nhạy cảm"
                                  : "Reveal sensitive fields"}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. Lịch sử xử lý & Khôi phục AI */}
                    <div className={styles.editorItemCard}>
                      <div className={styles.sectionHeader}>
                        <strong>
                          <Cpu size={14} aria-hidden="true" />{" "}
                          {vi ? "Lịch sử xử lý phát hiện" : "Evaluation attempts"}
                        </strong>
                        {canAttemptRecovery && (
                          <button
                            type="button"
                            className={styles.primaryButton}
                            disabled={isRecovering}
                            onClick={() => setPendingConfirm("recover")}
                          >
                            <Sparkles size={14} aria-hidden="true" />
                            <span>
                              {vi
                                ? "Khôi phục phân tích AI"
                                : "Recover AI analysis"}
                            </span>
                          </button>
                        )}
                      </div>

                      {recoverNotice && (
                        <div
                          className={styles.bannerSuccess}
                          role="status"
                          style={{ marginTop: 8 }}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" />
                          <span>{recoverNotice}</span>
                        </div>
                      )}
                      {recoverError && (
                        <div
                          className={styles.bannerError}
                          role="alert"
                          style={{ marginTop: 8 }}
                        >
                          <AlertTriangle size={16} aria-hidden="true" />
                          <span>{recoverError}</span>
                        </div>
                      )}

                      {detail.attempts.length === 0 ? (
                        <p className={styles.fieldHint}>
                          {vi
                            ? "Chưa có lần xử lý phát hiện nào."
                            : "No evaluation attempts recorded yet."}
                        </p>
                      ) : (
                        <ul
                          className={styles.conditionList}
                          style={{ marginTop: 8 }}
                        >
                          {detail.attempts.map((a) => (
                            <li key={a.id} className={styles.conditionItem}>
                              <strong>{a.source}</strong> · {a.outcome}
                              {a.modelVersion ? ` · ${a.modelVersion}` : ""} ·{" "}
                              {formatTimestamp(a.createdAt, vi)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )
              )}
            </div>

            <div className={styles.releaseDialogFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={closeDetail}
                disabled={isRevealing || isRecovering}
              >
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ActionConfirmDialog
        open={pendingConfirm !== null && detail !== null}
        titleId={confirmTitleId}
        descId={confirmDescId}
        title={
          pendingConfirm === "reveal"
            ? vi
              ? "Xác nhận xem giá trị nhạy cảm?"
              : "Confirm revealing sensitive fields?"
            : vi
              ? "Xác nhận khôi phục phân tích AI?"
              : "Confirm AI analysis recovery?"
        }
        prompt={
          pendingConfirm === "reveal"
            ? vi
              ? `Hệ thống sẽ ghi nhận sự kiện xem các trường: ${selectedRevealFields.join(", ")}. Giá trị chỉ hiển thị trong chi tiết đang mở và tự xóa khi đóng.`
              : `Viewing ${selectedRevealFields.join(", ")} will be audited. Values are kept in memory for this open dialog only and cleared on close.`
            : vi
              ? "Thao tác này yêu cầu máy chủ chạy lại phân tích AI cho giao dịch đang có RULE_FALLBACK nếu gói Subscription và dịch vụ AI khả dụng."
              : "Requests the backend to run AI recovery for this RULE_FALLBACK transaction if Subscription entitlement and AI service are available."
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={
          pendingConfirm === "reveal"
            ? vi
              ? "Xác nhận xem"
              : "Confirm reveal"
            : vi
              ? "Khôi phục AI"
              : "Recover AI"
        }
        confirmingLabel={vi ? "Đang xử lý..." : "Processing..."}
        isSubmitting={isRevealing || isRecovering}
        onCancel={() => {
          if (!isRevealing && !isRecovering) setPendingConfirm(null);
        }}
        onConfirm={() => {
          if (pendingConfirm === "reveal") {
            void handleConfirmReveal();
          } else {
            void handleConfirmRecoverAi();
          }
        }}
      />
    </div>
  );
}
