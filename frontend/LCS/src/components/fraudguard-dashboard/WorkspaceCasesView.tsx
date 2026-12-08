"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Paperclip, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  assignWorkspaceCase,
  downloadWorkspaceCaseCsv,
  downloadWorkspaceCaseReportAttachment,
  fetchWorkspaceCaseAlerts,
  fetchWorkspaceCaseDetail,
  fetchWorkspaceCaseHistory,
  fetchWorkspaceCaseInvestigators,
  fetchWorkspaceCaseReports,
  fetchWorkspaceCases,
  fetchWorkspaceCaseTransactionDetail,
  fetchWorkspacePersonnel,
  isWorkspaceServiceError,
  MAX_CASE_FINDINGS_LENGTH,
  MAX_CASE_NOTE_LENGTH,
  revealWorkspaceCaseTransactionFields,
  reviewWorkspaceCase,
  saveWorkspaceCaseNote,
  startWorkspaceCase,
  submitWorkspaceCaseReport,
  validateWorkspaceCaseReportAttachmentFile,
} from "@/services/workspaces";
import type {
  WorkspaceCaseAssignPayload,
  WorkspaceCaseConclusion,
  WorkspaceCaseHistoryEvent,
  WorkspaceCaseInvestigator,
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
  WorkspaceTransactionRevealPayload,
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
  readonly initialSelectedCaseNonce?: number;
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
  readonly loadCaseInvestigators?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceCaseInvestigator[]>;
  readonly loadCaseAlerts?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceDetectionAlert[]>;
  readonly loadCaseTransaction?: (
    caseId: string,
    transactionId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceTransactionDetail>;
  readonly revealCaseTransaction?: (
    caseId: string,
    transactionId: string,
    payload: WorkspaceTransactionRevealPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<Readonly<Record<string, unknown>>>;
  readonly exportCaseCsv?: (
    caseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<{ readonly blob: Blob; readonly filename: string }>;
  readonly downloadReportAttachment?: (
    caseId: string,
    reportId: string,
    preferredFileName?: string | null,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<{ readonly blob: Blob; readonly filename: string }>;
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
    options?: { readonly file?: File | null; readonly signal?: AbortSignal },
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
  initialSelectedCaseNonce = 0,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadCases = fetchWorkspaceCases,
  loadCaseDetail = fetchWorkspaceCaseDetail,
  loadCaseReports = fetchWorkspaceCaseReports,
  loadCaseHistory = fetchWorkspaceCaseHistory,
  loadPersonnel = fetchWorkspacePersonnel,
  loadCaseInvestigators = fetchWorkspaceCaseInvestigators,
  loadCaseAlerts = fetchWorkspaceCaseAlerts,
  loadCaseTransaction = fetchWorkspaceCaseTransactionDetail,
  revealCaseTransaction = revealWorkspaceCaseTransactionFields,
  exportCaseCsv = downloadWorkspaceCaseCsv,
  downloadReportAttachment = downloadWorkspaceCaseReportAttachment,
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
  const [investigators, setInvestigators] = useState<readonly WorkspaceCaseInvestigator[]>([]);
  const [investigatorsLoading, setInvestigatorsLoading] = useState(false);
  const [investigatorsError, setInvestigatorsError] = useState("");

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
  const [selectedRevealFields, setSelectedRevealFields] = useState<readonly string[]>([]);
  const [revealedValues, setRevealedValues] = useState<Record<string, unknown> | null>(null);
  const [revealError, setRevealError] = useState("");
  const [isRevealing, setIsRevealing] = useState(false);

  // Form states
  const [assignInvestigatorId, setAssignInvestigatorId] = useState("");
  const [assignNote, setAssignNote] = useState("");
  const [startNote, setStartNote] = useState("");
  const [findings, setFindings] = useState("");
  const [selectedTxIds, setSelectedTxIds] = useState<readonly string[]>([]);
  const [proposedConclusion, setProposedConclusion] =
    useState<WorkspaceCaseConclusion>("CONFIRMED_FRAUD");
  const [selectedReportFile, setSelectedReportFile] = useState<File | null>(null);
  const [reportFileError, setReportFileError] = useState("");
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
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
    | { readonly kind: "reveal_tx" }
  >(null);
  const [isMutating, setIsMutating] = useState(false);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const txAbortRef = useRef<AbortController | null>(null);
  const revealAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const txSeqRef = useRef(0);
  const revealSeqRef = useRef(0);
  const isMutatingRef = useRef(false);
  const findingsRef = useRef(findings);
  findingsRef.current = findings;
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
    revealAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    detailSeqRef.current += 1;
    txSeqRef.current += 1;
    revealSeqRef.current += 1;
    isMutatingRef.current = false;
    setSelectedCaseId(null);
    setCaseDetail(null);
    setReports([]);
    setHistory([]);
    setLinkedAlerts([]);
    setInvestigators([]);
    setInvestigatorsLoading(false);
    setInvestigatorsError("");
    setDetailError("");
    setDetailLoading(false);
    setTxDrawerId(null);
    setTxData(null);
    setTxError("");
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setIsRevealing(false);
    setSelectedReportFile(null);
    setReportFileError("");
    setActionError("");
    setActionConflict(false);
    setActionSuccess("");
    setPendingConfirm(null);
    setIsMutating(false);
  }, []);

  const closeTxDrawer = useCallback(() => {
    txAbortRef.current?.abort();
    revealAbortRef.current?.abort();
    txSeqRef.current += 1;
    revealSeqRef.current += 1;
    setTxDrawerId(null);
    setTxData(null);
    setTxError("");
    setTxLoading(false);
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setIsRevealing(false);
  }, []);

  const detailDialogRef = useDialogFocus(
    Boolean(selectedCaseId),
    closeDetailModal,
  );
  const txDrawerRef = useDialogFocus(Boolean(txDrawerId), closeTxDrawer);

  const lastHandledOpenRef = useRef<{ id: string | null; nonce: number }>({
    id: initialSelectedCaseId,
    nonce: initialSelectedCaseNonce,
  });

  useEffect(() => {
    if (!initialSelectedCaseId) return;
    const prev = lastHandledOpenRef.current;
    if (
      prev.id !== initialSelectedCaseId ||
      prev.nonce !== initialSelectedCaseNonce
    ) {
      lastHandledOpenRef.current = {
        id: initialSelectedCaseId,
        nonce: initialSelectedCaseNonce,
      };
      setSelectedCaseId(initialSelectedCaseId);
    }
  }, [initialSelectedCaseId, initialSelectedCaseNonce]);

  useEffect(() => {
    // Clear memory-only revealed values and drafts when switching account.
    revealAbortRef.current?.abort();
    revealSeqRef.current += 1;
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setIsRevealing(false);
    setSelectedReportFile(null);
    setReportFileError("");
  }, [currentAccountId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      listAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      txAbortRef.current?.abort();
      revealAbortRef.current?.abort();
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

    if (workspaceId && viewerRole === "SME_ADMIN") {
      void loadPersonnel(workspaceId, { signal: controller.signal })
        .then((res) => {
          if (!mountedRef.current || controller.signal.aborted) return;
          setPersonnel(res);
        })
        .catch(() => {
          // Optional actor-name enrichment for SME Admin.
        });
    }

    return () => {
      controller.abort();
    };
  }, [page, listNonce, workspaceId, viewerRole, loadCases, loadPersonnel, handleAuth, vi]);

  useEffect(() => {
    if (!selectedCaseId) return;
    detailAbortRef.current?.abort();
    revealAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    revealSeqRef.current += 1;
    const targetCaseId = selectedCaseId;

    setDetailLoading(true);
    setDetailError("");
    setCaseDetail(null);
    setReports([]);
    setHistory([]);
    setLinkedAlerts([]);
    setInvestigators([]);
    setInvestigatorsLoading(false);
    setInvestigatorsError("");
    setSelectedRevealFields([]);
    setRevealedValues(null);
    setRevealError("");
    setIsRevealing(false);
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

        if (loadedReports.length > 0 && !findingsRef.current.trim()) {
          setProposedConclusion(loadedReports[0].proposedConclusion);
        }

        void loadCaseAlerts(targetCaseId, { signal: controller.signal })
          .then((alerts) => {
            if (
              !mountedRef.current ||
              controller.signal.aborted ||
              detailSeqRef.current !== seq ||
              activeCaseIdRef.current !== targetCaseId
            ) {
              return;
            }
            setLinkedAlerts(alerts);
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
            if (handleAuth(cause)) return;
            if (
              isWorkspaceServiceError(cause) &&
              (cause.status === 403 || cause.status === 404)
            ) {
              setLinkedAlerts([]);
              setCaseDetail(null);
              setDetailError(
                vi
                  ? "Bạn không còn quyền truy cập hồ sơ này (có thể hồ sơ vừa được phân công lại)."
                  : "You no longer have access to this case (it may have been reassigned).",
              );
            }
          });

        if (
          viewerRole === "OPERATOR" &&
          (loadedCase.status === "OPEN" || loadedCase.status === "INVESTIGATING")
        ) {
          setInvestigatorsLoading(true);
          setInvestigatorsError("");
          void loadCaseInvestigators(targetCaseId, { signal: controller.signal })
            .then((list) => {
              if (
                !mountedRef.current ||
                controller.signal.aborted ||
                detailSeqRef.current !== seq ||
                activeCaseIdRef.current !== targetCaseId
              ) {
                return;
              }
              setInvestigators(list);
              setInvestigatorsLoading(false);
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
              setInvestigatorsLoading(false);
              if (handleAuth(cause)) return;
              setInvestigatorsError(
                cause instanceof Error
                  ? cause.message
                  : vi
                    ? "Không thể tải danh sách Investigator."
                    : "Could not load case investigators.",
              );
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
        if (
          isWorkspaceServiceError(cause) &&
          (cause.status === 403 || cause.status === 404)
        ) {
          setCaseDetail(null);
          setLinkedAlerts([]);
          setDetailError(
            vi
              ? "Hồ sơ không tồn tại hoặc bạn không còn quyền truy cập."
              : "Case not found or you no longer have access.",
          );
          return;
        }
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
    loadCaseAlerts,
    loadCaseInvestigators,
    handleAuth,
    vi,
  ]);

  const openTransactionDrawer = useCallback(
    (transactionId: string) => {
      if (!caseDetail) return;
      txAbortRef.current?.abort();
      revealAbortRef.current?.abort();
      const controller = new AbortController();
      txAbortRef.current = controller;
      const seq = txSeqRef.current + 1;
      txSeqRef.current = seq;
      revealSeqRef.current += 1;

      setTxDrawerId(transactionId);
      setTxData(null);
      setTxError("");
      setTxLoading(true);
      setSelectedRevealFields([]);
      setRevealedValues(null);
      setRevealError("");
      setIsRevealing(false);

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
          if (
            isWorkspaceServiceError(cause) &&
            (cause.status === 403 || cause.status === 404)
          ) {
            setTxError(
              vi
                ? "Bạn không có quyền xem giao dịch này hoặc hồ sơ đã được phân công lại."
                : "You do not have access to this transaction or the case was reassigned.",
            );
            return;
          }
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
    for (const inv of investigators) {
      map.set(inv.id, inv.displayName);
    }
    return map;
  }, [personnel, investigators]);

  const formatActor = useCallback(
    (id: string | null): string => {
      if (!id) return vi ? "Chưa phân công" : "Unassigned";
      return actorNameMap.get(id) ?? id;
    },
    [actorNameMap, vi],
  );

  const redactedTxFields = useMemo(() => {
    if (!txData) return [] as string[];
    return Object.entries(txData.values)
      .filter(([, val]) => val === "[REDACTED]")
      .map(([key]) => key);
  }, [txData]);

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
          selectedReportFile
            ? { file: selectedReportFile, signal: controller.signal }
            : { signal: controller.signal },
        );
        setFindings("");
        setSelectedReportFile(null);
        setReportFileError("");
      } else if (actionKind === "reveal_tx") {
        if (!txData || selectedRevealFields.length === 0) {
          setPendingConfirm(null);
          return;
        }
        revealAbortRef.current?.abort();
        const revController = new AbortController();
        revealAbortRef.current = revController;
        const revSeq = revealSeqRef.current + 1;
        revealSeqRef.current = revSeq;
        setIsRevealing(true);
        setRevealError("");
        try {
          const revealed = await revealCaseTransaction(
            targetCaseId,
            txData.id,
            { fields: selectedRevealFields },
            { signal: revController.signal },
          );
          if (
            !mountedRef.current ||
            revController.signal.aborted ||
            revealSeqRef.current !== revSeq ||
            activeCaseIdRef.current !== targetCaseId
          ) {
            return;
          }
          setRevealedValues((prev) => ({ ...(prev ?? {}), ...revealed }));
          setPendingConfirm(null);
        } catch (revCause) {
          if (
            !mountedRef.current ||
            revController.signal.aborted ||
            revealSeqRef.current !== revSeq
          ) {
            return;
          }
          setPendingConfirm(null);
          if (handleAuth(revCause)) return;
          setRevealError(
            revCause instanceof Error
              ? revCause.message
              : vi
                ? "Không thể giải mật trường nhạy cảm."
                : "Could not reveal sensitive fields.",
          );
        } finally {
          if (mountedRef.current && revealSeqRef.current === revSeq) {
            setIsRevealing(false);
          }
        }
        return;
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
      case "reveal_tx":
        return {
          title: vi ? "Xác nhận giải mật trường nhạy cảm" : "Confirm revealing sensitive fields",
          prompt: vi
            ? `Hệ thống sẽ ghi nhận sự kiện xem các trường: ${selectedRevealFields.join(", ")}. Giá trị chỉ giữ trong bộ nhớ khi hộp thoại này đang mở.`
            : `Viewing ${selectedRevealFields.join(", ")} will be audited. Values are kept in memory only while this dialog is open.`,
          confirmLabel: vi ? "Giải mật" : "Reveal",
          tone: "primary" as const,
        };
    }
  })();

  const triggerBrowserBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCaseCsv = async () => {
    if (!caseDetail || isExportingCsv) return;
    setIsExportingCsv(true);
    setActionError("");
    try {
      const { blob, filename } = await exportCaseCsv(caseDetail.id);
      if (!mountedRef.current) return;
      triggerBrowserBlobDownload(blob, filename);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (handleAuth(cause)) return;
      setActionError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể xuất CSV hồ sơ."
            : "Could not export case CSV.",
      );
    } finally {
      if (mountedRef.current) setIsExportingCsv(false);
    }
  };

  const handleDownloadReportAttachment = async (
    reportId: string,
    fileName: string,
  ) => {
    if (!caseDetail || downloadingAttachmentId) return;
    setDownloadingAttachmentId(reportId);
    setActionError("");
    try {
      const { blob, filename } = await downloadReportAttachment(
        caseDetail.id,
        reportId,
        fileName,
      );
      if (!mountedRef.current) return;
      triggerBrowserBlobDownload(blob, filename);
    } catch (cause) {
      if (!mountedRef.current) return;
      if (handleAuth(cause)) return;
      setActionError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tải tệp đính kèm của báo cáo."
            : "Could not download report attachment.",
      );
    } finally {
      if (mountedRef.current) setDownloadingAttachmentId(null);
    }
  };

  return (
    <div className={subStyles.container} data-testid="workspace-cases-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {viewerRole === "INVESTIGATOR"
              ? vi
                ? "Hồ sơ của tôi"
                : "My cases"
              : vi
                ? "Hồ sơ điều tra"
                : "Investigation cases"}
          </h1>
          <p className={subStyles.subtitle}>
            {viewerRole === "INVESTIGATOR"
              ? vi
                ? "Danh sách hồ sơ điều tra được phân công cho bạn."
                : "Investigation cases assigned to you."
              : vi
                ? "Theo dõi hồ sơ điều tra được tạo từ cảnh báo AI, phân công và xét duyệt kết luận."
                : "Track AI-alert investigation cases, assignments, reports, and review closures."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setListNonce((prev) => prev + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {vi ? "Làm mới" : "Refresh"}
          </button>
        </div>
      </div>

      <section className={draftStyles.sectionCard}>
        {listLoading && !casesData ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Đang tải danh sách hồ sơ..." : "Loading cases..."}
          </div>
        ) : null}

        {listError ? (
          <div className={draftStyles.sectionBody}>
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
          </div>
        ) : null}

        {casesData && casesData.items.length === 0 ? (
          <div className={draftStyles.stateBox}>
            <strong>
              {vi ? "Chưa có hồ sơ điều tra nào." : "No investigation cases found."}
            </strong>
            <span className={draftStyles.fieldHint}>
              {viewerRole === "INVESTIGATOR"
                ? vi
                  ? "Khi Operator phân công hồ sơ cho bạn, danh sách sẽ hiển thị tại đây."
                  : "Cases assigned to you by an Operator will appear here."
                : vi
                  ? "Hồ sơ điều tra sẽ xuất hiện sau khi Operator mở hồ sơ từ cảnh báo AI."
                  : "Investigation cases appear here once an Operator opens a case from AI alerts."}
            </span>
          </div>
        ) : null}

        {casesData && casesData.items.length > 0 ? (
          <>
            <div className={draftStyles.tableWrap}>
              <table className={draftStyles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "STT" : "#"}</th>
                    <th>{vi ? "Tên hồ sơ" : "Case title"}</th>
                    <th>{vi ? "Trạng thái" : "Status"}</th>
                    <th>{vi ? "Người phụ trách" : "Assignee"}</th>
                    <th>{vi ? "Kết luận" : "Conclusion"}</th>
                    <th>{vi ? "Cập nhật lúc" : "Updated at"}</th>
                    <th>{vi ? "Thao tác" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {casesData.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        {casesData.page * (casesData.size || CASES_PAGE_SIZE) +
                          idx +
                          1}
                      </td>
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
              <div className={subStyles.formActions}>
                {caseDetail ? (
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    disabled={isExportingCsv}
                    onClick={() => void handleExportCaseCsv()}
                  >
                    <Download size={15} aria-hidden="true" />
                    {isExportingCsv
                      ? vi
                        ? "Đang xuất CSV..."
                        : "Exporting CSV..."
                      : vi
                        ? "Xuất CSV"
                        : "Export CSV"}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  onClick={closeDetailModal}
                >
                  <X size={15} aria-hidden="true" />
                  {vi ? "Đóng" : "Close"}
                </button>
              </div>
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
                      {investigatorsError ? (
                        <div className={draftStyles.bannerError} role="alert">
                          {investigatorsError}
                        </div>
                      ) : null}
                      <div className={draftStyles.editorGrid}>
                        <div className={draftStyles.formField}>
                          <label className={draftStyles.formLabel} htmlFor="case-assign-investigator">
                            {vi ? "Chọn Investigator đủ điều kiện" : "Eligible Investigator"}
                          </label>
                          <select
                            id="case-assign-investigator"
                            className={draftStyles.select}
                            disabled={investigatorsLoading || investigators.length === 0}
                            value={assignInvestigatorId}
                            onChange={(e) => setAssignInvestigatorId(e.target.value)}
                          >
                            <option value="">
                              {investigatorsLoading
                                ? vi
                                  ? "Đang tải danh sách Investigator..."
                                  : "Loading Investigators..."
                                : investigators.length === 0
                                  ? vi
                                    ? "Chưa có Investigator đủ điều kiện"
                                    : "No eligible Investigators available"
                                  : vi
                                    ? "-- Chọn Investigator --"
                                    : "-- Select Investigator --"}
                            </option>
                            {investigators.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                {inv.displayName}
                              </option>
                            ))}
                          </select>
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
                    {linkedAlerts.length > 0 ? (
                      <ul className={draftStyles.rulesList}>
                        {linkedAlerts.map((alert) => (
                          <li key={alert.id} className={draftStyles.ruleCard}>
                            <div className={draftStyles.ruleHeader}>
                              <span className={draftStyles.mono}>{alert.id}</span>
                              <span>
                                {alert.source} · {formatDateTime(alert.createdAt, vi)}
                              </span>
                            </div>
                            <div className={draftStyles.mutedText}>
                              {vi ? "Giao dịch" : "Transaction"}:{" "}
                              <span className={draftStyles.mono}>{alert.transactionId}</span>
                            </div>
                            {viewerRole !== "SME_ADMIN" ? (
                              <div className={subStyles.formActions}>
                                <button
                                  type="button"
                                  className={draftStyles.secondaryButton}
                                  onClick={() => openTransactionDrawer(alert.transactionId)}
                                >
                                  {vi ? "Xem giao dịch" : "Inspect transaction"}
                                </button>
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className={draftStyles.mutedText}>
                        {vi ? "Mã cảnh báo liên kết" : "Linked alert IDs"}:{" "}
                        <span className={draftStyles.mono}>
                          {caseDetail.alertIds.join(", ")}
                        </span>
                      </div>
                    )}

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

                      <div className={draftStyles.formField}>
                        <label className={draftStyles.formLabel} htmlFor="case-report-attachment">
                          {vi
                            ? "Tệp minh chứng đính kèm khi gửi báo cáo (tùy chọn, PDF/DOCX/TXT/PNG/JPEG, tối đa 2 MiB)"
                            : "Report attachment (optional, PDF/DOCX/TXT/PNG/JPEG, max 2 MiB)"}
                        </label>
                        <input
                          id="case-report-attachment"
                          type="file"
                          accept=".pdf,.docx,.txt,.png,.jpg,.jpeg"
                          className={draftStyles.input}
                          onChange={(e) => {
                            const file = e.target.files?.[0] ?? null;
                            if (!file) {
                              setSelectedReportFile(null);
                              setReportFileError("");
                              return;
                            }
                            const check = validateWorkspaceCaseReportAttachmentFile(file);
                            if (!check.ok) {
                              setSelectedReportFile(null);
                              setReportFileError(check.detail);
                              e.target.value = "";
                              return;
                            }
                            setReportFileError("");
                            setSelectedReportFile(file);
                          }}
                        />
                        {selectedReportFile ? (
                          <div className={draftStyles.mutedText}>
                            <Paperclip size={13} aria-hidden="true" />{" "}
                            {selectedReportFile.name} ({Math.max(1, Math.round(selectedReportFile.size / 1024))} KB){" "}
                            <button
                              type="button"
                              className={draftStyles.secondaryButton}
                              onClick={() => {
                                setSelectedReportFile(null);
                                setReportFileError("");
                              }}
                            >
                              {vi ? "Bỏ tệp" : "Remove file"}
                            </button>
                          </div>
                        ) : null}
                        {reportFileError ? (
                          <div className={draftStyles.bannerError} role="alert">
                            {reportFileError}
                          </div>
                        ) : null}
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
                          disabled={isMutating || !findings.trim() || Boolean(reportFileError)}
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
                            {rep.attachment ? (
                              <div className={subStyles.formActions}>
                                <span className={draftStyles.mutedText}>
                                  <FileText size={13} aria-hidden="true" />{" "}
                                  {rep.attachment.fileName} (
                                  {Math.max(1, Math.round(rep.attachment.byteSize / 1024))} KB)
                                </span>
                                <button
                                  type="button"
                                  className={draftStyles.secondaryButton}
                                  disabled={downloadingAttachmentId === rep.id}
                                  onClick={() =>
                                    void handleDownloadReportAttachment(
                                      rep.id,
                                      rep.attachment!.fileName,
                                    )
                                  }
                                >
                                  <Download size={14} aria-hidden="true" />
                                  {downloadingAttachmentId === rep.id
                                    ? vi
                                      ? "Đang tải..."
                                      : "Downloading..."
                                    : vi
                                      ? "Tải tệp đính kèm"
                                      : "Download attachment"}
                                </button>
                              </div>
                            ) : null}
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
                        {Object.entries(txData.values).map(([k, v]) => {
                          const hasRevealed =
                            revealedValues !== null &&
                            Object.prototype.hasOwnProperty.call(revealedValues, k);
                          const displayValue = hasRevealed
                            ? String(revealedValues[k] ?? "")
                            : v === "[REDACTED]"
                              ? vi
                                ? "[Đã che dữ liệu nhạy cảm]"
                                : "[REDACTED]"
                              : String(v ?? "");
                          return (
                            <tr key={k}>
                              <td className={draftStyles.mono}>{k}</td>
                              <td className={draftStyles.mono}>{displayValue}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {revealError ? (
                    <div className={draftStyles.bannerError} role="alert">
                      {revealError}
                    </div>
                  ) : null}
                  {redactedTxFields.length > 0 ? (
                    <div className={draftStyles.sectionCard}>
                      <div className={draftStyles.mutedText}>
                        <ShieldAlert size={14} aria-hidden="true" />{" "}
                        {vi
                          ? "Chọn các trường nhạy cảm cần giải mật (máy chủ kiểm tra quyền trường dữ liệu)."
                          : "Select sensitive fields to reveal (server verifies field permissions)."}
                      </div>
                      <div className={subStyles.formActions}>
                        {redactedTxFields.map((fname) => (
                          <label key={fname} className={draftStyles.checkboxLabel}>
                            <input
                              type="checkbox"
                              checked={selectedRevealFields.includes(fname)}
                              onChange={(e) => {
                                setSelectedRevealFields((prev) =>
                                  e.target.checked
                                    ? [...prev, fname]
                                    : prev.filter((item) => item !== fname),
                                );
                              }}
                            />
                            <span className={draftStyles.mono}>{fname}</span>
                          </label>
                        ))}
                      </div>
                      <div className={subStyles.formActions}>
                        <button
                          type="button"
                          className={draftStyles.secondaryButton}
                          disabled={isRevealing || selectedRevealFields.length === 0}
                          onClick={() => setPendingConfirm({ kind: "reveal_tx" })}
                        >
                          {isRevealing
                            ? vi
                              ? "Đang giải mật..."
                              : "Revealing..."
                            : vi
                              ? "Giải mật trường đã chọn"
                              : "Reveal sensitive fields"}
                        </button>
                      </div>
                    </div>
                  ) : null}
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
