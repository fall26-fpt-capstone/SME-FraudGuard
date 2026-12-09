"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import type { PlanOffer, PlanOfferPage } from "@/services/plan-offers";
import {
  confirmVnpayReturn,
  createSubscriptionPurchase,
  fetchSubscriptionCurrent,
  fetchSubscriptionOffers,
  fetchSubscriptionPurchaseDetail,
  fetchSubscriptionPurchases,
  isWorkspaceServiceError,
  reconcileSubscriptionPurchase,
} from "@/services/workspaces";
import type {
  WorkspaceBillingPeriod,
  WorkspacePlanPurchase,
  WorkspacePlanPurchaseCreatePayload,
  WorkspacePlanPurchasePageResponse,
  WorkspaceSubscriptionCurrent,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import draftStyles from "./WorkspaceConfigurationDraftPanel.module.css";
import subStyles from "./SmeSubscriptionView.module.css";

export interface SmeSubscriptionViewProps {
  readonly workspaceId: string | null;
  readonly confirmPaymentReturn?: typeof confirmVnpayReturn;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadCurrent?: (options?: {
    readonly signal?: AbortSignal;
  }) => Promise<WorkspaceSubscriptionCurrent>;
  readonly loadOffers?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<PlanOfferPage>;
  readonly loadPurchases?: (
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePlanPurchasePageResponse>;
  readonly loadPurchaseDetail?: (
    purchaseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePlanPurchase>;
  readonly submitPurchase?: (
    payload: WorkspacePlanPurchaseCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePlanPurchase>;
  readonly submitReconcile?: (
    purchaseId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspacePlanPurchase>;
  readonly navigateToCheckout?: (url: string) => void;
  readonly generateRequestId?: () => string;
}

const PURCHASES_PAGE_SIZE = 10;

function defaultGenerateUuid(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatDateTime(iso: string | null, vi: boolean): string {
  if (!iso) return vi ? "Chưa có" : "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatAmount(amount: number | null, currency: string | null, vi: boolean): string {
  if (amount === null) return vi ? "Không áp dụng" : "Not applicable";
  return `${amount.toLocaleString(vi ? "vi-VN" : "en-US")} ${currency ?? ""}`.trim();
}

function getPurchaseStatusLabel(status: string, vi: boolean): string {
  switch (status) {
    case "PAID":
      return vi ? "Thanh toán thành công" : "Paid";
    case "PENDING":
      return vi ? "Đang chờ xác nhận" : "Pending confirmation";
    case "CANCELLED":
      return vi ? "Đã hủy thanh toán" : "Cancelled";
    case "FAILED":
      return vi ? "Thanh toán thất bại" : "Payment failed";
    default:
      return status;
  }
}

function getPurchaseBadgeClass(status: string): string {
  switch (status) {
    case "PAID":
      return draftStyles.badgeYes;
    case "PENDING":
      return draftStyles.badgeSensitive;
    case "FAILED":
    case "CANCELLED":
      return draftStyles.badgeFail;
    default:
      return draftStyles.badgeDisabled;
  }
}

function upsertPurchase(
  pageData: WorkspacePlanPurchasePageResponse | null,
  purchase: WorkspacePlanPurchase,
): WorkspacePlanPurchasePageResponse | null {
  if (!pageData) return pageData;
  const idx = pageData.items.findIndex((item) => item.id === purchase.id);
  if (idx >= 0) {
    const next = [...pageData.items];
    next[idx] = purchase;
    return { ...pageData, items: next };
  }
  return {
    ...pageData,
    items: [purchase, ...pageData.items].slice(0, pageData.size),
    totalElements: pageData.totalElements + 1,
    totalPages: Math.max(1, pageData.totalPages),
  };
}

const noop = () => {};

export function SmeSubscriptionView({
  workspaceId,
  onSessionExpired = noop,
  onUnauthenticated = noop,
  confirmPaymentReturn = confirmVnpayReturn,
  loadCurrent = fetchSubscriptionCurrent,
  loadOffers = fetchSubscriptionOffers,
  loadPurchases = fetchSubscriptionPurchases,
  loadPurchaseDetail = fetchSubscriptionPurchaseDetail,
  submitPurchase = createSubscriptionPurchase,
  submitReconcile = reconcileSubscriptionPurchase,
  navigateToCheckout = (url) => {
    if (typeof window !== "undefined") {
      window.location.assign(url);
    }
  },
  generateRequestId = defaultGenerateUuid,
}: SmeSubscriptionViewProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [current, setCurrent] = useState<WorkspaceSubscriptionCurrent | null>(null);
  const [currentLoading, setCurrentLoading] = useState(false);
  const [currentError, setCurrentError] = useState("");

  const [offers, setOffers] = useState<readonly PlanOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState("");

  const [purchasesPage, setPurchasesPage] = useState(0);
  const [purchasesData, setPurchasesData] =
    useState<WorkspacePlanPurchasePageResponse | null>(null);
  const [purchasesLoading, setPurchasesLoading] = useState(false);
  const [purchasesError, setPurchasesError] = useState("");

  const [selectedOfferId, setSelectedOfferId] = useState("");
  const [selectedPeriod, setSelectedPeriod] =
    useState<WorkspaceBillingPeriod>("MONTH");
  const [purchaseConfirmOpen, setPurchaseConfirmOpen] = useState(false);
  const [isCreatingPurchase, setIsCreatingPurchase] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");
  const [purchaseConflictReload, setPurchaseConflictReload] = useState(false);
  const [createdPurchase, setCreatedPurchase] =
    useState<WorkspacePlanPurchase | null>(null);

  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null);
  const [purchaseDetail, setPurchaseDetail] =
    useState<WorkspacePlanPurchase | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [reconcileMessage, setReconcileMessage] = useState("");
  const [reconcileError, setReconcileError] = useState("");
  const [returnNotice, setReturnNotice] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const loadAbortRef = useRef<AbortController | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const mutateAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const isCreatingRef = useRef(false);
  const reconcilingIdRef = useRef<string | null>(null);
  const activeWorkspaceRef = useRef<string | null>(workspaceId);
  activeWorkspaceRef.current = workspaceId;

  const pendingRequestRef = useRef<{
    key: string;
    requestId: string;
  } | null>(null);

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
    setSelectedPurchaseId(null);
    setPurchaseDetail(null);
    setDetailError("");
    setDetailLoading(false);
  }, []);

  const detailDialogRef = useDialogFocus(
    Boolean(selectedPurchaseId),
    closeDetailModal,
  );

  useEffect(() => {
    loadAbortRef.current?.abort();
    listAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    mutateAbortRef.current?.abort();
    loadSeqRef.current += 1;
    listSeqRef.current += 1;
    detailSeqRef.current += 1;
    isCreatingRef.current = false;
    reconcilingIdRef.current = null;
    pendingRequestRef.current = null;

    setCurrent(null);
    setCurrentError("");
    setOffers([]);
    setOffersError("");
    setPurchasesPage(0);
    setPurchasesData(null);
    setPurchasesError("");
    setSelectedOfferId("");
    setSelectedPeriod("MONTH");
    setPurchaseConfirmOpen(false);
    setIsCreatingPurchase(false);
    setPurchaseError("");
    setPurchaseConflictReload(false);
    setCreatedPurchase(null);
    setSelectedPurchaseId(null);
    setPurchaseDetail(null);
    setDetailError("");
    setReconcilingId(null);
    setReconcileMessage("");
    setReconcileError("");
  }, [workspaceId]);

  useEffect(() => {
    if (typeof window === "undefined" || !workspaceId) return;
    const params = new URLSearchParams(window.location.search);
    const txnRef = params.get("vnp_TxnRef");
    const responseCode = params.get("vnp_ResponseCode");
    const purchaseParam = params.get("purchaseId");
    if (purchaseParam) {
      setSelectedPurchaseId(purchaseParam);
    }
    if (txnRef || responseCode) {
      setReturnNotice(
        vi
          ? "Đã quay lại từ cổng thanh toán. Hệ thống chỉ xác nhận kết quả thanh toán dựa trên trạng thái máy chủ và quyền gói hiện tại."
          : "Returned from payment gateway. Payment confirmation is determined solely by backend purchase status and active entitlements.",
      );
    }
    if (!txnRef && !responseCode) return;
    const controller = new AbortController();
    void confirmPaymentReturn(params, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setSelectedPurchaseId(result.purchaseId);
        setReloadNonce((value) => value + 1);
      })
      .catch((cause) => {
        if (controller.signal.aborted || handleAuth(cause)) return;
        setPurchaseError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => controller.abort();
  }, [workspaceId, vi, confirmPaymentReturn, handleAuth]);

  useEffect(() => {
    return () => {
      loadAbortRef.current?.abort();
      listAbortRef.current?.abort();
      detailAbortRef.current?.abort();
      mutateAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    const targetWs = workspaceId;

    setCurrentLoading(true);
    setCurrentError("");
    setOffersLoading(true);
    setOffersError("");

    void loadCurrent({ signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          loadSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setCurrent(loaded);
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
              : "Could not load current subscription.",
        );
      });

    void loadOffers(0, 50, { signal: controller.signal })
      .then((pageData) => {
        if (
          controller.signal.aborted ||
          loadSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setOffers(pageData.items);
        setOffersLoading(false);
        const firstEligible = pageData.items.find(
          (item) => item.planType === "SUBSCRIPTION" && item.currency === "VND",
        );
        setSelectedOfferId((prev) => {
          if (prev && pageData.items.some((o) => o.id === prev)) return prev;
          return firstEligible?.id ?? pageData.items[0]?.id ?? "";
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
              ? "Không thể tải danh sách gói dịch vụ."
              : "Could not load subscription offers.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, reloadNonce, loadCurrent, loadOffers, handleAuth, vi]);

  useEffect(() => {
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    const targetWs = workspaceId;

    setPurchasesLoading(true);
    setPurchasesError("");

    void loadPurchases(purchasesPage, PURCHASES_PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((data) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setPurchasesData(data);
        setPurchasesLoading(false);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setPurchasesLoading(false);
        if (handleAuth(cause)) return;
        setPurchasesError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải lịch sử mua gói."
              : "Could not load purchase history.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, purchasesPage, reloadNonce, loadPurchases, handleAuth, vi]);

  useEffect(() => {
    if (!selectedPurchaseId) return;
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const seq = detailSeqRef.current + 1;
    detailSeqRef.current = seq;
    const targetWs = workspaceId;
    const targetPurchaseId = selectedPurchaseId;

    setDetailLoading(true);
    setDetailError("");

    void loadPurchaseDetail(targetPurchaseId, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setPurchaseDetail(loaded);
        setDetailLoading(false);
        setPurchasesData((prev) => upsertPurchase(prev, loaded));
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setDetailLoading(false);
        if (handleAuth(cause)) return;
        setDetailError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải chi tiết đơn thanh toán."
              : "Could not load purchase details.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [selectedPurchaseId, reloadNonce, workspaceId, loadPurchaseDetail, handleAuth, vi]);

  const selectedOffer = useMemo(
    () => offers.find((offer) => offer.id === selectedOfferId) ?? null,
    [offers, selectedOfferId],
  );

  const isSelectedOfferCheckoutEligible = Boolean(
    selectedOffer &&
      selectedOffer.planType === "SUBSCRIPTION" &&
      selectedOffer.currency === "VND" &&
      selectedOffer.available,
  );

  const selectedPriceAmount = useMemo(() => {
    if (!selectedOffer) return null;
    return selectedPeriod === "MONTH"
      ? selectedOffer.monthlyPrice
      : selectedOffer.annualPrice;
  }, [selectedOffer, selectedPeriod]);

  const getStableRequestId = useCallback(
    (offer: PlanOffer, period: WorkspaceBillingPeriod): string => {
      const key = `${offer.id}:${offer.version}:${period}`;
      if (pendingRequestRef.current && pendingRequestRef.current.key === key) {
        return pendingRequestRef.current.requestId;
      }
      const nextId = generateRequestId();
      pendingRequestRef.current = { key, requestId: nextId };
      return nextId;
    },
    [generateRequestId],
  );

  const handleConfirmPurchase = async () => {
    if (!selectedOffer || !isSelectedOfferCheckoutEligible || isCreatingRef.current) {
      return;
    }

    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    isCreatingRef.current = true;
    setIsCreatingPurchase(true);
    setPurchaseError("");
    setPurchaseConflictReload(false);
    const targetWs = workspaceId;
    const requestId = getStableRequestId(selectedOffer, selectedPeriod);

    try {
      const created = await submitPurchase(
        {
          requestId,
          offerId: selectedOffer.id,
          offerVersion: selectedOffer.version,
          period: selectedPeriod,
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      pendingRequestRef.current = null;
      setPurchaseConfirmOpen(false);
      setCreatedPurchase(created);
      setPurchasesPage(0);
      setPurchasesData((prev) => upsertPurchase(prev, created));
    } catch (cause) {
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      if (handleAuth(cause)) {
        setPurchaseConfirmOpen(false);
        return;
      }
      setPurchaseConfirmOpen(false);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        pendingRequestRef.current = null;
        setPurchaseConflictReload(true);
        setPurchaseError(
          vi
            ? "Thông tin giá hoặc phiên bản gói dịch vụ đã thay đổi (409). Vui lòng tải lại danh sách gói và xem lại giá trước khi xác nhận."
            : "Offer price or version changed (409). Reload the plan catalogue and review pricing before confirming.",
        );
      } else {
        setPurchaseError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tạo đơn thanh toán. Bạn có thể thử lại với cùng yêu cầu này."
              : "Could not create purchase order. You can retry with the same request.",
        );
      }
    } finally {
      if (activeWorkspaceRef.current === targetWs) {
        isCreatingRef.current = false;
        setIsCreatingPurchase(false);
      }
    }
  };

  const handleReconcile = async (purchaseId: string) => {
    if (reconcilingIdRef.current) return;
    mutateAbortRef.current?.abort();
    const controller = new AbortController();
    mutateAbortRef.current = controller;
    reconcilingIdRef.current = purchaseId;
    setReconcilingId(purchaseId);
    setReconcileError("");
    setReconcileMessage("");
    const targetWs = workspaceId;

    try {
      const updated = await submitReconcile(purchaseId, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      setPurchasesData((prev) => upsertPurchase(prev, updated));
      if (purchaseDetail?.id === updated.id) {
        setPurchaseDetail(updated);
      }
      if (createdPurchase?.id === updated.id) {
        setCreatedPurchase(updated);
      }
      setReloadNonce((prev) => prev + 1);
      setReconcileMessage(
        updated.status === "PAID"
          ? vi
            ? "Thanh toán đã được xác nhận thành công và quyền sử dụng đã được cập nhật."
            : "Payment confirmed successfully and workspace entitlements updated."
          : vi
            ? `Đã kiểm tra cổng thanh toán. Trạng thái hiện tại: ${getPurchaseStatusLabel(updated.status, vi)}.`
            : `Checked payment gateway. Current status: ${getPurchaseStatusLabel(updated.status, vi)}.`,
      );
    } catch (cause) {
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      if (handleAuth(cause)) return;
      setReconcileError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể kiểm tra trạng thái thanh toán lúc này."
            : "Could not reconcile payment status right now.",
      );
    } finally {
      if (activeWorkspaceRef.current === targetWs) {
        reconcilingIdRef.current = null;
        setReconcilingId(null);
      }
    }
  };

  return (
    <div className={subStyles.container} data-testid="sme-subscription-view">
      <div className={subStyles.headerRow}>
        <div>
          <h1 className={subStyles.title}>
            {vi ? "Gói dịch vụ & gia hạn" : "Subscription plans & renewal"}
          </h1>
          <p className={subStyles.subtitle}>
            {vi
              ? "Xem gói hiệu lực hiện tại, tạo đơn mua hoặc gia hạn gói Subscription và theo dõi lịch sử thanh toán."
              : "View current entitlements, create Subscription purchase or renewal orders, and inspect payment history."}
          </p>
        </div>
        <div className={subStyles.formActions}>
          <button
            type="button"
            className={draftStyles.secondaryButton}
            onClick={() => setReloadNonce((prev) => prev + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            {vi ? "Làm mới" : "Refresh"}
          </button>
        </div>
      </div>

      {returnNotice ? (
        <div className={draftStyles.bannerInfo} role="status">
          {returnNotice}
        </div>
      ) : null}

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "1. Gói hiện tại & quyền hiệu lực" : "1. Current plan & entitlements"}
          </h2>
          {current ? (
            <span
              className={
                current.activationState === "ACTIVE"
                  ? draftStyles.badgeYes
                  : draftStyles.badgeDisabled
              }
            >
              {current.activationState === "ACTIVE"
                ? vi
                  ? "Đang hoạt động (ACTIVE)"
                  : "Active (ACTIVE)"
                : vi
                  ? "Chờ kích hoạt (AWAITING_ACTIVATION)"
                  : "Awaiting activation"}
            </span>
          ) : null}
        </div>

        <div className={draftStyles.sectionBody}>
          {currentLoading && !current ? (
            <div className={draftStyles.mutedText}>
              {vi ? "Đang tải trạng thái gói hiện tại..." : "Loading current subscription..."}
            </div>
          ) : null}

          {currentError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{currentError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setReloadNonce((prev) => prev + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          ) : null}

          {current ? (() => {
            const validUntilMs = current.validUntil ? Date.parse(current.validUntil) : Number.NaN;
            const isExpired =
              Number.isFinite(validUntilMs) && validUntilMs < Date.now();
            const validityCardTone = isExpired
              ? subStyles.statCardDanger
              : current.validFrom
                ? subStyles.statCardTeal
                : subStyles.statCardSlate;
            const permissionsCardTone =
              current.canUseAi && current.canCreateCases
                ? subStyles.statCardGreen
                : subStyles.statCardSlate;

            return (
            <>
              <div className={subStyles.summaryGrid}>
                <div className={`${subStyles.statCard} ${subStyles.statCardIndigo}`}>
                  <div className={subStyles.statCardHeader}>
                    <span className={subStyles.statLabel}>
                      {vi ? "Loại gói hiệu lực" : "Effective plan"}
                    </span>
                    <CreditCard size={16} className={subStyles.statCardIcon} aria-hidden="true" />
                  </div>
                  <span className={subStyles.statValue}>
                    {current.planType === "SUBSCRIPTION"
                      ? vi ? "Gói trả phí (SUBSCRIPTION)" : "Paid plan (SUBSCRIPTION)"
                      : vi ? "Gói miễn phí (FREE)" : "Free plan (FREE)"}
                  </span>
                </div>
                <div className={`${subStyles.statCard} ${validityCardTone}`}>
                  <div className={subStyles.statCardHeader}>
                    <span className={subStyles.statLabel}>
                      {vi ? "Thời hạn hiệu lực" : "Validity window"}
                    </span>
                    <CalendarClock size={16} className={subStyles.statCardIcon} aria-hidden="true" />
                  </div>
                  <span className={subStyles.statValue}>
                    {current.validFrom
                      ? `${formatDateTime(current.validFrom, vi)} - ${
                          current.validUntil
                            ? formatDateTime(current.validUntil, vi)
                            : vi
                              ? "Không giới hạn"
                              : "No expiry"
                        }`
                      : vi
                        ? "Chưa bắt đầu"
                        : "Not started"}
                  </span>
                  {isExpired ? (
                    <span className={subStyles.statMeta}>
                      {vi ? "Trạng thái: Đã hết hạn" : "Status: Expired"}
                    </span>
                  ) : null}
                </div>
                <div className={`${subStyles.statCard} ${permissionsCardTone}`}>
                  <div className={subStyles.statCardHeader}>
                    <span className={subStyles.statLabel}>
                      {vi ? "Quyền AI / Tạo case" : "AI / Case permissions"}
                    </span>
                    <ShieldCheck size={16} className={subStyles.statCardIcon} aria-hidden="true" />
                  </div>
                  <div className={subStyles.permissionRow}>
                    <span
                      className={
                        current.canUseAi
                          ? subStyles.permissionPillEnabled
                          : subStyles.permissionPillDisabled
                      }
                    >
                      {current.canUseAi ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : (
                        <XCircle size={14} aria-hidden="true" />
                      )}
                      <span>
                        {vi
                          ? `AI: ${current.canUseAi ? "Bật" : "Chưa bật"}`
                          : `AI: ${current.canUseAi ? "Enabled" : "Disabled"}`}
                      </span>
                    </span>
                    <span
                      className={
                        current.canCreateCases
                          ? subStyles.permissionPillEnabled
                          : subStyles.permissionPillDisabled
                      }
                    >
                      {current.canCreateCases ? (
                        <CheckCircle2 size={14} aria-hidden="true" />
                      ) : (
                        <XCircle size={14} aria-hidden="true" />
                      )}
                      <span>
                        {vi
                          ? `Case: ${current.canCreateCases ? "Bật" : "Chưa bật"}`
                          : `Cases: ${current.canCreateCases ? "Enabled" : "Disabled"}`}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {!current.gatewayAvailable ? (
                <div className={draftStyles.bannerWarning} role="status">
                  {vi
                    ? "Cổng thanh toán VNPay hiện chưa được cấu hình trên máy chủ. Bạn chưa thể tạo đơn thanh toán trực tuyến lúc này."
                    : "VNPay payment gateway is not configured on the server. Online checkout is currently unavailable."}
                </div>
              ) : !current.canPurchase ? (
                <div className={draftStyles.bannerWarning} role="status">
                  {vi
                    ? "Doanh nghiệp cần hoàn tất kích hoạt trước khi mua mới hoặc gia hạn gói Subscription."
                    : "Enterprise activation is required before purchasing or renewing a Subscription plan."}
                </div>
              ) : null}
            </>
            );
          })() : null}
        </div>
      </section>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "2. Chọn gói mua hoặc gia hạn" : "2. Purchase or renew a plan"}
          </h2>
        </div>

        <div className={draftStyles.sectionBody}>
          {offersLoading && offers.length === 0 ? (
            <div className={draftStyles.mutedText}>
              {vi ? "Đang tải danh sách gói dịch vụ..." : "Loading subscription offers..."}
            </div>
          ) : null}

          {offersError ? (
            <div className={draftStyles.bannerError} role="alert">
              <span>{offersError}</span>
              <button
                type="button"
                className={draftStyles.secondaryButton}
                onClick={() => setReloadNonce((prev) => prev + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            </div>
          ) : null}

          {!offersLoading && !offersError && offers.length === 0 ? (
            <div className={draftStyles.bannerInfo}>
              {vi ? "Hiện chưa có gói dịch vụ nào đang mở bán." : "No active subscription offers available."}
            </div>
          ) : null}

        {offers.length > 0 ? (
          <>
            <div className={subStyles.offerGrid}>
              {offers.map((offer) => {
                const eligible =
                  offer.planType === "SUBSCRIPTION" && offer.currency === "VND";
                const isSelected = offer.id === selectedOfferId;
                const planToneClass =
                  offer.planType === "SUBSCRIPTION"
                    ? subStyles.offerCardSubscription
                    : subStyles.offerCardFree;
                return (
                  <div
                    key={offer.id}
                    className={`${subStyles.offerCard} ${planToneClass} ${
                      isSelected ? subStyles.offerCardSelected : ""
                    }`}
                  >
                    <div className={subStyles.offerHeader}>
                      <h3 className={subStyles.offerTitle}>{offer.name}</h3>
                      <div className={subStyles.offerBadgeRow}>
                        <span
                          className={
                            eligible ? draftStyles.badgeYes : draftStyles.badgeNeutral
                          }
                        >
                          {offer.planType}
                        </span>
                        {isSelected ? (
                          <span className={subStyles.offerSelectedBadge}>
                            <Check size={12} aria-hidden="true" />
                            <span>{vi ? "Đang chọn" : "Selected"}</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    {offer.description ? (
                      <p className={subStyles.offerDesc}>{offer.description}</p>
                    ) : null}
                    <div className={subStyles.priceRows}>
                      <div className={subStyles.priceRow}>
                        <span>{vi ? "Giá tháng" : "Monthly"}</span>
                        <strong>{formatAmount(offer.monthlyPrice, offer.currency, vi)}</strong>
                      </div>
                      <div className={subStyles.priceRow}>
                        <span>{vi ? "Giá năm" : "Annual"}</span>
                        <strong>{formatAmount(offer.annualPrice, offer.currency, vi)}</strong>
                      </div>
                      <div className={subStyles.priceRow}>
                        <span>{vi ? "Thuế" : "Tax"}</span>
                        <span>{offer.taxTreatment ?? (vi ? "Không có" : "N/A")}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={
                        isSelected
                          ? draftStyles.primaryButton
                          : draftStyles.secondaryButton
                      }
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedOfferId(offer.id);
                        setPurchaseError("");
                        setPurchaseConflictReload(false);
                      }}
                    >
                      {isSelected ? <Check size={14} aria-hidden="true" /> : null}
                      <span>
                        {isSelected
                          ? vi
                            ? "Đang chọn"
                            : "Selected"
                          : vi
                            ? "Chọn gói này"
                            : "Select plan"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedOffer ? (
              <div className={draftStyles.editorForm}>
                <div className={draftStyles.editorGrid}>
                  <div className={draftStyles.formField}>
                    <label className={draftStyles.formLabel} htmlFor="sme-purchase-period">
                      {vi ? "Chu kỳ thanh toán" : "Billing period"}
                    </label>
                    <select
                      id="sme-purchase-period"
                      className={draftStyles.select}
                      value={selectedPeriod}
                      onChange={(e) => {
                        setSelectedPeriod(e.target.value as WorkspaceBillingPeriod);
                        setPurchaseError("");
                        setPurchaseConflictReload(false);
                      }}
                      disabled={isCreatingPurchase || !isSelectedOfferCheckoutEligible}
                    >
                      <option value="MONTH">
                        {vi ? "Theo tháng (MONTH)" : "Monthly (MONTH)"}
                      </option>
                      <option value="YEAR">
                        {vi ? "Theo năm (YEAR)" : "Annual (YEAR)"}
                      </option>
                    </select>
                  </div>
                  <div className={draftStyles.formField}>
                    <span className={draftStyles.formLabel}>
                      {vi ? "Số tiền dự kiến" : "Selected amount"}
                    </span>
                    <div className={draftStyles.metaValue}>
                      {formatAmount(selectedPriceAmount, selectedOffer.currency, vi)}
                    </div>
                  </div>
                </div>

                {!isSelectedOfferCheckoutEligible ? (
                  <div className={draftStyles.bannerInfo}>
                    {vi
                      ? "Thanh toán VNPay chỉ áp dụng cho gói Subscription sử dụng tiền tệ VND."
                      : "VNPay checkout requires a VND Subscription offer."}
                  </div>
                ) : null}

                {purchaseError ? (
                  <div className={draftStyles.bannerError} role="alert">
                    <span>{purchaseError}</span>
                    {purchaseConflictReload ? (
                      <button
                        type="button"
                        className={draftStyles.secondaryButton}
                        onClick={() => {
                          setPurchaseConflictReload(false);
                          setReloadNonce((prev) => prev + 1);
                        }}
                      >
                        {vi ? "Tải lại danh sách gói" : "Reload offers"}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <div className={subStyles.formActions}>
                  <button
                    type="button"
                    className={draftStyles.primaryButton}
                    disabled={
                      isCreatingPurchase ||
                      !isSelectedOfferCheckoutEligible ||
                      !current?.canPurchase ||
                      !current?.gatewayAvailable
                    }
                    onClick={() => {
                      setPurchaseError("");
                      setPurchaseConfirmOpen(true);
                    }}
                  >
                    {vi ? "Tạo đơn & thanh toán" : "Create order & pay"}
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {createdPurchase ? (
          <div className={subStyles.checkoutCard} data-testid="created-purchase-box">
            <div className={draftStyles.sectionHeader}>
              <strong>
                {createdPurchase.offerName} ({createdPurchase.period})
              </strong>
              <span className={getPurchaseBadgeClass(createdPurchase.status)}>
                {getPurchaseStatusLabel(createdPurchase.status, vi)}
              </span>
            </div>
            <div>
              {vi ? "Số tiền" : "Amount"}:{" "}
              <strong>
                {formatAmount(createdPurchase.amount, createdPurchase.currency, vi)}
              </strong>{" "}
              ({createdPurchase.taxTreatment})
            </div>
            <div className={subStyles.formActions}>
              {createdPurchase.status === "PENDING" && createdPurchase.checkoutUrl ? (
                <button
                  type="button"
                  className={draftStyles.primaryButton}
                  onClick={() => navigateToCheckout(createdPurchase.checkoutUrl)}
                >
                  {vi ? "Chuyển tới cổng thanh toán VNPay" : "Proceed to VNPay checkout"}
                </button>
              ) : null}
              {createdPurchase.status === "PENDING" ? (
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={reconcilingId === createdPurchase.id}
                  onClick={() => void handleReconcile(createdPurchase.id)}
                >
                  {reconcilingId === createdPurchase.id
                    ? vi
                      ? "Đang kiểm tra..."
                      : "Checking..."
                    : vi
                      ? "Kiểm tra thanh toán"
                      : "Check payment status"}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        </div>
      </section>

      <section className={draftStyles.sectionCard}>
        <div className={draftStyles.sectionHeader}>
          <h2 className={draftStyles.sectionTitle}>
            {vi ? "3. Lịch sử mua gói" : "3. Purchase history"}
          </h2>
        </div>

        {(reconcileMessage || reconcileError || purchasesError) ? (
          <div className={draftStyles.sectionBody}>
            {reconcileMessage ? (
              <div className={draftStyles.bannerSuccess} role="status">
                {reconcileMessage}
              </div>
            ) : null}

            {reconcileError ? (
              <div className={draftStyles.bannerError} role="alert">
                {reconcileError}
              </div>
            ) : null}

            {purchasesError ? (
              <div className={draftStyles.bannerError} role="alert">
                <span>{purchasesError}</span>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  onClick={() => setReloadNonce((prev) => prev + 1)}
                >
                  {vi ? "Thử lại" : "Retry"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {purchasesLoading && !purchasesData ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Đang tải lịch sử mua gói..." : "Loading purchase history..."}
          </div>
        ) : null}

        {purchasesData && purchasesData.items.length === 0 ? (
          <div className={draftStyles.stateBox}>
            {vi ? "Chưa có giao dịch mua hoặc gia hạn gói nào." : "No purchase history yet."}
          </div>
        ) : null}

        {purchasesData && purchasesData.items.length > 0 ? (
          <>
            <div className={draftStyles.tableWrap}>
              <table className={draftStyles.table}>
                <thead>
                  <tr>
                    <th>{vi ? "STT" : "#"}</th>
                    <th>{vi ? "Gói dịch vụ" : "Plan"}</th>
                    <th>{vi ? "Chu kỳ" : "Period"}</th>
                    <th>{vi ? "Số tiền" : "Amount"}</th>
                    <th>{vi ? "Trạng thái" : "Status"}</th>
                    <th>{vi ? "Thời điểm tạo" : "Created at"}</th>
                    <th>{vi ? "Thời hạn áp dụng" : "Applied window"}</th>
                    <th>{vi ? "Thao tác" : "Actions"}</th>
                  </tr>
                </thead>
                <tbody>
                  {purchasesData.items.map((item, idx) => (
                    <tr key={item.id}>
                      <td>
                        {purchasesData.page * (purchasesData.size || 20) +
                          idx +
                          1}
                      </td>
                      <td>
                        <strong>{item.offerName}</strong>
                      </td>
                      <td>{item.period}</td>
                      <td>{formatAmount(item.amount, item.currency, vi)}</td>
                      <td>
                        <span className={getPurchaseBadgeClass(item.status)}>
                          {getPurchaseStatusLabel(item.status, vi)}
                        </span>
                      </td>
                      <td>{formatDateTime(item.createdAt, vi)}</td>
                      <td>
                        {item.appliedFrom
                          ? `${formatDateTime(item.appliedFrom, vi)} - ${formatDateTime(item.appliedUntil, vi)}`
                          : vi
                            ? "Chưa áp dụng"
                            : "Not applied"}
                      </td>
                      <td>
                        <DetailAction
                          ariaHasPopup="dialog"
                          ariaLabel={
                            vi
                              ? `Xem chi tiết đơn ${item.offerName}`
                              : `View details for ${item.offerName}`
                          }
                          onClick={() => setSelectedPurchaseId(item.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={draftStyles.paginationRow}>
              <span className={draftStyles.mutedText}>
                {purchasesData.totalElements}{" "}
                {vi ? "giao dịch" : "purchases"} ·{" "}
                {vi ? "Trang" : "Page"} {purchasesData.page + 1}/
                {Math.max(purchasesData.totalPages, 1)}
              </span>
              <div className={draftStyles.headerActions}>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={purchasesPage === 0}
                  onClick={() => setPurchasesPage((p) => Math.max(0, p - 1))}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={draftStyles.secondaryButton}
                  disabled={purchasesPage + 1 >= purchasesData.totalPages}
                  onClick={() => setPurchasesPage((p) => p + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      <ActionConfirmDialog
        open={purchaseConfirmOpen && Boolean(selectedOffer)}
        titleId="sme-purchase-confirm-title"
        descId="sme-purchase-confirm-desc"
        title={vi ? "Xác nhận tạo đơn thanh toán" : "Confirm subscription purchase"}
        prompt={
          selectedOffer
            ? vi
              ? `Xác nhận tạo đơn "${selectedOffer.name}" (${selectedPeriod}, giá ${formatAmount(selectedPriceAmount, selectedOffer.currency, vi)}, ${selectedOffer.taxTreatment ?? ""})? Sau khi tạo đơn, bạn sẽ được chuyển sang cổng thanh toán VNPay.`
              : `Confirm purchase of "${selectedOffer.name}" (${selectedPeriod}, ${formatAmount(selectedPriceAmount, selectedOffer.currency, vi)}, ${selectedOffer.taxTreatment ?? ""})?`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xác nhận tạo đơn" : "Create order"}
        confirmingLabel={vi ? "Đang tạo đơn..." : "Creating order..."}
        isSubmitting={isCreatingPurchase}
        tone="primary"
        initialFocus="cancel"
        onCancel={() => {
          if (!isCreatingPurchase) setPurchaseConfirmOpen(false);
        }}
        onConfirm={() => void handleConfirmPurchase()}
      />

      {selectedPurchaseId ? (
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
            aria-labelledby="purchase-detail-dialog-title"
            tabIndex={-1}
          >
            <div className={draftStyles.releaseDialogHeader}>
              <h2 id="purchase-detail-dialog-title" className={draftStyles.sectionTitle}>
                {vi ? "Chi tiết đơn thanh toán" : "Purchase order details"}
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
              {detailLoading && !purchaseDetail ? (
                <div className={draftStyles.mutedText}>
                  {vi ? "Đang tải chi tiết đơn..." : "Loading order details..."}
                </div>
              ) : null}
              {detailError ? (
                <div className={draftStyles.bannerError} role="alert">
                  <span>{detailError}</span>
                  <button
                    type="button"
                    className={draftStyles.secondaryButton}
                    onClick={() => setReloadNonce((prev) => prev + 1)}
                  >
                    {vi ? "Thử lại" : "Retry"}
                  </button>
                </div>
              ) : null}
              {purchaseDetail ? (
                <>
                  <dl className={draftStyles.receiptDl}>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Gói dịch vụ" : "Plan"}</dt>
                      <dd>
                        <strong>{purchaseDetail.offerName}</strong> ({purchaseDetail.period})
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Số tiền" : "Amount"}</dt>
                      <dd>
                        {formatAmount(
                          purchaseDetail.amount,
                          purchaseDetail.currency,
                          vi,
                        )}
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Thông tin thuế" : "Tax treatment"}</dt>
                      <dd>{purchaseDetail.taxTreatment}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Trạng thái" : "Status"}</dt>
                      <dd>
                        <span className={getPurchaseBadgeClass(purchaseDetail.status)}>
                          {getPurchaseStatusLabel(purchaseDetail.status, vi)}
                        </span>
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Thời điểm tạo" : "Created at"}</dt>
                      <dd>{formatDateTime(purchaseDetail.createdAt, vi)}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Hạn thanh toán" : "Checkout expires"}</dt>
                      <dd>{formatDateTime(purchaseDetail.checkoutExpiresAt, vi)}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Thời điểm thanh toán" : "Paid at"}</dt>
                      <dd>{formatDateTime(purchaseDetail.paidAt, vi)}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Áp dụng từ / đến" : "Applied from / until"}</dt>
                      <dd>
                        {purchaseDetail.appliedFrom
                          ? `${formatDateTime(purchaseDetail.appliedFrom, vi)} - ${formatDateTime(purchaseDetail.appliedUntil, vi)}`
                          : vi
                            ? "Chưa áp dụng"
                            : "Not applied"}
                      </dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã đơn" : "Order ID"}</dt>
                      <dd className={draftStyles.mono}>{purchaseDetail.id}</dd>
                    </div>
                    <div className={draftStyles.receiptDlItem}>
                      <dt>{vi ? "Mã yêu cầu" : "Request ID"}</dt>
                      <dd className={draftStyles.mono}>{purchaseDetail.requestId}</dd>
                    </div>
                    {purchaseDetail.providerTransactionNo ? (
                      <div className={draftStyles.receiptDlItem}>
                        <dt>{vi ? "Mã giao dịch VNPay" : "VNPay Txn No"}</dt>
                        <dd className={draftStyles.mono}>
                          {purchaseDetail.providerTransactionNo}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  {purchaseDetail.status === "PENDING" ? (
                    <div className={subStyles.formActions}>
                      {purchaseDetail.checkoutUrl ? (
                        <button
                          type="button"
                          className={draftStyles.primaryButton}
                          onClick={() => navigateToCheckout(purchaseDetail.checkoutUrl)}
                        >
                          {vi ? "Thanh toán qua VNPay" : "Pay via VNPay"}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={draftStyles.secondaryButton}
                        disabled={reconcilingId === purchaseDetail.id}
                        onClick={() => void handleReconcile(purchaseDetail.id)}
                      >
                        {reconcilingId === purchaseDetail.id
                          ? vi
                            ? "Đang kiểm tra..."
                            : "Checking..."
                          : vi
                            ? "Kiểm tra thanh toán"
                            : "Check payment status"}
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
