"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldOff,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  createWorkspaceIngestionKey,
  fetchWorkspaceIngestionKeys,
  isWorkspaceServiceError,
  revokeWorkspaceIngestionKey,
} from "@/services/workspaces";
import type {
  WorkspaceIngestionIssuedKey,
  WorkspaceIngestionKeyCreatePayload,
  WorkspaceIngestionKeyMetadata,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

function formatTimestamp(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa thu hồi" : "Active";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

export interface WorkspaceIngestionKeysSectionProps {
  readonly workspaceId: string | null;
  readonly canEdit?: boolean;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadKeys?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceIngestionKeyMetadata[]>;
  readonly issueKey?: (
    workspaceId: string,
    payload: WorkspaceIngestionKeyCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceIngestionIssuedKey>;
  readonly revokeKey?: (
    workspaceId: string,
    keyId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<void>;
}

export function WorkspaceIngestionKeysSection({
  workspaceId,
  canEdit = false,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadKeys = fetchWorkspaceIngestionKeys,
  issueKey = createWorkspaceIngestionKey,
  revokeKey = revokeWorkspaceIngestionKey,
}: WorkspaceIngestionKeysSectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const revokeTitleId = useId();
  const revokeDescId = useId();

  const [status, setStatus] = useState<
    "loading" | "ready" | "empty" | "forbidden" | "error"
  >("loading");
  const [keys, setKeys] = useState<readonly WorkspaceIngestionKeyMetadata[]>(
    [],
  );
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [label, setLabel] = useState("");
  const [createError, setCreateError] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  // One-time secret kept in memory only; cleared on close, workspace switch, or unmount.
  const [oneTimeSecret, setOneTimeSecret] =
    useState<WorkspaceIngestionIssuedKey | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [pendingRevoke, setPendingRevoke] =
    useState<WorkspaceIngestionKeyMetadata | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [bannerSuccess, setBannerSuccess] = useState("");
  const [bannerError, setBannerError] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const activeWsRef = useRef<string | null>(workspaceId);
  activeWsRef.current = workspaceId;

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

  // Clear one-time secret and workspace state on workspace switch or unmount.
  useEffect(() => {
    abortRef.current?.abort();
    seqRef.current += 1;
    setKeys([]);
    setOneTimeSecret(null);
    setCopiedSecret(false);
    setLabel("");
    setCreateError("");
    setPendingRevoke(null);
    setBannerSuccess("");
    setBannerError("");
    setErrorMessage("");
    setStatus(workspaceId ? "loading" : "empty");
    return () => {
      setOneTimeSecret(null);
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    const targetWs = workspaceId;

    setStatus("loading");
    setErrorMessage("");

    void loadKeys(targetWs, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          seqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        setKeys(loaded);
        setStatus(loaded.length > 0 ? "ready" : "empty");
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          seqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setStatus("forbidden");
          setErrorMessage(
            cause.detail ||
              (vi
                ? "Tài khoản không có quyền xem khóa tích hợp."
                : "Your account cannot view ingestion keys."),
          );
          return;
        }
        setStatus("error");
        setErrorMessage(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách khóa tích hợp."
              : "Could not load ingestion keys.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, reloadNonce, loadKeys, handleAuth, vi]);

  const handleIssueKey = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspaceId || !canEdit || isCreating) return;
    const trimmed = label.trim();
    if (!trimmed) {
      setCreateError(
        vi
          ? "Vui lòng nhập nhãn nhận diện khóa (tối đa 120 ký tự)."
          : "Enter a key label (up to 120 characters).",
      );
      return;
    }
    setCreateError("");
    setBannerError("");
    setBannerSuccess("");
    setIsCreating(true);
    try {
      const issued = await issueKey(workspaceId, { label: trimmed });
      setIsCreating(false);
      setLabel("");
      setOneTimeSecret(issued);
      setCopiedSecret(false);
      setReloadNonce((n) => n + 1);
    } catch (cause) {
      setIsCreating(false);
      if (handleAuth(cause)) return;
      if (
        isWorkspaceServiceError(cause) &&
        cause.code === "BACKEND_UNAVAILABLE"
      ) {
        setCreateError(
          vi
            ? "Mất kết nối khi cấp khóa và chưa rõ khóa đã được tạo trên máy chủ hay chưa. Hãy làm mới danh sách khóa trước khi thử tạo lại."
            : "Network error while issuing key; outcome is unknown. Refresh the key list before retrying.",
        );
        return;
      }
      setCreateError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể cấp khóa tích hợp."
            : "Could not issue ingestion key.",
      );
    }
  };

  const handleConfirmRevoke = async () => {
    if (!workspaceId || !pendingRevoke || isRevoking) return;
    setIsRevoking(true);
    setBannerError("");
    setBannerSuccess("");
    try {
      await revokeKey(workspaceId, pendingRevoke.id);
      setIsRevoking(false);
      setBannerSuccess(
        vi
          ? `Đã thu hồi khóa "${pendingRevoke.label}".`
          : `Revoked ingestion key "${pendingRevoke.label}".`,
      );
      setPendingRevoke(null);
      setReloadNonce((n) => n + 1);
    } catch (cause) {
      setIsRevoking(false);
      setPendingRevoke(null);
      if (handleAuth(cause)) return;
      setBannerError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể thu hồi khóa tích hợp."
            : "Could not revoke ingestion key.",
      );
    }
  };

  return (
    <section
      className={styles.sectionCard}
      aria-labelledby="workspace-ingestion-keys-heading"
    >
      <div className={styles.sectionHeader}>
        <div>
          <h3
            id="workspace-ingestion-keys-heading"
            className={styles.sectionTitle}
          >
            <KeyRound size={15} aria-hidden="true" />{" "}
            {vi ? "Khóa tích hợp gửi dữ liệu" : "Ingestion API keys"}
          </h3>
          <p className={styles.fieldHint}>
            {vi
              ? "Khóa dùng cho hệ thống ngoài gửi giao dịch qua X-API-Key. Secret chỉ hiển thị một lần duy nhất ngay khi tạo; không thể xem lại sau khi đóng."
              : "Keys authenticate external transaction submissions via X-API-Key. The secret is shown only once upon creation and cannot be retrieved later."}
          </p>
        </div>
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

      {oneTimeSecret && (
        <div className={styles.bannerWarning} role="status">
          <KeyRound size={16} aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>
              {vi
                ? `Khóa mới "${oneTimeSecret.metadata.label}" đã được cấp (chỉ hiển thị một lần):`
                : `Issued key "${oneTimeSecret.metadata.label}" (shown once only):`}
            </strong>
            <div
              className={styles.mono}
              style={{ marginTop: 6, wordBreak: "break-all" }}
            >
              {oneTimeSecret.apiKey}
            </div>
            <p className={styles.fieldHint} style={{ marginTop: 4 }}>
              {vi
                ? "Hãy sao chép và lưu khóa ngay. Sau khi đóng hộp này, bạn chỉ còn thấy metadata và không có endpoint lấy lại secret."
                : "Copy and store this secret now. Once closed, only metadata remains visible and there is no endpoint to retrieve the secret again."}
            </p>
            <div className={styles.headerActions} style={{ marginTop: 8 }}>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => {
                  if (
                    typeof navigator !== "undefined" &&
                    navigator.clipboard?.writeText
                  ) {
                    void navigator.clipboard.writeText(oneTimeSecret.apiKey);
                  }
                  setCopiedSecret(true);
                }}
              >
                {copiedSecret ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
                <span>
                  {copiedSecret
                    ? vi
                      ? "Đã sao chép"
                      : "Copied"
                    : vi
                      ? "Sao chép khóa"
                      : "Copy key"}
                </span>
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => {
                  setOneTimeSecret(null);
                  setCopiedSecret(false);
                }}
              >
                <X size={14} aria-hidden="true" />
                <span>{vi ? "Đóng & xóa khỏi màn hình" : "Dismiss secret"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {bannerSuccess && (
        <div className={styles.bannerSuccess} role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {(bannerError || createError) && (
        <div className={styles.bannerError} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{bannerError || createError}</span>
        </div>
      )}

      {canEdit && (
        <form
          onSubmit={(e) => void handleIssueKey(e)}
          className={styles.editorGrid}
          noValidate
        >
          <label className={styles.formField}>
            <span className={styles.formLabel}>
              {vi ? "Nhãn khóa mới *" : "New key label *"}
            </span>
            <input
              className={styles.input}
              maxLength={120}
              value={label}
              disabled={isCreating}
              placeholder={
                vi ? "Ví dụ: Webhook thanh toán POS" : "e.g. POS webhook integration"
              }
              onChange={(e) => {
                setLabel(e.target.value);
                setCreateError("");
              }}
            />
          </label>
          <div className={styles.headerActions} style={{ alignSelf: "end" }}>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={isCreating}
              aria-busy={isCreating}
            >
              <Plus size={14} aria-hidden="true" />
              <span>
                {isCreating
                  ? vi
                    ? "Đang cấp khóa..."
                    : "Issuing..."
                  : vi
                    ? "Cấp khóa tích hợp"
                    : "Issue key"}
              </span>
            </button>
          </div>
        </form>
      )}

      {status === "loading" ? (
        <div className={styles.stateBox} aria-busy="true">
          <span>
            {vi ? "Đang tải danh sách khóa..." : "Loading ingestion keys..."}
          </span>
        </div>
      ) : status === "forbidden" ? (
        <div className={styles.bannerWarning} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : status === "error" ? (
        <div className={styles.stateBox}>
          <span className={styles.errorText}>{errorMessage}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Thử lại" : "Retry"}</span>
          </button>
        </div>
      ) : status === "empty" ? (
        <div className={styles.stateBox}>
          <span>
            {vi
              ? "Doanh nghiệp này chưa có khóa tích hợp nào."
              : "No ingestion keys have been issued for this enterprise yet."}
          </span>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{vi ? "STT" : "#"}</th>
                <th>{vi ? "Nhãn khóa" : "Label"}</th>
                <th>{vi ? "Ngày cấp" : "Issued at"}</th>
                <th>{vi ? "Trạng thái" : "Status"}</th>
                {canEdit && <th>{vi ? "Thao tác" : "Action"}</th>}
              </tr>
            </thead>
            <tbody>
              {keys.map((k, idx) => {
                const revoked = Boolean(k.revokedAt);
                return (
                  <tr key={k.id}>
                    <td>{idx + 1}</td>
                    <td>
                      <div>{k.label}</div>
                      <div className={`${styles.fieldDesc} ${styles.mono}`}>
                        {k.id}
                      </div>
                    </td>
                    <td>{formatTimestamp(k.issuedAt, vi)}</td>
                    <td>
                      <span
                        className={
                          revoked ? styles.badgeDisabled : styles.badgeEnabled
                        }
                      >
                        {revoked
                          ? `${vi ? "Đã thu hồi" : "Revoked"} (${formatTimestamp(k.revokedAt, vi)})`
                          : vi
                            ? "Đang hoạt động"
                            : "Active"}
                      </span>
                    </td>
                    {canEdit && (
                      <td>
                        {!revoked && (
                          <button
                            type="button"
                            className={styles.dangerButton}
                            onClick={() => setPendingRevoke(k)}
                          >
                            <ShieldOff size={13} aria-hidden="true" />
                            <span>{vi ? "Thu hồi" : "Revoke"}</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ActionConfirmDialog
        open={pendingRevoke !== null}
        titleId={revokeTitleId}
        descId={revokeDescId}
        title={vi ? "Xác nhận thu hồi khóa tích hợp?" : "Revoke ingestion key?"}
        prompt={
          pendingRevoke
            ? vi
              ? `Thu hồi khóa "${pendingRevoke.label}"? Mọi hệ thống/nguồn dữ liệu đang dùng khóa này sẽ bị từ chối gửi giao dịch và phải chuyển sang khóa hợp lệ khác.`
              : `Revoke key "${pendingRevoke.label}"? Any integration using this key will fail authentication and must switch to another valid key.`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Thu hồi khóa" : "Revoke key"}
        confirmingLabel={vi ? "Đang thu hồi..." : "Revoking..."}
        tone="danger"
        isSubmitting={isRevoking}
        onCancel={() => {
          if (!isRevoking) setPendingRevoke(null);
        }}
        onConfirm={() => void handleConfirmRevoke()}
      />
    </section>
  );
}
