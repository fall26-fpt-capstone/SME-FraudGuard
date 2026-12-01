"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { fetchPlanOfferDetail, fetchPlanOfferPage, type PlanOffer, type PlanOfferQuery, type PlanOfferPage } from "@/services/plan-offers";
import { WorkspaceServiceError } from "@/services/workspaces";
import styles from "./SecurityDashboard.module.css";

interface Props {
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
}

const initialQuery: PlanOfferQuery = { search: "", planType: "", available: "", page: 0 };

export function PlatformPlanOfferListView({ onSessionExpired, onUnauthenticated }: Props) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const [search, setSearch] = useState("");
  const [planType, setPlanType] = useState<PlanOfferQuery["planType"]>("");
  const [available, setAvailable] = useState<PlanOfferQuery["available"]>("");
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<PlanOfferPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<PlanOffer | null>(null);
  const [detailId, setDetailId] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef<AbortController | null>(null);

  const closeDetail = () => {
    detailRequest.current?.abort();
    setDetailOpen(false);
    setDetail(null);
    setDetailId("");
    setDetailLoading(false);
    setDetailError("");
  };
  const detailDialogRef = useDialogFocus(detailOpen, closeDetail);

  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetail = async (id: string) => {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setDetailId(id);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const offer = await fetchPlanOfferDetail(id, controller.signal);
      if (!controller.signal.aborted) setDetail(offer);
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof WorkspaceServiceError && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      setDetailError(cause instanceof WorkspaceServiceError && cause.status === 404
        ? (vi ? "Không tìm thấy gói dịch vụ." : "Plan offer not found.")
        : cause instanceof WorkspaceServiceError && cause.status === 403
          ? (vi ? "Bạn không có quyền xem gói dịch vụ." : "You cannot view this plan offer.")
          : (vi ? "Không tải được chi tiết gói. Vui lòng thử lại." : "Could not load plan details. Please try again."));
    } finally {
      if (!controller.signal.aborted) setDetailLoading(false);
    }
  };

  const handleError = useCallback((cause: unknown) => {
    if (cause instanceof WorkspaceServiceError && cause.status === 401) {
      (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
      return;
    }
    setError(cause instanceof WorkspaceServiceError && cause.status === 403
      ? (vi ? "Bạn không có quyền xem gói dịch vụ." : "You cannot view plan offers.")
      : (vi ? "Không tải được gói dịch vụ. Vui lòng thử lại." : "Could not load plan offers. Please try again."));
  }, [onSessionExpired, onUnauthenticated, vi]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchPlanOfferPage(query, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((cause) => { if (!controller.signal.aborted) handleError(cause); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, retry, handleError]);

  const applyFilters = () => setQuery({ search: search.trim(), planType, available, page: 0 });

  return <div className={styles.onboardingContainer}>
    <div className={styles.pageHeading}><div><h1>{vi ? "Gói dịch vụ" : "Plan offers"}</h1></div></div>
    <section className={`${styles.panel} ${styles.workflowPanel}`}>
      <form className={styles.onboardingCreateForm} onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
        <label>{vi ? "Tên gói" : "Offer name"}<input className={styles.control} maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>{vi ? "Loại gói" : "Plan type"}<select className={styles.control} value={planType} onChange={(event) => setPlanType(event.target.value as PlanOfferQuery["planType"])}><option value="">{vi ? "Tất cả" : "All"}</option><option value="FREE">Free</option><option value="SUBSCRIPTION">Subscription</option></select></label>
        <label>{vi ? "Tình trạng cung cấp" : "Availability"}<select className={styles.control} value={available} onChange={(event) => setAvailable(event.target.value as PlanOfferQuery["available"])}><option value="">{vi ? "Tất cả" : "All"}</option><option value="true">{vi ? "Đang cung cấp" : "Available"}</option><option value="false">{vi ? "Ngừng cung cấp" : "Unavailable"}</option></select></label>
        <button type="submit" className={styles.btnPrimary}>{vi ? "Lọc" : "Apply"}</button>
      </form>
      {loading && <p role="status">{vi ? "Đang tải gói dịch vụ…" : "Loading plan offers…"}</p>}
      {error && <p role="alert" className={styles.workflowError}>{error} <button type="button" onClick={() => setRetry((value) => value + 1)}>{vi ? "Thử lại" : "Retry"}</button></p>}
      {!loading && !error && result && <>
        {result.items.length === 0 ? <p>{vi ? "Không có gói dịch vụ phù hợp." : "No matching plan offers."}</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Loại" : "Type"}</th><th>{vi ? "Giá tháng" : "Monthly price"}</th><th>{vi ? "Giá năm" : "Annual price"}</th><th>{vi ? "Tình trạng" : "Availability"}</th><th>{vi ? "Chi tiết" : "Details"}</th></tr></thead><tbody>{result.items.map((offer) => <tr key={offer.id}><td><strong>{offer.name}</strong>{offer.description && <div className={styles.muted}>{offer.description}</div>}</td><td>{offer.planType === "FREE" ? "Free" : "Subscription"}</td><td>{offer.monthlyPrice === null ? "—" : `${offer.monthlyPrice} ${offer.currency ?? ""}`}</td><td>{offer.annualPrice === null ? "—" : `${offer.annualPrice} ${offer.currency ?? ""}`}</td><td>{offer.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</td><td><button type="button" className={styles.btnSecondary} onClick={() => void openDetail(offer.id)}>{vi ? "Xem chi tiết" : "View details"}</button></td></tr>)}</tbody></table></div>}
        <div className={styles.setupFooter}><p>{result.totalElements} {vi ? "gói" : "offers"} · {vi ? "Trang" : "Page"} {result.page + 1}/{Math.max(result.totalPages, 1)}</p><div><button type="button" className={styles.btnSecondary} disabled={query.page === 0} onClick={() => setQuery((value) => ({ ...value, page: value.page - 1 }))}>{vi ? "Trước" : "Previous"}</button>{" "}<button type="button" className={styles.btnSecondary} disabled={query.page + 1 >= result.totalPages} onClick={() => setQuery((value) => ({ ...value, page: value.page + 1 }))}>{vi ? "Sau" : "Next"}</button></div></div>
      </>}
    </section>
    {detailOpen && <div className={styles.builderOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
      <div ref={detailDialogRef} className={styles.builderModal} role="dialog" aria-modal="true" aria-labelledby="plan-offer-detail-title" tabIndex={-1}>
        <div className={styles.builderHeader}><h2 id="plan-offer-detail-title" className={styles.builderTitle}>{vi ? "Chi tiết gói dịch vụ" : "Plan offer details"}</h2></div>
        <div className={styles.builderBody}>
          {detailLoading && <p role="status">{vi ? "Đang tải chi tiết…" : "Loading details…"}</p>}
          {detailError && <p role="alert" className={styles.workflowError}>{detailError} <button type="button" onClick={() => void openDetail(detailId)}>{vi ? "Thử lại" : "Retry"}</button></p>}
          {detail && <dl className={styles.specificationReadOnly}>
            <div><dt>{vi ? "Tên gói" : "Offer name"}</dt><dd>{detail.name}</dd></div>
            <div><dt>{vi ? "Mô tả" : "Description"}</dt><dd>{detail.description ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Loại gói" : "Plan type"}</dt><dd>{detail.planType === "FREE" ? "Free" : "Subscription"}</dd></div>
            <div><dt>{vi ? "Giá tháng" : "Monthly price"}</dt><dd>{detail.monthlyPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.monthlyPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Giá năm" : "Annual price"}</dt><dd>{detail.annualPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.annualPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Thông tin thuế" : "Tax treatment"}</dt><dd>{detail.taxTreatment ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Tình trạng cung cấp" : "Availability"}</dt><dd>{detail.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</dd></div>
            <div><dt>{vi ? "Phiên bản" : "Version"}</dt><dd>{detail.version}</dd></div>
          </dl>}
          <div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} onClick={closeDetail}>{vi ? "Đóng" : "Close"}</button></div>
        </div>
      </div>
    </div>}
  </div>;
}
