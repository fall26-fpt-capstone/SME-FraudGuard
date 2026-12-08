"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  RefreshCw,
  Send,
  ShieldCheck,
  Undo2,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  applyWorkspaceConfigurationApplication,
  fetchWorkspaceConfigurationApplicationDetail,
  fetchWorkspaceConfigurationApplicationHistory,
  fetchWorkspaceConfigurationApplications,
  fetchWorkspaceConfigurationOperation,
  fetchWorkspaceConfigurationReleaseDetail,
  fetchWorkspaceConfigurationReleases,
  fetchWorkspaceEligibleStaff,
  fetchWorkspacePersonnel,
  isWorkspaceServiceError,
  requestWorkspaceConfigurationApplicationChanges,
  reviewWorkspaceConfigurationApplication,
  submitWorkspaceConfigurationApplication,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationApplication,
  WorkspaceConfigurationApplicationApplyPayload,
  WorkspaceConfigurationApplicationChangesPayload,
  WorkspaceConfigurationApplicationHistoryPageResponse,
  WorkspaceConfigurationApplicationReviewPayload,
  WorkspaceConfigurationApplicationStatus,
  WorkspaceConfigurationApplicationSubmitPayload,
  WorkspaceConfigurationApplicationsPageResponse,
  WorkspaceConfigurationBlockingReason,
  WorkspaceConfigurationOperation,
  WorkspaceConfigurationRelease,
  WorkspaceConfigurationReleasePageResponse,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import type { HandoverViewerRole } from "./WorkspaceHandoverPanel";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

const PAGE_SIZE = 10;

function formatTimestamp(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa có" : "Not set";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(vi ? "vi-VN" : "en-US");
}

function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}...` : id;
}

export function getApplicationStatusLabel(
  status: WorkspaceConfigurationApplicationStatus,
  vi: boolean,
): string {
  switch (status) {
    case "SUBMITTED":
      return vi ? "Chờ Platform Admin duyệt" : "Submitted (pending review)";
    case "APPROVED":
      return vi ? "Đã duyệt (chờ SME áp dụng)" : "Approved (pending SME apply)";
    case "APPLIED":
      return vi ? "Đã áp dụng vận hành" : "Applied operationally";
    case "RETURNED":
      return vi ? "Platform Admin đã trả lại" : "Returned by Platform Admin";
    case "CHANGES_REQUESTED":
      return vi ? "SME yêu cầu chỉnh sửa" : "Changes requested by SME";
    case "SUPERSEDED":
      return vi ? "Đã thay thế bởi đề nghị mới" : "Superseded by newer submission";
  }
}

export function getBlockingReasonLabel(
  reason: WorkspaceConfigurationBlockingReason,
  vi: boolean,
): string {
  switch (reason) {
    case "BASE_RELEASE_CHANGED":
      return vi
        ? "Cấu hình đang vận hành đã thay đổi sau khi tạo đề nghị (BASE_RELEASE_CHANGED)."
        : "The operational configuration changed after this application was created (BASE_RELEASE_CHANGED).";
    case "DRAFT_CHANGED":
      return vi
        ? "Bản nháp cấu hình đã thay đổi sau khi tạo bản phát hành ứng viên (DRAFT_CHANGED)."
        : "The configuration draft changed after the candidate release was published (DRAFT_CHANGED).";
    case "SPECIFICATION_CHANGED":
      return vi
        ? "Đặc tả doanh nghiệp đã thay đổi sau khi tạo bản phát hành ứng viên (SPECIFICATION_CHANGED)."
        : "The enterprise specification changed after the candidate release was published (SPECIFICATION_CHANGED).";
    case "EVALUATOR_CHANGED":
      return vi
        ? "Phiên bản bộ đánh giá quy tắc hệ thống đã thay đổi (EVALUATOR_CHANGED)."
        : "The system rule evaluator version changed (EVALUATOR_CHANGED).";
    case "READINESS_REQUIRED":
      return vi
        ? "Bản phát hành ứng viên chưa được xác nhận sẵn sàng kỹ thuật (READINESS_REQUIRED)."
        : "The candidate release requires technical readiness confirmation (READINESS_REQUIRED).";
    case "READINESS_REVOKED":
      return vi
        ? "Xác nhận sẵn sàng kỹ thuật đã bị thu hồi vì nhân viên phụ trách không còn được phân công (READINESS_REVOKED)."
        : "Technical readiness was revoked because the confirming staff is no longer assigned (READINESS_REVOKED).";
  }
}

export function getHistoryActionLabel(action: string, vi: boolean): string {
  switch (action) {
    case "SUBMITTED":
      return vi ? "Gửi đề nghị cập nhật" : "Submitted application";
    case "APPROVED":
      return vi ? "Platform Admin đã duyệt" : "Approved by Platform Admin";
    case "RETURNED":
      return vi ? "Platform Admin trả lại" : "Returned by Platform Admin";
    case "CHANGES_REQUESTED":
      return vi ? "SME Admin yêu cầu chỉnh sửa" : "Changes requested by SME Admin";
    case "APPLIED":
      return vi ? "SME Admin áp dụng cấu hình" : "Applied by SME Admin";
    case "SUPERSEDED":
      return vi ? "Thay thế bởi đề nghị mới" : "Superseded by newer application";
    default:
      return action;
  }
}

export function hasMappingChangedBetweenReleases(
  base: WorkspaceConfigurationRelease | null,
  candidate: WorkspaceConfigurationRelease | null,
): boolean {
  if (!base || !candidate) return false;
  return (
    JSON.stringify(base.definition.jsonMapping) !==
      JSON.stringify(candidate.definition.jsonMapping) ||
    JSON.stringify(base.definition.csvMapping) !==
      JSON.stringify(candidate.definition.csvMapping)
  );
}

export interface WorkspaceConfigurationOperationSectionProps {
  readonly workspaceId: string | null;
  readonly viewerRole: HandoverViewerRole;
  readonly canEdit?: boolean;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly onOperationChanged?: (op: WorkspaceConfigurationOperation | null) => void;
  readonly loadOperation?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationOperation>;
  readonly loadApplications?: (
    workspaceId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplicationsPageResponse>;
  readonly loadApplicationDetail?: (
    workspaceId: string,
    applicationId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplication>;
  readonly submitApplication?: (
    workspaceId: string,
    payload: WorkspaceConfigurationApplicationSubmitPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplication>;
  readonly reviewApplication?: (
    workspaceId: string,
    applicationId: string,
    payload: WorkspaceConfigurationApplicationReviewPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplication>;
  readonly changesApplication?: (
    workspaceId: string,
    applicationId: string,
    payload: WorkspaceConfigurationApplicationChangesPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplication>;
  readonly applyApplication?: (
    workspaceId: string,
    applicationId: string,
    payload: WorkspaceConfigurationApplicationApplyPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplication>;
  readonly loadApplicationHistory?: (
    workspaceId: string,
    applicationId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationApplicationHistoryPageResponse>;
  readonly loadReleases?: (
    workspaceId: string,
    query?: { readonly page?: number; readonly size?: number },
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationReleasePageResponse>;
  readonly loadReleaseDetail?: (
    workspaceId: string,
    releaseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationRelease>;
  readonly actorNames?: ReadonlyMap<string, string>;
}

type OpStatus = "loading" | "ready" | "pre_activation" | "forbidden" | "error";

export function WorkspaceConfigurationOperationSection({
  workspaceId,
  viewerRole,
  canEdit = false,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  onOperationChanged,
  loadOperation = fetchWorkspaceConfigurationOperation,
  loadApplications = fetchWorkspaceConfigurationApplications,
  loadApplicationDetail = fetchWorkspaceConfigurationApplicationDetail,
  submitApplication = submitWorkspaceConfigurationApplication,
  reviewApplication = reviewWorkspaceConfigurationApplication,
  changesApplication = requestWorkspaceConfigurationApplicationChanges,
  applyApplication = applyWorkspaceConfigurationApplication,
  loadApplicationHistory = fetchWorkspaceConfigurationApplicationHistory,
  loadReleases = fetchWorkspaceConfigurationReleases,
  loadReleaseDetail = fetchWorkspaceConfigurationReleaseDetail,
  actorNames: providedActorNames,
}: WorkspaceConfigurationOperationSectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const snapshotModalTitleId = useId();
  const submitModalTitleId = useId();
  const detailModalTitleId = useId();
  const confirmTitleId = useId();
  const confirmDescId = useId();

  const [opStatus, setOpStatus] = useState<OpStatus>("loading");
  const [operation, setOperation] =
    useState<WorkspaceConfigurationOperation | null>(null);
  const [opError, setOpError] = useState("");
  const [appsPage, setAppsPage] = useState(0);
  const [appsData, setAppsData] =
    useState<WorkspaceConfigurationApplicationsPageResponse | null>(null);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [bannerSuccess, setBannerSuccess] = useState("");
  const [resolvedNames, setResolvedNames] = useState<Map<string, string>>(
    () => new Map(),
  );

  // Operational release snapshot modal
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState("");
  const [snapshotRelease, setSnapshotRelease] =
    useState<WorkspaceConfigurationRelease | null>(null);

  // Staff Submit modal
  const [submitOpen, setSubmitOpen] = useState(false);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidatesError, setCandidatesError] = useState("");
  const [candidateReleases, setCandidateReleases] = useState<
    readonly WorkspaceConfigurationRelease[]
  >([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [baseSnapshotForSubmit, setBaseSnapshotForSubmit] =
    useState<WorkspaceConfigurationRelease | null>(null);
  const [candidateSnapshotForSubmit, setCandidateSnapshotForSubmit] =
    useState<WorkspaceConfigurationRelease | null>(null);
  const [confirmationRef, setConfirmationRef] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [isSubmittingApp, setIsSubmittingApp] = useState(false);

  // Application Detail modal (Admin / SME Admin / Staff)
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailApp, setDetailApp] =
    useState<WorkspaceConfigurationApplication | null>(null);
  const [detailBaseRelease, setDetailBaseRelease] =
    useState<WorkspaceConfigurationRelease | null>(null);
  const [detailCandidateRelease, setDetailCandidateRelease] =
    useState<WorkspaceConfigurationRelease | null>(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyData, setHistoryData] =
    useState<WorkspaceConfigurationApplicationHistoryPageResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [actionComment, setActionComment] = useState("");
  const [actionError, setActionError] = useState("");
  const [pendingConfirmAction, setPendingConfirmAction] = useState<
    null | "approve" | "return" | "changes" | "apply"
  >(null);
  const [isExecutingAction, setIsExecutingAction] = useState(false);

  const opAbortRef = useRef<AbortController | null>(null);
  const appsAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const opSeqRef = useRef(0);
  const appsSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const activeWsRef = useRef<string | null>(workspaceId);
  activeWsRef.current = workspaceId;
  const activeAppRef = useRef<string | null>(selectedAppId);
  activeAppRef.current = selectedAppId;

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

  // Reset all state on workspaceId switch.
  useEffect(() => {
    opAbortRef.current?.abort();
    appsAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    opSeqRef.current += 1;
    appsSeqRef.current += 1;
    detailSeqRef.current += 1;
    setOpStatus(workspaceId ? "loading" : "error");
    setOperation(null);
    setOpError("");
    setAppsPage(0);
    setAppsData(null);
    setAppsError("");
    setBannerSuccess("");
    setSnapshotOpen(false);
    setSnapshotRelease(null);
    setSubmitOpen(false);
    setSubmitConfirmOpen(false);
    setSelectedCandidateId("");
    setConfirmationRef("");
    setSubmitError("");
    setSelectedAppId(null);
    setDetailApp(null);
    setDetailBaseRelease(null);
    setDetailCandidateRelease(null);
    setHistoryData(null);
    setActionComment("");
    setActionError("");
    setPendingConfirmAction(null);
  }, [workspaceId]);

  // Load permitted actor names (best effort, UUID fallback on 403/error).
  useEffect(() => {
    if (!workspaceId || providedActorNames) return;
    let active = true;
    const map = new Map<string, string>();
    const tasks: Promise<void>[] = [];

    if (viewerRole === "PLATFORM_ADMIN") {
      tasks.push(
        fetchWorkspaceEligibleStaff(workspaceId, { page: 0, size: 50 })
          .then((res) => {
            if (!active) return;
            for (const s of res.items) {
              if (s.id && s.loginName) {
                map.set(s.id, s.loginName);
              }
            }
          })
          .catch(() => {}),
      );
    }

    if (
      viewerRole === "SME_ADMIN" ||
      viewerRole === "PLATFORM_ADMIN" ||
      viewerRole === "IMPLEMENTATION_STAFF"
    ) {
      tasks.push(
        fetchWorkspacePersonnel(workspaceId)
          .then((list) => {
            if (!active) return;
            for (const m of list) {
              if (m.id && (m.displayName || m.loginName)) {
                map.set(m.id, m.displayName || m.loginName);
              }
            }
          })
          .catch(() => {}),
      );
    }

    void Promise.all(tasks).then(() => {
      if (active && activeWsRef.current === workspaceId) {
        setResolvedNames(new Map(map));
      }
    });

    return () => {
      active = false;
    };
  }, [workspaceId, viewerRole, providedActorNames]);

  const formatActor = useCallback(
    (actorId: string | null): string => {
      if (!actorId) return vi ? "Chưa có" : "N/A";
      const lookup = providedActorNames ?? resolvedNames;
      return lookup.get(actorId) || actorId;
    },
    [providedActorNames, resolvedNames, vi],
  );

  // Fetch operation status.
  useEffect(() => {
    if (!workspaceId) return;
    opAbortRef.current?.abort();
    const controller = new AbortController();
    opAbortRef.current = controller;
    const seq = opSeqRef.current + 1;
    opSeqRef.current = seq;
    const targetWs = workspaceId;

    setOpStatus("loading");
    setOpError("");

    void loadOperation(targetWs, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          opSeqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        setOperation(loaded);
        setOpStatus("ready");
        onOperationChanged?.(loaded);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          opSeqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 409) {
          setOperation(null);
          setOpStatus("pre_activation");
          onOperationChanged?.(null);
          return;
        }
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setOpStatus("forbidden");
          setOpError(
            cause.detail ||
              (vi
                ? "Tài khoản không có quyền xem cấu hình vận hành."
                : "Your account cannot view operational configuration."),
          );
          return;
        }
        setOpStatus("error");
        setOpError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải cấu hình đang vận hành."
              : "Could not load operational configuration.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, reloadNonce, loadOperation, handleAuth, onOperationChanged, vi]);

  // Fetch paginated applications list when workspace is operational.
  useEffect(() => {
    if (!workspaceId || opStatus !== "ready") return;
    appsAbortRef.current?.abort();
    const controller = new AbortController();
    appsAbortRef.current = controller;
    const seq = appsSeqRef.current + 1;
    appsSeqRef.current = seq;
    const targetWs = workspaceId;

    setAppsLoading(true);
    setAppsError("");

    void loadApplications(targetWs, appsPage, PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          appsSeqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        setAppsData(loaded);
        setAppsLoading(false);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          appsSeqRef.current !== seq ||
          activeWsRef.current !== targetWs
        ) {
          return;
        }
        setAppsLoading(false);
        if (handleAuth(cause)) return;
        setAppsError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách đề nghị cập nhật."
              : "Could not load update applications.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, opStatus, appsPage, reloadNonce, loadApplications, handleAuth, vi]);

  const loadSelectedApplicationBundle = useCallback(
    async (targetWs: string, appId: string, pageForHistory: number) => {
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      const seq = detailSeqRef.current + 1;
      detailSeqRef.current = seq;

      setDetailLoading(true);
      setHistoryLoading(true);
      setDetailError("");

      try {
        const [app, hist] = await Promise.all([
          loadApplicationDetail(targetWs, appId, { signal: controller.signal }),
          loadApplicationHistory(targetWs, appId, pageForHistory, PAGE_SIZE, {
            signal: controller.signal,
          }),
        ]);
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWsRef.current !== targetWs ||
          activeAppRef.current !== appId
        ) {
          return;
        }
        setDetailApp(app);
        setHistoryData(hist);
        setDetailLoading(false);
        setHistoryLoading(false);

        const [baseRel, candRel] = await Promise.all([
          loadReleaseDetail(targetWs, app.baseReleaseId, {
            signal: controller.signal,
          }).catch(() => null),
          loadReleaseDetail(targetWs, app.releaseId, {
            signal: controller.signal,
          }).catch(() => null),
        ]);
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWsRef.current !== targetWs ||
          activeAppRef.current !== appId
        ) {
          return;
        }
        setDetailBaseRelease(baseRel);
        setDetailCandidateRelease(candRel);
      } catch (cause) {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWsRef.current !== targetWs ||
          activeAppRef.current !== appId
        ) {
          return;
        }
        setDetailLoading(false);
        setHistoryLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết đề nghị."
              : "Could not load application details.",
        );
      }
    },
    [
      loadApplicationDetail,
      loadApplicationHistory,
      loadReleaseDetail,
      handleAuth,
      vi,
    ],
  );

  useEffect(() => {
    if (!workspaceId || !selectedAppId) return;
    void loadSelectedApplicationBundle(workspaceId, selectedAppId, historyPage);
    return () => {
      detailAbortRef.current?.abort();
    };
  }, [workspaceId, selectedAppId, historyPage, loadSelectedApplicationBundle]);

  const snapshotModalRef = useDialogFocus(snapshotOpen, () =>
    setSnapshotOpen(false),
  );
  const submitModalRef = useDialogFocus(
    submitOpen && !submitConfirmOpen,
    () => {
      if (!isSubmittingApp) setSubmitOpen(false);
    },
  );
  const detailModalRef = useDialogFocus(
    selectedAppId !== null && pendingConfirmAction === null,
    () => {
      if (!isExecutingAction) {
        setSelectedAppId(null);
        setActionError("");
        setActionComment("");
      }
    },
  );

  const handleOpenOperationalSnapshot = async () => {
    if (!workspaceId || !operation) return;
    setSnapshotOpen(true);
    setSnapshotLoading(true);
    setSnapshotError("");
    setSnapshotRelease(null);
    try {
      const rel = await loadReleaseDetail(workspaceId, operation.activeReleaseId);
      setSnapshotRelease(rel);
      setSnapshotLoading(false);
    } catch (cause) {
      setSnapshotLoading(false);
      if (handleAuth(cause)) return;
      setSnapshotError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tải snapshot đang vận hành."
            : "Could not load operational snapshot.",
      );
    }
  };

  const handleOpenSubmitModal = async () => {
    if (!workspaceId || !operation) return;
    setSubmitOpen(true);
    setSubmitError("");
    setCandidatesLoading(true);
    setCandidatesError("");
    setCandidateReleases([]);
    setSelectedCandidateId("");
    setBaseSnapshotForSubmit(null);
    setCandidateSnapshotForSubmit(null);
    try {
      const [relPage, baseRel] = await Promise.all([
        loadReleases(workspaceId, { page: 0, size: 50 }),
        loadReleaseDetail(workspaceId, operation.activeReleaseId).catch(() => null),
      ]);
      const eligible = relPage.items.filter(
        (r) => r.id !== operation.activeReleaseId && r.readinessAt !== null,
      );
      setCandidateReleases(eligible);
      setBaseSnapshotForSubmit(baseRel);
      if (eligible[0]) {
        setSelectedCandidateId(eligible[0].id);
        setCandidateSnapshotForSubmit(eligible[0]);
      }
      setCandidatesLoading(false);
    } catch (cause) {
      setCandidatesLoading(false);
      if (handleAuth(cause)) return;
      setCandidatesError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tải danh sách bản phát hành ứng viên."
            : "Could not load candidate releases.",
      );
    }
  };

  const handleConfirmSubmitApplication = async () => {
    if (!workspaceId || !operation || !selectedCandidateId || isSubmittingApp) {
      return;
    }
    setIsSubmittingApp(true);
    setSubmitError("");
    try {
      const created = await submitApplication(workspaceId, {
        baseReleaseId: operation.activeReleaseId,
        releaseId: selectedCandidateId,
        confirmationReference: confirmationRef.trim(),
      });
      setIsSubmittingApp(false);
      setSubmitConfirmOpen(false);
      setSubmitOpen(false);
      setConfirmationRef("");
      setReloadNonce((n) => n + 1);
      setSelectedAppId(created.id);
      setBannerSuccess(
        vi
          ? "Đã gửi đề nghị cập nhật cấu hình tới Platform Admin để duyệt."
          : "Submitted configuration update application to Platform Admin.",
      );
    } catch (cause) {
      setIsSubmittingApp(false);
      setSubmitConfirmOpen(false);
      if (handleAuth(cause)) return;
      setSubmitError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể gửi đề nghị cập nhật."
            : "Could not submit update application.",
      );
    }
  };

  const handleExecuteDetailAction = async () => {
    if (!workspaceId || !detailApp || !pendingConfirmAction || isExecutingAction) {
      return;
    }
    setIsExecutingAction(true);
    setActionError("");
    try {
      let updated: WorkspaceConfigurationApplication;
      if (pendingConfirmAction === "approve") {
        updated = await reviewApplication(workspaceId, detailApp.id, {
          version: detailApp.version,
          approved: true,
          comment: actionComment.trim() || null,
        });
      } else if (pendingConfirmAction === "return") {
        updated = await reviewApplication(workspaceId, detailApp.id, {
          version: detailApp.version,
          approved: false,
          comment: actionComment.trim(),
        });
      } else if (pendingConfirmAction === "changes") {
        updated = await changesApplication(workspaceId, detailApp.id, {
          version: detailApp.version,
          comment: actionComment.trim(),
        });
      } else {
        updated = await applyApplication(workspaceId, detailApp.id, {
          version: detailApp.version,
          accepted: true,
        });
      }
      setIsExecutingAction(false);
      setPendingConfirmAction(null);
      setActionComment("");
      setDetailApp(updated);
      setReloadNonce((n) => n + 1);
      void loadSelectedApplicationBundle(workspaceId, updated.id, historyPage);
      setBannerSuccess(
        pendingConfirmAction === "apply"
          ? vi
            ? "Đã áp dụng cấu hình mới vào vận hành. Dữ liệu nhập mới sẽ sử dụng phiên bản này."
            : "New configuration applied operationally. New data imports will use this release."
          : vi
            ? `Đã cập nhật trạng thái đề nghị: ${getApplicationStatusLabel(updated.status, vi)}.`
            : `Updated application status: ${getApplicationStatusLabel(updated.status, vi)}.`,
      );
    } catch (cause) {
      setIsExecutingAction(false);
      setPendingConfirmAction(null);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setActionError(
          vi
            ? "Đề nghị hoặc trạng thái cấu hình đã thay đổi (409). Nội dung bạn nhập vẫn được giữ lại; hãy tải lại dữ liệu mới nhất trước khi xác nhận."
            : "Application or configuration state changed (409). Your entered comment is preserved; reload latest before confirming again.",
        );
        return;
      }
      setActionError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể thực hiện thao tác."
            : "Action failed.",
      );
    }
  };

  const detailMappingChanged = useMemo(
    () => hasMappingChangedBetweenReleases(detailBaseRelease, detailCandidateRelease),
    [detailBaseRelease, detailCandidateRelease],
  );

  const submitMappingChanged = useMemo(
    () =>
      hasMappingChangedBetweenReleases(
        baseSnapshotForSubmit,
        candidateSnapshotForSubmit,
      ),
    [baseSnapshotForSubmit, candidateSnapshotForSubmit],
  );

  const isStaff = viewerRole === "IMPLEMENTATION_STAFF" && canEdit;
  const isPlatformAdmin = viewerRole === "PLATFORM_ADMIN";
  const isSmeAdmin = viewerRole === "SME_ADMIN";

  return (
    <section
      className={styles.sectionCard}
      aria-labelledby="workspace-operation-heading"
    >
      <div className={styles.sectionHeader}>
        <div>
          <h3 id="workspace-operation-heading" className={styles.sectionTitle}>
            <Activity size={15} aria-hidden="true" />{" "}
            {vi
              ? "Cấu hình đang vận hành & Đề nghị cập nhật"
              : "Operational configuration & Update applications"}
          </h3>
          <p className={styles.fieldHint}>
            {vi
              ? "Phân biệt rõ cấu hình đang vận hành (chính thức), bản nháp đang chỉnh và bản phát hành ứng viên chờ duyệt/áp dụng."
              : "Distinguishes the active operational release from the editing draft and candidate releases pending review or SME acceptance."}
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={opStatus === "loading"}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Làm mới" : "Refresh"}</span>
          </button>
          {opStatus === "ready" && operation && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => void handleOpenOperationalSnapshot()}
            >
              <Eye size={14} aria-hidden="true" />
              <span>
                {vi ? "Xem snapshot đang vận hành" : "View operational snapshot"}
              </span>
            </button>
          )}
          {opStatus === "ready" && operation && isStaff && (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => void handleOpenSubmitModal()}
            >
              <Send size={14} aria-hidden="true" />
              <span>
                {vi ? "Gửi đề nghị cập nhật" : "Submit update application"}
              </span>
            </button>
          )}
        </div>
      </div>

      {bannerSuccess && (
        <div className={styles.bannerSuccess} role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {opStatus === "loading" ? (
        <div className={styles.stateBox} aria-busy="true">
          <span>
            {vi
              ? "Đang tải trạng thái cấu hình đang vận hành..."
              : "Loading operational configuration..."}
          </span>
        </div>
      ) : opStatus === "pre_activation" ? (
        <div className={styles.bannerInfo} role="note">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            {vi
              ? "Doanh nghiệp chưa hoàn tất kích hoạt ban đầu (409). Hãy hoàn thành quy trình bàn giao, chọn gói khởi tạo và kích hoạt ở phía dưới trước khi gửi đề nghị cập nhật sau kích hoạt."
              : "Enterprise onboarding is not yet activated (409). Complete handover, initial plan allocation, and activation below before submitting post-activation update applications."}
          </span>
        </div>
      ) : opStatus === "forbidden" ? (
        <div className={styles.bannerWarning} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{opError}</span>
        </div>
      ) : opStatus === "error" ? (
        <div className={styles.stateBox}>
          <span className={styles.errorText}>{opError}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Thử lại" : "Retry"}</span>
          </button>
        </div>
      ) : (
        operation && (
          <>
            <div className={styles.metaGrid}>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>
                  {vi ? "Phiên bản đang vận hành" : "Operational release"}
                </span>
                <span className={styles.metaValue}>
                  #{operation.releaseNumber}{" "}
                  <span className={styles.mono}>
                    ({shortId(operation.activeReleaseId)})
                  </span>
                </span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>
                  {vi ? "Kích hoạt lần đầu" : "Activated at"}
                </span>
                <span className={styles.metaValue}>
                  {formatTimestamp(operation.activatedAt, vi)}
                </span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>
                  {vi ? "Áp dụng gần nhất" : "Applied at"}
                </span>
                <span className={styles.metaValue}>
                  {formatTimestamp(operation.appliedAt, vi)}
                </span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaLabel}>
                  {vi ? "Đề nghị áp dụng gần nhất" : "Last application ID"}
                </span>
                <span className={`${styles.metaValue} ${styles.mono}`}>
                  {operation.lastApplicationId
                    ? shortId(operation.lastApplicationId)
                    : vi
                      ? "Bản kích hoạt ban đầu"
                      : "Initial activation"}
                </span>
              </div>
            </div>

            {appsLoading ? (
              <div className={styles.stateBox} aria-busy="true">
                <span>
                  {vi
                    ? "Đang tải danh sách đề nghị cập nhật..."
                    : "Loading update applications..."}
                </span>
              </div>
            ) : appsError ? (
              <div className={styles.stateBox}>
                <span className={styles.errorText}>{appsError}</span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{vi ? "Thử lại" : "Retry"}</span>
                </button>
              </div>
            ) : !appsData || appsData.items.length === 0 ? (
              <div className={styles.stateBox}>
                <span>
                  {vi
                    ? "Chưa có đề nghị cập nhật cấu hình sau kích hoạt nào."
                    : "No post-activation configuration update applications yet."}
                </span>
              </div>
            ) : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>{vi ? "STT" : "#"}</th>
                        <th>{vi ? "Bản ứng viên" : "Candidate"}</th>
                        <th>{vi ? "Bản gốc" : "Base release"}</th>
                        <th>{vi ? "Trạng thái" : "Status"}</th>
                        <th>{vi ? "Thời điểm gửi" : "Submitted"}</th>
                        <th>{vi ? "Chi tiết" : "Details"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appsData.items.map((app, idx) => (
                        <tr key={app.id}>
                          <td>
                            {appsData.page * (appsData.size || 10) + idx + 1}
                          </td>
                          <td className={styles.mono} title={app.releaseId}>
                            {shortId(app.releaseId)}
                          </td>
                          <td className={styles.mono} title={app.baseReleaseId}>
                            {shortId(app.baseReleaseId)}
                          </td>
                          <td>
                            <span
                              className={
                                app.status === "APPLIED"
                                  ? styles.badgeEnabled
                                  : app.status === "RETURNED" ||
                                      app.status === "CHANGES_REQUESTED"
                                    ? styles.badgeFail
                                    : styles.badgeDisabled
                              }
                            >
                              {getApplicationStatusLabel(app.status, vi)}
                            </span>
                            {app.blockingReason && (
                              <div className={styles.fieldDesc}>
                                {getBlockingReasonLabel(app.blockingReason, vi)}
                              </div>
                            )}
                          </td>
                          <td>{formatTimestamp(app.submittedAt, vi)}</td>
                          <td>
                            <DetailAction
                              ariaLabel={
                                vi
                                  ? `Chi tiết đề nghị ${app.id}`
                                  : `View details for application ${app.id}`
                              }
                              ariaHasPopup="dialog"
                              onClick={() => {
                                setHistoryPage(0);
                                setActionComment("");
                                setActionError("");
                                setSelectedAppId(app.id);
                              }}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className={styles.paginationRow}>
                  <span className={styles.fieldHint}>
                    {vi
                      ? `Trang ${appsData.page + 1} / ${Math.max(1, appsData.totalPages)} · Tổng ${appsData.totalElements} đề nghị`
                      : `Page ${appsData.page + 1} of ${Math.max(1, appsData.totalPages)} · Total ${appsData.totalElements} applications`}
                  </span>
                  <div className={styles.headerActions}>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={appsData.page <= 0}
                      onClick={() => setAppsPage((p) => Math.max(0, p - 1))}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                      <span>{vi ? "Trang trước" : "Previous"}</span>
                    </button>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={appsData.page + 1 >= appsData.totalPages}
                      onClick={() => setAppsPage((p) => p + 1)}
                    >
                      <span>{vi ? "Trang sau" : "Next"}</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )
      )}

      {/* Operational Release Snapshot Modal */}
      {snapshotOpen && (
        <div
          className={styles.releaseBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSnapshotOpen(false);
          }}
        >
          <div
            ref={snapshotModalRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={snapshotModalTitleId}
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <h3 id={snapshotModalTitleId} className={styles.sectionTitle}>
                {vi
                  ? "Snapshot cấu hình đang vận hành"
                  : "Operational configuration snapshot"}
              </h3>
              <button
                type="button"
                className={styles.secondaryButton}
                aria-label={vi ? "Đóng" : "Close"}
                onClick={() => setSnapshotOpen(false)}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.releaseDialogBody}>
              {snapshotLoading ? (
                <div className={styles.stateBox} aria-busy="true">
                  <span>
                    {vi ? "Đang tải snapshot..." : "Loading snapshot..."}
                  </span>
                </div>
              ) : snapshotError ? (
                <div className={styles.bannerError} role="alert">
                  <span>{snapshotError}</span>
                </div>
              ) : (
                snapshotRelease && (
                  <>
                    <div className={styles.metaGrid}>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Phiên bản phát hành" : "Release"}
                        </span>
                        <span className={styles.metaValue}>
                          #{snapshotRelease.number} ({snapshotRelease.id})
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Trường & Quy tắc" : "Fields & Rules"}
                        </span>
                        <span className={styles.metaValue}>
                          {snapshotRelease.definition.fields.length}{" "}
                          {vi ? "trường" : "fields"} ·{" "}
                          {snapshotRelease.definition.rules.length}{" "}
                          {vi ? "quy tắc" : "rules"}
                        </span>
                      </div>
                    </div>
                    <div className={styles.editorItemCard}>
                      <strong>{vi ? "Ghi chú phát hành" : "Release note"}</strong>
                      <p className={styles.fieldHint}>
                        {snapshotRelease.reviewNote}
                      </p>
                      <strong>
                        {vi ? "Danh sách quy tắc đang chạy" : "Active rules"}
                      </strong>
                      <ul className={styles.conditionList}>
                        {snapshotRelease.definition.rules.map((r) => (
                          <li key={r.id} className={styles.conditionItem}>
                            <span className={styles.mono}>{r.id}</span> ·{" "}
                            {r.name} ({r.enabled ? "ON" : "OFF"},{" "}
                            {r.conditions.length} {vi ? "điều kiện" : "conds"})
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )
              )}
            </div>
            <div className={styles.releaseDialogFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => setSnapshotOpen(false)}
              >
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Implementation Staff Submit Modal */}
      {submitOpen && (
        <div
          className={styles.releaseBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmittingApp) {
              setSubmitOpen(false);
            }
          }}
        >
          <div
            ref={submitModalRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={submitModalTitleId}
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <h3 id={submitModalTitleId} className={styles.sectionTitle}>
                <Send size={15} aria-hidden="true" />{" "}
                {vi
                  ? "Gửi đề nghị cập nhật cấu hình"
                  : "Submit configuration update application"}
              </h3>
              <button
                type="button"
                className={styles.secondaryButton}
                aria-label={vi ? "Đóng" : "Close"}
                onClick={() => setSubmitOpen(false)}
                disabled={isSubmittingApp}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.releaseDialogBody}>
              {submitError && (
                <div className={styles.bannerError} role="alert">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}
              {candidatesLoading ? (
                <div className={styles.stateBox} aria-busy="true">
                  <span>
                    {vi
                      ? "Đang tải các bản phát hành ứng viên đã sẵn sàng kỹ thuật..."
                      : "Loading readiness-confirmed candidate releases..."}
                  </span>
                </div>
              ) : candidatesError ? (
                <div className={styles.bannerError} role="alert">
                  <span>{candidatesError}</span>
                </div>
              ) : candidateReleases.length === 0 ? (
                <div className={styles.bannerWarning} role="note">
                  <span>
                    {vi
                      ? "Chưa có bản phát hành ứng viên mới đã hoàn tất kiểm thử JSON/CSV và xác nhận sẵn sàng kỹ thuật."
                      : "No new candidate release with JSON/CSV sample tests and technical readiness confirmation is available."}
                  </span>
                </div>
              ) : (
                <>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi
                        ? "Bản phát hành ứng viên *"
                        : "Candidate release *"}
                    </span>
                    <select
                      className={styles.select}
                      value={selectedCandidateId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedCandidateId(val);
                        setCandidateSnapshotForSubmit(
                          candidateReleases.find((r) => r.id === val) ?? null,
                        );
                      }}
                    >
                      {candidateReleases.map((rel) => (
                        <option key={rel.id} value={rel.id}>
                          #{rel.number} ({shortId(rel.id)}) ·{" "}
                          {rel.definition.rules.length}{" "}
                          {vi ? "quy tắc" : "rules"}
                        </option>
                      ))}
                    </select>
                  </label>

                  {baseSnapshotForSubmit && candidateSnapshotForSubmit && (
                    <div className={styles.metaGrid}>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Bản đang vận hành" : "Current operational"}
                        </span>
                        <span className={styles.metaValue}>
                          #{baseSnapshotForSubmit.number} (
                          {baseSnapshotForSubmit.definition.fields.length}{" "}
                          {vi ? "trường" : "fields"},{" "}
                          {baseSnapshotForSubmit.definition.rules.length}{" "}
                          {vi ? "quy tắc" : "rules"})
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Bản ứng viên đề nghị" : "Proposed candidate"}
                        </span>
                        <span className={styles.metaValue}>
                          #{candidateSnapshotForSubmit.number} (
                          {candidateSnapshotForSubmit.definition.fields.length}{" "}
                          {vi ? "trường" : "fields"},{" "}
                          {candidateSnapshotForSubmit.definition.rules.length}{" "}
                          {vi ? "quy tắc" : "rules"})
                        </span>
                      </div>
                    </div>
                  )}

                  {submitMappingChanged && (
                    <div className={styles.bannerWarning} role="note">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>
                        {vi
                          ? "Lưu ý: Bản ứng viên có thay đổi ánh xạ dữ liệu JSON/CSV so với bản đang vận hành."
                          : "Note: The candidate release modifies JSON/CSV field mappings compared to the operational release."}
                      </span>
                    </div>
                  )}

                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi
                        ? "Căn cứ gửi đề nghị *"
                        : "Confirmation reference *"}
                    </span>
                    <input
                      className={styles.input}
                      value={confirmationRef}
                      placeholder={
                        vi
                          ? "Ví dụ: Đã kiểm thử mẫu & đối chiếu yêu cầu CR-2026-12"
                          : "e.g. Verified sample tests & CR-2026-12 sign-off"
                      }
                      onChange={(e) => setConfirmationRef(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            <div className={styles.releaseDialogFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => setSubmitOpen(false)}
                disabled={isSubmittingApp}
              >
                {vi ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={
                  isSubmittingApp ||
                  !selectedCandidateId ||
                  !confirmationRef.trim()
                }
                onClick={() => setSubmitConfirmOpen(true)}
              >
                <Send size={14} aria-hidden="true" />
                <span>
                  {vi ? "Xác nhận gửi đề nghị" : "Review & submit"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Application Detail, Review, Changes, Apply & History Modal */}
      {selectedAppId !== null && (
        <div
          className={styles.releaseBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isExecutingAction) {
              setSelectedAppId(null);
            }
          }}
        >
          <div
            ref={detailModalRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={detailModalTitleId}
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <h3 id={detailModalTitleId} className={styles.sectionTitle}>
                {vi
                  ? "Chi tiết đề nghị cập nhật cấu hình"
                  : "Configuration update application details"}
              </h3>
              <button
                type="button"
                className={styles.secondaryButton}
                aria-label={vi ? "Đóng" : "Close"}
                onClick={() => setSelectedAppId(null)}
                disabled={isExecutingAction}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.releaseDialogBody}>
              {detailLoading ? (
                <div className={styles.stateBox} aria-busy="true">
                  <span>
                    {vi
                      ? "Đang tải chi tiết đề nghị..."
                      : "Loading application details..."}
                  </span>
                </div>
              ) : detailError ? (
                <div className={styles.bannerError} role="alert">
                  <span>{detailError}</span>
                </div>
              ) : (
                detailApp && (
                  <>
                    {actionError && (
                      <div className={styles.bannerError} role="alert">
                        <AlertTriangle size={16} aria-hidden="true" />
                        <div>
                          <div>{actionError}</div>
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            style={{ marginTop: 8 }}
                            onClick={() =>
                              workspaceId &&
                              void loadSelectedApplicationBundle(
                                workspaceId,
                                detailApp.id,
                                historyPage,
                              )
                            }
                          >
                            <RefreshCw size={13} aria-hidden="true" />
                            <span>
                              {vi
                                ? "Tải lại dữ liệu mới nhất"
                                : "Reload latest"}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {detailApp.blockingReason && (
                      <div className={styles.bannerWarning} role="alert">
                        <AlertTriangle size={16} aria-hidden="true" />
                        <span>
                          {getBlockingReasonLabel(detailApp.blockingReason, vi)}
                        </span>
                      </div>
                    )}

                    <div className={styles.metaGrid}>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Trạng thái" : "Status"}
                        </span>
                        <span className={styles.metaValue}>
                          {getApplicationStatusLabel(detailApp.status, vi)} (v
                          {detailApp.version})
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Căn cứ gửi" : "Confirmation reference"}
                        </span>
                        <span className={styles.metaValue}>
                          {detailApp.confirmationReference}
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Bản gốc đang vận hành" : "Base release"}
                        </span>
                        <span className={styles.metaValue}>
                          {detailBaseRelease
                            ? `#${detailBaseRelease.number} (${detailBaseRelease.definition.rules.length} ${vi ? "quy tắc" : "rules"})`
                            : detailApp.baseReleaseId}
                        </span>
                      </div>
                      <div className={styles.metaItem}>
                        <span className={styles.metaLabel}>
                          {vi ? "Bản phát hành ứng viên" : "Candidate release"}
                        </span>
                        <span className={styles.metaValue}>
                          {detailCandidateRelease
                            ? `#${detailCandidateRelease.number} (${detailCandidateRelease.definition.rules.length} ${vi ? "quy tắc" : "rules"})`
                            : detailApp.releaseId}
                        </span>
                      </div>
                    </div>

                    {detailMappingChanged && (
                      <div className={styles.bannerWarning} role="note">
                        <AlertTriangle size={16} aria-hidden="true" />
                        <span>
                          {vi
                            ? "Ánh xạ JSON/CSV thay đổi giữa hai phiên bản. Doanh nghiệp cần kiểm tra lại mẫu file CSV/JSON và nguồn gửi dữ liệu trước khi áp dụng."
                            : "JSON/CSV mappings differ between the base and candidate releases. Verify import file templates and payload senders before applying."}
                        </span>
                      </div>
                    )}

                    {/* Platform Admin Review Controls */}
                    {isPlatformAdmin && detailApp.status === "SUBMITTED" && (
                      <div className={styles.editorItemCard}>
                        <strong>
                          {vi
                            ? "Platform Admin duyệt đề nghị"
                            : "Platform Admin review"}
                        </strong>
                        <p className={styles.fieldHint}>
                          {vi
                            ? "Duyệt đề nghị sẽ chuyển trạng thái sang Đã duyệt; cấu hình vận hành chỉ thay đổi sau khi SME Admin chấp nhận áp dụng."
                            : "Approving updates the status to APPROVED; the operational configuration changes only when SME Admin applies it."}
                        </p>
                        <label className={styles.formField}>
                          <span className={styles.formLabel}>
                            {vi
                              ? "Ghi chú duyệt / Lý do trả lại (bắt buộc khi trả lại)"
                              : "Review comment / Return reason (required when returning)"}
                          </span>
                          <input
                            className={styles.input}
                            value={actionComment}
                            placeholder={
                              vi
                                ? "Nhập ghi chú hoặc lý do trả lại"
                                : "Enter review note or return reason"
                            }
                            onChange={(e) => setActionComment(e.target.value)}
                          />
                        </label>
                        <div className={styles.headerActions}>
                          <button
                            type="button"
                            className={styles.dangerButton}
                            disabled={
                              isExecutingAction || !actionComment.trim()
                            }
                            onClick={() => setPendingConfirmAction("return")}
                          >
                            <Undo2 size={14} aria-hidden="true" />
                            <span>{vi ? "Trả lại đề nghị" : "Return"}</span>
                          </button>
                          <button
                            type="button"
                            className={styles.primaryButton}
                            disabled={
                              isExecutingAction ||
                              detailApp.blockingReason !== null
                            }
                            onClick={() => setPendingConfirmAction("approve")}
                          >
                            <ShieldCheck size={14} aria-hidden="true" />
                            <span>{vi ? "Duyệt đề nghị" : "Approve"}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SME Admin Apply & Request Changes Controls */}
                    {isSmeAdmin &&
                      (detailApp.status === "SUBMITTED" ||
                        detailApp.status === "APPROVED") && (
                        <div className={styles.editorItemCard}>
                          <strong>
                            {vi
                              ? "Quyết định của SME Admin"
                              : "SME Admin decision"}
                          </strong>
                          <label className={styles.formField}>
                            <span className={styles.formLabel}>
                              {vi
                                ? "Nội dung yêu cầu chỉnh sửa (bắt buộc nếu trả lại chỉnh sửa)"
                                : "Change request comment (required when requesting changes)"}
                            </span>
                            <input
                              className={styles.input}
                              value={actionComment}
                              placeholder={
                                vi
                                  ? "Mô tả điểm cần chỉnh sửa"
                                  : "Describe requested changes"
                              }
                              onChange={(e) => setActionComment(e.target.value)}
                            />
                          </label>
                          <div className={styles.headerActions}>
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              disabled={
                                isExecutingAction || !actionComment.trim()
                              }
                              onClick={() => setPendingConfirmAction("changes")}
                            >
                              <Undo2 size={14} aria-hidden="true" />
                              <span>
                                {vi
                                  ? "Yêu cầu chỉnh sửa"
                                  : "Request changes"}
                              </span>
                            </button>
                            {detailApp.status === "APPROVED" && (
                              <button
                                type="button"
                                className={styles.primaryButton}
                                disabled={
                                  isExecutingAction ||
                                  detailApp.blockingReason !== null
                                }
                                onClick={() => setPendingConfirmAction("apply")}
                              >
                                <CheckCircle2 size={14} aria-hidden="true" />
                                <span>
                                  {vi
                                    ? "Chấp nhận áp dụng cấu hình"
                                    : "Accept & apply configuration"}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                    {/* Application History */}
                    <div className={styles.editorItemCard}>
                      <strong>
                        <History size={14} aria-hidden="true" />{" "}
                        {vi ? "Lịch sử xử lý đề nghị" : "Application history"}
                      </strong>
                      {historyLoading ? (
                        <div className={styles.fieldHint}>
                          {vi ? "Đang tải lịch sử..." : "Loading history..."}
                        </div>
                      ) : !historyData || historyData.items.length === 0 ? (
                        <div className={styles.fieldHint}>
                          {vi ? "Chưa có sự kiện nào." : "No events yet."}
                        </div>
                      ) : (
                        <>
                          <div className={styles.tableWrap}>
                            <table className={styles.table}>
                              <thead>
                                <tr>
                                  <th>{vi ? "Sự kiện" : "Event"}</th>
                                  <th>
                                    {vi ? "Thực hiện bởi" : "Performed by"}
                                  </th>
                                  <th>{vi ? "Ngày/giờ" : "Timestamp"}</th>
                                  <th>{vi ? "Ghi chú" : "Note"}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {historyData.items.map((ev) => (
                                  <tr key={ev.id}>
                                    <td>
                                      {getHistoryActionLabel(ev.action, vi)}
                                    </td>
                                    <td>{formatActor(ev.actorId)}</td>
                                    <td>
                                      {formatTimestamp(ev.occurredAt, vi)}
                                    </td>
                                    <td>{ev.note || "-"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className={styles.paginationRow}>
                            <span className={styles.fieldHint}>
                              {vi
                                ? `Trang ${historyData.page + 1} / ${Math.max(1, historyData.totalPages)}`
                                : `Page ${historyData.page + 1} of ${Math.max(1, historyData.totalPages)}`}
                            </span>
                            <div className={styles.headerActions}>
                              <button
                                type="button"
                                className={styles.secondaryButton}
                                disabled={historyData.page <= 0}
                                onClick={() =>
                                  setHistoryPage((p) => Math.max(0, p - 1))
                                }
                              >
                                <ChevronLeft size={14} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className={styles.secondaryButton}
                                disabled={
                                  historyData.page + 1 >= historyData.totalPages
                                }
                                onClick={() => setHistoryPage((p) => p + 1)}
                              >
                                <ChevronRight size={14} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </>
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
                onClick={() => setSelectedAppId(null)}
                disabled={isExecutingAction}
              >
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation for Staff Submit */}
      <ActionConfirmDialog
        open={submitConfirmOpen}
        titleId={confirmTitleId}
        descId={confirmDescId}
        title={
          vi
            ? "Xác nhận gửi đề nghị cập nhật?"
            : "Confirm submitting update application?"
        }
        prompt={
          vi
            ? "Đề nghị sẽ được gửi lên Platform Admin duyệt trước khi doanh nghiệp áp dụng. Cấu hình đang vận hành hiện tại vẫn giữ nguyên."
            : "This submits the candidate release for Platform Admin review before enterprise acceptance. Current operational behavior stays unchanged."
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Gửi đề nghị" : "Submit application"}
        confirmingLabel={vi ? "Đang gửi..." : "Submitting..."}
        isSubmitting={isSubmittingApp}
        onCancel={() => setSubmitConfirmOpen(false)}
        onConfirm={() => void handleConfirmSubmitApplication()}
      />

      {/* Confirmation for Review / Changes / Apply */}
      <ActionConfirmDialog
        open={pendingConfirmAction !== null && detailApp !== null}
        titleId={confirmTitleId}
        descId={confirmDescId}
        title={
          pendingConfirmAction === "approve"
            ? vi
              ? "Xác nhận duyệt đề nghị cập nhật?"
              : "Confirm approving update application?"
            : pendingConfirmAction === "return"
              ? vi
                ? "Xác nhận trả lại đề nghị?"
                : "Confirm returning application?"
              : pendingConfirmAction === "changes"
                ? vi
                  ? "Xác nhận yêu cầu chỉnh sửa?"
                  : "Confirm requesting changes?"
                : vi
                  ? "Xác nhận áp dụng cấu hình mới vào vận hành?"
                  : "Confirm applying new configuration operationally?"
        }
        prompt={
          pendingConfirmAction === "apply"
            ? vi
              ? `Cấu hình mới sẽ được áp dụng cho các đợt nhập dữ liệu mới của doanh nghiệp (dữ liệu lịch sử vẫn gắn snapshot đã lưu).${detailMappingChanged ? " Lưu ý: Ánh xạ dữ liệu JSON/CSV đã thay đổi, hãy kiểm tra mẫu file/nguồn gửi dữ liệu." : ""}`
              : `The new configuration will be used for new incoming data imports (historical records keep their saved snapshots).${detailMappingChanged ? " Note: Data mappings changed; verify sample import files and payload senders." : ""}`
            : pendingConfirmAction === "approve"
              ? vi
                ? "Đề nghị sẽ chuyển sang trạng thái Đã duyệt để SME Admin xem và quyết định áp dụng."
                : "Application status will become APPROVED for SME Admin acceptance."
              : pendingConfirmAction === "return"
                ? vi
                  ? "Đề nghị sẽ được trả lại để Staff rà soát và tạo đề nghị mới nếu cần."
                  : "The application will be returned so Staff can revise and submit a new application."
                : vi
                  ? "Yêu cầu chỉnh sửa sẽ được ghi nhận để đội ngũ triển khai cập nhật."
                  : "Your change request will be recorded for the implementation team."
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={
          pendingConfirmAction === "apply"
            ? vi
              ? "Áp dụng cấu hình"
              : "Apply configuration"
            : pendingConfirmAction === "approve"
              ? vi
                ? "Duyệt đề nghị"
                : "Approve"
              : pendingConfirmAction === "return"
                ? vi
                  ? "Trả lại"
                  : "Return"
                : vi
                  ? "Gửi yêu cầu"
                  : "Request changes"
        }
        confirmingLabel={vi ? "Đang xử lý..." : "Processing..."}
        tone={pendingConfirmAction === "return" ? "danger" : "primary"}
        isSubmitting={isExecutingAction}
        onCancel={() => setPendingConfirmAction(null)}
        onConfirm={() => void handleExecuteDetailAction()}
      />
    </section>
  );
}
