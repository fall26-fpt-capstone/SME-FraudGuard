"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  createWorkspaceRuleLibraryItem,
  deleteWorkspaceRuleLibraryItem,
  fetchWorkspaceRuleLibrary,
  fetchWorkspaceRuleLibraryItem,
  isWorkspaceServiceError,
  updateWorkspaceRuleLibraryItem,
  validateWorkspaceRuleLibraryRule,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationCondition,
  WorkspaceConfigurationField,
  WorkspaceConfigurationFieldType,
  WorkspaceConfigurationLogic,
  WorkspaceConfigurationOperator,
  WorkspaceConfigurationRule,
  WorkspaceRuleLibraryCreatePayload,
  WorkspaceRuleLibraryItem,
  WorkspaceRuleLibraryUpdatePayload,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import { DetailAction } from "./DetailAction";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface EditorConditionRow {
  readonly field: string;
  readonly operator: WorkspaceConfigurationOperator;
  readonly rawValue: unknown;
  readonly valueText: string;
  readonly valueEdited: boolean;
}

export interface EditorRuleRow {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly logic: WorkspaceConfigurationLogic;
  readonly conditions: readonly EditorConditionRow[];
}

export const RULE_OPERATORS: readonly WorkspaceConfigurationOperator[] = [
  "EQ",
  "NE",
  "GT",
  "GTE",
  "LT",
  "LTE",
  "IN",
  "NOT_IN",
  "HAS_VALUE",
  "HAS_NO_VALUE",
];

const RULE_LIBRARY_PAGE_SIZE = 10;

export function formatRuleTimestamp(iso: string, vi: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(vi ? "vi-VN" : "en-US");
}

export function formatRuleConditionValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return `"${value}"`;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function conditionValueToInputText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((v) => String(v)).join(", ");
  return String(value);
}

export function createEmptyRuleEditorRow(defaultField = ""): EditorRuleRow {
  return {
    id: "",
    name: "",
    description: "",
    enabled: true,
    logic: "AND",
    conditions: [
      {
        field: defaultField,
        operator: "EQ",
        rawValue: "",
        valueText: "",
        valueEdited: true,
      },
    ],
  };
}

export function ruleToEditorRow(rule: WorkspaceConfigurationRule): EditorRuleRow {
  return {
    id: rule.id,
    name: rule.name,
    description: rule.description ?? "",
    enabled: rule.enabled,
    logic: rule.logic,
    conditions: rule.conditions.map((c) => ({
      field: c.field,
      operator: c.operator,
      rawValue: c.value,
      valueText: conditionValueToInputText(c.value),
      valueEdited: false,
    })),
  };
}

export function cloneConfigurationRule(
  rule: WorkspaceConfigurationRule,
): WorkspaceConfigurationRule {
  return {
    id: rule.id,
    name: rule.name,
    description: rule.description ?? null,
    enabled: rule.enabled,
    logic: rule.logic,
    conditions: rule.conditions.map((c) => ({
      field: c.field,
      operator: c.operator,
      value: Array.isArray(c.value) ? [...c.value] : (c.value ?? null),
    })),
  };
}

export function parseScalarRuleOperand(
  rawText: string,
  fieldType: WorkspaceConfigurationFieldType,
  vi: boolean,
):
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly message: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: vi
        ? "Giá trị điều kiện không được để trống."
        : "Condition value must not be empty.",
    };
  }
  switch (fieldType) {
    case "STRING":
    case "INSTANT":
      return { ok: true, value: trimmed };
    case "BOOLEAN":
      if (trimmed === "true") return { ok: true, value: true };
      if (trimmed === "false") return { ok: true, value: false };
      return {
        ok: false,
        message: vi
          ? "Trường BOOLEAN chỉ nhận giá trị true hoặc false."
          : "BOOLEAN conditions require true or false.",
      };
    case "NUMBER": {
      if (!/^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(trimmed)) {
        return {
          ok: false,
          message: vi
            ? "Trường NUMBER cần số hợp lệ."
            : "NUMBER conditions require a valid number.",
        };
      }
      const num = Number(trimmed);
      if (!Number.isFinite(num)) {
        return {
          ok: false,
          message: vi ? "Giá trị số không hợp lệ." : "Invalid numeric value.",
        };
      }
      return { ok: true, value: num };
    }
  }
}

export function buildRuleFromEditorRow(
  rule: EditorRuleRow,
  fieldTypeByName: ReadonlyMap<string, WorkspaceConfigurationFieldType>,
  vi: boolean,
):
  | { readonly ok: true; readonly rule: WorkspaceConfigurationRule }
  | { readonly ok: false; readonly message: string } {
  const conditions: WorkspaceConfigurationCondition[] = [];
  for (const cond of rule.conditions) {
    const targetField = cond.field.trim();
    const fieldType = fieldTypeByName.get(targetField) ?? "STRING";
    if (cond.operator === "HAS_VALUE" || cond.operator === "HAS_NO_VALUE") {
      conditions.push({
        field: targetField,
        operator: cond.operator,
        value: null,
      });
      continue;
    }
    if (!cond.valueEdited) {
      conditions.push({
        field: targetField,
        operator: cond.operator,
        value: cond.rawValue,
      });
      continue;
    }
    if (cond.operator === "IN" || cond.operator === "NOT_IN") {
      const parts = cond.valueText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) {
        return {
          ok: false,
          message: vi
            ? "Toán tử IN / NOT_IN cần ít nhất 1 giá trị phân cách bởi dấu phẩy."
            : "IN / NOT_IN operators require at least one comma-separated value.",
        };
      }
      const values: unknown[] = [];
      for (const p of parts) {
        const parsed = parseScalarRuleOperand(p, fieldType, vi);
        if (!parsed.ok) return parsed;
        values.push(parsed.value);
      }
      conditions.push({
        field: targetField,
        operator: cond.operator,
        value: values,
      });
      continue;
    }
    const parsed = parseScalarRuleOperand(cond.valueText, fieldType, vi);
    if (!parsed.ok) return parsed;
    conditions.push({
      field: targetField,
      operator: cond.operator,
      value: parsed.value,
    });
  }

  return {
    ok: true,
    rule: {
      id: rule.id.trim(),
      name: rule.name.trim(),
      description: rule.description.trim() ? rule.description : null,
      enabled: rule.enabled,
      logic: rule.logic,
      conditions,
    },
  };
}

export interface WorkspaceRuleLibrarySectionProps {
  readonly workspaceId: string | null;
  readonly canEdit?: boolean;
  readonly declaredFields: readonly WorkspaceConfigurationField[];
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadRules?: (
    workspaceId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceRuleLibraryItem[]>;
  readonly loadRuleDetail?: (
    workspaceId: string,
    ruleId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly createRule?: (
    workspaceId: string,
    payload: WorkspaceRuleLibraryCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly updateRule?: (
    workspaceId: string,
    ruleId: string,
    payload: WorkspaceRuleLibraryUpdatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly deleteRule?: (
    workspaceId: string,
    ruleId: string,
    version: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<void>;
}

type LibraryStatus = "loading" | "ready" | "empty" | "forbidden" | "error";
type ModalMode = "closed" | "create" | "detail" | "edit";

export function WorkspaceRuleLibrarySection({
  workspaceId,
  canEdit = false,
  declaredFields,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadRules = fetchWorkspaceRuleLibrary,
  loadRuleDetail = fetchWorkspaceRuleLibraryItem,
  createRule = createWorkspaceRuleLibraryItem,
  updateRule = updateWorkspaceRuleLibraryItem,
  deleteRule = deleteWorkspaceRuleLibraryItem,
}: WorkspaceRuleLibrarySectionProps) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const modalTitleId = useId();
  const deleteTitleId = useId();
  const deleteDescId = useId();

  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<LibraryStatus>("loading");
  const [items, setItems] = useState<readonly WorkspaceRuleLibraryItem[]>([]);
  const [listError, setListError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [bannerSuccess, setBannerSuccess] = useState("");

  const [modalMode, setModalMode] = useState<ModalMode>("closed");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [selectedItem, setSelectedItem] =
    useState<WorkspaceRuleLibraryItem | null>(null);
  const [formRow, setFormRow] = useState<EditorRuleRow>(() =>
    createEmptyRuleEditorRow(declaredFields[0]?.name ?? ""),
  );
  const [formError, setFormError] = useState("");
  const [conflictLatestNotice, setConflictLatestNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const listSeqRef = useRef(0);
  const detailSeqRef = useRef(0);
  const activeWorkspaceRef = useRef<string | null>(workspaceId);
  activeWorkspaceRef.current = workspaceId;

  const fieldTypeByName = useMemo(() => {
    const map = new Map<string, WorkspaceConfigurationFieldType>();
    for (const f of declaredFields) {
      map.set(f.name, f.type);
    }
    return map;
  }, [declaredFields]);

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

  // Reset state whenever workspaceId changes.
  useEffect(() => {
    listAbortRef.current?.abort();
    detailAbortRef.current?.abort();
    listSeqRef.current += 1;
    detailSeqRef.current += 1;
    setPage(0);
    setItems([]);
    setListError("");
    setBannerSuccess("");
    setModalMode("closed");
    setSelectedItem(null);
    setDetailLoading(false);
    setDetailError("");
    setFormError("");
    setConflictLatestNotice("");
    setDeleteConfirmOpen(false);
    setDeleteError("");
    setStatus(workspaceId ? "loading" : "empty");
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    listAbortRef.current?.abort();
    const controller = new AbortController();
    listAbortRef.current = controller;
    const seq = listSeqRef.current + 1;
    listSeqRef.current = seq;
    const targetWs = workspaceId;

    setStatus("loading");
    setListError("");

    void loadRules(targetWs, page, RULE_LIBRARY_PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setItems(loaded);
        setStatus(loaded.length > 0 ? "ready" : "empty");
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          listSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 403) {
          setStatus("forbidden");
          setListError(
            cause.detail ||
              (vi
                ? "Tài khoản hiện tại không có quyền xem thư viện quy tắc."
                : "Your account does not have access to the rule library."),
          );
          return;
        }
        setStatus("error");
        setListError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải thư viện quy tắc."
              : "Could not load the rule library.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, page, reloadNonce, loadRules, handleAuth, vi]);

  const closeModal = useCallback(() => {
    if (isSaving || isDeleting) return;
    detailAbortRef.current?.abort();
    detailSeqRef.current += 1;
    setModalMode("closed");
    setSelectedItem(null);
    setDetailLoading(false);
    setDetailError("");
    setFormError("");
    setConflictLatestNotice("");
    setDeleteConfirmOpen(false);
    setDeleteError("");
  }, [isSaving, isDeleting]);

  const modalRef = useDialogFocus(
    modalMode !== "closed" && !deleteConfirmOpen,
    closeModal,
  );

  const fetchFreshDetail = useCallback(
    async (ruleId: string, preserveFormOnSuccess = false) => {
      if (!workspaceId) return;
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;
      const seq = detailSeqRef.current + 1;
      detailSeqRef.current = seq;
      const targetWs = workspaceId;

      setDetailLoading(true);
      setDetailError("");
      try {
        const fresh = await loadRuleDetail(targetWs, ruleId, {
          signal: controller.signal,
        });
        if (
          controller.signal.aborted ||
          detailSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setSelectedItem(fresh);
        if (!preserveFormOnSuccess) {
          setFormRow(ruleToEditorRow(fresh.rule));
        }
        setDetailLoading(false);
      } catch (cause) {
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
              ? "Không thể tải chi tiết quy tắc."
              : "Could not load rule details.",
        );
      }
    },
    [workspaceId, loadRuleDetail, handleAuth, vi],
  );

  const handleOpenDetail = (item: WorkspaceRuleLibraryItem) => {
    setSelectedItem(item);
    setModalMode("detail");
    setFormError("");
    setConflictLatestNotice("");
    setDeleteError("");
    void fetchFreshDetail(item.id, false);
  };

  const handleOpenCreate = () => {
    setSelectedItem(null);
    setFormRow(createEmptyRuleEditorRow(declaredFields[0]?.name ?? ""));
    setFormError("");
    setConflictLatestNotice("");
    setDetailError("");
    setModalMode("create");
  };

  const handleSwitchToEdit = () => {
    if (!selectedItem) return;
    setFormRow(ruleToEditorRow(selectedItem.rule));
    setFormError("");
    setConflictLatestNotice("");
    setModalMode("edit");
  };

  const handleReloadLatestForConflict = async () => {
    if (!workspaceId || !selectedItem) return;
    setDetailLoading(true);
    try {
      const fresh = await loadRuleDetail(workspaceId, selectedItem.id);
      setSelectedItem(fresh);
      setDetailLoading(false);
      setConflictLatestNotice(
        vi
          ? `Đã tải bản mới nhất (phiên bản v${fresh.version}). Nội dung bạn đang nhập vẫn được giữ lại; hãy đối chiếu trước khi lưu.`
          : `Loaded latest revision (v${fresh.version}). Your edited inputs are preserved; review before saving.`,
      );
    } catch (cause) {
      setDetailLoading(false);
      if (handleAuth(cause)) return;
      setFormError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể tải lại phiên bản mới nhất."
            : "Could not reload the latest revision.",
      );
    }
  };

  const handleSubmitForm = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspaceId || isSaving) return;
    setFormError("");
    setConflictLatestNotice("");

    const built = buildRuleFromEditorRow(formRow, fieldTypeByName, vi);
    if (!built.ok) {
      setFormError(built.message);
      return;
    }

    const validationErr = validateWorkspaceRuleLibraryRule(
      built.rule,
      declaredFields,
    );
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setIsSaving(true);
    try {
      if (modalMode === "create") {
        const created = await createRule(workspaceId, { rule: built.rule });
        setIsSaving(false);
        setModalMode("closed");
        setSelectedItem(null);
        setPage(0);
        setReloadNonce((n) => n + 1);
        setBannerSuccess(
          vi
            ? `Đã thêm quy tắc "${created.rule.name}" (${created.rule.id}) vào thư viện.`
            : `Added rule "${created.rule.name}" (${created.rule.id}) to the library.`,
        );
        return;
      }

      if (modalMode === "edit" && selectedItem) {
        // Keep rule code immutable on edit even if browser DOM was tampered.
        const immutableRule: WorkspaceConfigurationRule = {
          ...built.rule,
          id: selectedItem.rule.id,
        };
        const updated = await updateRule(workspaceId, selectedItem.id, {
          version: selectedItem.version,
          rule: immutableRule,
        });
        setIsSaving(false);
        setSelectedItem(updated);
        setFormRow(ruleToEditorRow(updated.rule));
        setModalMode("detail");
        setReloadNonce((n) => n + 1);
        setBannerSuccess(
          vi
            ? `Đã cập nhật quy tắc "${updated.rule.name}" (v${updated.version}). Bản nháp và các release đã phát hành vẫn giữ nguyên snapshot cũ.`
            : `Updated rule "${updated.rule.name}" (v${updated.version}). Draft rules and published releases retain their copied snapshots.`,
        );
      }
    } catch (cause) {
      setIsSaving(false);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setFormError(
          vi
            ? "Phiên bản quy tắc đã thay đổi trên hệ thống (409). Nội dung bạn đang nhập được giữ nguyên."
            : "This rule was updated elsewhere (409). Your current form inputs are preserved.",
        );
        return;
      }
      setFormError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể lưu quy tắc."
            : "Could not save rule.",
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!workspaceId || !selectedItem || isDeleting) return;
    setIsDeleting(true);
    setDeleteError("");
    try {
      await deleteRule(workspaceId, selectedItem.id, selectedItem.version);
      setIsDeleting(false);
      setDeleteConfirmOpen(false);
      setModalMode("closed");
      setSelectedItem(null);
      setReloadNonce((n) => n + 1);
      setBannerSuccess(
        vi
          ? `Đã xóa quy tắc "${selectedItem.rule.name}" khỏi thư viện. Các snapshot lịch sử đã phát hành vẫn được giữ nguyên.`
          : `Removed rule "${selectedItem.rule.name}" from the library. Historical release snapshots remain preserved.`,
      );
    } catch (cause) {
      setIsDeleting(false);
      setDeleteConfirmOpen(false);
      if (handleAuth(cause)) return;
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setDeleteError(
          vi
            ? "Phiên bản quy tắc đã thay đổi trước khi xóa (409). Hãy tải lại để lấy version mới nhất."
            : "Rule version changed before deletion (409). Reload to get the latest version.",
        );
        return;
      }
      setDeleteError(
        cause instanceof Error
          ? cause.message
          : vi
            ? "Không thể xóa quy tắc."
            : "Could not delete rule.",
      );
    }
  };

  const fieldsReady = declaredFields.length > 0;
  const hasPrev = page > 0;
  const hasNext = items.length >= RULE_LIBRARY_PAGE_SIZE;

  return (
    <section
      className={styles.sectionCard}
      aria-labelledby="workspace-rule-library-heading"
    >
      <div className={styles.sectionHeader}>
        <div>
          <h3 id="workspace-rule-library-heading" className={styles.sectionTitle}>
            <BookOpen size={15} aria-hidden="true" />{" "}
            {vi ? "Thư viện quy tắc doanh nghiệp" : "Enterprise rule library"}
          </h3>
          <p className={styles.fieldHint}>
            {vi
              ? "Lưu các quy tắc tái sử dụng của doanh nghiệp (cho phép quy tắc tắt). Chọn vào bản nháp để sao chép định nghĩa độc lập với bản đang vận hành."
              : "Store reusable enterprise rules (disabled rules are allowed). Copy a rule into the draft editor without altering released or active configurations."}
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={status === "loading"}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Làm mới" : "Refresh"}</span>
          </button>
          {canEdit && (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={handleOpenCreate}
              disabled={!fieldsReady}
              title={
                !fieldsReady
                  ? vi
                    ? "Cần khai báo trường dữ liệu trong bản nháp đã lưu trước khi tạo quy tắc."
                    : "Declare data fields in the saved draft before creating library rules."
                  : undefined
              }
            >
              <Plus size={14} aria-hidden="true" />
              <span>{vi ? "Thêm quy tắc" : "New library rule"}</span>
            </button>
          )}
        </div>
      </div>

      {!fieldsReady && (
        <div className={styles.bannerWarning} role="note">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            {vi
              ? "Thư viện quy tắc dùng các trường dữ liệu đã khai báo trong bản nháp cấu hình đã lưu. Hãy hoàn thành và lưu bước khai báo trường dữ liệu trước khi tạo hoặc chỉnh sửa quy tắc."
              : "Library rules validate against fields declared in the saved configuration draft. Complete and save the data field declarations before creating or editing rules."}
          </span>
        </div>
      )}

      {bannerSuccess && (
        <div className={styles.bannerSuccess} role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{bannerSuccess}</span>
        </div>
      )}

      {status === "loading" ? (
        <div className={styles.stateBox} aria-busy="true">
          <span>
            {vi ? "Đang tải thư viện quy tắc..." : "Loading rule library..."}
          </span>
        </div>
      ) : status === "forbidden" ? (
        <div className={styles.bannerWarning} role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{listError}</span>
        </div>
      ) : status === "error" ? (
        <div className={styles.stateBox}>
          <span className={styles.errorText}>{listError}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{vi ? "Thử lại" : "Retry"}</span>
          </button>
        </div>
      ) : status === "empty" ? (
        <div className={styles.stateBox}>
          <span>
            {vi
              ? "Doanh nghiệp này chưa có quy tắc nào trong thư viện."
              : "No rules in this enterprise's library yet."}
          </span>
        </div>
      ) : (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{vi ? "STT" : "#"}</th>
                  <th>{vi ? "Mã quy tắc" : "Rule code"}</th>
                  <th>{vi ? "Tên quy tắc" : "Rule name"}</th>
                  <th>{vi ? "Trạng thái" : "Status"}</th>
                  <th>{vi ? "Cập nhật" : "Updated"}</th>
                  <th>{vi ? "Chi tiết" : "Details"}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={item.id}>
                    <td>{idx + 1}</td>
                    <td className={styles.mono}>{item.rule.id}</td>
                    <td>
                      <div>{item.rule.name}</div>
                      <div className={styles.fieldDesc}>
                        {item.rule.conditions.length}{" "}
                        {vi ? "điều kiện" : "conditions"} · {item.rule.logic}
                      </div>
                    </td>
                    <td>
                      <span
                        className={
                          item.rule.enabled
                            ? styles.badgeEnabled
                            : styles.badgeDisabled
                        }
                      >
                        {item.rule.enabled
                          ? vi
                            ? "Đang bật"
                            : "Enabled"
                          : vi
                            ? "Đang tắt"
                            : "Disabled"}
                      </span>
                    </td>
                    <td>{formatRuleTimestamp(item.updatedAt, vi)}</td>
                    <td>
                      <DetailAction
                        ariaLabel={
                          vi
                            ? `Chi tiết quy tắc ${item.rule.name}`
                            : `View details for rule ${item.rule.name}`
                        }
                        ariaHasPopup="dialog"
                        onClick={() => handleOpenDetail(item)}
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
                ? `Trang ${page + 1} · Hiển thị ${items.length} quy tắc`
                : `Page ${page + 1} · Showing ${items.length} rules`}
            </span>
            <div className={styles.headerActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!hasPrev}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>{vi ? "Trang trước" : "Previous"}</span>
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                <span>{vi ? "Trang sau" : "Next"}</span>
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}

      {modalMode !== "closed" && (
        <div
          className={styles.releaseBackdrop}
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            ref={modalRef}
            className={styles.releaseDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId}
            tabIndex={-1}
          >
            <div className={styles.releaseDialogHeader}>
              <div>
                <h3 id={modalTitleId} className={styles.sectionTitle}>
                  {modalMode === "create"
                    ? vi
                      ? "Tạo quy tắc trong thư viện"
                      : "Create library rule"
                    : modalMode === "edit"
                      ? vi
                        ? "Chỉnh sửa quy tắc thư viện"
                        : "Edit library rule"
                      : vi
                        ? "Chi tiết quy tắc thư viện"
                        : "Library rule details"}
                </h3>
              </div>
              <button
                type="button"
                className={styles.secondaryButton}
                aria-label={vi ? "Đóng hộp thoại" : "Close dialog"}
                onClick={closeModal}
                disabled={isSaving || isDeleting}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            {modalMode === "detail" && selectedItem ? (
              <>
                <div className={styles.releaseDialogBody}>
                  {detailLoading && (
                    <div className={styles.bannerInfo} role="status">
                      <span>
                        {vi
                          ? "Đang đồng bộ chi tiết mới nhất từ máy chủ..."
                          : "Refreshing latest rule details from server..."}
                      </span>
                    </div>
                  )}
                  {detailError && (
                    <div className={styles.bannerError} role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>{detailError}</span>
                    </div>
                  )}
                  {deleteError && (
                    <div className={styles.bannerError} role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>{deleteError}</span>
                    </div>
                  )}

                  <div className={styles.metaGrid}>
                    <div className={styles.metaItem}>
                      <span className={styles.metaLabel}>
                        {vi ? "Mã quy tắc" : "Rule code"}
                      </span>
                      <span className={`${styles.metaValue} ${styles.mono}`}>
                        {selectedItem.rule.id}
                      </span>
                    </div>
                    <div className={styles.metaItem}>
                      <span className={styles.metaLabel}>
                        {vi ? "Phiên bản" : "Version"}
                      </span>
                      <span className={styles.metaValue}>
                        v{selectedItem.version}
                      </span>
                    </div>
                    <div className={styles.metaItem}>
                      <span className={styles.metaLabel}>
                        {vi ? "Trạng thái" : "Status"}
                      </span>
                      <span className={styles.metaValue}>
                        <span
                          className={
                            selectedItem.rule.enabled
                              ? styles.badgeEnabled
                              : styles.badgeDisabled
                          }
                        >
                          {selectedItem.rule.enabled
                            ? vi
                              ? "Đang bật"
                              : "Enabled"
                            : vi
                              ? "Đang tắt"
                              : "Disabled"}
                        </span>
                      </span>
                    </div>
                    <div className={styles.metaItem}>
                      <span className={styles.metaLabel}>
                        {vi ? "Cập nhật lần cuối" : "Last updated"}
                      </span>
                      <span className={styles.metaValue}>
                        {formatRuleTimestamp(selectedItem.updatedAt, vi)}
                      </span>
                    </div>
                  </div>

                  <div className={styles.editorItemCard}>
                    <strong>{selectedItem.rule.name}</strong>
                    {selectedItem.rule.description && (
                      <p className={styles.fieldHint}>
                        {selectedItem.rule.description}
                      </p>
                    )}
                    <div className={styles.fieldHint}>
                      {vi ? "Cách kết hợp điều kiện:" : "Condition logic:"}{" "}
                      <strong>{selectedItem.rule.logic}</strong>
                    </div>
                    <ul className={styles.conditionList}>
                      {selectedItem.rule.conditions.map((cond, idx) => (
                        <li key={idx} className={styles.conditionItem}>
                          <span className={styles.mono}>{cond.field}</span>{" "}
                          <span>{cond.operator}</span>{" "}
                          {cond.value !== null && cond.value !== undefined && (
                            <span className={styles.mono}>
                              {formatRuleConditionValue(cond.value)}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className={styles.bannerInfo} role="note">
                    <span>
                      {vi
                        ? "Quy tắc trong thư viện là mẫu dùng lại. Sửa hoặc xóa tại đây không làm thay đổi các bản nháp đã sao chép hoặc phiên bản đang vận hành."
                        : "Library rules are reusable templates. Editing or deleting here does not alter copied draft rules or published release snapshots."}
                    </span>
                  </div>
                </div>

                <div className={styles.releaseDialogFooter}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={closeModal}
                    disabled={isDeleting}
                  >
                    {vi ? "Đóng" : "Close"}
                  </button>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        className={styles.dangerButton}
                        onClick={() => setDeleteConfirmOpen(true)}
                        disabled={detailLoading || isDeleting}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>{vi ? "Xóa khỏi thư viện" : "Delete"}</span>
                      </button>
                      <button
                        type="button"
                        className={styles.primaryButton}
                        onClick={handleSwitchToEdit}
                        disabled={detailLoading || !fieldsReady}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        <span>{vi ? "Chỉnh sửa" : "Edit"}</span>
                      </button>
                    </>
                  )}
                </div>
              </>
            ) : (
              <form
                className={styles.modalForm}
                onSubmit={handleSubmitForm}
                noValidate
              >
                <div className={styles.releaseDialogBody}>
                  {formError && (
                    <div className={styles.bannerError} role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <div>
                        <div>{formError}</div>
                        {modalMode === "edit" && selectedItem && (
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            style={{ marginTop: 8 }}
                            onClick={() => void handleReloadLatestForConflict()}
                          >
                            <RefreshCw size={13} aria-hidden="true" />
                            <span>
                              {vi
                                ? "Tải lại bản mới nhất để đối chiếu"
                                : "Reload latest to compare"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {conflictLatestNotice && selectedItem && (
                    <div className={styles.bannerInfo} role="status">
                      <div>
                        <div>{conflictLatestNotice}</div>
                        <div className={styles.fieldHint}>
                          {vi
                            ? `Máy chủ hiện có: ${selectedItem.rule.name} (${selectedItem.rule.conditions.length} điều kiện, ${selectedItem.rule.enabled ? "Đang bật" : "Đang tắt"}).`
                            : `Server latest: ${selectedItem.rule.name} (${selectedItem.rule.conditions.length} conditions, ${selectedItem.rule.enabled ? "Enabled" : "Disabled"}).`}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className={styles.editorGrid}>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Mã quy tắc *" : "Rule code *"}
                      </span>
                      <input
                        className={styles.input}
                        value={formRow.id}
                        readOnly={modalMode === "edit"}
                        disabled={modalMode === "edit"}
                        placeholder="high_amount_transfer"
                        onChange={(e) => {
                          if (modalMode === "edit") return;
                          const val = e.target.value;
                          setFormRow((prev) => ({ ...prev, id: val }));
                        }}
                      />
                      {modalMode === "edit" && (
                        <span className={styles.fieldHint}>
                          {vi
                            ? "Mã quy tắc bất biến sau khi tạo để giữ tính đối chiếu lịch sử."
                            : "Rule code is immutable after creation."}
                        </span>
                      )}
                    </label>

                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Tên quy tắc *" : "Rule name *"}
                      </span>
                      <input
                        className={styles.input}
                        value={formRow.name}
                        placeholder={
                          vi
                            ? "Cảnh báo giao dịch giá trị lớn"
                            : "Large payment review"
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormRow((prev) => ({ ...prev, name: val }));
                        }}
                      />
                    </label>
                  </div>

                  <div className={styles.editorGrid}>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Logic kết hợp" : "Condition logic"}
                      </span>
                      <select
                        className={styles.select}
                        value={formRow.logic}
                        onChange={(e) =>
                          setFormRow((prev) => ({
                            ...prev,
                            logic: e.target.value === "OR" ? "OR" : "AND",
                          }))
                        }
                      >
                        <option value="AND">
                          {vi
                            ? "AND (Thỏa tất cả điều kiện)"
                            : "AND (All conditions match)"}
                        </option>
                        <option value="OR">
                          {vi
                            ? "OR (Thỏa ít nhất một điều kiện)"
                            : "OR (Any condition matches)"}
                        </option>
                      </select>
                    </label>

                    <div className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Trạng thái mặc định" : "Default status"}
                      </span>
                      <div className={styles.checkboxRow}>
                        <label className={styles.checkboxLabel}>
                          <input
                            type="checkbox"
                            checked={formRow.enabled}
                            onChange={(e) =>
                              setFormRow((prev) => ({
                                ...prev,
                                enabled: e.target.checked,
                              }))
                            }
                          />
                          <span>
                            {vi
                              ? "Bật quy tắc (Thư viện cho phép lưu ở trạng thái tắt)"
                              : "Enabled (Library permits saving disabled rules)"}
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi ? "Mô tả nghiệp vụ" : "Description"}
                    </span>
                    <input
                      className={styles.input}
                      value={formRow.description}
                      placeholder={
                        vi
                          ? "Giải thích ngắn mục đích kiểm tra"
                          : "Short business purpose"
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormRow((prev) => ({ ...prev, description: val }));
                      }}
                    />
                  </label>

                  <div className={styles.sectionHeader}>
                    <strong className={styles.formLabel}>
                      {vi
                        ? `Điều kiện phẳng (${formRow.conditions.length}/30)`
                        : `Flat conditions (${formRow.conditions.length}/30)`}
                    </strong>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={formRow.conditions.length >= 30}
                      onClick={() =>
                        setFormRow((prev) => ({
                          ...prev,
                          conditions: [
                            ...prev.conditions,
                            {
                              field: declaredFields[0]?.name ?? "",
                              operator: "EQ",
                              rawValue: "",
                              valueText: "",
                              valueEdited: true,
                            },
                          ],
                        }))
                      }
                    >
                      <Plus size={13} aria-hidden="true" />
                      <span>{vi ? "Thêm điều kiện" : "Add condition"}</span>
                    </button>
                  </div>

                  {formRow.conditions.map((cond, cIdx) => {
                    const hideValue =
                      cond.operator === "HAS_VALUE" ||
                      cond.operator === "HAS_NO_VALUE";
                    const fieldType = fieldTypeByName.get(cond.field) ?? "STRING";
                    const valueHint =
                      cond.operator === "IN" || cond.operator === "NOT_IN"
                        ? vi
                          ? "Ngăn cách bởi dấu phẩy"
                          : "Comma-separated values"
                        : fieldType === "BOOLEAN"
                          ? "true / false"
                          : fieldType === "INSTANT"
                            ? "2026-03-01T00:00:00Z"
                            : fieldType === "NUMBER"
                              ? "1000000"
                              : "value";

                    return (
                      <div key={cIdx} className={styles.conditionEditorRow}>
                        <label className={styles.formField}>
                          <span className={styles.formLabel}>
                            {vi ? "Trường dữ liệu" : "Field"}
                          </span>
                          <select
                            className={styles.select}
                            value={cond.field}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormRow((prev) => ({
                                ...prev,
                                conditions: prev.conditions.map((c, idx) =>
                                  idx === cIdx ? { ...c, field: val } : c,
                                ),
                              }));
                            }}
                          >
                            {declaredFields.map((f) => (
                              <option key={f.name} value={f.name}>
                                {f.name} ({f.type})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className={styles.formField}>
                          <span className={styles.formLabel}>
                            {vi ? "Toán tử" : "Operator"}
                          </span>
                          <select
                            className={styles.select}
                            value={cond.operator}
                            onChange={(e) => {
                              const op = e.target
                                .value as WorkspaceConfigurationOperator;
                              setFormRow((prev) => ({
                                ...prev,
                                conditions: prev.conditions.map((c, idx) =>
                                  idx === cIdx
                                    ? {
                                        ...c,
                                        operator: op,
                                        valueEdited: true,
                                      }
                                    : c,
                                ),
                              }));
                            }}
                          >
                            {RULE_OPERATORS.map((op) => (
                              <option key={op} value={op}>
                                {op}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className={styles.formField}>
                          <span className={styles.formLabel}>
                            {vi ? "Giá trị so sánh" : "Value"}
                          </span>
                          <input
                            className={styles.input}
                            disabled={hideValue}
                            value={hideValue ? "" : cond.valueText}
                            placeholder={
                              hideValue
                                ? vi
                                  ? "Không cần giá trị"
                                  : "No value required"
                                : valueHint
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormRow((prev) => ({
                                ...prev,
                                conditions: prev.conditions.map((c, idx) =>
                                  idx === cIdx
                                    ? {
                                        ...c,
                                        valueText: val,
                                        valueEdited: true,
                                      }
                                    : c,
                                ),
                              }));
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          className={styles.dangerButton}
                          disabled={formRow.conditions.length <= 1}
                          aria-label={
                            vi
                              ? `Xóa điều kiện ${cIdx + 1}`
                              : `Remove condition ${cIdx + 1}`
                          }
                          onClick={() =>
                            setFormRow((prev) => ({
                              ...prev,
                              conditions: prev.conditions.filter(
                                (_, idx) => idx !== cIdx,
                              ),
                            }))
                          }
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className={styles.releaseDialogFooter}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={closeModal}
                    disabled={isSaving}
                  >
                    {vi ? "Hủy" : "Cancel"}
                  </button>
                  <button
                    type="submit"
                    className={styles.primaryButton}
                    disabled={isSaving || !fieldsReady}
                  >
                    <Save size={14} aria-hidden="true" />
                    <span>
                      {isSaving
                        ? vi
                          ? "Đang lưu..."
                          : "Saving..."
                        : modalMode === "create"
                          ? vi
                            ? "Tạo quy tắc"
                            : "Create rule"
                          : vi
                            ? "Lưu thay đổi"
                            : "Save changes"}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <ActionConfirmDialog
        open={deleteConfirmOpen && selectedItem !== null}
        titleId={deleteTitleId}
        descId={deleteDescId}
        title={vi ? "Xóa quy tắc khỏi thư viện?" : "Delete library rule?"}
        prompt={
          selectedItem
            ? vi
              ? `Xác nhận xóa quy tắc "${selectedItem.rule.name}" (${selectedItem.rule.id}, phiên bản v${selectedItem.version})? Hệ thống xóa logic trong thư viện và giữ nguyên các snapshot lịch sử đã phát hành.`
              : `Confirm deleting rule "${selectedItem.rule.name}" (${selectedItem.rule.id}, v${selectedItem.version})? The library entry is soft-deleted while historical release snapshots remain preserved.`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Xóa quy tắc" : "Delete rule"}
        confirmingLabel={vi ? "Đang xóa..." : "Deleting..."}
        isSubmitting={isDeleting}
        tone="danger"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  );
}

export interface WorkspaceRuleLibraryPickerModalProps {
  readonly open: boolean;
  readonly workspaceId: string | null;
  readonly draftFieldNames: readonly string[];
  readonly existingDraftRuleIds: readonly string[];
  readonly onClose: () => void;
  readonly onSelectRule: (
    rule: WorkspaceConfigurationRule,
    mode: "append" | "replace",
  ) => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly loadRules?: (
    workspaceId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceRuleLibraryItem[]>;
}

export function WorkspaceRuleLibraryPickerModal({
  open,
  workspaceId,
  draftFieldNames,
  existingDraftRuleIds,
  onClose,
  onSelectRule,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  loadRules = fetchWorkspaceRuleLibrary,
}: WorkspaceRuleLibraryPickerModalProps) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const titleId = useId();
  const confirmTitleId = useId();
  const confirmDescId = useId();

  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "error">(
    "loading",
  );
  const [items, setItems] = useState<readonly WorkspaceRuleLibraryItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [pendingReplaceRule, setPendingReplaceRule] =
    useState<WorkspaceConfigurationRule | null>(null);
  const [selectionWarning, setSelectionWarning] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const draftFieldSet = useMemo(
    () => new Set(draftFieldNames.map((n) => n.trim()).filter(Boolean)),
    [draftFieldNames],
  );
  const existingIdSet = useMemo(
    () => new Set(existingDraftRuleIds.map((id) => id.trim()).filter(Boolean)),
    [existingDraftRuleIds],
  );

  const dialogRef = useDialogFocus(
    open && pendingReplaceRule === null,
    onClose,
  );

  useEffect(() => {
    if (!open || !workspaceId) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;

    setStatus("loading");
    setErrorMessage("");
    setSelectionWarning("");

    void loadRules(workspaceId, page, RULE_LIBRARY_PAGE_SIZE, {
      signal: controller.signal,
    })
      .then((loaded) => {
        if (controller.signal.aborted || seqRef.current !== seq) return;
        setItems(loaded);
        setStatus(loaded.length > 0 ? "ready" : "empty");
      })
      .catch((cause) => {
        if (controller.signal.aborted || seqRef.current !== seq) return;
        if (isWorkspaceServiceError(cause) && cause.status === 401) {
          (cause.code === "UNAUTHENTICATED"
            ? onUnauthenticated
            : onSessionExpired)();
          return;
        }
        setStatus("error");
        setErrorMessage(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải danh sách quy tắc từ thư viện."
              : "Could not load rules from the library.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [
    open,
    workspaceId,
    page,
    reloadNonce,
    loadRules,
    onSessionExpired,
    onUnauthenticated,
    vi,
  ]);

  if (!open) return null;

  const handleChoose = (item: WorkspaceRuleLibraryItem) => {
    setSelectionWarning("");
    const missingFields = item.rule.conditions
      .map((c) => c.field)
      .filter((f) => !draftFieldSet.has(f));

    if (missingFields.length > 0) {
      const uniqueMissing = Array.from(new Set(missingFields)).join(", ");
      setSelectionWarning(
        vi
          ? `Không thể đưa quy tắc "${item.rule.name}" vào bản nháp vì bản nháp đang chỉnh thiếu trường: ${uniqueMissing}.`
          : `Cannot add "${item.rule.name}" because the current draft is missing declared field(s): ${uniqueMissing}.`,
      );
      return;
    }

    const cloned = cloneConfigurationRule(item.rule);
    if (existingIdSet.has(cloned.id)) {
      setPendingReplaceRule(cloned);
      return;
    }

    onSelectRule(cloned, "append");
    onClose();
  };

  return (
    <>
      <div
        className={styles.releaseBackdrop}
        role="presentation"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          className={styles.releaseDialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
        >
          <div className={styles.releaseDialogHeader}>
            <div>
              <h3 id={titleId} className={styles.sectionTitle}>
                <BookOpen size={15} aria-hidden="true" />{" "}
                {vi
                  ? "Chọn quy tắc từ thư viện vào bản nháp"
                  : "Pick rule from library into draft"}
              </h3>
              <p className={styles.fieldHint}>
                {vi
                  ? "Thao tác này chỉ sao chép định nghĩa vào bản nháp đang chỉnh. Hãy lưu bản nháp để ghi nhận."
                  : "This copies the rule definition into the draft editor. Save the draft to persist changes."}
              </p>
            </div>
            <button
              type="button"
              className={styles.secondaryButton}
              aria-label={vi ? "Đóng bộ chọn" : "Close picker"}
              onClick={onClose}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.releaseDialogBody}>
            {selectionWarning && (
              <div className={styles.bannerError} role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{selectionWarning}</span>
              </div>
            )}

            {status === "loading" ? (
              <div className={styles.stateBox} aria-busy="true">
                <span>
                  {vi
                    ? "Đang tải quy tắc từ thư viện..."
                    : "Loading library rules..."}
                </span>
              </div>
            ) : status === "error" ? (
              <div className={styles.stateBox}>
                <span className={styles.errorText}>{errorMessage}</span>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>{vi ? "Thử lại" : "Retry"}</span>
                </button>
              </div>
            ) : status === "empty" ? (
              <div className={styles.stateBox}>
                <span>
                  {vi
                    ? "Thư viện doanh nghiệp hiện chưa có quy tắc nào."
                    : "The enterprise rule library is currently empty."}
                </span>
              </div>
            ) : (
              <div className={styles.pickerList}>
                {items.map((item) => {
                  const missing = item.rule.conditions
                    .map((c) => c.field)
                    .filter((f) => !draftFieldSet.has(f));
                  const duplicate = existingIdSet.has(item.rule.id);
                  const isPreviewOpen = previewId === item.id;

                  return (
                    <div key={item.id} className={styles.pickerCard}>
                      <div className={styles.pickerHeader}>
                        <div>
                          <strong>{item.rule.name}</strong>
                          <div className={styles.pickerMetaRow}>
                            <span className={styles.mono}>{item.rule.id}</span>
                            <span className={styles.countPill}>
                              {item.rule.conditions.length}{" "}
                              {vi ? "điều kiện" : "conditions"}
                            </span>
                            <span
                              className={
                                item.rule.enabled
                                  ? styles.badgeEnabled
                                  : styles.badgeDisabled
                              }
                            >
                              {item.rule.enabled
                                ? vi
                                  ? "Đang bật"
                                  : "Enabled"
                                : vi
                                  ? "Đang tắt"
                                  : "Disabled"}
                            </span>
                            {duplicate && (
                              <span className={styles.badgeFail}>
                                {vi ? "Trùng mã trong nháp" : "Code in draft"}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className={styles.headerActions}>
                          <button
                            type="button"
                            className={styles.secondaryButton}
                            onClick={() =>
                              setPreviewId(isPreviewOpen ? null : item.id)
                            }
                          >
                            <Eye size={13} aria-hidden="true" />
                            <span>
                              {isPreviewOpen
                                ? vi
                                  ? "Ẩn xem trước"
                                  : "Hide preview"
                                : vi
                                  ? "Xem trước"
                                  : "Preview"}
                            </span>
                          </button>
                          <button
                            type="button"
                            className={styles.primaryButton}
                            onClick={() => handleChoose(item)}
                          >
                            <Copy size={13} aria-hidden="true" />
                            <span>
                              {duplicate
                                ? vi
                                  ? "Thay thế..."
                                  : "Replace..."
                                : vi
                                  ? "Sao chép vào nháp"
                                  : "Copy to draft"}
                            </span>
                          </button>
                        </div>
                      </div>

                      {missing.length > 0 && (
                        <div className={styles.fieldHint}>
                          {vi
                            ? `Thiếu trường trong bản nháp: ${Array.from(new Set(missing)).join(", ")}`
                            : `Missing in draft fields: ${Array.from(new Set(missing)).join(", ")}`}
                        </div>
                      )}

                      {isPreviewOpen && (
                        <div className={styles.editorItemCard}>
                          {item.rule.description && (
                            <p className={styles.fieldHint}>
                              {item.rule.description}
                            </p>
                          )}
                          <div className={styles.fieldHint}>
                            {vi ? "Logic:" : "Logic:"}{" "}
                            <strong>{item.rule.logic}</strong>
                          </div>
                          <ul className={styles.conditionList}>
                            {item.rule.conditions.map((c, idx) => (
                              <li key={idx} className={styles.conditionItem}>
                                <span className={styles.mono}>{c.field}</span>{" "}
                                <span>{c.operator}</span>{" "}
                                {c.value !== null && c.value !== undefined && (
                                  <span className={styles.mono}>
                                    {formatRuleConditionValue(c.value)}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {status === "ready" && (
              <div className={styles.paginationRow}>
                <span className={styles.fieldHint}>
                  {vi
                    ? `Trang ${page + 1} · Hiển thị ${items.length} quy tắc`
                    : `Page ${page + 1} · Showing ${items.length} rules`}
                </span>
                <div className={styles.headerActions}>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    <span>{vi ? "Trang trước" : "Previous"}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={items.length < RULE_LIBRARY_PAGE_SIZE}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <span>{vi ? "Trang sau" : "Next"}</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className={styles.releaseDialogFooter}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onClose}
            >
              {vi ? "Đóng" : "Close"}
            </button>
          </div>
        </div>
      </div>

      <ActionConfirmDialog
        open={pendingReplaceRule !== null}
        titleId={confirmTitleId}
        descId={confirmDescId}
        title={vi ? "Thay thế quy tắc trùng mã?" : "Replace duplicate rule code?"}
        prompt={
          pendingReplaceRule
            ? vi
              ? `Bản nháp đang chỉnh đã có quy tắc mã "${pendingReplaceRule.id}". Bạn có muốn thay thế quy tắc đó bằng định nghĩa "${pendingReplaceRule.name}" từ thư viện không?`
              : `The draft editor already contains rule code "${pendingReplaceRule.id}". Replace it with "${pendingReplaceRule.name}" from the library?`
            : ""
        }
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={vi ? "Thay thế quy tắc" : "Replace rule"}
        tone="primary"
        onCancel={() => setPendingReplaceRule(null)}
        onConfirm={() => {
          if (!pendingReplaceRule) return;
          const chosen = pendingReplaceRule;
          setPendingReplaceRule(null);
          onSelectRule(chosen, "replace");
          onClose();
        }}
      />
    </>
  );
}
