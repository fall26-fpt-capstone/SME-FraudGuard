"use client";

import { useCallback, useEffect, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { fetchPlanOfferPage, type PlanOfferQuery, type PlanOfferPage } from "@/services/plan-offers";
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
        {result.items.length === 0 ? <p>{vi ? "Không có gói dịch vụ phù hợp." : "No matching plan offers."}</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Loại" : "Type"}</th><th>{vi ? "Giá tháng" : "Monthly price"}</th><th>{vi ? "Giá năm" : "Annual price"}</th><th>{vi ? "Tình trạng" : "Availability"}</th></tr></thead><tbody>{result.items.map((offer) => <tr key={offer.id}><td><strong>{offer.name}</strong>{offer.description && <div className={styles.muted}>{offer.description}</div>}</td><td>{offer.planType === "FREE" ? "Free" : "Subscription"}</td><td>{offer.monthlyPrice === null ? "—" : `${offer.monthlyPrice} ${offer.currency ?? ""}`}</td><td>{offer.annualPrice === null ? "—" : `${offer.annualPrice} ${offer.currency ?? ""}`}</td><td>{offer.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</td></tr>)}</tbody></table></div>}
        <div className={styles.setupFooter}><p>{result.totalElements} {vi ? "gói" : "offers"} · {vi ? "Trang" : "Page"} {result.page + 1}/{Math.max(result.totalPages, 1)}</p><div><button type="button" className={styles.btnSecondary} disabled={query.page === 0} onClick={() => setQuery((value) => ({ ...value, page: value.page - 1 }))}>{vi ? "Trước" : "Previous"}</button>{" "}<button type="button" className={styles.btnSecondary} disabled={query.page + 1 >= result.totalPages} onClick={() => setQuery((value) => ({ ...value, page: value.page + 1 }))}>{vi ? "Sau" : "Next"}</button></div></div>
      </>}
    </section>
  </div>;
}
