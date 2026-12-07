"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Pencil } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { createPlanOffer, fetchPlanOfferDetail, fetchPlanOfferHistory, fetchPlanOfferPage, retirePlanOffer, updatePlanOffer, type PlanOfferInput, type PlanOfferHistoryPage, type PlanOffer, type PlanOfferQuery, type PlanOfferPage } from "@/services/plan-offers";
import { WorkspaceServiceError } from "@/services/workspaces";
import { ActionConfirmDialog, type ConfirmChangeItem } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./SecurityDashboard.module.css";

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
    setHistory(null);
    setPendingEditConfirm(null);
    setPendingRetireOffer(null);
    setMode("detail");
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

  const openCreate = () => {
    setDraft({ ...emptyOffer });
    setDetail(null);
    setDetailError("");
    setMode("create");
    setDetailOpen(true);
  };

  const openEdit = () => {
    if (!detail) return;
    setDraft({ name: detail.name, description: detail.description ?? "", planType: detail.planType,
      monthlyPrice: detail.monthlyPrice ?? 0, annualPrice: detail.annualPrice ?? 0,
      currency: detail.currency ?? "VND", taxTreatment: detail.taxTreatment ?? "", available: detail.available });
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
    const monthlyPrice = draft.planType === "FREE" ? 0 : draft.monthlyPrice;
    const annualPrice = draft.planType === "FREE" ? 0 : draft.annualPrice;

    if (
      !normalizedName ||
      normalizedName.length > 120 ||
      !normalizedDescription ||
      normalizedDescription.length > 2000 ||
      !/^[A-Z]{3}$/.test(normalizedCurrency) ||
      !normalizedTax ||
      normalizedTax.length > 500 ||
      !Number.isFinite(monthlyPrice) ||
      monthlyPrice < 0 ||
      !Number.isFinite(annualPrice) ||
      annualPrice < 0
    ) {
      setDetailError(vi ? "Vui lòng kiểm tra lại các trường thông tin gói dịch vụ." : "Please check the plan offer fields and try again.");
      return;
    }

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
      {loading && <p role="status">{vi ? "Đang tải gói dịch vụ…" : "Loading plan offers…"}</p>}
      {error && <p role="alert" className={styles.workflowError}>{error} <button type="button" onClick={() => setRetry((value) => value + 1)}>{vi ? "Thử lại" : "Retry"}</button></p>}
      {!loading && !error && result && <>
        {result.items.length === 0 ? <p>{vi ? "Không có gói dịch vụ phù hợp." : "No matching plan offers."}</p> : <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Loại" : "Type"}</th><th>{vi ? "Giá tháng" : "Monthly price"}</th><th>{vi ? "Giá năm" : "Annual price"}</th><th>{vi ? "Tình trạng" : "Availability"}</th><th>{vi ? "Thao tác" : "Actions"}</th></tr></thead><tbody>{result.items.map((offer) => <tr key={offer.id}><td><strong>{offer.name}</strong>{offer.description && <div className={styles.muted}>{offer.description}</div>}</td><td>{offer.planType === "FREE" ? "Free" : "Subscription"}</td><td>{offer.monthlyPrice === null ? "—" : `${offer.monthlyPrice} ${offer.currency ?? ""}`}</td><td>{offer.annualPrice === null ? "—" : `${offer.annualPrice} ${offer.currency ?? ""}`}</td><td>{offer.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</td><td><DetailAction ariaHasPopup="dialog" ariaLabel={vi ? `Xem chi tiết gói ${offer.name}` : `View details for ${offer.name}`} onClick={() => void openDetail(offer.id)} /></td></tr>)}</tbody></table></div>}
        <div className={styles.setupFooter}><p>{result.totalElements} {vi ? "gói" : "offers"} · {vi ? "Trang" : "Page"} {result.page + 1}/{Math.max(result.totalPages, 1)}</p><div><button type="button" className={styles.btnSecondary} disabled={query.page === 0} onClick={() => setQuery((value) => ({ ...value, page: value.page - 1 }))}>{vi ? "Trước" : "Previous"}</button>{" "}<button type="button" className={styles.btnSecondary} disabled={query.page + 1 >= result.totalPages} onClick={() => setQuery((value) => ({ ...value, page: value.page + 1 }))}>{vi ? "Sau" : "Next"}</button></div></div>
      </>}
    </section>
    {detailOpen && <div className={styles.builderOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
      <div ref={detailDialogRef} className={styles.builderModal} role="dialog" aria-modal="true" aria-labelledby="plan-offer-detail-title" tabIndex={-1}>
        <div className={styles.builderHeader}><h2 id="plan-offer-detail-title" className={styles.builderTitle}>{mode === "create" ? (vi ? "Tạo gói dịch vụ" : "Create offer") : mode === "edit" ? (vi ? "Sửa gói dịch vụ" : "Edit offer") : mode === "history" ? (vi ? "Lịch sử gói" : "Offer history") : (vi ? "Chi tiết gói dịch vụ" : "Plan offer details")}</h2></div>
        <div className={styles.builderBody}>
          {detailLoading && <p role="status">{vi ? "Đang tải chi tiết…" : "Loading details…"}</p>}
          {detailError && <p role="alert" className={styles.workflowError}>{detailError} {(mode === "history" || (mode === "detail" && !detail)) && <button type="button" onClick={() => void (mode === "history" ? openHistory(historyPage) : openDetail(detailId))}>{vi ? "Thử lại" : "Retry"}</button>}</p>}
          {(mode === "create" || mode === "edit") && <form className={styles.setupForm} onSubmit={(event) => void saveOffer(event)}>
            <label>{vi ? "Tên gói" : "Offer name"}<input className={styles.control} required maxLength={120} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
            <label>{vi ? "Mô tả" : "Description"}<textarea className={styles.control} required maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
            <label>{vi ? "Loại gói" : "Plan type"}<select className={styles.control} value={draft.planType} onChange={(event) => setDraft({ ...draft, planType: event.target.value as PlanOfferInput["planType"], monthlyPrice: event.target.value === "FREE" ? 0 : draft.monthlyPrice, annualPrice: event.target.value === "FREE" ? 0 : draft.annualPrice })}><option value="FREE">Free</option><option value="SUBSCRIPTION">Subscription</option></select></label>
            <label>{vi ? "Giá tháng" : "Monthly price"}<input className={styles.control} type="number" min="0" step="0.0001" required disabled={draft.planType === "FREE"} value={draft.monthlyPrice} onChange={(event) => setDraft({ ...draft, monthlyPrice: Number(event.target.value) })} /></label>
            <label>{vi ? "Giá năm" : "Annual price"}<input className={styles.control} type="number" min="0" step="0.0001" required disabled={draft.planType === "FREE"} value={draft.annualPrice} onChange={(event) => setDraft({ ...draft, annualPrice: Number(event.target.value) })} /></label>
            <label>{vi ? "Tiền tệ" : "Currency"}<input className={styles.control} required pattern="[A-Z]{3}" maxLength={3} value={draft.currency} onChange={(event) => setDraft({ ...draft, currency: event.target.value.toUpperCase() })} /></label>
            <label>{vi ? "Thông tin thuế" : "Tax treatment"}<textarea className={styles.control} required maxLength={500} value={draft.taxTreatment} onChange={(event) => setDraft({ ...draft, taxTreatment: event.target.value })} /></label>
            {mode === "create" && <label><input type="checkbox" checked={draft.available} onChange={(event) => setDraft({ ...draft, available: event.target.checked })} /> {vi ? "Đang cung cấp" : "Available"}</label>}
            <div className={styles.setupFooter}><button type="submit" className={styles.btnPrimary} disabled={saving}>{saving ? (vi ? "Đang lưu…" : "Saving…") : mode === "create" ? (vi ? "Tạo gói" : "Create offer") : (vi ? "Lưu thay đổi" : "Save changes")}</button><button type="button" className={styles.btnSecondary} onClick={() => mode === "edit" ? setMode("detail") : closeDetail()}>{vi ? "Hủy" : "Cancel"}</button></div>
          </form>}
          {mode === "history" && history && <><div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{vi ? "Thời gian" : "Time"}</th><th>{vi ? "Sự kiện" : "Event"}</th><th>{vi ? "Tên gói" : "Offer name"}</th><th>{vi ? "Phiên bản" : "Version"}</th></tr></thead><tbody>{history.items.map((entry) => <tr key={`${entry.offer.version}-${entry.changedAt}`}><td>{new Date(entry.changedAt).toLocaleString(vi ? "vi-VN" : "en-US")}</td><td>{entry.action}</td><td>{entry.offer.name}</td><td>{entry.offer.version}</td></tr>)}</tbody></table></div>{history.items.length === 0 && <p>{vi ? "Chưa có lịch sử." : "No history yet."}</p>}<div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} disabled={historyPage === 0} onClick={() => void openHistory(historyPage - 1)}>{vi ? "Trước" : "Previous"}</button><button type="button" className={styles.btnSecondary} disabled={historyPage + 1 >= history.totalPages} onClick={() => void openHistory(historyPage + 1)}>{vi ? "Sau" : "Next"}</button><button type="button" className={styles.btnSecondary} onClick={() => setMode("detail")}>{vi ? "Quay lại" : "Back"}</button></div></>}
          {mode === "detail" && detail && <><dl className={styles.specificationReadOnly}>
            <div><dt>{vi ? "Tên gói" : "Offer name"}</dt><dd>{detail.name}</dd></div>
            <div><dt>{vi ? "Mô tả" : "Description"}</dt><dd>{detail.description ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Loại gói" : "Plan type"}</dt><dd>{detail.planType === "FREE" ? "Free" : "Subscription"}</dd></div>
            <div><dt>{vi ? "Giá tháng" : "Monthly price"}</dt><dd>{detail.monthlyPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.monthlyPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Giá năm" : "Annual price"}</dt><dd>{detail.annualPrice === null ? (vi ? "Chưa có" : "Not provided") : `${detail.annualPrice} ${detail.currency ?? ""}`}</dd></div>
            <div><dt>{vi ? "Thông tin thuế" : "Tax treatment"}</dt><dd>{detail.taxTreatment ?? (vi ? "Chưa có" : "Not provided")}</dd></div>
            <div><dt>{vi ? "Tình trạng cung cấp" : "Availability"}</dt><dd>{detail.available ? (vi ? "Đang cung cấp" : "Available") : (vi ? "Ngừng cung cấp" : "Unavailable")}</dd></div>
            <div><dt>{vi ? "Phiên bản" : "Version"}</dt><dd>{detail.version}</dd></div>
          </dl><div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} onClick={openEdit}>{vi ? "Chỉnh sửa" : "Edit"}</button>{detail.available && <button type="button" className={styles.btnSecondary} disabled={saving} onClick={requestRetireOffer}>{vi ? "Ngừng cung cấp" : "Stop offering"}</button>}<button type="button" className={styles.btnSecondary} onClick={() => void openHistory()}>{vi ? "Lịch sử" : "History"}</button></div></>}
          <div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} onClick={closeDetail}>{vi ? "Đóng" : "Close"}</button></div>
        </div>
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
  </div>;
}
