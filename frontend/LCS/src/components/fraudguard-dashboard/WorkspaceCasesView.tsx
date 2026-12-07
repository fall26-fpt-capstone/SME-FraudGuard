"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  assignWorkspaceCase,
  fetchWorkspaceAlertDetail,
  fetchWorkspaceCaseDetail,
  fetchWorkspaceCaseHistory,
  fetchWorkspaceCaseReports,
  fetchWorkspaceCases,
  fetchWorkspaceCaseTransactionDetail,
  fetchWorkspacePersonnel,
  isWorkspaceServiceError,
  MAX_CASE_FINDINGS_LENGTH,
  MAX_CASE_NOTE_LENGTH,
  reviewWorkspaceCase,
  saveWorkspaceCaseNote,
  startWorkspaceCase,
  submitWorkspaceCaseReport,
} from "@/services/workspaces";
import type {
  WorkspaceCaseAssignPayload,
  WorkspaceCaseConclusion,
  WorkspaceCaseHistoryEvent,
  WorkspaceCaseNotePayload,
  WorkspaceCaseReport,
  WorkspaceCaseReportPayload,
  WorkspaceCaseReviewPayload,
  WorkspaceCaseStartPayload,
  WorkspaceDetectionAlert,
  WorkspaceInvestigationCase,
  WorkspaceInvestigationCasePageResponse,
  WorkspacePersonnelItem,
  WorkspaceTransactionDetail,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

export interface WorkspaceCasesViewProps {
  readonly workspaceId: string | null;
  readonly currentAccountId: string;
  readonly viewerRole: "OPERATOR" | "INVESTIGATOR" | "SME_ADMIN";
  readonly initialSelectedCaseId?: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadCases?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCasePageResponse>;
  readonly loadCaseDetail?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
  readonly loadCaseReports?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceCaseReport[]>;
  readonly loadCaseHistory?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceCaseHistoryEvent[]>;
  readonly loadPersonnel?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspacePersonnelItem[]>;
  readonly loadAlert?: (
    alertId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceDetectionAlert>;
  readonly loadCaseTransaction?: (
    caseId: string,
    transactionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionDetail>;
  readonly submitAssign?: (
    caseId: string,
    payload: WorkspaceCaseAssignPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
  readonly submitStart?: (
    caseId: string,
    payload: WorkspaceCaseStartPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
  readonly submitNote?: (
    caseId: string,
    payload: WorkspaceCaseNotePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
  readonly submitReport?: (
    caseId: string,
    payload: WorkspaceCaseReportPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceCaseReport>;
  readonly submitReview?: (
    caseId: string,
    payload: WorkspaceCaseReviewPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInvestigationCase>;
}

const CASES_PAGE_SIZE = 20;

const CONCLUSIONS: readonly WorkspaceCaseConclusion[] = [
  "CONFIRMED_FRAUD",
  "ABNORMAL_LEGITIMATE",
  "FALSE_ALERT",
  "INSUFFICIENT_EVIDENCE",
];

function formatDateTime(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa có" : "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function getCaseStatusLabel(status: string, vi: boolean): string {
  switch (status) {
    case "OPEN":
      return vi ? "Mới mở (OPEN)" : "Open (OPEN)";
    case "INVESTIGATING":
      return vi ? "Đang điều tra" : "Investigating";
    case "PENDING_REVIEW":
      return vi ? "Chờ xét duyệt" : "Pending review";
    case "CLOSED":
      return vi ? "Đã đóng" : "Closed";
    default:
      return status;
  }
}

function getCaseStatusBadgeClass(status: string): string {
  switch (status) {
    case "CLOSED":
      return draftStyles.badgeYes;
    case "PENDING_REVIEW":
      return draftStyles.badgeSensitive;
    case "INVESTIGATING":
      return draftStyles.badgeEnabled;
    default:
      return draftStyles.badgeDisabled;
  }
}

function getConclusionLabel(
  conclusion: WorkspaceCaseConclusion | null,
  vi: boolean,
): string {
  if (!conclusion) return vi ? "Chưa kết luận" : "No conclusion yet";
  switch (conclusion) {
    case "CONFIRMED_FRAUD":
      return vi ? "Xác nhận gian lận (CONFIRMED_FRAUD)" : "Confirmed fraud";
    case "ABNORMAL_LEGITIMATE":
      return vi ? "Bất thường hợp lệ (ABNORMAL_LEGITIMATE)" : "Abnormal legitimate";
    case "FALSE_ALERT":
      return vi ? "Cảnh báo nhầm (FALSE_ALERT)" : "False alert";
    case "INSUFFICIENT_EVIDENCE":
      return vi ? "Chưa đủ bằng chứng (INSUFFICIENT_EVIDENCE)" : "Insufficient evidence";
  }
}

function getActionLabel(action: string, vi: boolean): string {
  switch (action) {
    case "CASE_OPENED":
      return vi ? "Mở hồ sơ" : "Case opened";
    case "INVESTIGATOR_ASSIGNED":
      return vi ? "Phân công Investigator" : "Investigator assigned";
    case "SELF_INVESTIGATION_STARTED":
      return vi ? "Operator tự điều tra" : "Self-investigation started";
    case "FINDINGS_SAVED":
      return vi ? "Lưu ghi nhận điều tra" : "Findings saved";
    case "REPORT_SUBMITTED":
      return vi ? "Gửi báo cáo điều tra" : "Report submitted";
    case "CASE_CLOSED":
      return vi ? "Duyệt & đóng hồ sơ" : "Approved & closed";
    case "ADDITIONAL_WORK_REQUESTED":
      return vi ? "Yêu cầu bổ sung" : "Additional work requested";
    default:
      return action;
  }
}

function parseTransactionIdsFromHistory(
  events: readonly WorkspaceCaseHistoryEvent[],
): readonly string[] {
  const ids = new Set<string>();
  for (const ev of events) {
    if (ev.action !== "FINDINGS_SAVED") continue;
    try {
      const parsed = JSON.parse(ev.note) as { transactionIds?: unknown };
      if (Array.isArray(parsed.transactionIds)) {
        for (const id of parsed.transactionIds) {
          if (typeof id === "string" && id.trim()) ids.add(id.trim());
        }
      }
    } catch {
      // Ignore non-JSON history notes
    }
  }
  return Array.from(ids);
}

export function WorkspaceCasesView({
  workspaceId,
  currentAccountId,
  viewerRole,
  initialSelectedCaseId = null,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadCases = fetchWorkspaceCases,
  loadCaseDetail = fetchWorkspaceCaseDetail,
  loadCaseReports = fetchWorkspaceCaseReports,
  loadCaseHistory = fetchWorkspaceCaseHistory,
  loadPersonnel = fetchWorkspacePersonnel,
  loadAlert = fetchWorkspaceAlertDetail,
  loadCaseTransaction = fetchWorkspaceCaseTransactionDetail,
  submitAssign = assignWorkspaceCase,
  submitStart = startWorkspaceCase,
  submitNote = saveWorkspaceCaseNote,
  submitReport = submitWorkspaceCaseReport,
  submitReview = reviewWorkspaceCase,
}: WorkspaceCasesViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [page, setPage] = useState(0);
  const [casesData, setCasesData] =
    useState<WorkspaceInvestigationCasePageResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");
  const [listNonce, setListNonce] = useState(0);

  const [personnel, setPersonnel] = useState<readonly WorkspacePersonnelItem[]>([]);
  const [personnelForbidden, setPersonnelForbidden] = useState(false);

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    initialSelectedCaseId,
  );
  const [caseDetail, setCaseDetail] =
    useState<WorkspaceInvestigationCase | null>(null);
  const [reports, setReports] = useState<readonly WorkspaceCaseReport[]>([]);
  const [history, setHistory] = useState<readonly WorkspaceCaseHistoryEvent[]>([]);
  const [linkedAlerts, setLinkedAlerts] = useState<
    readonly WorkspaceDetectionAlert[]
  >([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [detailNonce, setDetailNonce] = useState(0);

  // Transaction drawer state (separate from report draft!)
  const [txDrawerId, setTxDrawerId] = useState<string | null>(null);
  const [txData, setTxData] = useState<WorkspaceTransactionDetail | null>(null);
  const [txLoading, setTxLoading] = useState(false);
  const [txError, setTxError] = useState("");
  const [manualTxId, setManualTxId] = useState("");

  // Form states
  const [assignInvestigatorId, setAssignInvestigatorId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [startNote, setStartNote] = useState("");
  const [findings, setFindings] = useState("");
  const [selectedTxIds, setSelectedTxIds] = useState<readonly string[]>([]);
  const [proposedConclusion, setProposedConclusion] =
    useState<WorkspaceCaseConclusion>("CONFIRMED_FRAUD");
  const [reviewConclusion, setReviewConclusion] =
    useState<WorkspaceCaseConclusion>("CONFIRMED_FRAUD");
  const [reviewNote, setReviewNote] = useState("");

  const [actionError, setActionError] = useState("");
  const [actionConflict, setActionConflict] = useState(false);
  const [actionSuccess, setActionSuccess] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<
    | null
    | { readonly kind: "assign" }
    | { readonly kind: "start" }
    | { readonly kind: "note" }
    | { readonly kind: "report" }
    | { readonly kind: "review_approve" }
    | { readonly kind: "review_reject" }
  >(null);
  const [isMutating, setIsMutating] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const txAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const txSeqRef = useRef(0);
  const isMutatingRef = useRef(false);
  const activeCaseIdRef = useRef<string | null>(selectedCaseId);
  activeCaseIdRef.current = selectedCaseId;
  const mountedRef = useRef(true);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const onUnauthenticatedRef = useRef(onUnauthenticated);
  onUnauthenticatedRef.current = onUnauthenticated;

  const handleAuth = useCallback((cause: unknown): boolean => {
    if (isWorkspaceServiceError(cause) && cause.status === 401) {
      (cause.code === "UNAUTHENTICATED"
        ? onUnauthenticatedRef.current
        : onSessionExpiredRef.current)();
      return true;
    }
    return false;
  }, []);

  const closeDetailModal = useCallback(() => {
    detailAbortRef.current?.abort();
    txAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    detailSeqRef.current += 1;
    txSeqRef.current += 1;
    isMutatingRef.current = false;
    setSelectedCaseId(null);
    setCaseDetail(null);
    setReports([]);
    setHistory([]);
    setLinkedAlerts([]);
    setDetailError("");
    setDetailLoading(false);
    setTxDrawerId(null);
    setTxData(null);
    setTxError("");
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");
    setPendingConfirm(null);
    setIsMutating(false);
  }, []);

  const closeTxDrawer = useCallback(() => {
    txAbortRef.current?.abort();
    txSeqRef.current += 1;
    setTxDrawerId(null);
    setTxData(null);
    setTxError("");
    setTxLoading(false);
  }, []);

  const detailDialogRef = useDialogFocus(
    Boolean(selectedCaseId),
    closeDetailModal,
  );
  const txDrawerRef = useDialogFocus(Boolean(txDrawerId), closeTxDrawer);

  useEffect(() => {
    if (initialSelectedCaseId) {
      setSelectedCaseId(initialSelectedCaseId);
    }
  }, [initialSelectedCaseId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      txAbortRef.current?.abort();
      mutateAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;

    setListLoading(true);
    setListError("");

    void loadCases(page, CASES_PAGE_SIZE, { signal: controller.signal })
      .then((loaded) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq
        ) {
          return;
        }
        setCasesData(loaded);
        setListLoading(false);
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          listSeqRef.current !== seq
        ) {
          return;
        }
        setListLoading(false);
        if (handleAuth(cause)) return;
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách hồ sơ điều tra."
              : "Could not load investigation cases.",
        );
      });

    if (workspaceId && (viewerRole === "OPERATOR" || viewerRole === "SME_ADMIN")) {
      void loadPersonnel(workspaceId, { signal: controller.signal })
        .then((res) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setPersonnel(res);
          setPersonnelForbidden(false);
        })
        .catch((cause) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          if (isWorkspaceServiceError(cause) && cause.status === 403) {
            setPersonnelForbidden(true);
          }
        });
    }

    return () => {
      controller.abort();
    };
  }, [page, listNonce, workspaceId, viewerRole, loadCases, loadPersonnel, handleAuth, vi]);

  useEffect(() => {
    if (!selectedCaseId) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetCaseId = selectedCaseId;

    setDetailLoading(true);
    setDetailError("");
    setCaseDetail(null);
    setReports([]);
    setHistory([]);
    setLinkedAlerts([]);
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");

    void Promise.all([
      loadCaseDetail(targetCaseId, { signal: controller.signal }),
      loadCaseReports(targetCaseId, { signal: controller.signal }),
      loadCaseHistory(targetCaseId, { signal: controller.signal }),
    ])
      .then(([loadedCase, loadedReports, loadedHistory]) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeCaseIdRef.current !== targetCaseId
        ) {
          return;
        }
        setCaseDetail(loadedCase);
        setReports(loadedReports);
        setHistory(loadedHistory);
        setDetailLoading(false);

        if (loadedReports.length > 0 && !findings.trim()) {
          setProposedConclusion(loadedReports[0].proposedConclusion);
        }

        if (viewerRole !== "INVESTIGATOR" && loadedCase.alertIds.length > 0) {
          void Promise.allSettled(
            loadedCase.alertIds.map((aid) =>
              loadAlert(aid, { signal: controller.signal }),
            ),
          ).then((results) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeCaseIdRef.current !== targetCaseId
            ) {
              return;
            }
            const okAlerts: WorkspaceDetectionAlert[] = [];
            for (const r of results) {
              if (r.status === "fulfilled") okAlerts.push(r.value);
            }
            setLinkedAlerts(okAlerts);
          });
        }
      })
      .catch((cause) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeCaseIdRef.current !== targetCaseId
        ) {
          return;
        }
        setDetailLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết hồ sơ."
              : "Could not load case details.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    selectedCaseId,
    detailNonce,
    viewerRole,
    loadCaseDetail,
    loadCaseReports,
    loadCaseHistory,
    loadAlert,
    handleAuth,
    vi,
    findings,
  ]);

  const openTransactionDrawer = useCallback(
    (transactionId: string) => {
      if (!caseDetail) return;
      txAbortRef.current?.abort();
      const controller = new AbortController();
      txAbortRef.current = controller;
      const seq = txSeqRef.current + 1;
      txSeqRef.current = seq;

      setTxDrawerId(transactionId);
      setTxData(null);
      setTxError("");
      setTxLoading(true);

      void loadCaseTransaction(caseDetail.id, transactionId, {
        signal: controller.signal,
      })
        .then((tx) => {
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            txSeqRef.current !== seq
          ) {
            return;
          }
          setTxData(tx);
          setTxLoading(false);
        })
        .catch((cause) => {
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            txSeqRef.current !== seq
          ) {
            return;
          }
          setTxLoading(false);
          if (handleAuth(cause)) return;
          setTxError(
            cause instanceof Error
              ? cause.message
              : vi
                ? "Không thể tải dữ liệu giao dịch theo hồ sơ."
                : "Could not load case transaction.",
          );
        });
    },
    [caseDetail, loadCaseTransaction, handleAuth, vi],
  );

  const actorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of personnel) {
      map.set(p.id, p.displayName ? `${p.displayName} (${p.loginName})` : p.loginName);
    }
    return map;
  }, [personnel]);

  const formatActor = useCallback(
    (id: string | null): string => {
      if (!id) return vi ? "Chưa phân công" : "Unassigned";
      return actorNameMap.get(id) ?? id;
    },
    [actorNameMap, vi],
  );

  const eligibleInvestigators = useMemo(
    () =>
      personnel.filter(
        (p) => p.role === "INVESTIGATOR" && p.enabled && !p.setupPending,
      ),
    [personnel],
  );

  const knownTransactionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const alert of linkedAlerts) {
      ids.add(alert.transactionId);
    }
    for (const id of parseTransactionIdsFromHistory(history)) {
      ids.add(id);
    }
    return Array.from(ids);
  }, [linkedAlerts, history]);

  const canOperatorAssignOrStart =
    viewerRole === "OPERATOR" &&
    caseDetail !== null &&
    (caseDetail.status === "OPEN" || caseDetail.status === "INVESTIGATING");

  const canInvestigate =
    (viewerRole === "OPERATOR" || viewerRole === "INVESTIGATOR") &&
    caseDetail !== null &&
    caseDetail.status === "INVESTIGATING" &&
    caseDetail.assignedTo === currentAccountId;

  const canOperatorReview =
    viewerRole === "OPERATOR" &&
    caseDetail !== null &&
    caseDetail.status === "PENDING_REVIEW";

  const reloadActiveCaseAndList = useCallback(
    async (targetCaseId: string) => {
      setListNonce((prev) => prev + 1);
      const [refreshedCase, refreshedReports, refreshedHistory] =
        await Promise.all([
          loadCaseDetail(targetCaseId),
          loadCaseReports(targetCaseId),
          loadCaseHistory(targetCaseId),
        ]);
      if (mountedRef.current && activeCaseIdRef.current === targetCaseId) {
        setCaseDetail(refreshedCase);
        setReports(refreshedReports);
        setHistory(refreshedHistory);
      }
    },
    [loadCaseDetail, loadCaseReports, loadCaseHistory],
  );

  const handleConfirmAction = async () => {
    if (!pendingConfirm || !caseDetail || isMutatingRef.current) return;
    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    isMutatingRef.current = true;
    setIsMutating(true);
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");

    const targetCaseId = caseDetail.id;
    const actionKind = pendingConfirm.kind;

    try {
      if (actionKind === "assign") {
        await submitAssign(
          targetCaseId,
          {
            version: caseDetail.version,
            investigatorId: assignInvestigatorId.trim(),
            note: assignNote.trim(),
          },
          { signal: controller.signal },
        );
        setAssignNote("");
      } else if (actionKind === "start") {
        await submitStart(
          targetCaseId,
          {
            version: caseDetail.version,
            note: startNote.trim(),
          },
          { signal: controller.signal },
        );
        setStartNote("");
      } else if (actionKind === "note") {
        await submitNote(
          targetCaseId,
          {
            version: caseDetail.version,
            findings: findings.trim(),
            transactionIds: selectedTxIds,
          },
          { signal: controller.signal },
        );
      } else if (actionKind === "report") {
        await submitReport(
          targetCaseId,
          {
            version: caseDetail.version,
            findings: findings.trim(),
            proposedConclusion,
          },
          { signal: controller.signal },
        );
        setFindings("");
      } else if (
        actionKind === "review_approve" ||
        actionKind === "review_reject"
      ) {
        await submitReview(
          targetCaseId,
          {
            version: caseDetail.version,
            approved: actionKind === "review_approve",
            conclusion:
              actionKind === "review_approve" ? reviewConclusion : null,
            note: reviewNote.trim(),
          },
          { signal: controller.signal },
        );
        setReviewNote("");
      }

      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        activeCaseIdRef.current !== targetCaseId
      ) {
        return;
      }

      setPendingConfirm(null);
      await reloadActiveCaseAndList(targetCaseId);
      setActionSuccess(
        vi
          ? "Đã cập nhật hồ sơ điều tra và làm mới dữ liệu mới nhất."
          : "Investigation case updated and refreshed.",
      );
    } catch (cause) {
      if (
        !mountedRef.current ||
        controller.signal.aborted ||
        activeCaseIdRef.current !== targetCaseId
      ) {
        return;
      }
      if (handleAuth(cause)) {
        setPendingConfirm(null);
        return;
      }
      setPendingConfirm(null);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setActionConflict(true);
        setActionError(
          vi
            ? "Phiên bản hoặc trạng thái hồ sơ đã thay đổi trên máy chủ (409). Nội dung đang nhập được giữ nguyên; hãy tải lại hồ sơ trước khi thử lại."
            : "Case state or version changed on server (409). Your input is preserved; reload case before retrying.",
        );
      } else {
        setActionError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể cập nhật hồ sơ điều tra."
              : "Could not update investigation case.",
        );
      }
    } finally {
      if (mountedRef.current && activeCaseIdRef.current === targetCaseId) {
        isMutatingRef.current = false;
        setIsMutating(false);
      }
    }
  };

  const confirmDialogMeta = (() => {
    if (!pendingConfirm || !caseDetail) return null;
    switch (pendingConfirm.kind) {
      case "assign":
        return {
          title: vi ? "Xác nhận phân công điều tra" : "Confirm assignment",
          prompt: vi
            ? `Phân công hồ sơ "${caseDetail.title}" (v${caseDetail.version}) cho Investigator ${formatActor(assignInvestigatorId)}?`
            : `Assign case "${caseDetail.title}" (v${caseDetail.version}) to ${formatActor(assignInvestigatorId)}?`,
          confirmLabel: vi ? "Phân công" : "Assign",
          tone: "primary" as const,
        };
      case "start":
        return {
          title: vi ? "Xác nhận tự đảm nhận điều tra" : "Confirm self-investigation",
          prompt: vi
            ? `Bắt đầu tự điều tra hồ sơ "${caseDetail.title}" (v${caseDetail.version})?`
            : `Start self-investigation on "${caseDetail.title}" (v${caseDetail.version})?`,
          confirmLabel: vi ? "Tự đảm nhận điều tra" : "Start self-investigation",
          tone: "primary" as const,
        };
      case "note":
        return {
          title: vi ? "Xác nhận lưu ghi nhận" : "Confirm saving findings",
          prompt: vi
            ? `Lưu ghi nhận điều tra cho hồ sơ "${caseDetail.title}" (v${caseDetail.version})?`
            : `Save findings note on "${caseDetail.title}" (v${caseDetail.version})?`,
          confirmLabel: vi ? "Lưu ghi nhận" : "Save findings",
          tone: "primary" as const,
        };
      case "report":
        return {
          title: vi ? "Xác nhận gửi báo cáo" : "Confirm report submission",
          prompt: vi
            ? `Gửi báo cáo điều tra (v${caseDetail.version}) với đề xuất kết luận ${proposedConclusion}? Hồ sơ sẽ chuyển sang chờ xét duyệt.`
            : `Submit report (v${caseDetail.version}) with proposed conclusion ${proposedConclusion}?`,
          confirmLabel: vi ? "Gửi báo cáo" : "Submit report",
          tone: "primary" as const,
        };
      case "review_approve":
        return {
          title: vi ? "Xác nhận duyệt & đóng hồ sơ" : "Confirm approval & closure",
          prompt: vi
            ? `Duyệt và đóng hồ sơ "${caseDetail.title}" (v${caseDetail.version}) với kết luận ${reviewConclusion}? Sau khi đóng, hồ sơ chỉ xem.`
            : `Approve and close "${caseDetail.title}" (v${caseDetail.version}) with conclusion ${reviewConclusion}?`,
          confirmLabel: vi ? "Duyệt & đóng hồ sơ" : "Approve & close",
          tone: "primary" as const,
        };
      case "review_reject":
        return {
          title: vi ? "Xác nhận yêu cầu bổ sung" : "Confirm additional work request",
          prompt: vi
            ? `Trả hồ sơ "${caseDetail.title}" (v${caseDetail.version}) về trạng thái đang điều tra để bổ sung?`
            : `Return "${caseDetail.title}" (v${caseDetail.version}) for additional investigation?`,
          confirmLabel: vi ? "Yêu cầu bổ sung" : "Request additional work",
          tone: "danger" as const,
        };
    }
  })();

  return (
    <div className={subStyles.container} data-testid="workspace-cases-view">
      <div className={draftStyles.headerRow}>
        <div className={draftStyles.headingBlock}>
          <div className={draftStyles.titleRow}>
            <h1 className={draftStyles.title}>
              {viewerRole === "INVESTIGATOR"
                ? vi
                  ? "Hồ sơ của tôi"
                  : "My cases"
                : vi
                  ? "Hồ sơ điều tra"
                  : "Investigation cases"}
            </h1>
          </div>
          <p className={draftStyles.subtitle}>
            {viewerRole === "INVESTIGATOR"
              ? vi
                ? "Danh sách hồ sơ điều tra được phân công cho bạn."
                : "Investigation cases assigned to you."
              : vi
                ? "Theo dõi hồ sơ điều tra được tạo từ cảnh báo AI, phân công và xét duyệt kết luận."
                : "Track AI-alert investigation cases, assignments, reports, and review closures."}
          </p>
        </div>
        <button
          type="button"
          className={draftStyles.secondaryButton}
          onClick={() => setListNonce((prev) => prev + 1)}
        >
          <RefreshCw size={15} aria-hidden="true" />
          {vi ? "Làm mới" : "Refresh"}
        </button>
      </div>

      <section className={draftStyles.sectionCard}>
        {listLoading && !casesData ? (
          <div className={draftStyles.mutedText}>
            {vi ? "Đang tải danh sách hồ sơ..." : "Loading cases..."}
          </div>
        ) : null}

        {listError ? (
          <div className={draftStyles.bannerError} role="alert">
            <span>{listError}</span>
            <button
              type="button"
              className={draftStyles.secondaryButton}
              onClick={() => setListNonce((prev) => prev + 1)}
            >
              {vi ? "Thử lại" : "Retry"}
            </button>
          </div>
        ) : null}

        {casesData && casesData.items.length === 0 ? (
          <div className={draftStyles.bannerInfo}>
            {vi ? "Chưa có hồ sơ điều tra nào." : "No investigation cases found."}
          </div>
        ) : null}

        {casesData && casesData.items.length > 0 ? (
          <>
            <div className={draftStyles.tableWrap}>
              <table className={draftStyles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "Tên hồ sơ" : "Case title"}</th>
                    <th>{vi ? "Trạng thái" : "Status"}</th>
                    <th>{vi ? "Người phụ trách" : "Assignee"}</th>
                    <th>{vi ? "Kết luận" : "Conclusion"}</th>
                    <th>{vi ? "Cập nhật lúc" : "Updated at"}</th>
                    <th>{vi ? "Thao tác" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {casesData.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.title}</strong>
                        <div className={draftStyles.fieldDesc}>
                          {item.description}
                        </div>
                      </td>
                      <td>
                        <span className={getCaseStatusBadgeClass(item.status)}>
                          {getCaseStatusLabel(item.status, vi)}
                        </span>
                      </td>
                      <td>{formatActor(item.assignedTo)}</td>
                      <td>{getConclusionLabel(item.conclusion, vi)}</td>
                      <td>{formatDateTime(item.updatedAt, vi)}</td>
                      <td>
                        <DetailAction
                          ariaHasPopup="dialog"
                          ariaLabel={
                            vi
                              ? `Xem chi tiết hồ sơ ${item.title}`
                              : `View case ${item.title}`
                          }
                          onClick={() => setSelectedCaseId(item.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={draftStyles.paginationRow}>
              <span className={draftStyles.mutedText}>
                {casesData.totalElements} {vi ? "hồ sơ" : "cases"} ·{" "}
                {vi ? "Trang" : "Page"} {casesData.page + 1}/
                {Math.max(casesData.totalPages, 1)}
              </span>
              <div className={draftStyles.headerActions}>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={page + 1 >= casesData.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {selectedCaseId ? (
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
            aria-labelledby="case-detail-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="case-detail-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Chi tiết hồ sơ điều tra" : "Investigation case details"}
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
              {detailLoading && !caseDetail ? (
                <div className={draftStyles.mutedText}>
                  {vi ? "Đang tải chi tiết hồ sơ..." : "Loading case details..."}
                </div>
              ) : null}

              {detailError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{detailError}</span>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    onClick={() => setDetailNonce((prev) => prev + 1)}
                  >
                    {vi ? "Thử lại" : "Retry"}
                  </button>
                </div>
              ) : null}

              {actionSuccess ? (
                <div className={draftStyles.bannerSuccess} role="status">
                  {actionSuccess}
                </div>
              ) : null}

              {actionError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{actionError}</span>
                  {actionConflict ? (
                    <button
                      type="button"
                      className={draftStyles.secondaryButton}
                      onClick={() => setDetailNonce((prev) => prev + 1)}
                    >
                      {vi ? "Tải lại hồ sơ" : "Reload case"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {caseDetail ? (
                <>
                  <div className={draftStyles.sectionCard}>
                    <div className={draftStyles.sectionHeader}>
                      <h3 className={draftStyles.sectionTitle}>
                        {caseDetail.title}
                      </h3>
                      <span className={getCaseStatusBadgeClass(caseDetail.status)}>
                        {getCaseStatusLabel(caseDetail.status, vi)} (v{caseDetail.version})
                      </span>
                    </div>
                    <p className={draftStyles.fieldDesc}>{caseDetail.description}</p>
                    <dl className={draftStyles.receiptDl}>
                      <div className={draftStyles.receiptDlItem}>
                        <dt>{vi ? "Người phụ trách" : "Assigned to"}</dt>
                        <dd>{formatActor(caseDetail.assignedTo)}</dd>
                      </div>
                      <div className={draftStyles.receiptDlItem}>
                        <dt>{vi ? "Kết luận cấp hồ sơ" : "Case conclusion"}</dt>
                        <dd>{getConclusionLabel(caseDetail.conclusion, vi)}</dd>
                      </div>
                      <div className={draftStyles.receiptDlItem}>
                        <dt>{vi ? "Người tạo" : "Created by"}</dt>
                        <dd>{formatActor(caseDetail.createdBy)}</dd>
                      </div>
                      <div className={draftStyles.receiptDlItem}>
                        <dt>{vi ? "Cập nhật lúc" : "Updated at"}</dt>
                        <dd>{formatDateTime(caseDetail.updatedAt, vi)}</dd>
                      </div>
                    </dl>
                    {caseDetail.status === "CLOSED" ? (
                      <div className={draftStyles.bannerInfo}>
                        {vi
                          ? "Hồ sơ đã đóng và chuyển sang chế độ chỉ xem."
                          : "This case is closed and read-only."}
                      </div>
                    ) : null}
                  </div>

                  {canOperatorAssignOrStart ? (
                    <div className={draftStyles.sectionCard}>
                      <h3 className={draftStyles.sectionTitle}>
                        {vi
                          ? "Phân công hoặc tự đảm nhận điều tra"
                          : "Assign or self-investigate"}
                      </h3>
                      {personnelForbidden ? (
                        <div className={draftStyles.bannerInfo}>
                          {vi
                            ? "Tài khoản Operator hiện chưa có quyền tải danh bạ Investigator từ máy chủ (GET /personnel và GET /members đều yêu cầu quyền SME Admin trở lên). Có thể nhập UUID Investigator thủ công để phân công tạm thời cho đến khi backend mở quyền đọc danh sách Investigator."
                            : "Operator accounts do not currently have permission to load the Investigator directory from the server (both GET /personnel and GET /members require SME Admin or higher). Enter an Investigator UUID manually as a temporary fallback until the backend exposes an Investigator directory for Operator."}
                        </div>
                      ) : null}
                      <div className={draftStyles.editorGrid}>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-assign-investigator">
                            {vi ? "Chọn Investigator đủ điều kiện" : "Eligible Investigator"}
                          </label>
                          {personnelForbidden || eligibleInvestigators.length === 0 ? (
                            <input
                              id="case-assign-investigator"
                              className={draftStyles.input}
                              value={assignInvestigatorId}
                              onChange={(e) => setAssignInvestigatorId(e.target.value)}
                              placeholder={
                                vi
                                  ? "Nhập UUID Investigator (enabled, đã đặt mật khẩu)"
                                  : "Enter password-ready Investigator UUID"
                              }
                            />
                          ) : (
                            <select
                              id="case-assign-investigator"
                              className={draftStyles.select}
                              value={assignInvestigatorId}
                              onChange={(e) => setAssignInvestigatorId(e.target.value)}
                            >
                              <option value="">
                                {vi ? "-- Chọn Investigator --" : "-- Select Investigator --"}
                              </option>
                              {eligibleInvestigators.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.displayName
                                    ? `${p.displayName} (${p.loginName})`
                                    : p.loginName}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-assign-note">
                            {vi ? "Ghi chú phân công (bắt buộc)" : "Assignment note (required)"}
                          </label>
                          <input
                            id="case-assign-note"
                            className={draftStyles.input}
                            maxLength={MAX_CASE_NOTE_LENGTH}
                            value={assignNote}
                            onChange={(e) => setAssignNote(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.secondaryButton}
                          disabled={
                            isMutating ||
                            !assignInvestigatorId.trim() ||
                            !assignNote.trim()
                          }
                          onClick={() => setPendingConfirm({ kind: "assign" })}
                        >
                          {vi ? "Phân công Investigator" : "Assign Investigator"}
                        </button>
                      </div>

                      <div className={draftStyles.formField}>
                        <label className={draftStyles.formLabel} htmlFor="case-start-note">
                          {vi
                            ? "Ghi chú tự đảm nhận điều tra (bắt buộc)"
                            : "Self-investigation note (required)"}
                        </label>
                        <input
                          id="case-start-note"
                          className={draftStyles.input}
                          maxLength={MAX_CASE_NOTE_LENGTH}
                          value={startNote}
                          onChange={(e) => setStartNote(e.target.value)}
                        />
                      </div>
                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.primaryButton}
                          disabled={isMutating || !startNote.trim()}
                          onClick={() => setPendingConfirm({ kind: "start" })}
                        >
                          {vi ? "Tự đảm nhận điều tra" : "Start self-investigation"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi
                        ? "Cảnh báo & giao dịch liên kết"
                        : "Linked alerts & transactions"}
                    </h3>
                    <div className={draftStyles.mutedText}>
                      {vi ? "Mã cảnh báo liên kết" : "Linked alert IDs"}:{" "}
                      <span className={draftStyles.mono}>
                        {caseDetail.alertIds.join(", ")}
                      </span>
                    </div>

                    {viewerRole === "INVESTIGATOR" ? (
                      <div className={draftStyles.bannerInfo}>
                        {knownTransactionIds.length === 0
                          ? vi
                            ? "Hồ sơ mới được phân công chưa có mã giao dịch nào được ghi nhận trong lịch sử điều tra. Hệ thống hiện chỉ trả về mã cảnh báo (alertIds) mà chưa cấp quyền cho Điều tra viên xem chi tiết cảnh báo hoặc lấy mã giao dịch trực tiếp từ hồ sơ; hãy liên hệ Operator để lấy mã giao dịch (UUID) hoặc chờ backend bổ sung dữ liệu giao dịch cho hồ sơ."
                            : "This newly assigned case does not have any transaction IDs recorded in its history yet. The backend currently returns alert IDs only and does not grant Investigators access to alert details or case-level transaction IDs; ask the Operator for the transaction UUID or wait for backend case-evidence support."
                          : vi
                            ? "Các giao dịch đã được ghi nhận trong lịch sử hồ sơ ở bên dưới; bạn có thể mở xem chi tiết từng giao dịch hoặc tra cứu thêm bằng mã giao dịch (UUID) do Operator cung cấp."
                            : "Transactions recorded in the case history are listed below; open any transaction to inspect its details, or look up an additional transaction UUID provided by the Operator."}
                      </div>
                    ) : null}

                    {knownTransactionIds.length > 0 && viewerRole !== "SME_ADMIN" ? (
                      <div className={subStyles.formActions}>
                        {knownTransactionIds.map((txId) => (
                          <button
                            key={txId}
                            type="button"
                            className={draftStyles.secondaryButton}
                            onClick={() => openTransactionDrawer(txId)}
                          >
                            {vi ? "Xem giao dịch" : "Inspect tx"} ({txId.slice(0, 8)}...)
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {viewerRole !== "SME_ADMIN" ? (
                      <div className={draftStyles.editorGrid}>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-tx-lookup">
                            {vi
                              ? "Tra cứu giao dịch theo hồ sơ (UUID)"
                              : "Lookup case transaction (UUID)"}
                          </label>
                          <input
                            id="case-tx-lookup"
                            className={draftStyles.input}
                            value={manualTxId}
                            onChange={(e) => setManualTxId(e.target.value)}
                            placeholder="UUID..."
                          />
                        </div>
                        <div className={subStyles.formActions}>
                          <button
                            type="button"
                            className={draftStyles.secondaryButton}
                            disabled={!manualTxId.trim()}
                            onClick={() => openTransactionDrawer(manualTxId.trim())}
                          >
                            {vi ? "Mở giao dịch" : "Open transaction"}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {canInvestigate ? (
                    <div className={draftStyles.sectionCard}>
                      <h3 className={draftStyles.sectionTitle}>
                        {vi
                          ? "Ghi nhận điều tra & gửi báo cáo"
                          : "Investigation notes & report"}
                      </h3>
                      <div className={draftStyles.formField}>
                        <label className={draftStyles.formLabel} htmlFor="case-findings-input">
                          {vi ? "Nội dung phát hiện / ghi nhận" : "Findings"}
                        </label>
                        <textarea
                          id="case-findings-input"
                          className={draftStyles.textarea}
                          rows={4}
                          maxLength={MAX_CASE_FINDINGS_LENGTH}
                          value={findings}
                          onChange={(e) => setFindings(e.target.value)}
                        />
                      </div>

                      {knownTransactionIds.length > 0 ? (
                        <div className={draftStyles.formField}>
                          <span className={draftStyles.formLabel}>
                            {vi
                              ? "Giao dịch đính kèm ghi nhận"
                              : "Linked transactions for note"}
                          </span>
                          {knownTransactionIds.map((txId) => (
                            <label key={txId} className={draftStyles.checkboxLabel}>
                              <input
                                type="checkbox"
                                checked={selectedTxIds.includes(txId)}
                                onChange={(e) => {
                                  setSelectedTxIds((prev) =>
                                    e.target.checked
                                      ? [...prev, txId]
                                      : prev.filter((id) => id !== txId),
                                  );
                                }}
                              />
                              <span className={draftStyles.mono}>{txId}</span>
                            </label>
                          ))}
                        </div>
                      ) : null}

                      <div className={draftStyles.formField}>
                        <label className={draftStyles.formLabel} htmlFor="case-proposed-conclusion">
                          {vi ? "Đề xuất kết luận" : "Proposed conclusion"}
                        </label>
                        <select
                          id="case-proposed-conclusion"
                          className={draftStyles.select}
                          value={proposedConclusion}
                          onChange={(e) =>
                            setProposedConclusion(
                              e.target.value as WorkspaceCaseConclusion,
                            )
                          }
                        >
                          {CONCLUSIONS.map((c) => (
                            <option key={c} value={c}>
                              {getConclusionLabel(c, vi)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.secondaryButton}
                          disabled={isMutating || !findings.trim()}
                          onClick={() => setPendingConfirm({ kind: "note" })}
                        >
                          {vi ? "Lưu ghi nhận" : "Save findings"}
                        </button>
                        <button
                          type="button"
                          className={draftStyles.primaryButton}
                          disabled={isMutating || !findings.trim()}
                          onClick={() => setPendingConfirm({ kind: "report" })}
                        >
                          {vi ? "Gửi báo cáo" : "Submit report"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {canOperatorReview ? (
                    <div className={draftStyles.sectionCard}>
                      <h3 className={draftStyles.sectionTitle}>
                        {vi ? "Operator xét duyệt báo cáo" : "Operator review"}
                      </h3>
                      <div className={draftStyles.editorGrid}>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-review-conclusion">
                            {vi ? "Kết luận chính thức (khi duyệt)" : "Final conclusion (on approve)"}
                          </label>
                          <select
                            id="case-review-conclusion"
                            className={draftStyles.select}
                            value={reviewConclusion}
                            onChange={(e) =>
                              setReviewConclusion(
                                e.target.value as WorkspaceCaseConclusion,
                              )
                            }
                          >
                            {CONCLUSIONS.map((c) => (
                              <option key={c} value={c}>
                                {getConclusionLabel(c, vi)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-review-note">
                            {vi ? "Ghi chú xét duyệt (bắt buộc)" : "Review note (required)"}
                          </label>
                          <input
                            id="case-review-note"
                            className={draftStyles.input}
                            maxLength={MAX_CASE_NOTE_LENGTH}
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.dangerButton}
                          disabled={isMutating || !reviewNote.trim()}
                          onClick={() => setPendingConfirm({ kind: "review_reject" })}
                        >
                          {vi ? "Yêu cầu bổ sung" : "Request additional work"}
                        </button>
                        <button
                          type="button"
                          className={draftStyles.primaryButton}
                          disabled={isMutating || !reviewNote.trim()}
                          onClick={() => setPendingConfirm({ kind: "review_approve" })}
                        >
                          {vi ? "Duyệt & đóng hồ sơ" : "Approve & close"}
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi ? "Báo cáo điều tra đã gửi" : "Submitted reports"}
                    </h3>
                    {reports.length === 0 ? (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Chưa có báo cáo nào." : "No reports submitted yet."}
                      </div>
                    ) : (
                      <ul className={draftStyles.rulesList}>
                        {reports.map((rep) => (
                          <li key={rep.id} className={draftStyles.ruleCard}>
                            <div className={draftStyles.ruleHeader}>
                              <strong>
                                {vi ? `Báo cáo #${rep.number}` : `Report #${rep.number}`}
                              </strong>
                              <span>{formatDateTime(rep.submittedAt, vi)}</span>
                            </div>
                            <div className={draftStyles.mutedText}>
                              {vi ? "Thực hiện bởi" : "Submitted by"}:{" "}
                              {formatActor(rep.submittedBy)} ·{" "}
                              {getConclusionLabel(rep.proposedConclusion, vi)}
                            </div>
                            <p className={draftStyles.fieldDesc}>{rep.findings}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className={draftStyles.sectionCard}>
                    <h3 className={draftStyles.sectionTitle}>
                      {vi ? "Lịch sử hồ sơ" : "Case history"}
                    </h3>
                    {history.length === 0 ? (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Chưa có sự kiện nào." : "No history events yet."}
                      </div>
                    ) : (
                      <div className={draftStyles.tableWrap}>
                        <table className={draftStyles.table}>
                          <thead>
                            <tr>
                              <th>{vi ? "Sự kiện" : "Event"}</th>
                              <th>{vi ? "Thực hiện bởi" : "Actor"}</th>
                              <th>{vi ? "Ngày / giờ" : "Occurred at"}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {history.map((ev) => (
                              <tr key={ev.id}>
                                <td>
                                  <strong>{getActionLabel(ev.action, vi)}</strong>{" "}
                                  (v{ev.version})
                                  {ev.note ? (
                                    <div className={draftStyles.fieldDesc}>
                                      {ev.note}
                                    </div>
                                  ) : null}
                                </td>
                                <td>{formatActor(ev.actor)}</td>
                                <td>{formatDateTime(ev.occurredAt, vi)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {txDrawerId ? (
        <div
          className={draftStyles.releaseBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeTxDrawer();
          }}
        >
          <div
            ref={txDrawerRef}
            className={draftStyles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="case-tx-drawer-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="case-tx-drawer-title" className={draftStyles.sectionTitle}>
                {vi ? "Giao dịch theo hồ sơ" : "Case transaction evidence"}
              </h2>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={closeTxDrawer}
              >
                <X size={15} aria-hidden="true" />
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
            <div className={draftStyles.releaseDialogBody}>
              {txLoading ? (
                <div className={draftStyles.mutedText}>
                  {vi ? "Đang tải giao dịch..." : "Loading transaction..."}
                </div>
              ) : txError ? (
                <div className={draftStyles.bannerError} role="alert">
                  {txError}
                </div>
              ) : txData ? (
                <>
                  <dl className={draftStyles.receiptDl}>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã giao dịch" : "Transaction ID"}</dt>
                      <dd className={draftStyles.mono}>{txData.id}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Kênh" : "Channel"}</dt>
                      <dd>{txData.channel}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Phát sinh" : "Occurred at"}</dt>
                      <dd>{formatDateTime(txData.occurredAt, vi)}</dd>
                    </div>
                  </dl>
                  <div className={draftStyles.tableWrap}>
                    <table className={draftStyles.table}>
                      <thead>
                        <tr>
                          <th>{vi ? "Trường" : "Field"}</th>
                          <th>{vi ? "Giá trị" : "Value"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(txData.values).map(([k, v]) => (
                          <tr key={k}>
                            <td className={draftStyles.mono}>{k}</td>
                            <td className={draftStyles.mono}>
                              {v === "[REDACTED]"
                                ? vi
                                  ? "[Đã che dữ liệu nhạy cảm]"
                                  : "[REDACTED]"
                                : String(v ?? "")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ActionConfirmDialog
        open={Boolean(confirmDialogMeta)}
        titleId="case-action-confirm-title"
        descId="case-action-confirm-desc"
        title={confirmDialogMeta?.title ?? ""}
        prompt={confirmDialogMeta?.prompt ?? ""}
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={confirmDialogMeta?.confirmLabel ?? ""}
        confirmingLabel={vi ? "Đang xử lý..." : "Processing..."}
        isSubmitting={isMutating}
        tone={confirmDialogMeta?.tone ?? "primary"}
        initialFocus="cancel"
        onCancel={() => {
          if (!isMutating) setPendingConfirm(null);
        }}
        onConfirm={() => void handleConfirmAction()}
      />
    </div>
  );
}
