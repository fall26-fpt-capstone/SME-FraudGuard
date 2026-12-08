"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { fetchPlanOfferPage, type PlanOffer } from "@/services/plan-offers";
import {
  activateWorkspace,
  allocateWorkspaceInitialPlan,
  classifyWorkspaceInitialPlanNotFound,
  fetchSubscriptionCurrent,
  fetchWorkspaceInitialPlan,
  isWorkspaceServiceError,
} from "@/services/workspaces";
import type {
  WorkspaceActivationPayload,
  WorkspaceBillingPeriod,
  WorkspaceHandoverStatus,
  WorkspaceInitialPlanAllocatePayload,
  WorkspaceInitialPlanAllocation,
  WorkspaceSubscriptionCurrent,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import type { HandoverViewerRole } from "./WorkspaceHandoverPanel";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface WorkspaceInitialPlanAndActivationPanelProps {
  readonly workspaceId: string;
  readonly viewerRole: HandoverViewerRole;
  readonly handoverStatus: WorkspaceHandoverStatus | null;
  readonly onReloadHandover: () => void;
  readonly onHandoverUpdated: (status: WorkspaceHandoverStatus) => void;
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly loadInitialPlan?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInitialPlanAllocation>;
  readonly saveInitialPlan?: (
    workspaceId: string,
    payload: WorkspaceInitialPlanAllocatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceInitialPlanAllocation>;
  readonly loadPlanOffers?: (signal?: AbortSignal) => Promise<readonly PlanOffer[]>;
  readonly loadSubscriptionCurrent?: (options?: {
    readonly signal?: AbortSignal;
  }) => Promise<WorkspaceSubscriptionCurrent>;
  readonly submitActivation?: (
    workspaceId: string,
    payload: WorkspaceActivationPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHandoverStatus>;
}

async function fetchAllActivePlanOffers(
  signal?: AbortSignal,
): Promise<readonly PlanOffer[]> {
  const first = await fetchPlanOfferPage(
    { search: "", planType: "", available: "true", page: 0 },
    signal,
  );
  const items = [...first.items];
  for (let page = 1; page < first.totalPages; page += 1) {
    const next = await fetchPlanOfferPage(
      { search: "", planType: "", available: "true", page },
      signal,
    );
    items.push(...next.items);
  }
  return items;
}

function formatDateTime(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa có" : "Not set";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatPeriodLabel(
  planType: "FREE" | "SUBSCRIPTION",
  period: WorkspaceBillingPeriod | null,
  vi: boolean,
): string {
  if (planType === "FREE" || period === null) {
    return vi ? "Không áp dụng (Miễn phí)" : "Not applicable (Free)";
  }
  return period === "MONTH"
    ? vi
      ? "Theo tháng (MONTH)"
      : "Monthly (MONTH)"
    : vi
      ? "Theo năm (YEAR)"
      : "Annual (YEAR)";
}

export function WorkspaceInitialPlanAndActivationPanel({
  workspaceId,
  viewerRole,
  handoverStatus,
  onReloadHandover,
  onHandoverUpdated,
  onSessionExpired,
  onUnauthenticated,
  loadInitialPlan = fetchWorkspaceInitialPlan,
  saveInitialPlan = allocateWorkspaceInitialPlan,
  loadPlanOffers = fetchAllActivePlanOffers,
  loadSubscriptionCurrent = fetchSubscriptionCurrent,
  submitActivation = activateWorkspace,
}: WorkspaceInitialPlanAndActivationPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [allocation, setAllocation] =
    useState<WorkspaceInitialPlanAllocation | null>(null);
  const [notFoundKind, setNotFoundKind] = useState<
    "none" | "allocation_missing" | "unknown"
  >("none");
  const [initialLoading, setInitialLoading] = useState(false);
  const [initialError, setInitialError] = useState("");
  const [offers, setOffers] = useState<readonly PlanOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState("");
  const [subscriptionCurrent, setSubscriptionCurrent] =
    useState<WorkspaceSubscriptionCurrent | null>(null);
  const [currentLoading, setCurrentLoading] = useState(false);
  const [currentError, setCurrentError] = useState("");

  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [selectedPeriod, setSelectedPeriod] =
    useState<WorkspaceBillingPeriod>("MONTH");
  const [allocateConfirmOpen, setAllocateConfirmOpen] = useState(false);
  const [isAllocating, setIsAllocating] = useState(false);
  const [allocateError, setAllocateError] = useState("");
  const [allocateConflict, setAllocateConflict] = useState(false);
  const [allocateSuccess, setAllocateSuccess] = useState("");

  const [activateConfirmOpen, setActivateConfirmOpen] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [activateError, setActivateError] = useState("");
  const [activateNeedsReload, setActivateNeedsReload] = useState(false);
  const [activateSuccess, setActivateSuccess] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [conflictReloadedReview, setConflictReloadedReview] = useState(false);

  const loadAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const isAllocatingRef = useRef(false);
  const isActivatingRef = useRef(false);
  const isFormDirtyRef = useRef(false);
  const preserveSelectionOnReloadRef = useRef(false);
  const activeWorkspaceRef = useRef(workspaceId);
  activeWorkspaceRef.current = workspaceId;

  const isActivated = handoverStatus?.activatedAt != null;
  const canViewInitialPlan =
    viewerRole === "PLATFORM_ADMIN" || viewerRole === "SME_ADMIN";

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

  useEffect(() => {
    loadAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    loadSeqRef.current += 1;
    isAllocatingRef.current = false;
    isActivatingRef.current = false;
    isFormDirtyRef.current = false;
    preserveSelectionOnReloadRef.current = false;
    setAllocation(null);
    setNotFoundKind("none");
    setInitialLoading(false);
    setInitialError("");
    setOffers([]);
    setOffersLoading(false);
    setOffersError("");
    setSubscriptionCurrent(null);
    setCurrentLoading(false);
    setCurrentError("");
    setSelectedOfferId("");
    setSelectedPeriod("MONTH");
    setAllocateConfirmOpen(false);
    setIsAllocating(false);
    setAllocateError("");
    setAllocateConflict(false);
    setAllocateSuccess("");
    setConflictReloadedReview(false);
    setActivateConfirmOpen(false);
    setIsActivating(false);
    setActivateError("");
    setActivateNeedsReload(false);
    setActivateSuccess("");
  }, [workspaceId]);

  useEffect(() => {
    return () => {
      loadAbortRef.current?.abort();
      mutateAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!canViewInitialPlan) {
      return;
    }
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    const targetWs = workspaceId;

    setInitialLoading(true);
    setInitialError("");
    setNotFoundKind("none");

    void loadInitialPlan(targetWs, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          loadSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setAllocation(loaded);
        setInitialLoading(false);
        if (!isFormDirtyRef.current && !preserveSelectionOnReloadRef.current) {
          setSelectedOfferId(loaded.offerId);
          setSelectedPeriod(loaded.period ?? "MONTH");
        }
        preserveSelectionOnReloadRef.current = false;
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          loadSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setInitialLoading(false);
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 404) {
          setAllocation(null);
          setNotFoundKind(classifyWorkspaceInitialPlanNotFound(cause));
          preserveSelectionOnReloadRef.current = false;
          return;
        }
        setInitialError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải thông tin gói ban đầu."
              : "Could not load initial plan allocation.",
        );
      });

    if (viewerRole === "PLATFORM_ADMIN" && !isActivated) {
      setOffersLoading(true);
      setOffersError("");
      void loadPlanOffers(controller.signal)
        .then((list) => {
          if (
            controller.signal.aborted ||
            loadSeqRef.current !== seq ||
            activeWorkspaceRef.current !== targetWs
          ) {
            return;
          }
          const activeOffers = list.filter((item) => item.available);
          setOffers(activeOffers);
          setOffersLoading(false);
          setSelectedOfferId((prev) => {
            if (prev && activeOffers.some((o) => o.id === prev)) return prev;
            return activeOffers[0]?.id ?? "";
          });
        })
        .catch((cause) => {
          if (
            controller.signal.aborted ||
            loadSeqRef.current !== seq ||
            activeWorkspaceRef.current !== targetWs
          ) {
            return;
          }
          setOffersLoading(false);
          if (handleAuth(cause)) return;
          setOffersError(
            cause instanceof Error
              ? cause.message
              : vi
                ? "Không thể tải danh sách gói đang hoạt động."
                : "Could not load active plan offers.",
          );
        });
    }

    if (viewerRole === "SME_ADMIN") {
      setCurrentLoading(true);
      setCurrentError("");
      void loadSubscriptionCurrent({ signal: controller.signal })
        .then((current) => {
          if (
            controller.signal.aborted ||
            loadSeqRef.current !== seq ||
            activeWorkspaceRef.current !== targetWs
          ) {
            return;
          }
          setSubscriptionCurrent(current);
          setCurrentLoading(false);
        })
        .catch((cause) => {
          if (
            controller.signal.aborted ||
            loadSeqRef.current !== seq ||
            activeWorkspaceRef.current !== targetWs
          ) {
            return;
          }
          setCurrentLoading(false);
          if (handleAuth(cause)) return;
          setCurrentError(
            cause instanceof Error
              ? cause.message
              : vi
                ? "Không thể tải trạng thái gói hiện tại."
                : "Could not load current subscription state.",
          );
        });
    }

    return () => {
      controller.abort();
    };
  }, [
    workspaceId,
    viewerRole,
    canViewInitialPlan,
    isActivated,
    reloadNonce,
    loadInitialPlan,
    loadPlanOffers,
    loadSubscriptionCurrent,
    handleAuth,
    vi,
  ]);

  const selectedOffer = useMemo(
    () => offers.find((offer) => offer.id === selectedOfferId) ?? null,
    [offers, selectedOfferId],
  );

  const handleReloadAll = useCallback(() => {
    const reloadingAfterConflict = allocateConflict;
    if (reloadingAfterConflict || isFormDirtyRef.current) {
      preserveSelectionOnReloadRef.current = true;
    }
    setAllocateError("");
    setAllocateConflict(false);
    setConflictReloadedReview(reloadingAfterConflict);
    setActivateNeedsReload(false);
    setReloadNonce((prev) => prev + 1);
    onReloadHandover();
  }, [allocateConflict, onReloadHandover]);

  const handleSyncFormWithServer = useCallback(() => {
    isFormDirtyRef.current = false;
    preserveSelectionOnReloadRef.current = false;
    setConflictReloadedReview(false);
    if (allocation) {
      setSelectedOfferId(allocation.offerId);
      setSelectedPeriod(allocation.period ?? "MONTH");
    } else if (offers.length > 0) {
      setSelectedOfferId(offers[0].id);
      setSelectedPeriod("MONTH");
    }
  }, [allocation, offers]);

  const handleConfirmAllocate = async () => {
    if (!selectedOffer || isAllocatingRef.current) return;
    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    isAllocatingRef.current = true;
    setIsAllocating(true);
    setAllocateError("");
    setAllocateConflict(false);
    setAllocateSuccess("");

    const targetWs = workspaceId;
    const payload: WorkspaceInitialPlanAllocatePayload = {
      ...(allocation !== null ? { version: allocation.version } : {}),
      offerId: selectedOffer.id,
      offerVersion: selectedOffer.version,
      period: selectedOffer.planType === "FREE" ? null : selectedPeriod,
    };

    try {
      const saved = await saveInitialPlan(targetWs, payload, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      setAllocateConfirmOpen(false);
      setAllocation(saved);
      setNotFoundKind("none");
      isFormDirtyRef.current = false;
      preserveSelectionOnReloadRef.current = false;
      setConflictReloadedReview(false);
      setAllocateSuccess(
        vi
          ? `Đã lưu gói ban đầu "${saved.offerName}" (v${saved.version}).`
          : `Saved initial plan "${saved.offerName}" (v${saved.version}).`,
      );
    } catch (cause) {
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      if (handleAuth(cause)) {
        setAllocateConfirmOpen(false);
        return;
      }
      setAllocateConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setAllocateConflict(true);
        setAllocateError(
          vi
            ? "Dữ liệu gói, phân bổ ban đầu hoặc trạng thái kích hoạt đã thay đổi (409). Lựa chọn hiện tại được giữ nguyên; hãy tải lại dữ liệu trước khi lưu lại."
            : "Offer, allocation, or activation state changed (409). Your selection is preserved; reload data before saving again.",
        );
      } else {
        setAllocateError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể lưu gói ban đầu."
              : "Could not save initial plan allocation.",
        );
      }
    } finally {
      if (activeWorkspaceRef.current === targetWs) {
        isAllocatingRef.current = false;
        setIsAllocating(false);
      }
    }
  };

  const canSmeActivate =
    viewerRole === "SME_ADMIN" &&
    !isActivated &&
    allocation !== null &&
    handoverStatus !== null &&
    handoverStatus.stage === "APPROVED" &&
    handoverStatus.releaseId !== null &&
    handoverStatus.approvedAt !== null;

  const handleConfirmActivate = async () => {
    if (
      !handoverStatus ||
      !handoverStatus.releaseId ||
      isActivatingRef.current
    ) {
      return;
    }

    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    isActivatingRef.current = true;
    setIsActivating(true);
    setActivateError("");
    setActivateNeedsReload(false);
    setActivateSuccess("");

    const targetWs = workspaceId;

    try {
      const updatedHandover = await submitActivation(
        targetWs,
        {
          version: handoverStatus.version,
          releaseId: handoverStatus.releaseId,
          accepted: true,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      setActivateConfirmOpen(false);
      onHandoverUpdated(updatedHandover);
      onReloadHandover();
      setReloadNonce((prev) => prev + 1);
      setActivateSuccess(
        vi
          ? "Đã kích hoạt doanh nghiệp thành công. Trạng thái bàn giao và quyền sử dụng đã được làm mới."
          : "Enterprise activated successfully. Handover status and entitlements have been refreshed.",
      );
    } catch (cause) {
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      if (handleAuth(cause)) {
        setActivateConfirmOpen(false);
        return;
      }
      setActivateConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setActivateNeedsReload(true);
        setActivateError(
          vi
            ? "Trạng thái bàn giao hoặc gói ban đầu đã thay đổi (409). Hãy tải lại trạng thái mới nhất trước khi thử lại."
            : "Handover or initial plan state changed (409). Reload latest status before retrying.",
        );
      } else if (
        !isWorkspaceServiceError(cause) ||
        cause.status >= 500 ||
        cause.code === "UPSTREAM_ERROR"
      ) {
        setActivateNeedsReload(true);
        setActivateError(
          vi
            ? "Không nhận được xác nhận rõ ràng từ máy chủ sau khi gửi yêu cầu kích hoạt. Vui lòng tải lại trạng thái trước khi quyết định thử lại."
            : "Could not confirm server response after sending activation. Reload status before deciding to retry.",
        );
      } else {
        setActivateError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể kích hoạt doanh nghiệp."
              : "Could not activate enterprise.",
        );
      }
    } finally {
      if (activeWorkspaceRef.current === targetWs) {
        isActivatingRef.current = false;
        setIsActivating(false);
      }
    }
  };

  if (!canViewInitialPlan) {
    return null;
  }

  return (
    <div
      className={styles.sectionCard}
      data-testid="workspace-initial-plan-activation-panel"
    >
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>
          {viewerRole === "SME_ADMIN"
            ? vi
              ? "Gói ban đầu & kích hoạt doanh nghiệp"
              : "Initial plan & enterprise activation"
            : vi
              ? "Cấp gói ban đầu"
              : "Initial plan allocation"}
        </h3>
        {allocation ? (
          <span className={styles.badgeYes}>
            {allocation.offerName} ({allocation.planType} v{allocation.version})
          </span>
        ) : null}
      </div>

      {initialLoading && !allocation ? (
        <div className={styles.mutedText}>
          {vi ? "Đang tải thông tin gói ban đầu..." : "Loading initial plan..."}
        </div>
      ) : null}

      {initialError ? (
        <div className={styles.bannerError} role="alert">
          <span>{initialError}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={handleReloadAll}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      {notFoundKind === "allocation_missing" ? (
        <div className={styles.bannerInfo}>
          {viewerRole === "PLATFORM_ADMIN"
            ? vi
              ? "Chưa có gói ban đầu được cấp cho doanh nghiệp này. Hãy chọn gói đang hoạt động bên dưới để cấp."
              : "No initial plan has been allocated for this workspace yet. Select an active offer below."
            : vi
              ? "Platform Admin chưa cấp gói ban đầu cho doanh nghiệp này."
              : "Platform Admin has not allocated an initial plan for this workspace yet."}
        </div>
      ) : null}

      {notFoundKind === "unknown" ? (
        <div className={styles.bannerInfo}>
          {vi
            ? "Không tìm thấy thông tin gói ban đầu hoặc doanh nghiệp."
            : "Initial plan or workspace information was not found."}
        </div>
      ) : null}

      {allocation ? (
        <dl className={styles.receiptDl}>
          <div className={styles.receiptDlItem}>
            <dt>{vi ? "Gói đã cấp" : "Allocated plan"}</dt>
            <dd>
              <strong>{allocation.offerName}</strong> (v{allocation.version})
            </dd>
          </div>
          <div className={styles.receiptDlItem}>
            <dt>{vi ? "Loại gói" : "Plan type"}</dt>
            <dd className={styles.mono}>{allocation.planType}</dd>
          </div>
          <div className={styles.receiptDlItem}>
            <dt>{vi ? "Chu kỳ" : "Billing period"}</dt>
            <dd>{formatPeriodLabel(allocation.planType, allocation.period, vi)}</dd>
          </div>
          <div className={styles.receiptDlItem}>
            <dt>{vi ? "Thời điểm cấp" : "Allocated at"}</dt>
            <dd>{formatDateTime(allocation.allocatedAt, vi)}</dd>
          </div>
        </dl>
      ) : null}

      {viewerRole === "PLATFORM_ADMIN" ? (
        isActivated ? (
          <div className={styles.bannerInfo}>
            {vi
              ? "Doanh nghiệp đã kích hoạt nên phần cấp gói ban đầu chuyển sang chỉ xem."
              : "Workspace is already activated; initial plan allocation is now read-only."}
          </div>
        ) : (
          <div className={styles.editorForm}>
            {offersLoading ? (
              <div className={styles.mutedText}>
                {vi ? "Đang tải danh sách gói đang hoạt động..." : "Loading active plan offers..."}
              </div>
            ) : null}
            {offersError ? (
              <div className={styles.bannerError} role="alert">
                <span>{offersError}</span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={handleReloadAll}
                >
                  {vi ? "Thử lại" : "Retry"}
                </button>
              </div>
            ) : null}
            {allocateSuccess ? (
              <div className={styles.bannerSuccess} role="status">
                {allocateSuccess}
              </div>
            ) : null}
            {allocateError ? (
              <div className={styles.bannerError} role="alert">
                <span>{allocateError}</span>
                {allocateConflict ? (
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={handleReloadAll}
                  >
                    {vi ? "Tải lại dữ liệu" : "Reload data"}
                  </button>
                ) : null}
              </div>
            ) : null}

            {conflictReloadedReview ? (
              <div className={styles.bannerInfo} role="status">
                <span>
                  {allocation
                    ? vi
                      ? `Đã tải lại dữ liệu mới nhất từ máy chủ (${allocation.offerName}, ${allocation.planType}, v${allocation.version}). Lựa chọn đang nhập của bạn vẫn được giữ nguyên; hãy đối chiếu với dữ liệu mới nhất ở trên và xác nhận lại trước khi lưu.`
                      : `Reloaded latest server data (${allocation.offerName}, ${allocation.planType}, v${allocation.version}). Your current selection is preserved; compare with the latest server state above and confirm again before saving.`
                    : vi
                      ? "Đã tải lại dữ liệu mới nhất từ máy chủ (chưa có gói ban đầu). Lựa chọn đang nhập của bạn vẫn được giữ nguyên; hãy đối chiếu và xác nhận lại trước khi lưu."
                      : "Reloaded latest server data (no initial allocation). Your selection is preserved; review and confirm again before saving."}
                </span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={handleSyncFormWithServer}
                >
                  {vi ? "Đồng bộ theo máy chủ" : "Sync to server data"}
                </button>
              </div>
            ) : null}

            <div className={styles.editorGrid}>
              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="initial-plan-offer">
                  {vi ? "Chọn gói đang hoạt động" : "Active plan offer"}
                </label>
                <select
                  id="initial-plan-offer"
                  className={styles.select}
                  value={selectedOfferId}
                  onChange={(e) => {
                    isFormDirtyRef.current = true;
                    setSelectedOfferId(e.target.value);
                  }}
                  disabled={isAllocating || offers.length === 0}
                >
                  {offers.length === 0 ? (
                    <option value="">
                      {vi ? "Không có gói đang hoạt động" : "No active offers available"}
                    </option>
                  ) : null}
                  {offers.map((offer) => (
                    <option key={offer.id} value={offer.id}>
                      {offer.name} ({offer.planType}, v{offer.version})
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="initial-plan-period">
                  {vi ? "Chu kỳ gói" : "Billing period"}
                </label>
                {selectedOffer?.planType === "FREE" ? (
                  <input
                    id="initial-plan-period"
                    className={styles.input}
                    type="text"
                    readOnly
                    value={vi ? "Miễn phí (period = null)" : "Free (period = null)"}
                  />
                ) : (
                  <select
                    id="initial-plan-period"
                    className={styles.select}
                    value={selectedPeriod}
                    onChange={(e) => {
                      isFormDirtyRef.current = true;
                      setSelectedPeriod(e.target.value as WorkspaceBillingPeriod);
                    }}
                    disabled={isAllocating || !selectedOffer}
                  >
                    <option value="MONTH">{vi ? "Theo tháng (MONTH)" : "Monthly (MONTH)"}</option>
                    <option value="YEAR">{vi ? "Theo năm (YEAR)" : "Annual (YEAR)"}</option>
                  </select>
                )}
              </div>
            </div>

            <div className={styles.editorFooter}>
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isAllocating || !selectedOffer}
                onClick={() => {
                  setAllocateError("");
                  setAllocateConflict(false);
                  setAllocateSuccess("");
                  setAllocateConfirmOpen(true);
                }}
              >
                {allocation
                  ? vi
                    ? "Cập nhật gói ban đầu"
                    : "Update initial plan"
                  : vi
                    ? "Cấp gói ban đầu"
                    : "Allocate initial plan"}
              </button>
            </div>
          </div>
        )
      ) : null}

      {viewerRole === "SME_ADMIN" ? (
        <div className={styles.editorForm}>
          {currentLoading && !subscriptionCurrent ? (
            <div className={styles.mutedText}>
              {vi ? "Đang tải trạng thái gói & quyền hiệu lực..." : "Loading subscription status..."}
            </div>
          ) : null}

          {currentError ? (
            <div className={styles.bannerError} role="alert">
              <span>{currentError}</span>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={handleReloadAll}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          ) : null}

          {subscriptionCurrent ? (
            <>
              <div className={styles.sectionHeader}>
                <h4 className={styles.sectionTitle}>
                  {vi
                    ? "Gói hiện tại & quyền đang có hiệu lực"
                    : "Current plan & effective entitlements"}
                </h4>
                <span
                  className={
                    subscriptionCurrent.activationState === "ACTIVE"
                      ? styles.badgeYes
                      : styles.badgeDisabled
                  }
                >
                  {subscriptionCurrent.activationState === "ACTIVE"
                    ? vi
                      ? "Đã kích hoạt (ACTIVE)"
                      : "Activated (ACTIVE)"
                    : vi
                      ? "Chưa kích hoạt (AWAITING_ACTIVATION)"
                      : "Awaiting activation (AWAITING_ACTIVATION)"}
                </span>
              </div>

              {subscriptionCurrent.activationState !== "ACTIVE" ? (
                <div className={styles.bannerInfo}>
                  {vi
                    ? "Gói đã cấp chỉ có hiệu lực sau khi doanh nghiệp được kích hoạt. Với gói Subscription, thời hạn sử dụng chỉ bắt đầu tính từ thời điểm kích hoạt."
                    : "Allocated plan entitlements take effect only after enterprise activation. Subscription validity starts upon activation."}
                </div>
              ) : null}

              <dl className={styles.receiptDl}>
                <div className={styles.receiptDlItem}>
                  <dt>{vi ? "Ngày kích hoạt" : "Activated at"}</dt>
                  <dd>
                    {subscriptionCurrent.activatedAt
                      ? formatDateTime(subscriptionCurrent.activatedAt, vi)
                      : vi
                        ? "Chưa kích hoạt"
                        : "Not activated"}
                  </dd>
                </div>
                <div className={styles.receiptDlItem}>
                  <dt>{vi ? "Loại gói hiệu lực" : "Effective plan type"}</dt>
                  <dd className={styles.mono}>{subscriptionCurrent.planType}</dd>
                </div>
                <div className={styles.receiptDlItem}>
                  <dt>{vi ? "Hiệu lực từ / đến" : "Valid from / until"}</dt>
                  <dd>
                    {subscriptionCurrent.validFrom
                      ? `${formatDateTime(subscriptionCurrent.validFrom, vi)} - ${
                          subscriptionCurrent.validUntil
                            ? formatDateTime(subscriptionCurrent.validUntil, vi)
                            : vi
                              ? "Không giới hạn"
                              : "No expiry"
                        }`
                      : vi
                        ? "Chưa bắt đầu"
                        : "Not started"}
                  </dd>
                </div>
                <div className={styles.receiptDlItem}>
                  <dt>{vi ? "Quyền dùng AI" : "AI access"}</dt>
                  <dd>
                    {subscriptionCurrent.canUseAi
                      ? vi
                        ? "Đang bật"
                        : "Enabled"
                      : vi
                        ? "Chưa hiệu lực"
                        : "Inactive"}
                  </dd>
                </div>
                <div className={styles.receiptDlItem}>
                  <dt>{vi ? "Quyền tạo case" : "Create cases"}</dt>
                  <dd>
                    {subscriptionCurrent.canCreateCases
                      ? vi
                        ? "Đang bật"
                        : "Enabled"
                      : vi
                        ? "Chưa hiệu lực"
                        : "Inactive"}
                  </dd>
                </div>
              </dl>
            </>
          ) : null}

          {activateSuccess ? (
            <div className={styles.bannerSuccess} role="status">
              {activateSuccess}
            </div>
          ) : null}

          {activateError ? (
            <div className={styles.bannerError} role="alert">
              <span>{activateError}</span>
              {activateNeedsReload ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={handleReloadAll}
                >
                  {vi ? "Tải lại trạng thái" : "Reload status"}
                </button>
              ) : null}
            </div>
          ) : null}

          {!isActivated ? (
            <>
              {!canSmeActivate ? (
                <div className={styles.bannerWarning}>
                  {allocation === null
                    ? vi
                      ? "Cần Platform Admin cấp gói ban đầu trước khi kích hoạt."
                      : "Platform Admin must allocate an initial plan before activation."
                    : vi
                      ? "Cần bản phát hành được Platform Admin duyệt bàn giao hợp lệ trước khi kích hoạt."
                      : "Current Platform Admin handover approval is required before activation."}
                </div>
              ) : null}
              <div className={styles.editorFooter}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={!canSmeActivate || isActivating}
                  onClick={() => {
                    setActivateError("");
                    setActivateNeedsReload(false);
                    setActivateSuccess("");
                    setActivateConfirmOpen(true);
                  }}
                >
                  {vi ? "Kích hoạt doanh nghiệp" : "Activate enterprise"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      <ActionConfirmDialog
        open={allocateConfirmOpen && Boolean(selectedOffer)}
        titleId="initial-plan-confirm-title"
        descId="initial-plan-confirm-desc"
        title={
          allocation
            ? vi
              ? "Xác nhận cập nhật gói ban đầu"
              : "Confirm initial plan update"
            : vi
              ? "Xác nhận cấp gói ban đầu"
              : "Confirm initial plan allocation"
        }
        prompt={
          selectedOffer
            ? vi
              ? `Xác nhận ${allocation ? "cập nhật" : "cấp"} gói "${selectedOffer.name}" (${selectedOffer.planType}, offer v${selectedOffer.version}${selectedOffer.planType === "SUBSCRIPTION" ? `, chu kỳ ${selectedPeriod}` : ""}) cho doanh nghiệp này?`
              : `Confirm ${allocation ? "updating" : "allocating"} "${selectedOffer.name}" (${selectedOffer.planType}, offer v${selectedOffer.version}${selectedOffer.planType === "SUBSCRIPTION" ? `, ${selectedPeriod}` : ""})?`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận lưu gói" : "Confirm plan"}
        confirmingLabel={vi ? "Đang lưu..." : "Saving..."}
        isSubmitting={isAllocating}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isAllocating) setAllocateConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmAllocate()}
      />

      <ActionConfirmDialog
        open={activateConfirmOpen && Boolean(handoverStatus?.releaseId)}
        titleId="workspace-activate-confirm-title"
        descId="workspace-activate-confirm-desc"
        title={vi ? "Xác nhận kích hoạt doanh nghiệp" : "Confirm enterprise activation"}
        prompt={
          handoverStatus && allocation
            ? vi
              ? `Xác nhận nghiệm thu bản phát hành ${handoverStatus.releaseId ?? ""} (bàn giao v${handoverStatus.version}) và kích hoạt doanh nghiệp với gói "${allocation.offerName}" (${allocation.planType})? Thời hạn gói Subscription sẽ bắt đầu từ thời điểm kích hoạt.`
              : `Accept release ${handoverStatus.releaseId ?? ""} (handover v${handoverStatus.version}) and activate this enterprise with "${allocation.offerName}" (${allocation.planType})? Subscription validity starts upon activation.`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Kích hoạt doanh nghiệp" : "Activate enterprise"}
        confirmingLabel={vi ? "Đang kích hoạt..." : "Activating..."}
        isSubmitting={isActivating}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isActivating) setActivateConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmActivate()}
      />
    </div>
  );
}
