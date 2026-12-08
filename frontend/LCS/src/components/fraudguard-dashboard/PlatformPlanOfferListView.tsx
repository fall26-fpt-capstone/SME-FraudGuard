"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Pencil, Trash2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { createPlanOffer, deletePlanOffer, fetchPlanOfferDetail, fetchPlanOfferHistory, fetchPlanOfferPage, retirePlanOffer, updatePlanOffer, type PlanOfferInput, type PlanOfferHistoryPage, type PlanOffer, type PlanOfferQuery, type PlanOfferPage } from "@/services/plan-offers";
import { WorkspaceServiceError } from "@/services/workspaces";
import { ActionConfirmDialog, type ConfirmChangeItem } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./SecurityDashboard.module.css";
import modalStyles from "./PlatformPlanOfferModal.module.css";

interface Props {
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
}

const initialQuery: PlanOfferQuery = { search: "", planType: "", available: "", page: 0 };
const emptyOffer: PlanOfferInput & { available: boolean } = { name: "", description: "", planType: "FREE", monthlyPrice: 0, annualPrice: 0, currency: "VND", taxTreatment: "", available: true };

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
  const [mode, setMode] = useState<"detail" | "create" | "edit" | "history">("detail");
  const [draft, setDraft] = useState(emptyOffer);
  const [monthlyPriceText, setMonthlyPriceText] = useState("0");
  const [annualPriceText, setAnnualPriceText] = useState("0");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<
    "name" | "description" | "monthlyPrice" | "annualPrice" | "currency" | "taxTreatment",
    string
  >>>({});
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<PlanOfferHistoryPage | null>(null);
  const [historyPage, setHistoryPage] = useState(0);
  const [pendingEditConfirm, setPendingEditConfirm] = useState<{
    readonly offerId: string;
    readonly offerName: string;
    readonly version: number;
    readonly metadata: PlanOfferInput;
    readonly changes: readonly ConfirmChangeItem[];
  } | null>(null);
  const [pendingRetireOffer, setPendingRetireOffer] = useState<PlanOffer | null>(null);
  const [pendingDeleteOffer, setPendingDeleteOffer] = useState<PlanOffer | null>(null);
  const [deleteConflictReload, setDeleteConflictReload] = useState(false);
  const [listNotice, setListNotice] = useState("");
  const detailRequest = useRef<AbortController | null>(null);
  const savingGuardRef = useRef(false);

  const closeDetail = () => {
    if (savingGuardRef.current) return;
    detailRequest.current?.abort();
    setDetailOpen(false);
    setDetail(null);
    setDetailId("");
    setDetailLoading(false);
    setDetailError("");
    setDeleteConflictReload(false);
    setHistory(null);
    setPendingEditConfirm(null);
    setPendingRetireOffer(null);
    setPendingDeleteOffer(null);
    setMode("detail");
  };
  const detailDialogRef = useDialogFocus(
    detailOpen && !pendingEditConfirm && !pendingRetireOffer && !pendingDeleteOffer,
    closeDetail,
  );

  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetail = async (id: string) => {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setDetailId(id);
    setDetail(null);
    setDetailError("");
    setDeleteConflictReload(false);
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

  const openCreate = () => {
    setDraft({ ...emptyOffer });
    setMonthlyPriceText("0");
    setAnnualPriceText("0");
    setFieldErrors({});
    setDetail(null);
    setDetailError("");
    setMode("create");
    setDetailOpen(true);
  };

  const openEdit = () => {
    if (!detail) return;
    const m = detail.monthlyPrice ?? 0;
    const a = detail.annualPrice ?? 0;
    setDraft({ name: detail.name, description: detail.description ?? "", planType: detail.planType,
      monthlyPrice: m, annualPrice: a,
      currency: detail.currency ?? "VND", taxTreatment: detail.taxTreatment ?? "", available: detail.available });
    setMonthlyPriceText(String(m));
    setAnnualPriceText(String(a));
    setFieldErrors({});
    setDetailError("");
    setMode("edit");
  };

  const handleWriteError = (cause: unknown, fallback: string) => {
    if (cause instanceof WorkspaceServiceError && cause.status === 401) {
      closeDetail();
      (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
      return;
    }
    setDetailError(cause instanceof WorkspaceServiceError && cause.status === 409
      ? (vi ? "Gói đã được thay đổi. Đóng rồi mở lại để lấy phiên bản mới." : "Offer changed. Close and reopen for the latest version.")
      : cause instanceof WorkspaceServiceError && cause.status === 403
        ? (vi ? "Bạn không có quyền thay đổi gói." : "You cannot change this offer.") : fallback);
  };

  const formatOfferPrice = (amount: number | null, currency: string | null) =>
    amount === null ? (vi ? "Chưa có" : "Not provided") : `${amount} ${currency ?? ""}`.trim();

  const executeSaveOffer = async (
    targetMode: "create" | "edit",
    payload: PlanOfferInput & { available?: boolean },
    target?: { readonly offerId: string; readonly version: number },
  ) => {
    if (savingGuardRef.current || saving) return;
    savingGuardRef.current = true;
    setSaving(true);
    setDetailError("");
    try {
      const saved = targetMode === "create"
        ? await createPlanOffer(payload as PlanOfferInput & { available: boolean })
        : await updatePlanOffer(target!.offerId, target!.version, payload);
      setPendingEditConfirm(null);
      setDetail(saved);
      setDetailId(saved.id);
      setMode("detail");
      setRetry((value) => value + 1);
    } catch (cause) {
      setPendingEditConfirm(null);
      handleWriteError(cause, vi ? "Không lưu được gói. Kiểm tra dữ liệu rồi thử lại." : "Could not save the offer. Check the fields and retry.");
    } finally {
      savingGuardRef.current = false;
      setSaving(false);
    }
  };

  const saveOffer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingGuardRef.current || saving) return;
    setDetailError("");

    const normalizedName = draft.name.trim();
    const normalizedDescription = draft.description.trim();
    const normalizedCurrency = draft.currency.trim().toUpperCase();
    const normalizedTax = draft.taxTreatment.trim();
    const parsedMonthly =
      draft.planType === "FREE"
        ? 0
        : monthlyPriceText.trim() === ""
          ? Number.NaN
          : Number(monthlyPriceText.trim());
    const parsedAnnual =
      draft.planType === "FREE"
        ? 0
        : annualPriceText.trim() === ""
          ? Number.NaN
          : Number(annualPriceText.trim());

    const nextFieldErrors: typeof fieldErrors = {};
    if (!normalizedName || normalizedName.length > 120) {
      nextFieldErrors.name = vi
        ? "Tên gói bắt buộc (tối đa 120 ký tự)."
        : "Offer name is required (max 120 characters).";
    }
    if (!normalizedDescription || normalizedDescription.length > 2000) {
      nextFieldErrors.description = vi
        ? "Mô tả bắt buộc (tối đa 2000 ký tự)."
        : "Description is required (max 2000 characters).";
    }
    if (!/^[A-Z]{3}$/.test(normalizedCurrency)) {
      nextFieldErrors.currency = vi
        ? "Mã tiền tệ phải gồm 3 chữ cái in hoa (ví dụ: VND)."
        : "Currency must be 3 uppercase letters (e.g. VND).";
    }
    if (!normalizedTax || normalizedTax.length > 500) {
      nextFieldErrors.taxTreatment = vi
        ? "Thông tin thuế bắt buộc (tối đa 500 ký tự)."
        : "Tax treatment is required (max 500 characters).";
    }
    if (!Number.isFinite(parsedMonthly) || parsedMonthly < 0) {
      nextFieldErrors.monthlyPrice = vi
        ? "Giá tháng phải là số >= 0."
        : "Monthly price must be >= 0.";
    }
    if (!Number.isFinite(parsedAnnual) || parsedAnnual < 0) {
      nextFieldErrors.annualPrice = vi
        ? "Giá năm phải là số >= 0."
        : "Annual price must be >= 0.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setDetailError(vi ? "Vui lòng kiểm tra lại các trường thông tin gói dịch vụ." : "Please check the plan offer fields and try again.");
      return;
    }
    setFieldErrors({});
    const monthlyPrice = parsedMonthly;
    const annualPrice = parsedAnnual;

    const metadata: PlanOfferInput = {
      name: normalizedName,
      description: normalizedDescription,
      planType: draft.planType,
      monthlyPrice,
      annualPrice,
      currency: normalizedCurrency,
      taxTreatment: normalizedTax,
    };

    if (mode === "create") {
      await executeSaveOffer("create", { ...metadata, available: draft.available });
      return;
    }

    if (!detail) return;
    const emptyText = vi ? "Chưa có" : "Not provided";
    const changes: ConfirmChangeItem[] = [];
    if (metadata.name !== detail.name.trim()) {
      changes.push({ label: vi ? "Tên gói" : "Offer name", before: detail.name, after: metadata.name });
    }
    if (metadata.description !== (detail.description ?? "").trim()) {
      changes.push({ label: vi ? "Mô tả" : "Description", before: detail.description?.trim() || emptyText, after: metadata.description });
    }
    if (metadata.planType !== detail.planType) {
      changes.push({
        label: vi ? "Loại gói" : "Plan type",
        before: detail.planType === "FREE" ? "Free" : "Subscription",
        after: metadata.planType === "FREE" ? "Free" : "Subscription",
      });
    }
    if (metadata.monthlyPrice !== (detail.monthlyPrice ?? 0)) {
      changes.push({
        label: vi ? "Giá tháng" : "Monthly price",
        before: formatOfferPrice(detail.monthlyPrice, detail.currency),
        after: formatOfferPrice(metadata.monthlyPrice, metadata.currency),
      });
    }
    if (metadata.annualPrice !== (detail.annualPrice ?? 0)) {
      changes.push({
        label: vi ? "Giá năm" : "Annual price",
        before: formatOfferPrice(detail.annualPrice, detail.currency),
        after: formatOfferPrice(metadata.annualPrice, metadata.currency),
      });
    }
    if (metadata.currency !== (detail.currency ?? "VND").trim().toUpperCase()) {
      changes.push({
        label: vi ? "Tiền tệ" : "Currency",
        before: detail.currency ?? "VND",
        after: metadata.currency,
      });
    }
    if (metadata.taxTreatment !== (detail.taxTreatment ?? "").trim()) {
      changes.push({
        label: vi ? "Thông tin thuế" : "Tax treatment",
        before: detail.taxTreatment?.trim() || emptyText,
        after: metadata.taxTreatment,
      });
    }

    if (changes.length === 0) {
      setDetailError(vi ? "Chưa có thay đổi nào để lưu." : "There are no changes to save.");
      return;
    }

    setPendingEditConfirm({
      offerId: detail.id,
      offerName: detail.name,
      version: detail.version,
      metadata,
      changes,
    });
  };

  const requestRetireOffer = () => {
    if (!detail || savingGuardRef.current || saving) return;
    setPendingRetireOffer(detail);
  };

  const confirmRetireOffer = async () => {
    const target = pendingRetireOffer;
    if (!target || savingGuardRef.current || saving) return;
    savingGuardRef.current = true;
    setSaving(true);
    setDetailError("");
    try {
      const updated = await retirePlanOffer(target.id, target.version);
      setPendingRetireOffer(null);
      setDetail(updated);
      setRetry((value) => value + 1);
    } catch (cause) {
      setPendingRetireOffer(null);
      handleWriteError(cause, vi ? "Không ngừng cung cấp được gói." : "Could not stop offering this plan.");
    } finally {
      savingGuardRef.current = false;
      setSaving(false);
    }
  };

  const requestDeleteOffer = () => {
    if (!detail || savingGuardRef.current || saving) return;
    setDetailError("");
    setDeleteConflictReload(false);
    setPendingDeleteOffer(detail);
  };

  const confirmDeleteOffer = async () => {
    const target = pendingDeleteOffer;
    if (!target || savingGuardRef.current || saving) return;
    savingGuardRef.current = true;
    setSaving(true);
    setDetailError("");
    setDeleteConflictReload(false);
    try {
      await deletePlanOffer(target.id, target.version);
      setPendingDeleteOffer(null);
      detailRequest.current?.abort();
      setDetailOpen(false);
      setDetail(null);
      setDetailId("");
      setDetailLoading(false);
      setHistory(null);
      setMode("detail");
      setListNotice(
        vi
          ? `Đã xóa gói "${target.name}". Lịch sử quản trị của gói vẫn được lưu giữ.`
          : `Deleted unused offer "${target.name}". Administrative history remains retained.`,
      );
      if (result && result.items.length === 1 && query.page > 0) {
        setQuery((prev) => ({ ...prev, page: Math.max(0, prev.page - 1) }));
      } else {
        setRetry((value) => value + 1);
      }
    } catch (cause) {
      setPendingDeleteOffer(null);
      if (cause instanceof WorkspaceServiceError && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      if (cause instanceof WorkspaceServiceError && cause.status === 409) {
        const rawDetail = `${cause.detail ?? ""} ${cause.message ?? ""}`.toLowerCase();
        const isUsedConflict = /used|retire|usage|allocation|payment/.test(rawDetail);
        const isVersionConflict = /version|changed|reload/.test(rawDetail);
        if (isUsedConflict && !isVersionConflict) {
          setDetailError(
            vi
              ? 'Gói dịch vụ này đã được sử dụng (gắn doanh nghiệp hoặc giao dịch mua) nên không thể xóa. Vui lòng dùng thao tác "Ngừng cung cấp".'
              : 'This plan offer has already been used and cannot be deleted. Use "Stop offering" instead.',
          );
        } else if (isVersionConflict && !isUsedConflict) {
          setDeleteConflictReload(true);
          setDetailError(
            vi
              ? "Phiên bản gói đã thay đổi trên hệ thống (409). Hãy tải lại chi tiết mới nhất trước khi xác nhận lại."
              : "Offer version changed on the server (409). Reload latest details before confirming again.",
          );
        } else {
          setDeleteConflictReload(true);
          setDetailError(
            vi
              ? 'Không thể xóa gói (409): gói có thể đã được sử dụng (cần dùng "Ngừng cung cấp") hoặc phiên bản vừa thay đổi. Hãy tải lại chi tiết để kiểm tra.'
              : 'Could not delete offer (409): the offer may already be in use (use "Stop offering") or its version changed. Reload details to verify.',
          );
        }
        return;
      }
      if (cause instanceof WorkspaceServiceError && cause.status === 404) {
        setDetailError(
          vi
            ? "Gói dịch vụ không còn tồn tại hoặc đã bị xóa trước đó. Hãy tải lại danh sách."
            : "Plan offer was not found or was already deleted. Reload the list.",
        );
        return;
      }
      if (
        cause instanceof WorkspaceServiceError &&
        cause.code === "BACKEND_UNAVAILABLE"
      ) {
        setDetailError(
          vi
            ? "Mất kết nối khi xóa gói và chưa rõ kết quả trên máy chủ. Hãy tải lại danh sách để kiểm tra trước khi thử lại."
            : "Connection lost during deletion with unknown server outcome. Reload the list before retrying.",
        );
        return;
      }
      setDetailError(
        vi
          ? "Không thể xóa gói dịch vụ. Vui lòng thử lại."
          : "Could not delete plan offer. Please try again.",
      );
    } finally {
      savingGuardRef.current = false;
      setSaving(false);
    }
  };

  const openHistory = async (page = 0) => {
    if (!detail) return;
    setHistoryPage(page);
    setMode("history");
    setHistory(null);
    setDetailLoading(true);
    setDetailError("");
    try { setHistory(await fetchPlanOfferHistory(detail.id, page)); setHistoryPage(page); }
    catch (cause) {
      if (cause instanceof WorkspaceServiceError && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
      } else setDetailError(vi ? "Không tải được lịch sử." : "Could not load history.");
    }
    finally { setDetailLoading(false); }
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
    <div className={styles.pageHeading}><div><h1>{vi ? "Gói dịch vụ" : "Plan offers"}</h1></div><button type="button" className={styles.btnPrimary} onClick={openCreate}>{vi ? "Tạo gói" : "Create offer"}</button></div>
    <section className={`${styles.panel} ${styles.workflowPanel}`}>
      <form className={styles.onboardingCreateForm} onSubmit={(event) => { event.preventDefault(); applyFilters(); }}>
        <label>{vi ? "Tên gói" : "Offer name"}<input className={styles.control} maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>{vi ? "Loại gói" : "Plan type"}<select className={styles.control} value={planType} onChange={(event) => setPlanType(event.target.value as PlanOfferQuery["planType"])}><option value="">{vi ? "Tất cả" : "All"}</option><option value="FREE">Free</option><option value="SUBSCRIPTION">Subscription</option></select></label>
        <label>{vi ? "Tình trạng cung cấp" : "Availability"}<select className={styles.control} value={available} onChange={(event) => setAvailable(event.target.value as PlanOfferQuery["available"])}><option value="">{vi ? "Tất cả" : "All"}</option><option value="true">{vi ? "Đang cung cấp" : "Available"}</option><option value="false">{vi ? "Ngừng cung cấp" : "Unavailable"}</option></select></label>
        <button type="submit" className={styles.btnPrimary}>{vi ? "Lọc" : "Apply"}</button>
      </form>
      {listNotice && <p role="status">{listNotice}</p>}
      {loading && <p role="status">{vi ? "Đang tải gói dịch vụ…" : "Loading plan offers…"}</p>}
      {error && <p role="alert" className={styles.workflowError}>{error} <button type="button" onClick={() => setRetry((value) => value + 1)}>{vi ? "Thử lại" : "Retry"}</button></p>}
      {!loading && !error && result && <>
        {result.items.length === 0 ? <p>{vi ? "Không có gói dịch vụ phù hợp." : "No matching plan offers."}</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th scope="col">{vi ? "STT" : "#"}</th><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Loại" : "Type"}</th><th>{vi ? "Giá tháng" : "Monthly price"}</th><th>{vi ? "Giá năm" : "Annual price"}</th><th>{vi ? "Tình trạng" : "Availability"}</th><th>{vi ? "Thao tác" : "Actions"}</th></tr></thead><tbody>{result.items.map((offer, idx) => <tr key={offer.id}><td>{result.page * (result.size || 20) + idx + 1}</td><td><strong>{offer.name}</strong>{offer.description && <div className={styles.muted}>{offer.description}</div>}</td><td>{offer.planType === "FREE" ? "Free" : "Subscription"}</td><td>{offer.monthlyPrice === null ? "-" : `${offer.monthlyPrice} ${offer.currency ?? ""}`}</td><td>{offer.annualPrice === null ? "-" : `${offer.annualPrice} ${offer.currency ?? ""}`}</td><td>{offer.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</td><td><DetailAction ariaHasPopup="dialog" ariaLabel={vi ? `Xem chi tiết gói ${offer.name}` : `View details for ${offer.name}`} onClick={() => void openDetail(offer.id)} /></td></tr>)}</tbody></table></div>}
        <div className={styles.setupFooter}><p>{result.totalElements} {vi ? "gói" : "offers"} · {vi ? "Trang" : "Page"} {result.page + 1}/{Math.max(result.totalPages, 1)}</p><div><button type="button" className={styles.btnSecondary} disabled={query.page === 0} onClick={() => setQuery((value) => ({ ...value, page: value.page - 1 }))}>{vi ? "Trước" : "Previous"}</button>{" "}<button type="button" className={styles.btnSecondary} disabled={query.page + 1 >= result.totalPages} onClick={() => setQuery((value) => ({ ...value, page: value.page + 1 }))}>{vi ? "Sau" : "Next"}</button></div></div>
      </>}
    </section>
    {detailOpen && <div className={styles.builderOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
      <div ref={detailDialogRef} className={modalStyles.dialog} role="dialog" aria-modal="true" aria-labelledby="plan-offer-detail-title" tabIndex={-1}>
        <div className={modalStyles.header}>
          <h2 id="plan-offer-detail-title" className={modalStyles.title}>{mode === "create" ? (vi ? "Tạo gói dịch vụ" : "Create offer") : mode === "edit" ? (vi ? "Sửa gói dịch vụ" : "Edit offer") : mode === "history" ? (vi ? "Lịch sử gói" : "Offer history") : (vi ? "Chi tiết gói dịch vụ" : "Plan offer details")}</h2>
          <button type="button" className={styles.btnSecondary} onClick={closeDetail}>{vi ? "Đóng" : "Close"}</button>
        </div>
        <div className={modalStyles.body}>
          {detailLoading && <p role="status">{vi ? "Đang tải chi tiết…" : "Loading details…"}</p>}
          {detailError && <p role="alert" className={styles.workflowError}>{detailError} {(mode === "history" || (mode === "detail" && (!detail || deleteConflictReload))) && <button type="button" onClick={() => void (mode === "history" ? openHistory(historyPage) : openDetail(detailId))}>{vi ? "Tải lại" : "Reload"}</button>}</p>}
          {(mode === "create" || mode === "edit") && <form id="plan-offer-editor-form" className={modalStyles.form} noValidate onSubmit={(event) => void saveOffer(event)}>
            <div className={modalStyles.field}>
              <label className={modalStyles.label} htmlFor="plan-offer-name">{vi ? "Tên gói" : "Offer name"}</label>
              <input id="plan-offer-name" className={modalStyles.input} required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
              {fieldErrors.name && <p className={modalStyles.fieldError} role="alert">{fieldErrors.name}</p>}
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label} htmlFor="plan-offer-desc">{vi ? "Mô tả" : "Description"}</label>
              <textarea id="plan-offer-desc" className={modalStyles.textarea} required maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
              {fieldErrors.description && <p className={modalStyles.fieldError} role="alert">{fieldErrors.description}</p>}
            </div>
            <div className={modalStyles.twoCol}>
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="plan-offer-type">{vi ? "Loại gói" : "Plan type"}</label>
                <select id="plan-offer-type" className={modalStyles.select} value={draft.planType} onChange={(event) => {
                  const nextType = event.target.value as PlanOfferInput["planType"];
                  if (nextType === "FREE") {
                    setMonthlyPriceText("0");
                    setAnnualPriceText("0");
                  }
                  setDraft({ ...draft, planType: nextType, monthlyPrice: nextType === "FREE" ? 0 : draft.monthlyPrice, annualPrice: nextType === "FREE" ? 0 : draft.annualPrice });
                }}><option value="FREE">Free</option><option value="SUBSCRIPTION">Subscription</option></select>
              </div>
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="plan-offer-currency">{vi ? "Tiền tệ" : "Currency"}</label>
                <input id="plan-offer-currency" className={modalStyles.input} required pattern="[A-Z]{3}" maxLength={3} value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() })} />
                {fieldErrors.currency && <p className={modalStyles.fieldError} role="alert">{fieldErrors.currency}</p>}
              </div>
            </div>
            <div className={modalStyles.twoCol}>
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="plan-offer-monthly">{vi ? "Giá tháng" : "Monthly price"}</label>
                <input id="plan-offer-monthly" className={modalStyles.input} type="number" min="0" step="any" required disabled={draft.planType === "FREE"} value={monthlyPriceText} onChange={(event) => {
                  setMonthlyPriceText(event.target.value);
                  setDraft({ ...draft, monthlyPrice: Number(event.target.value) });
                }} />
                {fieldErrors.monthlyPrice && <p className={modalStyles.fieldError} role="alert">{fieldErrors.monthlyPrice}</p>}
              </div>
              <div className={modalStyles.field}>
                <label className={modalStyles.label} htmlFor="plan-offer-annual">{vi ? "Giá năm" : "Annual price"}</label>
                <input id="plan-offer-annual" className={modalStyles.input} type="number" min="0" step="any" required disabled={draft.planType === "FREE"} value={annualPriceText} onChange={(event) => {
                  setAnnualPriceText(event.target.value);
                  setDraft({ ...draft, annualPrice: Number(event.target.value) });
                }} />
                {fieldErrors.annualPrice && <p className={modalStyles.fieldError} role="alert">{fieldErrors.annualPrice}</p>}
              </div>
            </div>
            <div className={modalStyles.field}>
              <label className={modalStyles.label} htmlFor="plan-offer-tax">{vi ? "Thông tin thuế" : "Tax treatment"}</label>
              <textarea id="plan-offer-tax" className={modalStyles.textarea} required maxLength={500} value={draft.taxTreatment} onChange={(event) => setDraft({ ...draft, taxTreatment: event.target.value })} />
              {fieldErrors.taxTreatment && <p className={modalStyles.fieldError} role="alert">{fieldErrors.taxTreatment}</p>}
            </div>
            {mode === "create" && (
              <label className={modalStyles.checkboxRow} htmlFor="plan-offer-available">
                <input id="plan-offer-available" className={modalStyles.checkboxInput} type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} />
                <span>{vi ? "Đang cung cấp" : "Available"}</span>
              </label>
            )}
          </form>}
          {mode === "history" && history && <><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th scope="col">{vi ? "STT" : "#"}</th><th>{vi ? "Thời gian" : "Time"}</th><th>{vi ? "Sự kiện" : "Event"}</th><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Phiên bản" : "Version"}</th></tr></thead><tbody>{history.items.map((entry, idx) => <tr key={`${entry.offer.version}-${entry.changedAt}`}><td>{historyPage * (history.size || 20) + idx + 1}</td><td>{new Date(entry.changedAt).toLocaleString(vi ? "vi-VN" : "en-US")}</td><td>{entry.action}</td><td>{entry.offer.name}</td><td>{entry.offer.version}</td></tr>)}</tbody></table></div>{history.items.length === 0 && <p>{vi ? "Chưa có lịch sử." : "No history yet."}</p>}<div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} disabled={historyPage === 0} onClick={() => void openHistory(historyPage - 1)}>{vi ? "Trước" : "Previous"}</button><button type="button" className={styles.btnSecondary} disabled={historyPage + 1 >= history.totalPages} onClick={() => void openHistory(historyPage + 1)}>{vi ? "Sau" : "Next"}</button><button type="button" className={styles.btnSecondary} onClick={() => setMode("detail")}>{vi ? "Quay lại" : "Back"}</button></div></>}
          {mode === "detail" && detail && <><dl className={styles.specificationReadOnly}>
            <div><dt>{vi ? "Tên gói" : "Offer name"}</dt><dd>{detail.name}</dd></div>
            <div><dt>{vi ? "Mô tả" : "Description"}</dt><dd>{detail.description ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Loại gói" : "Plan type"}</dt><dd>{detail.planType === "FREE" ? "Free" : "Subscription"}</dd></div>
            <div><dt>{vi ? "Giá tháng" : "Monthly price"}</dt><dd>{detail.monthlyPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.monthlyPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Giá năm" : "Annual price"}</dt><dd>{detail.annualPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.annualPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Thông tin thuế" : "Tax treatment"}</dt><dd>{detail.taxTreatment ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Tình trạng cung cấp" : "Availability"}</dt><dd>{detail.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</dd></div>
            <div><dt>{vi ? "Phiên bản" : "Version"}</dt><dd>{detail.version}</dd></div>
          </dl></>}
        </div>
        {(mode === "create" || mode === "edit") && (
          <div className={modalStyles.footer}>
            <button type="button" className={styles.btnSecondary} onClick={() => mode === "edit" ? setMode("detail") : closeDetail()}>{vi ? "Hủy" : "Cancel"}</button>
            <button type="submit" form="plan-offer-editor-form" className={styles.btnPrimary} disabled={saving}>{saving ? (vi ? "Đang lưu…" : "Saving…") : mode === "create" ? (vi ? "Tạo gói" : "Create offer") : (vi ? "Lưu thay đổi" : "Save changes")}</button>
          </div>
        )}
        {mode === "detail" && detail && (
          <div className={modalStyles.footer}>
            <button type="button" className={styles.btnSecondary} onClick={openEdit}>{vi ? "Chỉnh sửa" : "Edit"}</button>
            {detail.available && <button type="button" className={styles.btnSecondary} disabled={saving} onClick={requestRetireOffer}>{vi ? "Ngừng cung cấp" : "Stop offering"}</button>}
            <button type="button" className={styles.onboardingBtnDanger} disabled={saving} onClick={requestDeleteOffer}><Trash2 size={14} aria-hidden="true" /> <span>{vi ? "Xóa gói" : "Delete"}</span></button>
            <button type="button" className={styles.btnSecondary} onClick={() => void openHistory()}>{vi ? "Lịch sử" : "History"}</button>
          </div>
        )}
      </div>
    </div>}
    {pendingEditConfirm && (
      <ActionConfirmDialog
        open={true}
        titleId="plan-offer-edit-confirm-title"
        descId="plan-offer-edit-confirm-desc"
        title={vi ? "Lưu thay đổi gói dịch vụ?" : "Save plan offer changes?"}
        prompt={vi ? `Xác nhận cập nhật gói "${pendingEditConfirm.offerName}".` : `Confirm updates for "${pendingEditConfirm.offerName}".`}
        changes={pendingEditConfirm.changes}
        cancelLabel={vi ? "Quay lại chỉnh sửa" : "Back to editing"}
        confirmLabel={vi ? "Lưu thay đổi" : "Save changes"}
        confirmingLabel={vi ? "Đang lưu…" : "Saving…"}
        isSubmitting={saving}
        tone="primary"
        initialFocus="cancel"
        icon={<Pencil size={15} aria-hidden="true" />}
        onCancel={() => {
          if (!savingGuardRef.current) setPendingEditConfirm(null);
        }}
        onConfirm={() => void executeSaveOffer("edit", pendingEditConfirm.metadata, { offerId: pendingEditConfirm.offerId, version: pendingEditConfirm.version })}
      />
    )}
    {pendingRetireOffer && (
      <ActionConfirmDialog
        open={true}
        titleId="plan-offer-retire-confirm-title"
        descId="plan-offer-retire-confirm-desc"
        title={vi ? "Ngừng cung cấp gói dịch vụ?" : "Stop offering this plan?"}
        prompt={vi ? `Ngừng cung cấp gói "${pendingRetireOffer.name}"?` : `Stop offering "${pendingRetireOffer.name}"?`}
        hint={vi
          ? "Gói sẽ được chuyển sang trạng thái Ngừng cung cấp. Thông tin gói và lịch sử thay đổi vẫn được giữ lại, và hệ thống hiện không hỗ trợ mở cung cấp lại."
          : "This offer will be marked Unavailable. Offer details and change history are retained, and reactivating a retired offer is not supported."}
        cancelLabel={vi ? "Quay lại" : "Back"}
        confirmLabel={vi ? "Ngừng cung cấp" : "Stop offering"}
        confirmingLabel={vi ? "Đang xử lý…" : "Processing…"}
        isSubmitting={saving}
        tone="danger"
        initialFocus="cancel"
        icon={<AlertCircle size={15} aria-hidden="true" />}
        onCancel={() => {
          if (!savingGuardRef.current) setPendingRetireOffer(null);
        }}
        onConfirm={() => void confirmRetireOffer()}
      />
    )}
    {pendingDeleteOffer && (
      <ActionConfirmDialog
        open={true}
        titleId="plan-offer-delete-confirm-title"
        descId="plan-offer-delete-confirm-desc"
        title={vi ? "Xóa gói dịch vụ chưa sử dụng?" : "Delete unused plan offer?"}
        prompt={
          vi
            ? `Xác nhận xóa gói "${pendingDeleteOffer.name}" (phiên bản v${pendingDeleteOffer.version})?`
            : `Confirm deleting "${pendingDeleteOffer.name}" (version v${pendingDeleteOffer.version})?`
        }
        hint={
          vi
            ? 'Chỉ có thể xóa gói chưa phát sinh sử dụng (chưa gán doanh nghiệp hoặc giao dịch mua). Gói đã dùng cần chọn "Ngừng cung cấp". Hệ thống vẫn giữ lại lịch sử quản trị của gói đã xóa.'
            : 'Only unused offers (no workspace allocations or purchases) can be deleted; used offers must use "Stop offering". Administrative history remains retained.'
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xóa gói" : "Delete offer"}
        confirmingLabel={vi ? "Đang xóa…" : "Deleting…"}
        isSubmitting={saving}
        tone="danger"
        initialFocus="cancel"
        icon={<Trash2 size={15} aria-hidden="true" />}
        onCancel={() => {
          if (!savingGuardRef.current) setPendingDeleteOffer(null);
        }}
        onConfirm={() => void confirmDeleteOffer()}
      />
    )}
  </div>;
}
