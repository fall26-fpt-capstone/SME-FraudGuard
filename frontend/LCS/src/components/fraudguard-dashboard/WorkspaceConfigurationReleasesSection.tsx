"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Rocket, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  DEFAULT_WORKSPACE_PAGE_SIZE,
  MAX_CONFIGURATION_REVIEW_NOTE_LENGTH,
  fetchWorkspaceConfigurationReleaseDetail,
  fetchWorkspaceConfigurationReleases,
  fetchWorkspaceConfigurationTests,
  isWorkspaceServiceError,
  publishWorkspaceConfigurationRelease,
  recordWorkspaceConfigurationReleaseReadiness,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationBinding,
  WorkspaceConfigurationPublishPayload,
  WorkspaceConfigurationReadinessPayload,
  WorkspaceConfigurationReceiptPageResponse,
  WorkspaceConfigurationRelease,
  WorkspaceConfigurationReleasePageResponse,
  WorkspaceConfigurationTestReceipt,
  WorkspaceHandoverStatus,
  WorkspaceHistoryQuery,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface WorkspaceConfigurationReleasesSectionProps {
  readonly workspaceId: string;
  readonly draftVersion: number | null;
  readonly specificationVersion: number | null;
  readonly isEditingDraft: boolean;
  readonly canManageReleases: boolean;
  readonly testHistoryNonce: number;
  readonly onReloadDraft: () => void;
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly loadReceipts?: (
    workspaceId: string,
    query: WorkspaceHistoryQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationReceiptPageResponse>;
  readonly loadReleases?: (
    workspaceId: string,
    query: WorkspaceHistoryQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationReleasePageResponse>;
  readonly publishRelease?: (
    workspaceId: string,
    payload: WorkspaceConfigurationPublishPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationRelease>;
  readonly loadReleaseDetail?: (
    workspaceId: string,
    releaseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationRelease>;
  readonly recordReadiness?: (
    workspaceId: string,
    releaseId: string,
    payload: WorkspaceConfigurationReadinessPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationRelease>;
  readonly initialReleaseId?: string | null;
  readonly onSelectedReleaseIdChange?: (releaseId: string | null) => void;
  readonly handoverStatus?: WorkspaceHandoverStatus | null;
  readonly onReadinessRecorded?: () => void;
  readonly externalReleaseId?: string | null;
  readonly onExternalReleaseHandled?: () => void;
}

function formatMilestone3Status(
  handoverStatus: WorkspaceHandoverStatus | null | undefined,
  releaseId: string | null,
  vi: boolean,
): string {
  if (!handoverStatus) {
    return vi ? "Chưa có trạng thái bàn giao" : "No handover status yet";
  }
  if (releaseId !== null && handoverStatus.releaseId !== releaseId) {
    return vi
      ? "Không phải bản phát hành bàn giao hiện tại"
      : "Not the active handover release";
  }
  if (handoverStatus.activatedAt) {
    return vi
      ? `Đã duyệt bàn giao & đã kích hoạt (${formatDateTime(handoverStatus.activatedAt, vi)})`
      : `Approved & activated (${formatDateTime(handoverStatus.activatedAt, vi)})`;
  }
  if (handoverStatus.approvedAt) {
    return vi
      ? `Đã duyệt bàn giao (${formatDateTime(handoverStatus.approvedAt, vi)})`
      : `Handover approved (${formatDateTime(handoverStatus.approvedAt, vi)})`;
  }
  if (handoverStatus.stage === "CHANGES_REQUESTED") {
    return vi ? "Đã yêu cầu chỉnh sửa" : "Changes requested";
  }
  if (handoverStatus.stage === "READY_FOR_REVIEW") {
    return vi
      ? "Chờ Platform Admin duyệt bàn giao"
      : "Pending Platform Admin review";
  }
  return vi ? "Chưa duyệt bàn giao" : "Not approved yet";
}

function formatDateTime(iso: string, vi: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function readInitialReleaseIdFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  const val = new URLSearchParams(window.location.search).get("releaseId");
  return val && val.trim() ? val.trim() : null;
}

function syncReleaseIdInUrl(releaseId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    if (releaseId) {
      url.searchParams.set("releaseId", releaseId);
    } else {
      url.searchParams.delete("releaseId");
    }
    window.history.replaceState(window.history.state, "", url.toString());
  } catch {
    // Ignore history errors in restricted environments.
  }
}

function upsertReleaseItem(
  pageData: WorkspaceConfigurationReleasePageResponse | null,
  release: WorkspaceConfigurationRelease,
): WorkspaceConfigurationReleasePageResponse | null {
  if (!pageData) return pageData;
  const existingIdx = pageData.items.findIndex((item) => item.id === release.id);
  if (existingIdx >= 0) {
    const nextItems = pageData.items.map((item) =>
      item.id === release.id ? release : item,
    );
    return { ...pageData, items: nextItems };
  }
  return {
    ...pageData,
    items: [release, ...pageData.items],
    totalElements: pageData.totalElements + 1,
    totalPages: Math.max(1, pageData.totalPages),
  };
}

export function WorkspaceConfigurationReleasesSection({
  workspaceId,
  draftVersion,
  specificationVersion,
  isEditingDraft,
  canManageReleases,
  testHistoryNonce,
  onReloadDraft,
  onSessionExpired,
  onUnauthenticated,
  loadReceipts = fetchWorkspaceConfigurationTests,
  loadReleases = fetchWorkspaceConfigurationReleases,
  publishRelease = publishWorkspaceConfigurationRelease,
  loadReleaseDetail = fetchWorkspaceConfigurationReleaseDetail,
  recordReadiness = recordWorkspaceConfigurationReleaseReadiness,
  initialReleaseId,
  onSelectedReleaseIdChange,
  handoverStatus = null,
  onReadinessRecorded,
  externalReleaseId,
  onExternalReleaseHandled,
}: WorkspaceConfigurationReleasesSectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [eligibleReceipts, setEligibleReceipts] = useState<
    readonly WorkspaceConfigurationTestReceipt[]
  >([]);
  const [receiptsStatus, setReceiptsStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [receiptsError, setReceiptsError] = useState("");
  const [receiptsRetryNonce, setReceiptsRetryNonce] = useState(0);
  const [selectedJsonTestId, setSelectedJsonTestId] = useState("");
  const [selectedCsvTestId, setSelectedCsvTestId] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [publishConflict, setPublishConflict] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState("");

  const [releasesPage, setReleasesPage] = useState(0);
  const [releasesData, setReleasesData] =
    useState<WorkspaceConfigurationReleasePageResponse | null>(null);
  const [releasesLoading, setReleasesLoading] = useState(false);
  const [releasesError, setReleasesError] = useState("");
  const [releasesNonce, setReleasesNonce] = useState(0);

  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(
    () => initialReleaseId ?? readInitialReleaseIdFromUrl(),
  );
  const [releaseDetail, setReleaseDetail] =
    useState<WorkspaceConfigurationRelease | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [confirmationRef, setConfirmationRef] = useState("");
  const [readinessConfirmOpen, setReadinessConfirmOpen] = useState(false);
  const [isRecordingReadiness, setIsRecordingReadiness] = useState(false);
  const [readinessError, setReadinessError] = useState("");
  const [readinessConflict, setReadinessConflict] = useState(false);
  const [readinessSuccess, setReadinessSuccess] = useState("");

  const receiptsAbortRef = useRef<AbortController | null>(null);
  const releasesAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const publishAbortRef = useRef<AbortController | null>(null);
  const readinessAbortRef = useRef<AbortController | null>(null);

  const receiptsSeqRef = useRef(0);
  const releasesSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const isPublishingRef = useRef(false);
  const isRecordingReadinessRef = useRef(false);
  const activeWorkspaceRef = useRef(workspaceId);
  activeWorkspaceRef.current = workspaceId;
  const activeReleaseIdRef = useRef<string | null>(selectedReleaseId);
  activeReleaseIdRef.current = selectedReleaseId;

  useEffect(() => {
    if (!externalReleaseId) return;
    setSelectedReleaseId(externalReleaseId);
    if (onSelectedReleaseIdChange) {
      onSelectedReleaseIdChange(externalReleaseId);
    } else {
      syncReleaseIdInUrl(externalReleaseId);
    }
    onExternalReleaseHandled?.();
  }, [externalReleaseId, onExternalReleaseHandled, onSelectedReleaseIdChange]);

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

  const closeReleaseModal = useCallback(() => {
    detailAbortRef.current?.abort();
    readinessAbortRef.current?.abort();
    detailSeqRef.current += 1;
    isRecordingReadinessRef.current = false;
    setSelectedReleaseId(null);
    setReleaseDetail(null);
    setDetailError("");
    setDetailLoading(false);
    setConfirmationRef("");
    setReadinessConfirmOpen(false);
    setIsRecordingReadiness(false);
    setReadinessError("");
    setReadinessConflict(false);
    setReadinessSuccess("");
    if (onSelectedReleaseIdChange) {
      onSelectedReleaseIdChange(null);
    } else {
      syncReleaseIdInUrl(null);
    }
  }, [onSelectedReleaseIdChange]);

  const releaseDialogRef = useDialogFocus(
    Boolean(selectedReleaseId),
    closeReleaseModal,
  );

  // Reset all workspace-scoped release state when workspaceId changes.
  useEffect(() => {
    receiptsAbortRef.current?.abort();
    releasesAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    publishAbortRef.current?.abort();
    readinessAbortRef.current?.abort();
    receiptsSeqRef.current += 1;
    releasesSeqRef.current += 1;
    detailSeqRef.current += 1;
    isPublishingRef.current = false;
    isRecordingReadinessRef.current = false;

    setEligibleReceipts([]);
    setReceiptsStatus("idle");
    setReceiptsError("");
    setSelectedJsonTestId("");
    setSelectedCsvTestId("");
    setReviewNote("");
    setPublishConfirmOpen(false);
    setIsPublishing(false);
    setPublishError("");
    setPublishConflict(false);
    setPublishSuccess("");
    setReleasesPage(0);
    setReleasesData(null);
    setReleasesError("");
    setReleaseDetail(null);
    setDetailError("");
    setDetailLoading(false);
    setConfirmationRef("");
    setReadinessConfirmOpen(false);
    setIsRecordingReadiness(false);
    setReadinessError("");
    setReadinessConflict(false);
    setReadinessSuccess("");
  }, [workspaceId]);

  // Scan receipt pages until both passing JSON and CSV runs for the current draft are found or all pages are checked.
  useEffect(() => {
    if (!canManageReleases || draftVersion === null) {
      setEligibleReceipts([]);
      setReceiptsStatus("idle");
      setReceiptsError("");
      return;
    }
    receiptsAbortRef.current?.abort();
    const controller = new AbortController();
    receiptsAbortRef.current = controller;
    const seq = receiptsSeqRef.current + 1;
    receiptsSeqRef.current = seq;
    const targetWs = workspaceId;
    const targetDraftVersion = draftVersion;
    const targetSpecVersion = specificationVersion;

    setReceiptsStatus("loading");
    setReceiptsError("");

    const isStillActive = () =>
      !controller.signal.aborted &&
      receiptsSeqRef.current === seq &&
      activeWorkspaceRef.current === targetWs;

    (async () => {
      const accumulated: WorkspaceConfigurationTestReceipt[] = [];
      let hasJson = false;
      let hasCsv = false;
      let page = 0;

      try {
        while (true) {
          const res = await loadReceipts(
            targetWs,
            { page, size: 50 },
            { signal: controller.signal },
          );
          if (!isStillActive()) return;

          for (const item of res.items) {
            if (
              item.workspaceId === targetWs &&
              item.passed &&
              item.draftVersion === targetDraftVersion &&
              (targetSpecVersion === null ||
                item.specificationVersion === targetSpecVersion)
            ) {
              accumulated.push(item);
              if (item.channel === "JSON") hasJson = true;
              if (item.channel === "CSV") hasCsv = true;
            }
          }

          if (hasJson && hasCsv) break;
          if (res.items.length === 0 || page + 1 >= res.totalPages) break;
          page += 1;
        }

        if (!isStillActive()) return;
        setEligibleReceipts(accumulated);
        setReceiptsStatus("ready");
        const firstJson = accumulated.find((r) => r.channel === "JSON")?.id ?? "";
        const firstCsv = accumulated.find((r) => r.channel === "CSV")?.id ?? "";
        setSelectedJsonTestId((prev) =>
          accumulated.some((r) => r.id === prev && r.channel === "JSON")
            ? prev
            : firstJson,
        );
        setSelectedCsvTestId((prev) =>
          accumulated.some((r) => r.id === prev && r.channel === "CSV")
            ? prev
            : firstCsv,
        );
      } catch (cause) {
        if (!isStillActive()) return;
        if (handleAuth(cause)) return;
        setEligibleReceipts([]);
        setSelectedJsonTestId("");
        setSelectedCsvTestId("");
        setReceiptsStatus("error");
        setReceiptsError(
          vi
            ? "Không tải được danh sách biên nhận chạy thử. Vui lòng thử lại."
            : "Could not load test receipts. Please try again.",
        );
      }
    })();

    return () => controller.abort();
  }, [
    workspaceId,
    canManageReleases,
    draftVersion,
    specificationVersion,
    testHistoryNonce,
    releasesNonce,
    receiptsRetryNonce,
    loadReceipts,
    handleAuth,
    vi,
  ]);

  // Load paginated releases list.
  useEffect(() => {
    releasesAbortRef.current?.abort();
    const controller = new AbortController();
    releasesAbortRef.current = controller;
    const seq = releasesSeqRef.current + 1;
    releasesSeqRef.current = seq;
    const targetWs = workspaceId;

    setReleasesLoading(true);
    setReleasesError("");

    loadReleases(
      targetWs,
      { page: releasesPage, size: DEFAULT_WORKSPACE_PAGE_SIZE },
      { signal: controller.signal },
    )
      .then((res) => {
        if (
          controller.signal.aborted ||
          releasesSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setReleasesData(res);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          releasesSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        setReleasesError(
          isWorkspaceServiceError(cause) && cause.status === 403
            ? vi
              ? "Bạn không có quyền xem danh sách bản phát hành của doanh nghiệp này."
              : "You do not have permission to view configuration releases."
            : vi
              ? "Không tải được danh sách bản phát hành cấu hình."
              : "Could not load configuration releases.",
        );
      })
      .finally(() => {
        if (
          !controller.signal.aborted &&
          releasesSeqRef.current === seq &&
          activeWorkspaceRef.current === targetWs
        ) {
          setReleasesLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspaceId, releasesPage, releasesNonce, loadReleases, handleAuth, vi]);

  // Load selected release detail.
  useEffect(() => {
    if (!selectedReleaseId) {
      setReleaseDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetWs = workspaceId;
    const targetReleaseId = selectedReleaseId;

    setDetailLoading(true);
    setDetailError("");

    loadReleaseDetail(targetWs, targetReleaseId, { signal: controller.signal })
      .then((data) => {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs ||
          activeReleaseIdRef.current !== targetReleaseId
        ) {
          return;
        }
        setReleaseDetail(data);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs ||
          activeReleaseIdRef.current !== targetReleaseId
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        setReleaseDetail(null);
        setDetailError(
          isWorkspaceServiceError(cause) && cause.status === 404
            ? vi
              ? "Không tìm thấy bản phát hành trong doanh nghiệp này."
              : "Configuration release was not found in this workspace."
            : vi
              ? "Không tải được chi tiết bản phát hành."
              : "Could not load configuration release details.",
        );
      })
      .finally(() => {
        if (
          !controller.signal.aborted &&
          detailSeqRef.current === seq &&
          activeWorkspaceRef.current === targetWs &&
          activeReleaseIdRef.current === targetReleaseId
        ) {
          setDetailLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspaceId, selectedReleaseId, loadReleaseDetail, handleAuth, vi]);

  useEffect(
    () => () => {
      receiptsAbortRef.current?.abort();
      releasesAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      publishAbortRef.current?.abort();
      readinessAbortRef.current?.abort();
    },
    [],
  );

  const jsonCandidates = useMemo(
    () => eligibleReceipts.filter((r) => r.channel === "JSON"),
    [eligibleReceipts],
  );
  const csvCandidates = useMemo(
    () => eligibleReceipts.filter((r) => r.channel === "CSV"),
    [eligibleReceipts],
  );
  const selectedJsonReceipt = useMemo(
    () => jsonCandidates.find((r) => r.id === selectedJsonTestId) ?? null,
    [jsonCandidates, selectedJsonTestId],
  );
  const selectedCsvReceipt = useMemo(
    () => csvCandidates.find((r) => r.id === selectedCsvTestId) ?? null,
    [csvCandidates, selectedCsvTestId],
  );

  const openReleaseDetail = (releaseId: string) => {
    setReadinessError("");
    setReadinessConflict(false);
    setReadinessSuccess("");
    setReadinessConfirmOpen(false);
    setConfirmationRef("");
    setSelectedReleaseId(releaseId);
    if (onSelectedReleaseIdChange) {
      onSelectedReleaseIdChange(releaseId);
    } else {
      syncReleaseIdInUrl(releaseId);
    }
  };

  const handleRequestPublish = () => {
    if (
      draftVersion === null ||
      isEditingDraft ||
      isPublishing ||
      receiptsStatus !== "ready"
    ) {
      return;
    }
    if (!selectedJsonReceipt && !selectedCsvReceipt) {
      setPublishError(
        vi
          ? "Cần ít nhất một kết quả chạy thử Đạt cho cả kênh JSON và kênh CSV ở phiên bản bản nháp hiện tại."
          : "Passing test results for both JSON and CSV channels on the current draft version are required.",
      );
      return;
    }
    if (!selectedJsonReceipt) {
      setPublishError(
        vi
          ? `Thiếu kết quả chạy thử JSON đạt cho bản nháp v${draftVersion}. Vui lòng chạy lại kênh JSON.`
          : `Missing a passing JSON test result for draft v${draftVersion}. Please run the JSON test.`,
      );
      return;
    }
    if (!selectedCsvReceipt) {
      setPublishError(
        vi
          ? `Thiếu kết quả chạy thử CSV đạt cho bản nháp v${draftVersion}. Vui lòng chạy lại kênh CSV.`
          : `Missing a passing CSV test result for draft v${draftVersion}. Please run the CSV test.`,
      );
      return;
    }
    const trimmedNote = reviewNote.trim();
    if (!trimmedNote) {
      setPublishError(
        vi
          ? "Vui lòng nhập ghi chú rà soát trước khi phát hành."
          : "Please enter a review note before publishing.",
      );
      return;
    }
    if (trimmedNote.length > MAX_CONFIGURATION_REVIEW_NOTE_LENGTH) {
      setPublishError(
        vi
          ? "Ghi chú rà soát không được vượt quá 2000 ký tự."
          : "Review note must not exceed 2000 characters.",
      );
      return;
    }
    setPublishError("");
    setPublishConflict(false);
    setPublishSuccess("");
    setPublishConfirmOpen(true);
  };

  const handleConfirmPublish = async () => {
    if (
      draftVersion === null ||
      !selectedJsonReceipt ||
      !selectedCsvReceipt ||
      isPublishingRef.current
    ) {
      return;
    }
    const trimmedNote = reviewNote.trim();
    if (!trimmedNote) return;

    publishAbortRef.current?.abort();
    const controller = new AbortController();
    publishAbortRef.current = controller;
    isPublishingRef.current = true;
    setIsPublishing(true);
    setPublishError("");
    setPublishConflict(false);
    const targetWs = workspaceId;

    try {
      const created = await publishRelease(
        targetWs,
        {
          version: draftVersion,
          jsonTestId: selectedJsonReceipt.id,
          csvTestId: selectedCsvReceipt.id,
          reviewNote: trimmedNote,
          approved: true,
        },
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWs
      ) {
        return;
      }
      setPublishConfirmOpen(false);
      setReviewNote("");
      setReleasesData((prev) => upsertReleaseItem(prev, created));
      setPublishSuccess(
        vi
          ? `Đã phát hành bản cấu hình #${created.number} (bản nháp v${created.draftVersion}).`
          : `Published configuration release #${created.number} (draft v${created.draftVersion}).`,
      );
      if (releasesPage !== 0) {
        setReleasesPage(0);
      } else {
        setReleasesNonce((prev) => prev + 1);
      }
    } catch (cause) {
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWs
      ) {
        return;
      }
      setPublishConfirmOpen(false);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 409) {
          setPublishConflict(true);
          setPublishError(
            cause.detail ||
              (vi
                ? "Không thể phát hành do dữ liệu đã thay đổi hoặc phiên bản này đã được phát hành (409). Vui lòng tải lại dữ liệu."
                : "Could not publish due to a version or test state conflict (409). Please reload."),
          );
          return;
        }
        if (cause.detail) {
          setPublishError(cause.detail);
          return;
        }
      }
      setPublishError(
        vi
          ? "Không thể phát hành cấu hình. Vui lòng thử lại."
          : "Could not publish configuration release. Please try again.",
      );
    } finally {
      if (
        !controller.signal.aborted &&
        activeWorkspaceRef.current === targetWs
      ) {
        isPublishingRef.current = false;
        setIsPublishing(false);
      }
    }
  };

  const handleRequestReadiness = () => {
    if (!releaseDetail || isRecordingReadiness) return;
    const trimmed = confirmationRef.trim();
    if (!trimmed) {
      setReadinessError(
        vi
          ? "Vui lòng nhập căn cứ xác nhận trước khi ghi nhận sẵn sàng kỹ thuật."
          : "Please enter a confirmation reference before recording technical readiness.",
      );
      return;
    }
    if (trimmed.length > MAX_CONFIGURATION_REVIEW_NOTE_LENGTH) {
      setReadinessError(
        vi
          ? "Căn cứ xác nhận không được vượt quá 2000 ký tự."
          : "Confirmation reference must not exceed 2000 characters.",
      );
      return;
    }
    setReadinessError("");
    setReadinessConflict(false);
    setReadinessSuccess("");
    setReadinessConfirmOpen(true);
  };

  const handleConfirmReadiness = async () => {
    if (!releaseDetail || isRecordingReadinessRef.current) return;
    const trimmed = confirmationRef.trim();
    if (!trimmed) return;

    readinessAbortRef.current?.abort();
    const controller = new AbortController();
    readinessAbortRef.current = controller;
    isRecordingReadinessRef.current = true;
    setIsRecordingReadiness(true);
    setReadinessError("");
    setReadinessConflict(false);
    const targetWs = workspaceId;
    const targetReleaseId = releaseDetail.id;

    try {
      const updated = await recordReadiness(
        targetWs,
        targetReleaseId,
        { confirmationReference: trimmed, reviewed: true },
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWs ||
        activeReleaseIdRef.current !== targetReleaseId
      ) {
        return;
      }
      setReadinessConfirmOpen(false);
      setReleaseDetail(updated);
      setReleasesData((prev) => upsertReleaseItem(prev, updated));
      setReleasesNonce((prev) => prev + 1);
      setReadinessSuccess(
        vi
          ? "Đã ghi nhận sẵn sàng kỹ thuật cho bản phát hành này."
          : "Technical readiness recorded for this release.",
      );
      onReadinessRecorded?.();
    } catch (cause) {
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWs ||
        activeReleaseIdRef.current !== targetReleaseId
      ) {
        return;
      }
      setReadinessConfirmOpen(false);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 409) {
          setReadinessConflict(true);
          setReadinessError(
            cause.detail ||
              (vi
                ? "Không thể ghi nhận sẵn sàng kỹ thuật do trạng thái bản nháp, đặc tả hoặc bản phát hành đã thay đổi (409). Vui lòng tải lại."
                : "Could not record technical readiness due to a conflict (409). Please reload."),
          );
          return;
        }
        if (cause.detail) {
          setReadinessError(cause.detail);
          return;
        }
      }
      setReadinessError(
        vi
          ? "Không thể ghi nhận sẵn sàng kỹ thuật. Vui lòng thử lại."
          : "Could not record technical readiness. Please try again.",
      );
    } finally {
      if (
        !controller.signal.aborted &&
        activeWorkspaceRef.current === targetWs
      ) {
        isRecordingReadinessRef.current = false;
        setIsRecordingReadiness(false);
      }
    }
  };

  const renderSnapshotDefinition = (release: WorkspaceConfigurationRelease) => {
    const jsonByTarget = new Map<string, WorkspaceConfigurationBinding>();
    for (const b of release.definition.jsonMapping) jsonByTarget.set(b.target, b);
    const csvByTarget = new Map<string, WorkspaceConfigurationBinding>();
    for (const b of release.definition.csvMapping) csvByTarget.set(b.target, b);

    return (
      <>
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h4 className={styles.sectionTitle}>
              {vi
                ? `Snapshot trường & ánh xạ đã phát hành (#${release.number})`
                : `Published snapshot fields & mappings (#${release.number})`}
            </h4>
            <span className={styles.countPill}>
              {release.definition.fields.length} {vi ? "trường" : "fields"}
            </span>
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{vi ? "Tên trường" : "Field"}</th>
                  <th>{vi ? "Kiểu" : "Type"}</th>
                  <th>{vi ? "Nguồn JSON" : "JSON source"}</th>
                  <th>{vi ? "Cột CSV" : "CSV column"}</th>
                </tr>
              </thead>
              <tbody>
                {release.definition.fields.map((f) => {
                  const jb = jsonByTarget.get(f.name);
                  const cb = csvByTarget.get(f.name);
                  return (
                    <tr key={`snap-${f.name}`}>
                      <td className={styles.mono}>{f.name}</td>
                      <td className={styles.mono}>{f.type}</td>
                      <td className={styles.mono}>
                        {jb
                          ? `${jb.otherSource ? `${jb.source} / ${jb.otherSource}` : jb.source}${jb.transform ? ` (${jb.transform})` : ""}`
                          : "-"}
                      </td>
                      <td className={styles.mono}>
                        {cb
                          ? `${cb.otherSource ? `${cb.source} / ${cb.otherSource}` : cb.source}${cb.transform ? ` (${cb.transform})` : ""}`
                          : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h4 className={styles.sectionTitle}>
              {vi ? "Quy tắc trong snapshot" : "Rules in snapshot"}
            </h4>
            <span className={styles.countPill}>
              {release.definition.rules.length} {vi ? "quy tắc" : "rules"}
            </span>
          </div>
          <ul className={styles.rulesList}>
            {release.definition.rules.map((r) => (
              <li key={`snap-rule-${r.id}`} className={styles.ruleCard}>
                <div className={styles.ruleHeader}>
                  <div className={styles.ruleTitleGroup}>
                    <span className={styles.ruleName}>{r.name}</span>
                    <span className={styles.mono}>({r.id})</span>
                    <span className={styles.transformTag}>{r.logic}</span>
                  </div>
                  <span
                    className={
                      r.enabled ? styles.badgeEnabled : styles.badgeDisabled
                    }
                  >
                    {r.enabled
                      ? vi
                        ? "Đang bật"
                        : "Enabled"
                      : vi
                        ? "Đang tắt"
                        : "Disabled"}
                  </span>
                </div>
                <ul className={styles.conditionList}>
                  {r.conditions.map((c, idx) => (
                    <li key={`snap-cond-${r.id}-${idx}`} className={styles.conditionItem}>
                      <span className={styles.mono}>{c.field}</span>{" "}
                      <span className={styles.transformTag}>{c.operator}</span>{" "}
                      {c.value !== null && c.value !== undefined && (
                        <span className={styles.mono}>{JSON.stringify(c.value)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  };

  return (
    <div className={styles.container}>
      {canManageReleases && (
        <div className={styles.sectionCard}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>
              {vi
                ? "Phát hành cấu hình từ kết quả chạy thử"
                : "Publish configuration release"}
            </h3>
            {draftVersion !== null && (
              <span className={styles.countPill}>
                {vi ? `Bản nháp v${draftVersion}` : `Draft v${draftVersion}`}
              </span>
            )}
          </div>

          {draftVersion === null ? (
            <div className={styles.stateBox}>
              {vi
                ? "Cần có bản nháp cấu hình đã lưu và hai kết quả chạy thử đạt (JSON và CSV) trước khi phát hành."
                : "A saved configuration draft and passing JSON and CSV tests are required before publishing."}
            </div>
          ) : isEditingDraft ? (
            <div className={styles.stateBox}>
              {vi
                ? "Vui lòng lưu hoặc hủy chỉnh sửa bản nháp trước khi phát hành cấu hình."
                : "Save or cancel draft edits before publishing a configuration release."}
            </div>
          ) : (
            <div className={styles.editorItemCard}>
              <div className={styles.milestoneGrid}>
                <div className={styles.milestoneCard}>
                  <span className={styles.milestoneTitle}>
                    {vi ? "1. Phát hành cấu hình" : "1. Publish release"}
                  </span>
                  <span className={styles.milestoneStatus}>
                    {vi ? `Bản nháp v${draftVersion}` : `Draft v${draftVersion}`}
                  </span>
                </div>
                <div className={styles.milestoneCard}>
                  <span className={styles.milestoneTitle}>
                    {vi ? "2. Sẵn sàng kỹ thuật" : "2. Technical readiness"}
                  </span>
                  <span className={styles.milestoneStatus}>
                    {vi ? "Ghi nhận trên bản phát hành" : "Recorded per release"}
                  </span>
                </div>
                <div className={styles.milestoneCard}>
                  <span className={styles.milestoneTitle}>
                    {vi ? "3. Duyệt bàn giao" : "3. Handover approval"}
                  </span>
                  <span className={styles.milestoneStatus}>
                    {formatMilestone3Status(handoverStatus, null, vi)}
                  </span>
                </div>
              </div>

              {receiptsStatus === "error" ? (
                <div className={styles.bannerError} role="alert">
                  <span>{receiptsError}</span>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => setReceiptsRetryNonce((prev) => prev + 1)}
                  >
                    {vi ? "Thử lại" : "Retry"}
                  </button>
                </div>
              ) : (
                <div className={styles.editorGrid}>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi
                        ? `Kết quả chạy thử JSON đạt (v${draftVersion})`
                        : `Passing JSON test (v${draftVersion})`}
                    </span>
                    {receiptsStatus !== "ready" ? (
                      <span className={styles.mutedText}>
                        {vi ? "Đang kiểm tra biên nhận..." : "Checking receipts..."}
                      </span>
                    ) : jsonCandidates.length === 0 ? (
                      <span className={styles.errorText}>
                        {vi
                          ? `Chưa có kết quả JSON đạt cho v${draftVersion}. Cần chạy lại kênh JSON.`
                          : `No passing JSON test for v${draftVersion}. Run the JSON test.`}
                      </span>
                    ) : (
                      <select
                        className={styles.select}
                        value={selectedJsonTestId}
                        onChange={(e) => setSelectedJsonTestId(e.target.value)}
                      >
                        {jsonCandidates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {`${r.channel} · v${r.draftVersion} · ${formatDateTime(r.createdAt, vi)} · ${vi ? "Đạt" : "Passed"}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>

                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi
                        ? `Kết quả chạy thử CSV đạt (v${draftVersion})`
                        : `Passing CSV test (v${draftVersion})`}
                    </span>
                    {receiptsStatus !== "ready" ? (
                      <span className={styles.mutedText}>
                        {vi ? "Đang kiểm tra biên nhận..." : "Checking receipts..."}
                      </span>
                    ) : csvCandidates.length === 0 ? (
                      <span className={styles.errorText}>
                        {vi
                          ? `Chưa có kết quả CSV đạt cho v${draftVersion}. Cần chạy lại kênh CSV.`
                          : `No passing CSV test for v${draftVersion}. Run the CSV test.`}
                      </span>
                    ) : (
                      <select
                        className={styles.select}
                        value={selectedCsvTestId}
                        onChange={(e) => setSelectedCsvTestId(e.target.value)}
                      >
                        {csvCandidates.map((r) => (
                          <option key={r.id} value={r.id}>
                            {`${r.channel} · v${r.draftVersion} · ${formatDateTime(r.createdAt, vi)} · ${vi ? "Đạt" : "Passed"}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </label>
                </div>
              )}

              <label className={styles.formField}>
                <span className={styles.formLabel}>
                  {vi ? "Ghi chú rà soát khi phát hành" : "Release review note"}
                </span>
                <textarea
                  className={styles.textarea}
                  value={reviewNote}
                  placeholder={
                    vi
                      ? "Ví dụ: Đã đối chiếu JSON và CSV với đặc tả v1..."
                      : "e.g. Verified JSON and CSV test runs against specification..."
                  }
                  onChange={(e) => setReviewNote(e.target.value)}
                />
              </label>

              {publishSuccess && (
                <div className={styles.bannerSuccess} role="status">
                  <span>{publishSuccess}</span>
                </div>
              )}

              {publishError && (
                <div className={styles.bannerError} role="alert">
                  <span>{publishError}</span>
                  {publishConflict && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => {
                        setPublishError("");
                        setPublishConflict(false);
                        onReloadDraft();
                        setReleasesNonce((prev) => prev + 1);
                      }}
                    >
                      {vi ? "Tải lại dữ liệu" : "Reload data"}
                    </button>
                  )}
                </div>
              )}

              {publishConfirmOpen && (
                <div
                  className={styles.bannerWarning}
                  role="dialog"
                  aria-label={vi ? "Xác nhận phát hành cấu hình" : "Confirm publish release"}
                >
                  <span>
                    {vi
                      ? `Xác nhận phát hành bản nháp v${draftVersion} với biên nhận JSON và CSV đã chọn?`
                      : `Confirm publishing draft v${draftVersion} with the selected JSON and CSV test receipts?`}
                  </span>
                  <div className={styles.headerActions}>
                    <button
                      type="button"
                      className={styles.primaryButton}
                      disabled={isPublishing || receiptsStatus !== "ready"}
                      onClick={() => void handleConfirmPublish()}
                    >
                      <Rocket size={14} aria-hidden="true" />
                      <span>
                        {isPublishing
                          ? vi
                            ? "Đang phát hành..."
                            : "Publishing..."
                          : vi
                            ? "Xác nhận phát hành"
                            : "Confirm publish"}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={isPublishing || receiptsStatus !== "ready"}
                      onClick={() => setPublishConfirmOpen(false)}
                    >
                      {vi ? "Hủy" : "Cancel"}
                    </button>
                  </div>
                </div>
              )}

              <div className={styles.editorFooter}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={isPublishing || receiptsStatus !== "ready"}
                  onClick={handleRequestPublish}
                >
                  <Rocket size={14} aria-hidden="true" />
                  <span>{vi ? "Phát hành cấu hình" : "Publish configuration"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className={styles.sectionCard}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>
            {vi ? "Danh sách bản phát hành cấu hình" : "Configuration releases"}
          </h3>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={releasesLoading}
            onClick={() => setReleasesNonce((prev) => prev + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Làm mới" : "Refresh"}</span>
          </button>
        </div>

        {releasesLoading ? (
          <div className={styles.stateBox} role="status">
            {vi ? "Đang tải danh sách bản phát hành..." : "Loading releases..."}
          </div>
        ) : releasesError ? (
          <div className={styles.stateBox} role="alert">
            <span className={styles.errorText}>{releasesError}</span>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setReleasesNonce((prev) => prev + 1)}
            >
              {vi ? "Thử lại" : "Retry"}
            </button>
          </div>
        ) : !releasesData || releasesData.items.length === 0 ? (
          <div className={styles.stateBox}>
            {vi
              ? "Chưa có bản phát hành cấu hình nào."
              : "No configuration releases yet."}
          </div>
        ) : (
          <>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{vi ? "STT" : "#"}</th>
                    <th>{vi ? "Bản phát hành" : "Release"}</th>
                    <th>{vi ? "Bản nháp" : "Draft"}</th>
                    <th>{vi ? "Đặc tả" : "Spec"}</th>
                    <th>{vi ? "Thời điểm phát hành" : "Published at"}</th>
                    <th>{vi ? "Sẵn sàng kỹ thuật" : "Technical readiness"}</th>
                    <th>{vi ? "Thao tác" : "Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {releasesData.items.map((rel, idx) => (
                    <tr key={rel.id}>
                      <td className={styles.mono}>
                        {releasesData.page * (releasesData.size || 20) + idx + 1}
                      </td>
                      <td className={styles.mono}>#{rel.number}</td>
                      <td>v{rel.draftVersion}</td>
                      <td>v{rel.specificationVersion}</td>
                      <td>{formatDateTime(rel.publishedAt, vi)}</td>
                      <td>
                        <span
                          className={
                            rel.readinessAt
                              ? styles.badgeEnabled
                              : styles.badgeDisabled
                          }
                        >
                          {rel.readinessAt
                            ? vi
                              ? "Đã ghi nhận sẵn sàng kỹ thuật"
                              : "Technical readiness recorded"
                            : vi
                              ? "Chưa ghi nhận"
                              : "Pending readiness"}
                        </span>
                      </td>
                      <td>
                        <DetailAction
                          ariaLabel={
                            vi
                              ? `Xem chi tiết bản phát hành #${rel.number}`
                              : `View release #${rel.number}`
                          }
                          onClick={() => openReleaseDetail(rel.id)}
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
                  ? `${releasesData.totalElements} bản phát hành · Trang ${releasesData.page + 1} / ${Math.max(1, releasesData.totalPages)}`
                  : `${releasesData.totalElements} releases · Page ${releasesData.page + 1} / ${Math.max(1, releasesData.totalPages)}`}
              </span>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={releasesPage === 0 || releasesLoading}
                  onClick={() => setReleasesPage((p) => Math.max(0, p - 1))}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={
                    releasesPage + 1 >= releasesData.totalPages ||
                    releasesLoading
                  }
                  onClick={() => setReleasesPage((p) => p + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {selectedReleaseId && (
        <div
          className={styles.releaseBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeReleaseModal();
          }}
        >
          <div
            ref={releaseDialogRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="release-detail-modal-title"
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <h3 id="release-detail-modal-title" className={styles.title}>
                {releaseDetail
                  ? vi
                    ? `Chi tiết bản phát hành #${releaseDetail.number}`
                    : `Configuration release #${releaseDetail.number}`
                  : vi
                    ? "Chi tiết bản phát hành"
                    : "Configuration release details"}
              </h3>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={closeReleaseModal}
                aria-label={vi ? "Đóng chi tiết bản phát hành" : "Close release details"}
              >
                <X size={14} aria-hidden="true" />
                <span>{vi ? "Đóng" : "Close"}</span>
              </button>
            </div>

            <div className={styles.releaseDialogBody}>
              {detailLoading ? (
                <div className={styles.stateBox} role="status">
                  {vi ? "Đang tải chi tiết bản phát hành..." : "Loading release details..."}
                </div>
              ) : detailError ? (
                <div className={styles.stateBox} role="alert">
                  <span className={styles.errorText}>{detailError}</span>
                </div>
              ) : releaseDetail ? (
                <>
                  <div className={styles.milestoneGrid}>
                    <div className={styles.milestoneCard}>
                      <span className={styles.milestoneTitle}>
                        {vi ? "1. Phát hành cấu hình" : "1. Published release"}
                      </span>
                      <span className={styles.milestoneStatus}>
                        #{releaseDetail.number} · {formatDateTime(releaseDetail.publishedAt, vi)}
                      </span>
                    </div>
                    <div className={styles.milestoneCard}>
                      <span className={styles.milestoneTitle}>
                        {vi ? "2. Sẵn sàng kỹ thuật" : "2. Technical readiness"}
                      </span>
                      <span className={styles.milestoneStatus}>
                        {releaseDetail.readinessAt
                          ? vi
                            ? `Đã ghi nhận (${formatDateTime(releaseDetail.readinessAt, vi)})`
                            : `Recorded (${formatDateTime(releaseDetail.readinessAt, vi)})`
                          : vi
                            ? "Chưa ghi nhận"
                            : "Not recorded yet"}
                      </span>
                    </div>
                    <div className={styles.milestoneCard}>
                      <span className={styles.milestoneTitle}>
                        {vi ? "3. Duyệt bàn giao" : "3. Handover approval"}
                      </span>
                      <span className={styles.milestoneStatus}>
                        {formatMilestone3Status(handoverStatus, releaseDetail.id, vi)}
                      </span>
                    </div>
                  </div>

                  <dl className={styles.receiptDl}>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Mã bản phát hành" : "Release ID"}</dt>
                      <dd className={styles.mono}>{releaseDetail.id}</dd>
                    </div>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Bản nháp / Đặc tả" : "Draft / Spec"}</dt>
                      <dd>
                        v{releaseDetail.draftVersion} / v{releaseDetail.specificationVersion}
                      </dd>
                    </div>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Bộ đánh giá" : "Evaluator"}</dt>
                      <dd className={styles.mono}>{releaseDetail.evaluatorVersion}</dd>
                    </div>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Biên nhận JSON" : "JSON receipt ID"}</dt>
                      <dd className={styles.mono}>{releaseDetail.jsonTestId}</dd>
                    </div>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Biên nhận CSV" : "CSV receipt ID"}</dt>
                      <dd className={styles.mono}>{releaseDetail.csvTestId}</dd>
                    </div>
                    <div className={styles.receiptDlItem}>
                      <dt>{vi ? "Ghi chú rà soát" : "Review note"}</dt>
                      <dd>{releaseDetail.reviewNote}</dd>
                    </div>
                  </dl>

                  <div className={styles.sectionCard}>
                    <div className={styles.sectionHeader}>
                      <h4 className={styles.sectionTitle}>
                        {vi ? "Xác nhận sẵn sàng kỹ thuật" : "Technical readiness evidence"}
                      </h4>
                    </div>
                    {releaseDetail.readinessAt ? (
                      <div className={styles.editorItemCard}>
                        <div className={styles.bannerSuccess} role="status">
                          <CheckCircle2 size={15} aria-hidden="true" />
                          <span>
                            {vi
                              ? `Đã ghi nhận sẵn sàng kỹ thuật lúc ${formatDateTime(releaseDetail.readinessAt, vi)}.`
                              : `Technical readiness recorded at ${formatDateTime(releaseDetail.readinessAt, vi)}.`}
                          </span>
                        </div>
                        <dl className={styles.receiptDl}>
                          <div className={styles.receiptDlItem}>
                            <dt>{vi ? "Căn cứ xác nhận" : "Confirmation reference"}</dt>
                            <dd>{releaseDetail.confirmationReference}</dd>
                          </div>
                          <div className={styles.receiptDlItem}>
                            <dt>{vi ? "Người ghi nhận" : "Recorded by"}</dt>
                            <dd className={styles.mono}>{releaseDetail.readinessBy}</dd>
                          </div>
                        </dl>
                      </div>
                    ) : canManageReleases ? (
                      <div className={styles.editorItemCard}>
                        <label className={styles.formField}>
                          <span className={styles.formLabel}>
                            {vi ? "Căn cứ xác nhận sẵn sàng kỹ thuật" : "Technical readiness confirmation reference"}
                          </span>
                          <input
                            className={styles.input}
                            value={confirmationRef}
                            placeholder={
                              vi
                                ? "Ví dụ: Biên bản nghiệm thu kỹ thuật ngày 07/12/2026..."
                                : "e.g. Technical review sign-off reference..."
                            }
                            onChange={(e) => setConfirmationRef(e.target.value)}
                          />
                        </label>

                        {readinessSuccess && (
                          <div className={styles.bannerSuccess} role="status">
                            <span>{readinessSuccess}</span>
                          </div>
                        )}

                        {readinessError && (
                          <div className={styles.bannerError} role="alert">
                            <span>{readinessError}</span>
                            {readinessConflict && (
                              <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={() => {
                                  setReadinessError("");
                                  setReadinessConflict(false);
                                  onReloadDraft();
                                  setReleasesNonce((p) => p + 1);
                                }}
                              >
                                {vi ? "Tải lại dữ liệu" : "Reload data"}
                              </button>
                            )}
                          </div>
                        )}

                        <div className={styles.editorFooter}>
                          <button
                            type="button"
                            className={styles.primaryButton}
                            disabled={isRecordingReadiness}
                            onClick={handleRequestReadiness}
                          >
                            <ShieldCheck size={14} aria-hidden="true" />
                            <span>
                              {vi
                                ? "Ghi nhận sẵn sàng kỹ thuật"
                                : "Record technical readiness"}
                            </span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={styles.stateBox}>
                        {vi
                          ? "Chưa ghi nhận sẵn sàng kỹ thuật (chỉ Implementation Staff được phân công mới có quyền ghi nhận)."
                          : "Technical readiness not recorded yet (assigned Implementation Staff only)."}
                      </div>
                    )}
                  </div>

                  {renderSnapshotDefinition(releaseDetail)}
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {selectedReleaseId && releaseDetail && (
        <ActionConfirmDialog
          open={readinessConfirmOpen}
          titleId="release-readiness-confirm-title"
          descId="release-readiness-confirm-desc"
          title={
            vi
              ? "Xác nhận sẵn sàng kỹ thuật"
              : "Confirm technical readiness"
          }
          prompt={
            vi
              ? `Xác nhận ghi nhận sẵn sàng kỹ thuật cho bản phát hành #${releaseDetail.number}? Thao tác này không tự duyệt bàn giao hay kích hoạt doanh nghiệp.`
              : `Confirm technical readiness for release #${releaseDetail.number}? This does not approve handover or activate the enterprise.`
          }
          changes={[
            {
              label: vi ? "Bản phát hành" : "Release",
              after: `#${releaseDetail.number} (v${releaseDetail.draftVersion})`,
            },
            {
              label: vi ? "Căn cứ xác nhận" : "Confirmation reference",
              after: confirmationRef.trim(),
            },
          ]}
          cancelLabel={vi ? "Hủy" : "Cancel"}
          confirmLabel={
            vi ? "Xác nhận sẵn sàng kỹ thuật" : "Confirm technical readiness"
          }
          confirmingLabel={vi ? "Đang ghi nhận..." : "Recording..."}
          isSubmitting={isRecordingReadiness}
          initialFocus="cancel"
          icon={<ShieldCheck size={16} aria-hidden="true" />}
          onCancel={() => setReadinessConfirmOpen(false)}
          onConfirm={() => void handleConfirmReadiness()}
        />
      )}
    </div>
  );
}
