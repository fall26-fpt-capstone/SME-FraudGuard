"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  type ConsultationRequestItem,
  type ConsultationRequestListQuery,
  type ConsultationRequestMarkConsultedPayload,
  type ConsultationRequestPageResponse,
  type ConsultationStatusFilter,
} from "@/types/consultation";
import {
  fetchConsultationDetail,
  fetchConsultationPage,
  markConsultationRequestConsulted,
} from "@/services/consultations";
import { DEFAULT_WORKSPACE_PAGE_SIZE } from "@/services/workspaces";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import {
  buildPaginationTokens,
  formatWorkspaceTimestamp,
} from "./PlatformWorkspaceListView";
import styles from "./SecurityDashboard.module.css";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

type ViewStatus = "loading" | "ready" | "forbidden" | "api_pending" | "error";

interface ActionBannerState {
  readonly kind: "success" | "error";
  readonly message: string;
}

function isAbortError(err: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

function readErrorMeta(err: unknown): { code?: string; status?: number } {
  if (!err || typeof err !== "object") return {};
  const rec = err as { code?: unknown; status?: unknown };
  return {
    code: typeof rec.code === "string" ? rec.code : undefined,
    status: typeof rec.status === "number" ? rec.status : undefined,
  };
}

export interface PlatformConsultationRequestsViewProps {
  readonly viewerRole?: string;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadPage?: (
    query: ConsultationRequestListQuery,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<ConsultationRequestPageResponse>;
  readonly loadDetail?: (
    id: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<ConsultationRequestItem>;
  readonly markConsulted?: (
    id: string,
    payload: ConsultationRequestMarkConsultedPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<ConsultationRequestItem>;
}

export function PlatformConsultationRequestsView({
  viewerRole = "PLATFORM_ADMIN",
  onSessionExpired,
  onUnauthenticated,
  loadPage = fetchConsultationPage,
  loadDetail,
  markConsulted = markConsultationRequestConsulted,
}: PlatformConsultationRequestsViewProps) {
  const { language, t } = useLanguage();
  const copy = t.platformConsultations;
  const isAdminViewer = viewerRole === "PLATFORM_ADMIN";
  const effectiveLoadDetail =
    loadDetail ?? (loadPage === fetchConsultationPage ? fetchConsultationDetail : undefined);

  const [query, setQuery] = useState<ConsultationRequestListQuery>({
    status: "ALL",
    page: 0,
    size: DEFAULT_WORKSPACE_PAGE_SIZE,
  });
  const [reloadNonce, setReloadNonce] = useState(0);
  const [viewStatus, setViewStatus] = useState<ViewStatus>(
    isAdminViewer ? "loading" : "forbidden",
  );
  const [pageData, setPageData] =
    useState<ConsultationRequestPageResponse | null>(null);
  const [detailItem, setDetailItem] =
    useState<ConsultationRequestItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [pendingConsultConfirm, setPendingConsultConfirm] =
    useState<ConsultationRequestItem | null>(null);
  const [actionBanner, setActionBanner] = useState<ActionBannerState | null>(
    null,
  );
  const requestSeqRef = useRef(0);
  const detailRequestSeqRef = useRef(0);
  const detailAbortRef = useRef<AbortController | null>(null);
  const markingGuardRef = useRef(false);

  const handleCloseDetail = useCallback(() => {
    detailRequestSeqRef.current += 1;
    detailAbortRef.current?.abort();
    detailAbortRef.current = null;
    setDetailLoading(false);
    setDetailError(null);
    setDetailNotFound(false);
    setDetailItem(null);
  }, []);

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
      detailAbortRef.current = null;
    };
  }, []);

  const detailDialogRef = useDialogFocus(detailItem !== null, handleCloseDetail);

  const handlersRef = useRef({
    loadPage,
    loadDetail: effectiveLoadDetail,
    onSessionExpired,
    onUnauthenticated,
  });
  useEffect(() => {
    handlersRef.current = {
      loadPage,
      loadDetail: effectiveLoadDetail,
      onSessionExpired,
      onUnauthenticated,
    };
  });

  const handleAuthOrPermissionError = useCallback((err: unknown): boolean => {
    const { code, status } = readErrorMeta(err);
    if (status === 401 || code === "UNAUTHENTICATED" || code === "SESSION_EXPIRED") {
      setPendingConsultConfirm(null);
      setDetailItem(null);
      setPageData(null);
      setActionBanner(null);
      setViewStatus("error");
      if (code === "UNAUTHENTICATED") {
        handlersRef.current.onUnauthenticated?.();
      } else {
        handlersRef.current.onSessionExpired?.();
      }
      return true;
    }
    if (status === 403 || code === "FORBIDDEN") {
      setPendingConsultConfirm(null);
      setDetailItem(null);
      setPageData(null);
      setActionBanner(null);
      setViewStatus("forbidden");
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!isAdminViewer) {
      setPageData(null);
      setDetailItem(null);
      setViewStatus("forbidden");
      return;
    }

    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    setViewStatus("loading");

    handlersRef.current
      .loadPage(query, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        if (data.items.length === 0 && data.totalElements > 0 && query.page > 0) {
          const fallbackPage = Math.min(
            query.page - 1,
            Math.max(0, data.totalPages - 1),
          );
          setQuery((prev) => ({ ...prev, page: fallbackPage }));
          return;
        }
        setPageData(data);
        setViewStatus("ready");
      })
      .catch((err: unknown) => {
        if (
          controller.signal.aborted ||
          seq !== requestSeqRef.current ||
          isAbortError(err)
        ) {
          return;
        }
        if (handleAuthOrPermissionError(err)) {
          return;
        }
        const { code } = readErrorMeta(err);
        setPageData(null);
        setViewStatus(code === "API_NOT_CONNECTED" ? "api_pending" : "error");
      });

    return () => {
      controller.abort();
    };
  }, [isAdminViewer, query, reloadNonce, handleAuthOrPermissionError]);

  const handleFilterChange = (nextStatus: ConsultationStatusFilter) => {
    setActionBanner((prev) => (prev?.kind === "error" ? null : prev));
    setQuery((prev) =>
      prev.status === nextStatus && prev.page === 0
        ? prev
        : { ...prev, status: nextStatus, page: 0 },
    );
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 0) return;
    setQuery((prev) => (prev.page === nextPage ? prev : { ...prev, page: nextPage }));
  };

  const handlePageSizeChange = (nextSize: number) => {
    if (!PAGE_SIZE_OPTIONS.includes(nextSize as (typeof PAGE_SIZE_OPTIONS)[number])) {
      return;
    }
    setQuery((prev) => ({ ...prev, size: nextSize, page: 0 }));
  };

  const handleRefresh = () => {
    setActionBanner(null);
    setReloadNonce((prev) => prev + 1);
  };

  const handleOpenDetail = useCallback(
    (item: ConsultationRequestItem) => {
      detailRequestSeqRef.current += 1;
      const seq = detailRequestSeqRef.current;
      detailAbortRef.current?.abort();
      detailAbortRef.current = null;

      setDetailItem(item);
      setDetailError(null);
      setDetailNotFound(false);

      const loader = handlersRef.current.loadDetail;
      if (!loader) {
        setDetailLoading(false);
        return;
      }

      const controller = new AbortController();
      detailAbortRef.current = controller;
      setDetailLoading(true);

      loader(item.id, { signal: controller.signal })
        .then((fresh) => {
          if (controller.signal.aborted || seq !== detailRequestSeqRef.current) {
            return;
          }
          setDetailItem(fresh);
          setDetailLoading(false);
        })
        .catch((err: unknown) => {
          if (
            controller.signal.aborted ||
            seq !== detailRequestSeqRef.current ||
            isAbortError(err)
          ) {
            return;
          }
          setDetailLoading(false);
          if (handleAuthOrPermissionError(err)) {
            return;
          }
          const { code, status } = readErrorMeta(err);
          if (status === 404 || code === "NOT_FOUND") {
            setDetailNotFound(true);
            setDetailError(copy.detail.notFound);
            setReloadNonce((prev) => prev + 1);
            return;
          }
          setDetailError(copy.detail.loadError);
        });
    },
    [copy.detail.loadError, copy.detail.notFound, handleAuthOrPermissionError],
  );

  const handleRequestMarkConsulted = (item: ConsultationRequestItem) => {
    if (markingGuardRef.current || markingId !== null || item.status !== "PENDING") {
      return;
    }
    setPendingConsultConfirm(item);
  };

  const handleCancelMarkConsulted = () => {
    if (markingGuardRef.current || markingId !== null) {
      return;
    }
    setPendingConsultConfirm(null);
  };

  const handleMarkConsulted = async (item: ConsultationRequestItem) => {
    if (markingGuardRef.current || markingId !== null || item.status !== "PENDING") {
      return;
    }
    markingGuardRef.current = true;
    setMarkingId(item.id);
    setActionBanner(null);
    try {
      const updated = await markConsulted(item.id, { version: item.version });
      setPendingConsultConfirm(null);
      setDetailItem((prev) => (prev && prev.id === item.id ? updated : prev));
      setDetailError(null);
      setDetailNotFound(false);
      setActionBanner({
        kind: "success",
        message: copy.notices.markedSuccess.replace(
          "{enterprise}",
          item.enterpriseName,
        ),
      });
      setReloadNonce((prev) => prev + 1);
    } catch (err: unknown) {
      if (isAbortError(err)) return;
      setPendingConsultConfirm(null);
      if (handleAuthOrPermissionError(err)) return;
      const { code, status } = readErrorMeta(err);
      if (status === 409 || code === "CONFLICT") {
        setActionBanner({
          kind: "error",
          message: copy.notices.markConflict.replace(
            "{enterprise}",
            item.enterpriseName,
          ),
        });
        setReloadNonce((prev) => prev + 1);
        if (detailItem && detailItem.id === item.id) {
          handleOpenDetail(detailItem);
        }
        return;
      }
      if (status === 404 || code === "NOT_FOUND") {
        setActionBanner({
          kind: "error",
          message: copy.notices.markNotFound.replace(
            "{enterprise}",
            item.enterpriseName,
          ),
        });
        if (detailItem && detailItem.id === item.id) {
          handleCloseDetail();
        }
        setReloadNonce((prev) => prev + 1);
        return;
      }
      setActionBanner({
        kind: "error",
        message: copy.notices.markFailed.replace(
          "{enterprise}",
          item.enterpriseName,
        ),
      });
    } finally {
      markingGuardRef.current = false;
      setMarkingId(null);
    }
  };

  const isLoading = viewStatus === "loading";
  const items = pageData?.items ?? [];
  const totalElements = pageData?.totalElements ?? 0;
  const totalPages = pageData?.totalPages ?? 0;
  const currentZeroBasedPage = pageData?.page ?? query.page;
  const currentPageSize = pageData?.size ?? query.size;

  const paginationTokens = useMemo(
    () => buildPaginationTokens(currentZeroBasedPage, totalPages),
    [currentZeroBasedPage, totalPages],
  );

  const rangeFrom =
    totalElements === 0 ? 0 : currentZeroBasedPage * currentPageSize + 1;
  const rangeTo =
    totalElements === 0
      ? 0
      : Math.min(totalElements, rangeFrom + items.length - 1);
  const rangeText = copy.pagination.showingRange
    .replace("{from}", String(rangeFrom))
    .replace("{to}", String(rangeTo))
    .replace("{total}", String(totalElements));

  const renderStatusBadge = (status: ConsultationRequestItem["status"]) => {
    const isConsulted = status === "CONSULTED";
    return (
      <span
        className={`${styles.badge} ${isConsulted ? styles.low : styles.medium}`}
      >
        {isConsulted ? copy.status.consulted : copy.status.pending}
      </span>
    );
  };

  const renderContactChannel = (item: ConsultationRequestItem) => {
    const hasEmail = Boolean(item.contactEmail);
    const hasPhone = Boolean(item.contactPhone);
    if (!hasEmail && !hasPhone) {
      return <span className={styles.muted}>{copy.emptyValue}</span>;
    }
    return (
      <div className={styles.consultationChannelStack}>
        {item.contactEmail && <span>{item.contactEmail}</span>}
        {item.contactPhone && <span>{item.contactPhone}</span>}
      </div>
    );
  };

  if (viewStatus === "forbidden") {
    return (
      <div className={styles.authWorkspaceStack}>
        <div className={styles.pageHeading}>
          <div>
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
        </div>

        <section className={styles.panel} role="alert">
          <div className={styles.workspaceStateBox}>
            <ShieldAlert
              size={22}
              color="var(--high-text)"
              aria-hidden="true"
            />
            <h2 className={styles.workspaceStateTitle}>
              {copy.states.forbiddenTitle}
            </h2>
            <p className={styles.workspaceStateDesc}>
              {copy.states.forbiddenDesc}
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.onboardingContainer}>
      <div className={styles.pageHeading}>
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.subtitle}</p>
        </div>
        <div className={styles.workspaceDirectoryHeaderActions}>
          <button
            type="button"
            className={styles.button}
            onClick={handleRefresh}
            disabled={isLoading}
            aria-busy={isLoading}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{isLoading ? copy.refreshingBtn : copy.refreshBtn}</span>
          </button>
        </div>
      </div>

      <section
        className={`${styles.panel} ${styles.tablePanel}`}
        aria-busy={isLoading}
      >
        <div className={styles.consultationFilterBar}>
          <div
            className={styles.tabs}
            role="group"
            aria-label={copy.filters.groupLabel}
          >
            {(
              [
                ["ALL", copy.filters.all],
                ["PENDING", copy.filters.pending],
                ["CONSULTED", copy.filters.consulted],
              ] as const
            ).map(([filterKey, label]) => {
              const isActive = query.status === filterKey;
              return (
                <button
                  key={filterKey}
                  type="button"
                  className={`${styles.tab} ${isActive ? styles.tabActive : ""}`}
                  aria-pressed={isActive}
                  onClick={() => handleFilterChange(filterKey)}
                >
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.workspaceDirectoryMetaGroup}>
            {viewStatus === "ready" && pageData && (
              <span className={styles.tabCount}>
                {copy.totalBadge.replace("{count}", String(totalElements))}
              </span>
            )}
            <select
              className={styles.control}
              aria-label={copy.pageSizeAria}
              value={currentPageSize}
              onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              disabled={isLoading}
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} {copy.perPageSuffix}
                </option>
              ))}
            </select>
          </div>
        </div>

        {actionBanner && (
          <div
            className={
              actionBanner.kind === "success"
                ? styles.consultationSuccessBanner
                : styles.consultationErrorBanner
            }
            role={actionBanner.kind === "error" ? "alert" : "status"}
            aria-live="polite"
          >
            {actionBanner.kind === "success" ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              <AlertCircle size={16} aria-hidden="true" />
            )}
            <span>{actionBanner.message}</span>
          </div>
        )}

        {viewStatus === "api_pending" || viewStatus === "error" ? (
          <div className={styles.workspaceStateBox} role="alert">
            <AlertCircle
              size={22}
              color="var(--critical-text)"
              aria-hidden="true"
            />
            <h2 className={styles.workspaceStateTitle}>
              {viewStatus === "api_pending"
                ? copy.states.apiPendingTitle
                : copy.states.errorTitle}
            </h2>
            <p className={styles.workspaceStateDesc}>
              {viewStatus === "api_pending"
                ? copy.states.apiPendingDesc
                : copy.states.errorDesc}
            </p>
            <div className={styles.workspaceStateActions}>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleRefresh}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>{copy.states.retryBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className={styles.tableScroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{language === "vi" ? "STT" : "#"}</th>
                    <th scope="col">{copy.columns.enterprise}</th>
                    <th scope="col">{copy.columns.contactName}</th>
                    <th scope="col">{copy.columns.contactChannel}</th>
                    <th scope="col">{copy.columns.message}</th>
                    <th scope="col">{copy.columns.submittedAt}</th>
                    <th scope="col">{copy.columns.status}</th>
                    <th scope="col">{copy.columns.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && (
                    <tr>
                      <td colSpan={8} className={styles.workspaceStateCell}>
                        <div
                          className={styles.workspaceStateBox}
                          role="status"
                          aria-live="polite"
                        >
                          <strong className={styles.workspaceStateTitle}>
                            {copy.states.loadingTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {copy.states.loadingDesc}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    items.map((item, idx) => {
                      const isRowMarking = markingId === item.id;
                      return (
                        <tr key={item.id}>
                          <td>{currentZeroBasedPage * currentPageSize + idx + 1}</td>
                          <td className={styles.workspaceWrapCell}>
                            <button
                              type="button"
                              className={styles.workspaceNameTrigger}
                              aria-label={copy.actions.openDetailAria.replace(
                                "{enterprise}",
                                item.enterpriseName,
                              )}
                              aria-haspopup="dialog"
                              onClick={() => handleOpenDetail(item)}
                            >
                              {item.enterpriseName}
                            </button>
                            {item.website && (
                              <span className={styles.consultationWebsiteMeta}>
                                {item.website}
                              </span>
                            )}
                          </td>
                          <td className={styles.workspaceWrapCell}>
                            {item.contactName}
                          </td>
                          <td className={styles.workspaceWrapCell}>
                            {renderContactChannel(item)}
                          </td>
                          <td className={styles.workspaceWrapCell}>
                            <div className={styles.consultationMessagePreview}>
                              {item.message}
                            </div>
                          </td>
                          <td className={styles.workspaceUpdatedCell}>
                            {formatWorkspaceTimestamp(
                              item.createdAt,
                              language,
                              copy.emptyValue,
                            )}
                          </td>
                          <td>{renderStatusBadge(item.status)}</td>
                          <td className={styles.workspaceWrapCell}>
                            <div className={styles.consultationRowActions}>
                              <DetailAction
                                ariaHasPopup="dialog"
                                ariaLabel={copy.actions.openDetailAria.replace(
                                  "{enterprise}",
                                  item.enterpriseName,
                                )}
                                onClick={() => handleOpenDetail(item)}
                              />
                              {item.status === "PENDING" && (
                                <button
                                  type="button"
                                  className={styles.btnPrimary}
                                  onClick={() => handleRequestMarkConsulted(item)}
                                  disabled={markingId !== null}
                                  aria-busy={isRowMarking}
                                >
                                  {isRowMarking
                                    ? copy.actions.markingConsultedBtn
                                    : copy.actions.markConsultedBtn}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                  {!isLoading && items.length === 0 && query.status === "ALL" && (
                    <tr>
                      <td colSpan={8} className={styles.workspaceStateCell}>
                        <div className={styles.workspaceStateBox}>
                          <strong className={styles.workspaceStateTitle}>
                            {copy.states.emptyTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {copy.states.emptyDesc}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {!isLoading && items.length === 0 && query.status !== "ALL" && (
                    <tr>
                      <td colSpan={8} className={styles.workspaceStateCell}>
                        <div className={styles.workspaceStateBox}>
                          <strong className={styles.workspaceStateTitle}>
                            {copy.states.noFilterMatchesTitle}
                          </strong>
                          <span className={styles.workspaceStateDesc}>
                            {copy.states.noFilterMatchesDesc}
                          </span>
                          <div className={styles.workspaceStateActions}>
                            <button
                              type="button"
                              className={styles.btnSecondary}
                              onClick={() => handleFilterChange("ALL")}
                            >
                              {copy.filters.resetToAllBtn}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {viewStatus === "ready" && totalElements > 0 && (
              <div className={styles.pagination}>
                <span className={styles.paginationInfo}>{rangeText}</span>
                <div className={styles.paginationControls}>
                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() => handlePageChange(currentZeroBasedPage - 1)}
                    disabled={isLoading || currentZeroBasedPage <= 0}
                  >
                    {copy.pagination.previous}
                  </button>

                  {paginationTokens.map((token) =>
                    typeof token === "number" ? (
                      <button
                        key={token}
                        type="button"
                        className={`${styles.paginationBtn} ${
                          token === currentZeroBasedPage
                            ? styles.paginationBtnActive
                            : ""
                        }`}
                        aria-label={copy.pagination.goToPageAria.replace(
                          "{page}",
                          String(token + 1),
                        )}
                        aria-current={
                          token === currentZeroBasedPage ? "page" : undefined
                        }
                        onClick={() => handlePageChange(token)}
                        disabled={isLoading}
                      >
                        {token + 1}
                      </button>
                    ) : (
                      <span
                        key={token}
                        className={styles.workspacePaginationEllipsis}
                        aria-hidden="true"
                      >
                        ...
                      </span>
                    ),
                  )}

                  <button
                    type="button"
                    className={styles.paginationBtn}
                    onClick={() => handlePageChange(currentZeroBasedPage + 1)}
                    disabled={
                      isLoading ||
                      totalPages === 0 ||
                      currentZeroBasedPage + 1 >= totalPages
                    }
                  >
                    {copy.pagination.next}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {detailItem && (
        <div
          className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop}`}
          onClick={(e) => {
            if (e.target === e.currentTarget && markingId === null) {
              handleCloseDetail();
            }
          }}
        >
          <div
            ref={detailDialogRef}
            className={`${styles.onboardingModalDialog} ${styles.workspaceDetailDialog}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="platform-consultation-detail-title"
            aria-busy={markingId === detailItem.id}
            tabIndex={-1}
          >
            <div className={styles.onboardingModalHeader}>
              <div className={styles.workspaceDetailHeaderMain}>
                <div
                  className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
                >
                  <MessageSquare size={15} aria-hidden="true" />
                </div>
                <div className={styles.workspaceDetailTitleWrap}>
                  <h2
                    id="platform-consultation-detail-title"
                    className={styles.workspaceDetailTitle}
                  >
                    {detailItem.enterpriseName}
                  </h2>
                  <p className={styles.onboardingCardSub}>
                    {copy.detail.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className={styles.drawerCloseBtn}
                aria-label={copy.actions.closeAria}
                onClick={handleCloseDetail}
                disabled={markingId === detailItem.id}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div
              className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
            >
              {detailLoading && (
                <div className={styles.consultationSuccessBanner} role="status" aria-live="polite">
                  <span>{copy.detail.loading}</span>
                </div>
              )}

              {detailError && (
                <div className={styles.modalErrorBanner} role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{detailError}</span>
                  {!detailNotFound && (
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => handleOpenDetail(detailItem)}
                    >
                      {copy.states.retryBtn}
                    </button>
                  )}
                </div>
              )}

              {actionBanner?.kind === "error" && (
                <div className={styles.modalErrorBanner} role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{actionBanner.message}</span>
                </div>
              )}

              <dl className={styles.specificationReadOnly}>
                <div>
                  <dt>{copy.detail.status}</dt>
                  <dd>{renderStatusBadge(detailItem.status)}</dd>
                </div>
                <div>
                  <dt>{copy.detail.enterpriseName}</dt>
                  <dd>{detailItem.enterpriseName}</dd>
                </div>
                <div>
                  <dt>{copy.detail.contactName}</dt>
                  <dd>{detailItem.contactName}</dd>
                </div>
                <div>
                  <dt>{copy.detail.contactEmail}</dt>
                  <dd>{detailItem.contactEmail ?? copy.emptyValue}</dd>
                </div>
                <div>
                  <dt>{copy.detail.contactPhone}</dt>
                  <dd>{detailItem.contactPhone ?? copy.emptyValue}</dd>
                </div>
                <div>
                  <dt>{copy.detail.website}</dt>
                  <dd>{detailItem.website ?? copy.emptyValue}</dd>
                </div>
                <div>
                  <dt>{copy.detail.submittedAt}</dt>
                  <dd>
                    {formatWorkspaceTimestamp(
                      detailItem.createdAt,
                      language,
                      copy.emptyValue,
                    )}
                  </dd>
                </div>
                {detailItem.status === "CONSULTED" && detailItem.consultedAt && (
                  <div>
                    <dt>{copy.detail.consultedAt}</dt>
                    <dd>
                      {formatWorkspaceTimestamp(
                        detailItem.consultedAt,
                        language,
                        copy.emptyValue,
                      )}
                    </dd>
                  </div>
                )}
                <div>
                  <dt>{copy.detail.message}</dt>
                  <dd className={styles.workspaceSpecContent}>
                    {detailItem.message}
                  </dd>
                </div>
              </dl>
            </div>

            <div className={styles.onboardingModalFooter}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={handleCloseDetail}
                disabled={markingId === detailItem.id}
              >
                {copy.actions.closeBtn}
              </button>
              {detailItem.status === "PENDING" && !detailNotFound && (
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => handleRequestMarkConsulted(detailItem)}
                  disabled={markingId !== null || detailLoading}
                  aria-busy={markingId === detailItem.id}
                >
                  {markingId === detailItem.id
                    ? copy.actions.markingConsultedBtn
                    : copy.actions.markConsultedBtn}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {pendingConsultConfirm && (
        <ActionConfirmDialog
          open={true}
          titleId="platform-consultation-confirm-title"
          descId="platform-consultation-confirm-desc"
          title={copy.confirm.title}
          prompt={copy.confirm.prompt
            .replace("{contact}", pendingConsultConfirm.contactName)
            .replace("{enterprise}", pendingConsultConfirm.enterpriseName)}
          cancelLabel={copy.confirm.cancelBtn}
          confirmLabel={copy.confirm.confirmBtn}
          confirmingLabel={copy.actions.markingConsultedBtn}
          isSubmitting={markingId === pendingConsultConfirm.id}
          tone="primary"
          initialFocus="cancel"
          icon={<CheckCircle2 size={15} aria-hidden="true" />}
          onCancel={handleCancelMarkConsulted}
          onConfirm={() => void handleMarkConsulted(pendingConsultConfirm)}
        />
      )}
    </div>
  );
}
