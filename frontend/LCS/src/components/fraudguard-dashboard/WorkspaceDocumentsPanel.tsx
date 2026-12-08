"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, FileText, RefreshCw, Upload } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  DEFAULT_WORKSPACE_DOCUMENTS_PAGE_SIZE,
  downloadWorkspaceDocumentContent,
  fetchWorkspaceDocuments,
  isWorkspaceServiceError,
  triggerBrowserFileDownload,
  uploadWorkspaceDocument,
  validateWorkspaceDocumentFile,
  type WorkspaceDocumentValidationCode,
} from "@/services/workspaces";
import type {
  WorkspaceDocumentItem,
  WorkspaceDocumentsQuery,
} from "@/types/workspace";
import styles from "./WorkspaceDocumentsPanel.module.css";

export interface WorkspaceDocumentsPanelProps {
  readonly workspaceId: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly embedded?: boolean;
  readonly loadDocuments?: (
    workspaceId: string,
    query: WorkspaceDocumentsQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceDocumentItem[]>;
  readonly uploadDocument?: (
    workspaceId: string,
    file: File,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDocumentItem>;
  readonly downloadDocument?: (
    workspaceId: string,
    documentId: string,
    fallbackFileName?: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<{
    readonly blob: Blob;
    readonly fileName: string;
    readonly contentType: string;
  }>;
  readonly triggerDownload?: (blob: Blob, fileName: string) => void;
}

function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

function formatDocumentTimestamp(iso: string, vi: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(vi ? "vi-VN" : "en-US");
}

function mapValidationMessage(
  code: WorkspaceDocumentValidationCode,
  vi: boolean,
): string {
  switch (code) {
    case "INVALID_NAME":
      return vi
        ? "Tên tệp không hợp lệ (tối đa 200 ký tự, không chứa dấu gạch chéo hoặc ký tự điều khiển)."
        : "Invalid file name (max 200 characters, no slashes or control characters).";
    case "UNSUPPORTED_TYPE":
      return vi
        ? "Định dạng không được hỗ trợ. Chỉ chấp nhận PDF, DOCX, TXT, PNG hoặc JPEG."
        : "Unsupported file type. Only PDF, DOCX, TXT, PNG or JPEG files are allowed.";
    case "EMPTY_FILE":
      return vi
        ? "Không thể tải lên tệp rỗng (0 byte)."
        : "Cannot upload an empty file (0 bytes).";
    case "FILE_TOO_LARGE":
      return vi
        ? "Tệp vượt quá giới hạn tối đa 2 MiB (2.097.152 byte)."
        : "File exceeds the 2 MiB (2,097,152 bytes) limit.";
  }
}

export function WorkspaceDocumentsPanel({
  workspaceId,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  embedded = false,
  loadDocuments = fetchWorkspaceDocuments,
  uploadDocument = uploadWorkspaceDocument,
  downloadDocument = downloadWorkspaceDocumentContent,
  triggerDownload = triggerBrowserFileDownload,
}: WorkspaceDocumentsPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [items, setItems] = useState<readonly WorkspaceDocumentItem[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const uploadSeqRef = useRef(0);
  const downloadSeqRef = useRef(0);
  const activeWorkspaceRef = useRef<string | null>(workspaceId);
  activeWorkspaceRef.current = workspaceId;

  const handleAuthStatus = useCallback(
    (cause: unknown): boolean => {
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return true;
      }
      return false;
    },
    [onSessionExpired, onUnauthenticated],
  );

  // Reset all workspace-scoped state whenever workspaceId changes so stale responses cannot leak across workspaces.
  useEffect(() => {
    listAbortRef.current?.abort();
    uploadAbortRef.current?.abort();
    downloadAbortRef.current?.abort();
    listSeqRef.current += 1;
    uploadSeqRef.current += 1;
    downloadSeqRef.current += 1;

    setItems([]);
    setPage(0);
    setListError("");
    setSelectedFile(null);
    setUploading(false);
    setUploadError("");
    setUploadSuccess("");
    setDownloadingId(null);
    setDownloadError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) {
      setLoading(false);
      return;
    }
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    const targetWorkspaceId = workspaceId;

    setLoading(true);
    setListError("");

    loadDocuments(
      targetWorkspaceId,
      { page, size: DEFAULT_WORKSPACE_DOCUMENTS_PAGE_SIZE },
      { signal: controller.signal },
    )
      .then((rows) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setItems(rows);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspaceId
        ) {
          return;
        }
        if (handleAuthStatus(cause)) {
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setListError(
            vi
              ? "Bạn không có quyền xem tài liệu đính kèm của doanh nghiệp này."
              : "You do not have permission to view attachments for this workspace.",
          );
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 404) {
          setListError(
            vi
              ? "Không tìm thấy doanh nghiệp hoặc bạn chưa được phân công phụ trách."
              : "Workspace was not found or you are not assigned to it.",
          );
          return;
        }
        setListError(
          vi
            ? "Không tải được danh sách tài liệu đính kèm. Vui lòng thử lại."
            : "Could not load workspace attachments. Please try again.",
        );
      })
      .finally(() => {
        if (
          !controller.signal.aborted &&
          listSeqRef.current === seq &&
          activeWorkspaceRef.current === targetWorkspaceId
        ) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspaceId, page, reloadNonce, loadDocuments, handleAuthStatus, vi]);

  useEffect(
    () => () => {
      listAbortRef.current?.abort();
      uploadAbortRef.current?.abort();
      downloadAbortRef.current?.abort();
    },
    [],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setUploadError("");
    setUploadSuccess("");
    if (file) {
      const code = validateWorkspaceDocumentFile({
        name: file.name,
        size: file.size,
      });
      if (code) {
        setUploadError(mapValidationMessage(code, vi));
      }
    }
  };

  const executeUpload = async () => {
    if (!workspaceId || !selectedFile || uploading) {
      return;
    }
    const validationCode = validateWorkspaceDocumentFile({
      name: selectedFile.name,
      size: selectedFile.size,
    });
    if (validationCode) {
      setUploadError(mapValidationMessage(validationCode, vi));
      return;
    }

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    const seq = uploadSeqRef.current + 1;
    uploadSeqRef.current = seq;
    const targetWorkspaceId = workspaceId;

    setUploading(true);
    setUploadError("");
    setUploadSuccess("");

    try {
      const created = await uploadDocument(targetWorkspaceId, selectedFile, {
        signal: controller.signal,
      });
      if (
        controller.signal.aborted ||
        uploadSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setUploadSuccess(
        vi
          ? `Đã tải lên "${created.fileName}" (${formatByteSize(created.byteSize)}).`
          : `Uploaded "${created.fileName}" (${formatByteSize(created.byteSize)}).`,
      );
      if (page !== 0) {
        setPage(0);
      } else {
        setReloadNonce((prev) => prev + 1);
      }
    } catch (cause) {
      if (
        controller.signal.aborted ||
        uploadSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (handleAuthStatus(cause)) {
        return;
      }
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 413 || cause.code === "PAYLOAD_TOO_LARGE") {
          setUploadError(
            vi
              ? "Tệp vượt quá giới hạn tối đa 2 MiB (2.097.152 byte)."
              : "File exceeds the 2 MiB (2,097,152 bytes) limit.",
          );
          return;
        }
        if (cause.status === 400) {
          setUploadError(
            cause.detail ||
              (vi
                ? "Tệp không hợp lệ. Vui lòng chọn PDF, DOCX, TXT, PNG hoặc JPEG tối đa 2 MiB."
                : "Invalid file. Please choose a PDF, DOCX, TXT, PNG or JPEG up to 2 MiB."),
          );
          return;
        }
        if (cause.status === 403) {
          setUploadError(
            vi
              ? "Bạn không có quyền tải tài liệu lên doanh nghiệp này."
              : "You do not have permission to upload documents to this workspace.",
          );
          return;
        }
        if (cause.status === 404) {
          setUploadError(
            vi
              ? "Không tìm thấy doanh nghiệp hoặc bạn chưa được phân công phụ trách."
              : "Workspace was not found or you are not assigned to it.",
          );
          return;
        }
        if (cause.detail) {
          setUploadError(
            vi
              ? `Tải tệp lên thất bại: ${cause.detail}`
              : `Upload failed: ${cause.detail}`,
          );
          return;
        }
      }
      setUploadError(
        vi
          ? "Không thể tải tệp lên máy chủ. Vui lòng kiểm tra cấu hình lưu trữ hoặc thử lại."
          : "Could not upload document to the server. Check storage configuration or try again.",
      );
    } finally {
      if (
        !controller.signal.aborted &&
        uploadSeqRef.current === seq &&
        activeWorkspaceRef.current === targetWorkspaceId
      ) {
        setUploading(false);
      }
    }
  };

  const handleDownload = async (doc: WorkspaceDocumentItem) => {
    if (!workspaceId || downloadingId) {
      return;
    }
    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    const seq = downloadSeqRef.current + 1;
    downloadSeqRef.current = seq;
    const targetWorkspaceId = workspaceId;

    setDownloadingId(doc.id);
    setDownloadError("");

    try {
      const result = await downloadDocument(
        targetWorkspaceId,
        doc.id,
        doc.fileName,
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        downloadSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      triggerDownload(result.blob, result.fileName);
    } catch (cause) {
      if (
        controller.signal.aborted ||
        downloadSeqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      if (handleAuthStatus(cause)) {
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 403) {
        setDownloadError(
          vi
            ? "Bạn không có quyền tải xuống tài liệu này."
            : "You do not have permission to download this document.",
        );
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 404) {
        setDownloadError(
          vi
            ? "Tài liệu không còn tồn tại trong doanh nghiệp này."
            : "Document no longer exists in this workspace.",
        );
        return;
      }
      setDownloadError(
        vi
          ? `Không thể tải xuống "${doc.fileName}". Vui lòng thử lại.`
          : `Could not download "${doc.fileName}". Please try again.`,
      );
    } finally {
      if (
        !controller.signal.aborted &&
        downloadSeqRef.current === seq &&
        activeWorkspaceRef.current === targetWorkspaceId
      ) {
        setDownloadingId(null);
      }
    }
  };

  if (!workspaceId) {
    return (
      <div className={styles.stateBox}>
        {vi
          ? "Chưa xác định được doanh nghiệp để tải tài liệu đính kèm."
          : "Workspace context is unavailable for attachments."}
      </div>
    );
  }

  return (
    <section
      className={styles.container}
      aria-label={vi ? "Tài liệu đính kèm" : "Attachments"}
    >
      <div className={styles.headerRow}>
        <div className={styles.headingBlock}>
          {!embedded && (
            <h2 className={styles.title}>
              {vi ? "Tài liệu đính kèm" : "Attachments"}
            </h2>
          )}
          <p className={styles.subtitle}>
            {vi
              ? "Lưu trữ tài liệu doanh nghiệp gửi kèm phục vụ đối chiếu đặc tả. Việc tải tệp không tự thay đổi nội dung hoặc trạng thái duyệt đặc tả."
              : "Store enterprise onboarding files for reference. Uploading attachments does not alter specification text or approval status."}
          </p>
        </div>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => setReloadNonce((prev) => prev + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{vi ? "Làm mới" : "Refresh"}</span>
        </button>
      </div>

      <div className={styles.uploadCard}>
        <div className={styles.uploadControls}>
          <label className={styles.fileInputLabel}>
            <Upload size={14} aria-hidden="true" />
            <span>
              {vi ? "Chọn tệp đính kèm" : "Choose attachment"}
            </span>
            <input
              ref={fileInputRef}
              type="file"
              className={styles.fileInputHidden}
              accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
              onChange={handleFileChange}
              disabled={uploading}
              aria-label={vi ? "Chọn tệp đính kèm" : "Choose attachment"}
            />
          </label>
          {selectedFile && (
            <span className={styles.selectedFileText} title={selectedFile.name}>
              {selectedFile.name} ({formatByteSize(selectedFile.size)})
            </span>
          )}
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => void executeUpload()}
            disabled={!selectedFile || uploading}
          >
            <Upload size={14} aria-hidden="true" />
            <span>
              {uploading
                ? vi
                  ? "Đang tải lên..."
                  : "Uploading..."
                : vi
                  ? "Tải lên"
                  : "Upload"}
            </span>
          </button>
        </div>
        <p className={styles.hintText}>
          {vi
            ? "Chấp nhận PDF, DOCX, TXT, PNG, JPEG. Dung lượng tối đa 2 MiB (2.097.152 byte)."
            : "Accepts PDF, DOCX, TXT, PNG, JPEG. Maximum size 2 MiB (2,097,152 bytes)."}
        </p>
        {uploadError && (
          <div className={styles.bannerError} role="alert">
            <span>{uploadError}</span>
            {selectedFile && !uploading && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => void executeUpload()}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            )}
          </div>
        )}
        {uploadSuccess && (
          <div className={styles.bannerSuccess} role="status">
            <span>{uploadSuccess}</span>
          </div>
        )}
      </div>

      {downloadError && (
        <div className={styles.bannerError} role="alert">
          <span>{downloadError}</span>
        </div>
      )}

      <div className={styles.listCard}>
        {loading ? (
          <div className={styles.stateBox} role="status">
            {vi
              ? "Đang tải danh sách tài liệu đính kèm..."
              : "Loading attachments..."}
          </div>
        ) : listError ? (
          <div className={styles.stateBox} role="alert">
            <span>{listError}</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setReloadNonce((prev) => prev + 1)}
            >
              {vi ? "Thử lại" : "Retry"}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className={styles.stateBox}>
            {vi
              ? "Chưa có tài liệu đính kèm nào cho doanh nghiệp này."
              : "No attachments have been uploaded for this workspace yet."}
          </div>
        ) : (
          <ul className={styles.documentList}>
            {items.map((doc, idx) => {
              const isDownloading = downloadingId === doc.id;
              return (
                <li key={doc.id} className={styles.documentRow}>
                  <div className={styles.documentMain}>
                    <div className={styles.documentName}>
                      <span className={styles.monoId}>#{idx + 1}</span>
                      <FileText size={15} aria-hidden="true" />
                      <span>{doc.fileName}</span>
                    </div>
                    <div className={styles.documentMeta}>
                      <span>{formatByteSize(doc.byteSize)}</span>
                      <span>·</span>
                      <span>{formatDocumentTimestamp(doc.uploadedAt, vi)}</span>
                      <span>·</span>
                      <span className={styles.monoId} title={doc.uploadedBy}>
                        {vi ? "Người tải:" : "Uploaded by:"} {doc.uploadedBy}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => void handleDownload(doc)}
                    disabled={Boolean(downloadingId)}
                    aria-label={
                      vi
                        ? `Tải xuống ${doc.fileName}`
                        : `Download ${doc.fileName}`
                    }
                  >
                    <Download size={14} aria-hidden="true" />
                    <span>
                      {isDownloading
                        ? vi
                          ? "Đang tải..."
                          : "Downloading..."
                        : vi
                          ? "Tải xuống"
                          : "Download"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className={styles.paginationRow}>
          <span>
            {vi ? `Trang ${page + 1}` : `Page ${page + 1}`}
          </span>
          <div className={styles.paginationActions}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              disabled={page === 0 || loading}
            >
              {vi ? "Trước" : "Previous"}
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setPage((prev) => prev + 1)}
              disabled={items.length < DEFAULT_WORKSPACE_DOCUMENTS_PAGE_SIZE || loading}
            >
              {vi ? "Sau" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
