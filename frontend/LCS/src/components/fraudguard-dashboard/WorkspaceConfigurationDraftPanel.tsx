"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Pencil, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  classifyWorkspaceConfigurationDraftNotFound,
  classifyWorkspaceSpecificationNotFound,
  fetchWorkspaceConfigurationDraft,
  fetchWorkspaceHandoverStatus,
  fetchWorkspaceSpecification,
  isWorkspaceServiceError,
  saveWorkspaceConfigurationDraft,
  validateWorkspaceConfigurationDefinition,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationBinding,
  WorkspaceConfigurationCondition,
  WorkspaceConfigurationDraft,
  WorkspaceConfigurationDraftSavePayload,
  WorkspaceConfigurationField,
  WorkspaceConfigurationFieldType,
  WorkspaceConfigurationLogic,
  WorkspaceConfigurationOperator,
  WorkspaceConfigurationRule,
  WorkspaceConfigurationTransform,
  WorkspaceHandoverStatus,
  WorkspaceRuleConfiguration,
  WorkspaceRuleLibraryCreatePayload,
  WorkspaceRuleLibraryItem,
  WorkspaceRuleLibraryUpdatePayload,
  WorkspaceSpecificationItem,
} from "@/types/workspace";
import {
  WorkspaceRuleLibraryPickerModal,
  WorkspaceRuleLibrarySection,
  ruleToEditorRow,
} from "./WorkspaceRuleLibrarySection";
import { WorkspaceConfigurationSampleTestSection } from "./WorkspaceConfigurationSampleTestSection";
import { WorkspaceConfigurationReleasesSection } from "./WorkspaceConfigurationReleasesSection";
import {
  type HandoverViewerRole,
  WorkspaceHandoverPanel,
} from "./WorkspaceHandoverPanel";
import { WorkspaceInitialPlanAndActivationPanel } from "./WorkspaceInitialPlanAndActivationPanel";
import { WorkspaceConfigurationOperationSection } from "./WorkspaceConfigurationOperationSection";
import { WorkspaceIngestionKeysSection } from "./WorkspaceIngestionKeysSection";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface WorkspaceConfigurationDraftPanelProps {
  readonly workspaceId: string | null;
  readonly canEdit?: boolean;
  readonly viewerRole?: HandoverViewerRole;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly embedded?: boolean;
  readonly loadDraft?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationDraft>;
  readonly saveDraft?: (
    workspaceId: string,
    payload: WorkspaceConfigurationDraftSavePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationDraft>;
  readonly loadSpecification?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSpecificationItem>;
  readonly loadHandover?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHandoverStatus>;
  readonly onOpenSpecification?: () => void;
  readonly onDirtyChange?: (dirty: boolean) => void;
  readonly loadRuleLibrary?: (
    workspaceId: string,
    page: number,
    size: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<readonly WorkspaceRuleLibraryItem[]>;
  readonly loadRuleLibraryItem?: (
    workspaceId: string,
    ruleId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly createRuleLibraryItem?: (
    workspaceId: string,
    payload: WorkspaceRuleLibraryCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly updateRuleLibraryItem?: (
    workspaceId: string,
    ruleId: string,
    payload: WorkspaceRuleLibraryUpdatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceRuleLibraryItem>;
  readonly deleteRuleLibraryItem?: (
    workspaceId: string,
    ruleId: string,
    version: number,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<void>;
}

type DraftPanelStatus =
  | "loading"
  | "ready"
  | "empty"
  | "not_found"
  | "forbidden"
  | "error";

type SpecGateStatus = "idle" | "checking" | "ready" | "missing" | "denied" | "error";

interface EditorFieldRow {
  readonly name: string;
  readonly type: WorkspaceConfigurationFieldType;
  readonly required: boolean;
  readonly sensitive: boolean;
  readonly description: string;
  readonly jsonSource: string;
  readonly jsonTransform: WorkspaceConfigurationTransform;
  readonly jsonOtherSource: string;
  readonly csvSource: string;
  readonly csvTransform: WorkspaceConfigurationTransform;
  readonly csvOtherSource: string;
}

interface EditorConditionRow {
  readonly field: string;
  readonly operator: WorkspaceConfigurationOperator;
  readonly rawValue: unknown;
  readonly valueText: string;
  readonly valueEdited: boolean;
}

interface EditorRuleRow {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly logic: WorkspaceConfigurationLogic;
  readonly conditions: readonly EditorConditionRow[];
}

interface EditorDraftState {
  readonly baseVersion: number | null;
  readonly fields: readonly EditorFieldRow[];
  readonly rules: readonly EditorRuleRow[];
}

const FIELD_TYPES: readonly WorkspaceConfigurationFieldType[] = [
  "STRING",
  "NUMBER",
  "BOOLEAN",
  "INSTANT",
];

const TRANSFORMS_BY_TYPE: Record<
  WorkspaceConfigurationFieldType,
  readonly WorkspaceConfigurationTransform[]
> = {
  STRING: ["IDENTITY", "TRIM", "UPPERCASE"],
  NUMBER: ["IDENTITY", "DECIMAL"],
  BOOLEAN: ["IDENTITY", "BOOLEAN", "DIFFERENT_TEXT"],
  INSTANT: ["IDENTITY", "ISO_INSTANT"],
};

const OPERATORS: readonly WorkspaceConfigurationOperator[] = [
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

function formatTimestamp(iso: string, vi: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(vi ? "vi-VN" : "en-US");
}

function formatConditionValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return `"${value}"`;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function conditionValueToInputText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map((v) => String(v)).join(", ");
  return String(value);
}

function renderBindingCell(
  binding: WorkspaceConfigurationBinding | undefined,
  vi: boolean,
) {
  if (!binding) {
    return (
      <span className={styles.mutedText}>
        {vi ? "Chưa ánh xạ" : "Not mapped"}
      </span>
    );
  }
  return (
    <div className={styles.mappingCell}>
      <span className={styles.mono}>
        {binding.otherSource
          ? `${binding.source} / ${binding.otherSource}`
          : binding.source}
      </span>
      {binding.transform && (
        <span className={styles.transformTag}>{binding.transform}</span>
      )}
    </div>
  );
}

function createEmptyFieldRow(): EditorFieldRow {
  return {
    name: "",
    type: "STRING",
    required: true,
    sensitive: false,
    description: "",
    jsonSource: "",
    jsonTransform: "IDENTITY",
    jsonOtherSource: "",
    csvSource: "",
    csvTransform: "IDENTITY",
    csvOtherSource: "",
  };
}

function createEmptyRuleRow(defaultField = ""): EditorRuleRow {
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

function draftToEditorState(draft: WorkspaceConfigurationDraft): EditorDraftState {
  const jsonByTarget = new Map<string, WorkspaceConfigurationBinding>();
  for (const b of draft.definition.jsonMapping) jsonByTarget.set(b.target, b);
  const csvByTarget = new Map<string, WorkspaceConfigurationBinding>();
  for (const b of draft.definition.csvMapping) csvByTarget.set(b.target, b);

  return {
    baseVersion: draft.version,
    fields: draft.definition.fields.map((f) => {
      const jb = jsonByTarget.get(f.name);
      const cb = csvByTarget.get(f.name);
      return {
        name: f.name,
        type: f.type,
        required: f.required,
        sensitive: f.sensitive,
        description: f.description ?? "",
        jsonSource: jb?.source ?? "",
        jsonTransform: jb?.transform ?? "IDENTITY",
        jsonOtherSource: jb?.otherSource ?? "",
        csvSource: cb?.source ?? "",
        csvTransform: cb?.transform ?? "IDENTITY",
        csvOtherSource: cb?.otherSource ?? "",
      };
    }),
    rules: draft.definition.rules.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description ?? "",
      enabled: r.enabled,
      logic: r.logic,
      conditions: r.conditions.map((c) => ({
        field: c.field,
        operator: c.operator,
        rawValue: c.value,
        valueText: conditionValueToInputText(c.value),
        valueEdited: false,
      })),
    })),
  };
}

function parseScalarOperand(
  rawText: string,
  fieldType: WorkspaceConfigurationFieldType,
  vi: boolean,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly message: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: vi ? "Giá trị điều kiện không được để trống." : "Condition value must not be empty.",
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
        message: vi ? "Trường BOOLEAN chỉ nhận giá trị true hoặc false." : "BOOLEAN conditions require true or false.",
      };
    case "NUMBER": {
      if (!/^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(trimmed)) {
        return {
          ok: false,
          message: vi ? "Trường NUMBER cần số hợp lệ." : "NUMBER conditions require a valid number.",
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

function buildDefinitionFromEditor(
  editor: EditorDraftState,
  vi: boolean,
): { readonly ok: true; readonly definition: WorkspaceRuleConfiguration } | { readonly ok: false; readonly message: string } {
  const fieldTypeByName = new Map<string, WorkspaceConfigurationFieldType>();
  const fields: WorkspaceConfigurationField[] = [];
  const jsonMapping: WorkspaceConfigurationBinding[] = [];
  const csvMapping: WorkspaceConfigurationBinding[] = [];

  for (const row of editor.fields) {
    const name = row.name.trim();
    fieldTypeByName.set(name, row.type);
    fields.push({
      name,
      type: row.type,
      required: row.required,
      sensitive: row.sensitive,
      description: row.description.trim() ? row.description : null,
    });
    jsonMapping.push({
      target: name,
      source: row.jsonSource,
      transform: row.jsonTransform,
      otherSource:
        row.jsonTransform === "DIFFERENT_TEXT"
          ? row.jsonOtherSource || null
          : null,
    });
    csvMapping.push({
      target: name,
      source: row.csvSource,
      transform: row.csvTransform,
      otherSource:
        row.csvTransform === "DIFFERENT_TEXT"
          ? row.csvOtherSource || null
          : null,
    });
  }

  const rules: WorkspaceConfigurationRule[] = [];
  for (const rule of editor.rules) {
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
          const parsed = parseScalarOperand(p, fieldType, vi);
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
      const parsed = parseScalarOperand(cond.valueText, fieldType, vi);
      if (!parsed.ok) return parsed;
      conditions.push({
        field: targetField,
        operator: cond.operator,
        value: parsed.value,
      });
    }
    rules.push({
      id: rule.id.trim(),
      name: rule.name.trim(),
      description: rule.description.trim() ? rule.description : null,
      enabled: rule.enabled,
      logic: rule.logic,
      conditions,
    });
  }

  const definition: WorkspaceRuleConfiguration = {
    fields,
    jsonMapping,
    csvMapping,
    rules,
  };
  const err = validateWorkspaceConfigurationDefinition(definition);
  if (err) {
    return { ok: false, message: err };
  }
  return { ok: true, definition };
}

export function WorkspaceConfigurationDraftPanel({
  workspaceId,
  canEdit = false,
  viewerRole,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  embedded = false,
  loadDraft = fetchWorkspaceConfigurationDraft,
  saveDraft = saveWorkspaceConfigurationDraft,
  loadSpecification = fetchWorkspaceSpecification,
  loadHandover = fetchWorkspaceHandoverStatus,
  onOpenSpecification,
  onDirtyChange,
  loadRuleLibrary,
  loadRuleLibraryItem,
  createRuleLibraryItem,
  updateRuleLibraryItem,
  deleteRuleLibraryItem,
}: WorkspaceConfigurationDraftPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const resolvedViewerRole: HandoverViewerRole =
    viewerRole ?? (canEdit ? "IMPLEMENTATION_STAFF" : "PLATFORM_ADMIN");

  const [status, setStatus] = useState<DraftPanelStatus>("loading");
  const [specGate, setSpecGate] = useState<SpecGateStatus>("idle");
  const [draft, setDraft] = useState<WorkspaceConfigurationDraft | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [testHistoryNonce, setTestHistoryNonce] = useState(0);
  const [handoverStatus, setHandoverStatus] =
    useState<WorkspaceHandoverStatus | null>(null);
  const [handoverLoading, setHandoverLoading] = useState(false);
  const [handoverError, setHandoverError] = useState("");
  const [handoverNonce, setHandoverNonce] = useState(0);
  const [externalReleaseId, setExternalReleaseId] = useState<string | null>(null);

  const [editor, setEditor] = useState<EditorDraftState | null>(null);
  const [initialEditorSnapshot, setInitialEditorSnapshot] = useState("");
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [conflictReloadRequired, setConflictReloadRequired] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState("");
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const saveAbortRef = useRef<AbortController | null>(null);
  const handoverAbortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
  const handoverSeqRef = useRef(0);
  const isSavingRef = useRef(false);
  const activeWorkspaceRef = useRef<string | null>(workspaceId);
  activeWorkspaceRef.current = workspaceId;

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

  // Reset all workspace-scoped state whenever workspaceId changes.
  useEffect(() => {
    abortRef.current?.abort();
    saveAbortRef.current?.abort();
    handoverAbortRef.current?.abort();
    seqRef.current += 1;
    handoverSeqRef.current += 1;
    isSavingRef.current = false;
    setDraft(null);
    setErrorMessage("");
    setStatus(workspaceId ? "loading" : "not_found");
    setSpecGate("idle");
    setEditor(null);
    setInitialEditorSnapshot("");
    setSaveConfirmOpen(false);
    setCancelConfirmOpen(false);
    setIsSaving(false);
    setSaveError("");
    setConflictReloadRequired(false);
    setSaveSuccess("");
    setLibraryPickerOpen(false);
    setHandoverStatus(null);
    setHandoverLoading(false);
    setHandoverError("");
    setExternalReleaseId(null);
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    handoverAbortRef.current?.abort();
    const controller = new AbortController();
    handoverAbortRef.current = controller;
    const seq = handoverSeqRef.current + 1;
    handoverSeqRef.current = seq;
    const targetWs = workspaceId;

    setHandoverLoading(true);
    setHandoverError("");

    void loadHandover(targetWs, { signal: controller.signal })
      .then((loaded) => {
        if (
          controller.signal.aborted ||
          handoverSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setHandoverStatus(loaded);
        setHandoverLoading(false);
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          handoverSeqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWs
        ) {
          return;
        }
        setHandoverLoading(false);
        if (handleAuth(cause)) return;
        if (isWorkspaceServiceError(cause) && cause.status === 404) {
          setHandoverStatus(null);
          setHandoverError("");
          return;
        }
        setHandoverError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể tải trạng thái bàn giao."
              : "Could not load handover status.",
        );
      });

    return () => {
      controller.abort();
    };
  }, [workspaceId, handoverNonce, reloadNonce, loadHandover, handleAuth, vi]);

  useEffect(() => {
    if (!workspaceId) {
      setStatus("not_found");
      setErrorMessage(
        vi
          ? "Chưa xác định được doanh nghiệp để xem cấu hình."
          : "Workspace context is unavailable.",
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = seqRef.current + 1;
    seqRef.current = seq;
    const targetWorkspaceId = workspaceId;

    setStatus("loading");
    setErrorMessage("");
    if (canEdit) {
      setSpecGate("checking");
    }

    const specPromise: Promise<SpecGateStatus> = canEdit
      ? loadSpecification(targetWorkspaceId, { signal: controller.signal })
          .then(() => "ready" as const)
          .catch((cause) => {
            if (isWorkspaceServiceError(cause)) {
              if (cause.status === 401) {
                handleAuth(cause);
                return "denied" as const;
              }
              if (cause.status === 403) return "denied" as const;
              if (cause.status === 404) {
                const reason = classifyWorkspaceSpecificationNotFound(cause.detail);
                return reason === "WORKSPACE_NOT_FOUND" ? ("denied" as const) : ("missing" as const);
              }
            }
            return "error" as const;
          })
      : Promise.resolve("idle" as const);

    const draftPromise = loadDraft(targetWorkspaceId, { signal: controller.signal })
      .then((data) => ({ ok: true as const, data }))
      .catch((cause) => ({ ok: false as const, cause }));

    Promise.all([draftPromise, specPromise]).then(([draftRes, resolvedSpecGate]) => {
      if (
        controller.signal.aborted ||
        seqRef.current !== seq ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      setSpecGate(resolvedSpecGate);

      if (draftRes.ok) {
        setDraft(draftRes.data);
        setStatus("ready");
        return;
      }

      const cause = draftRes.cause;
      if (handleAuth(cause)) {
        return;
      }
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 404) {
          const reason = classifyWorkspaceConfigurationDraftNotFound(cause.detail);
          if (reason === "WORKSPACE_NOT_FOUND") {
            setDraft(null);
            setStatus("not_found");
            setErrorMessage(
              vi
                ? "Không tìm thấy doanh nghiệp hoặc bạn chưa được phân công phụ trách."
                : "Workspace was not found or you are not assigned to it.",
            );
            return;
          }
          if (
            reason === "DRAFT_NOT_FOUND" ||
            (canEdit && resolvedSpecGate === "ready")
          ) {
            setDraft(null);
            setStatus("empty");
            return;
          }
          if (canEdit && resolvedSpecGate === "missing") {
            setDraft(null);
            setStatus("empty");
            return;
          }
          setDraft(null);
          setStatus("not_found");
          setErrorMessage(
            vi
              ? "Không tìm thấy dữ liệu cấu hình cho doanh nghiệp này."
              : "Configuration data was not found for this workspace.",
          );
          return;
        }
        if (cause.status === 403) {
          setDraft(null);
          setStatus("forbidden");
          setErrorMessage(
            vi
              ? "Bạn không có quyền xem bản nháp cấu hình của doanh nghiệp này."
              : "You do not have permission to view this workspace configuration draft.",
          );
          return;
        }
      }
      setDraft(null);
      setStatus("error");
      setErrorMessage(
        vi
          ? "Không tải được bản nháp cấu hình dữ liệu và quy tắc. Vui lòng thử lại."
          : "Could not load configuration draft. Please try again.",
      );
    });

    return () => controller.abort();
  }, [
    workspaceId,
    canEdit,
    reloadNonce,
    loadDraft,
    loadSpecification,
    handleAuth,
    vi,
  ]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      saveAbortRef.current?.abort();
    },
    [],
  );

  const jsonByTarget = useMemo(() => {
    const map = new Map<string, WorkspaceConfigurationBinding>();
    if (draft) {
      for (const binding of draft.definition.jsonMapping) {
        map.set(binding.target, binding);
      }
    }
    return map;
  }, [draft]);

  const csvByTarget = useMemo(() => {
    const map = new Map<string, WorkspaceConfigurationBinding>();
    if (draft) {
      for (const binding of draft.definition.csvMapping) {
        map.set(binding.target, binding);
      }
    }
    return map;
  }, [draft]);

  const isDirty = useMemo(() => {
    if (!editor) return false;
    return JSON.stringify(editor) !== initialEditorSnapshot;
  }, [editor, initialEditorSnapshot]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => {
      onDirtyChange?.(false);
    };
  }, [isDirty, onDirtyChange]);

  const openCreateEditor = () => {
    const initial: EditorDraftState = {
      baseVersion: null,
      fields: [createEmptyFieldRow()],
      rules: [createEmptyRuleRow("")],
    };
    setEditor(initial);
    setInitialEditorSnapshot(JSON.stringify(initial));
    setSaveError("");
    setConflictReloadRequired(false);
    setSaveConfirmOpen(false);
    setCancelConfirmOpen(false);
    setSaveSuccess("");
  };

  const openEditEditor = () => {
    if (!draft) return;
    const initial = draftToEditorState(draft);
    setEditor(initial);
    setInitialEditorSnapshot(JSON.stringify(initial));
    setSaveError("");
    setConflictReloadRequired(false);
    setSaveConfirmOpen(false);
    setCancelConfirmOpen(false);
    setSaveSuccess("");
  };

  const handleRequestCancel = () => {
    if (isSaving) return;
    if (isDirty) {
      setCancelConfirmOpen(true);
      setSaveConfirmOpen(false);
      return;
    }
    setEditor(null);
    setSaveError("");
    setConflictReloadRequired(false);
  };

  const handleConfirmDiscard = () => {
    setEditor(null);
    setCancelConfirmOpen(false);
    setSaveConfirmOpen(false);
    setSaveError("");
    setConflictReloadRequired(false);
  };

  const handleRequestSave = () => {
    if (!editor || isSaving) return;
    const built = buildDefinitionFromEditor(editor, vi);
    if (!built.ok) {
      setSaveError(built.message);
      setSaveConfirmOpen(false);
      return;
    }
    setSaveError("");
    setConflictReloadRequired(false);
    setCancelConfirmOpen(false);
    setSaveConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    if (!workspaceId || !editor || isSavingRef.current) {
      return;
    }
    const built = buildDefinitionFromEditor(editor, vi);
    if (!built.ok) {
      setSaveError(built.message);
      setSaveConfirmOpen(false);
      return;
    }

    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;
    isSavingRef.current = true;
    setIsSaving(true);
    setSaveError("");
    setConflictReloadRequired(false);
    const targetWorkspaceId = workspaceId;

    try {
      const saved = await saveDraft(
        targetWorkspaceId,
        {
          version: editor.baseVersion,
          definition: built.definition,
        },
        { signal: controller.signal },
      );
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      setDraft(saved);
      setStatus("ready");
      setEditor(null);
      setSaveConfirmOpen(false);
      setCancelConfirmOpen(false);
      setSaveSuccess(
        vi
          ? `Đã lưu bản nháp cấu hình (v${saved.version}).`
          : `Saved configuration draft (v${saved.version}).`,
      );
    } catch (cause) {
      if (
        controller.signal.aborted ||
        activeWorkspaceRef.current !== targetWorkspaceId
      ) {
        return;
      }
      setSaveConfirmOpen(false);
      if (handleAuth(cause)) {
        return;
      }
      if (isWorkspaceServiceError(cause)) {
        if (cause.status === 409) {
          setConflictReloadRequired(true);
          setSaveError(
            vi
              ? "Bản nháp đã được cập nhật ở phiên bản khác (409). Vui lòng tải bản mới nhất trước khi lưu lại."
              : "The configuration draft was updated elsewhere (409). Reload the latest version before saving.",
          );
          return;
        }
        if (cause.status === 403) {
          setSaveError(
            vi
              ? "Bạn không có quyền lưu bản nháp cấu hình cho doanh nghiệp này."
              : "You do not have permission to save configuration drafts for this workspace.",
          );
          return;
        }
        if (cause.status === 404) {
          setSaveError(
            cause.detail ||
              (vi
                ? "Không tìm thấy doanh nghiệp, đặc tả nghiệp vụ hoặc bạn đã mất phân công phụ trách."
                : "Workspace, specification, or staff assignment was not found."),
          );
          return;
        }
        if (cause.detail) {
          setSaveError(cause.detail);
          return;
        }
      }
      setSaveError(
        vi
          ? "Không thể lưu bản nháp cấu hình. Dữ liệu đang nhập vẫn được giữ nguyên."
          : "Could not save configuration draft. Your unsaved changes were preserved.",
      );
    } finally {
      if (
        !controller.signal.aborted &&
        activeWorkspaceRef.current === targetWorkspaceId
      ) {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    }
  };

  const handleReloadLatestAfterConflict = () => {
    setEditor(null);
    setSaveError("");
    setConflictReloadRequired(false);
    setSaveConfirmOpen(false);
    setReloadNonce((prev) => prev + 1);
  };

  const canShowCreateButton =
    canEdit &&
    !editor &&
    status === "empty" &&
    specGate === "ready";

  const canShowEditButton =
    canEdit &&
    !editor &&
    status === "ready" &&
    draft !== null &&
    specGate !== "denied";

  return (
    <section
      className={styles.container}
      aria-label={
        vi
          ? "Cấu hình dữ liệu và quy tắc"
          : "Data & rule configuration"
      }
    >
      <div className={styles.headerRow}>
        <div className={styles.headingBlock}>
          {(!embedded || (status === "ready" && draft !== null)) && (
            <div className={styles.titleRow}>
              {!embedded && (
                <h2 className={styles.title}>
                  {vi
                    ? "Cấu hình dữ liệu và quy tắc"
                    : "Data & rule configuration"}
                </h2>
              )}
              {status === "ready" && draft !== null && (
                <span className={styles.draftBadge}>
                  {vi ? "Bản nháp" : "Draft"}
                </span>
              )}
            </div>
          )}
          {status === "ready" && draft !== null && (
            <p className={styles.subtitle}>
              {vi
                ? "Xem cấu trúc trường dữ liệu, ánh xạ JSON/CSV và quy tắc hiện có trong bản nháp cấu hình của doanh nghiệp."
                : "Inspect schema fields, JSON/CSV mappings, and rules stored in the workspace configuration draft."}
            </p>
          )}
        </div>
        {!editor && (
          <div className={styles.headerActions}>
            {canShowCreateButton && (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={openCreateEditor}
              >
                <Plus size={14} aria-hidden="true" />
                <span>
                  {vi ? "Tạo bản nháp cấu hình" : "Create configuration draft"}
                </span>
              </button>
            )}
            {canShowEditButton && (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={openEditEditor}
              >
                <Pencil size={14} aria-hidden="true" />
                <span>
                  {vi ? "Chỉnh sửa bản nháp" : "Edit draft"}
                </span>
              </button>
            )}
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => setReloadNonce((prev) => prev + 1)}
              disabled={status === "loading" || !workspaceId}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{vi ? "Làm mới" : "Refresh"}</span>
            </button>
          </div>
        )}
      </div>

      {saveSuccess && !editor && (
        <div className={styles.bannerSuccess} role="status">
          <span>{saveSuccess}</span>
        </div>
      )}

      {!editor && status === "loading" && (
        <div className={styles.stateBox} role="status">
          {vi
            ? "Đang tải bản nháp cấu hình dữ liệu và quy tắc..."
            : "Loading configuration draft..."}
        </div>
      )}

      {!editor && status === "empty" && (
        <div className={styles.stateBox}>
          {canEdit && specGate === "missing" ? (
            <>
              <span>
                {vi
                  ? "Cần tạo đặc tả nghiệp vụ trước khi tạo bản nháp cấu hình."
                  : "An onboarding specification is required before creating a configuration draft."}
              </span>
              {onOpenSpecification && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={onOpenSpecification}
                >
                  {vi ? "Đi tới Đặc tả nghiệp vụ" : "Go to Specification"}
                </button>
              )}
            </>
          ) : (
            <span>
              {vi
                ? "Doanh nghiệp chưa có bản nháp cấu hình"
                : "No configuration draft yet"}
            </span>
          )}
        </div>
      )}

      {!editor &&
        (status === "not_found" ||
          status === "forbidden" ||
          status === "error") && (
          <div className={styles.stateBox} role="alert">
            <span
              className={
                status === "error" || status === "forbidden"
                  ? styles.errorText
                  : undefined
              }
            >
              {errorMessage}
            </span>
            {status === "error" && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => setReloadNonce((prev) => prev + 1)}
              >
                {vi ? "Thử lại" : "Retry"}
              </button>
            )}
          </div>
        )}

      {editor && (
        <form
          className={styles.editorForm}
          onSubmit={(e) => {
            e.preventDefault();
            handleRequestSave();
          }}
          noValidate
        >
          <div className={styles.bannerInfo}>
            <span>
              {editor.baseVersion === null
                ? vi
                  ? "Tạo bản nháp cấu hình mới (version: null)."
                  : "Creating a new configuration draft (version: null)."
                : vi
                  ? `Đang chỉnh sửa từ bản nháp v${editor.baseVersion}.`
                  : `Editing draft v${editor.baseVersion}.`}
            </span>
          </div>

          {saveError && (
            <div className={styles.bannerError} role="alert">
              <span>{saveError}</span>
              {conflictReloadRequired && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={handleReloadLatestAfterConflict}
                >
                  {vi ? "Tải bản mới nhất" : "Reload latest draft"}
                </button>
              )}
            </div>
          )}

          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                {vi
                  ? "Trường dữ liệu và ánh xạ JSON / CSV"
                  : "Fields and JSON / CSV mappings"}
              </h3>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() =>
                  setEditor((prev) =>
                    prev
                      ? { ...prev, fields: [...prev.fields, createEmptyFieldRow()] }
                      : prev,
                  )
                }
              >
                <Plus size={14} aria-hidden="true" />
                <span>{vi ? "Thêm trường" : "Add field"}</span>
              </button>
            </div>
            {editor.fields.map((field, fIdx) => {
              const allowedTransforms = TRANSFORMS_BY_TYPE[field.type];
              return (
                <div key={`field-${fIdx}`} className={styles.editorItemCard}>
                  <div className={styles.editorItemHeader}>
                    <strong>
                      {vi ? `Trường #${fIdx + 1}` : `Field #${fIdx + 1}`}
                    </strong>
                    {editor.fields.length > 1 && (
                      <button
                        type="button"
                        className={styles.dangerButton}
                        onClick={() =>
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.filter((_, idx) => idx !== fIdx),
                                }
                              : prev,
                          )
                        }
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>{vi ? "Xóa trường" : "Remove field"}</span>
                      </button>
                    )}
                  </div>
                  <div className={styles.editorGrid}>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Tên trường" : "Field name"}
                      </span>
                      <input
                        className={styles.input}
                        value={field.name}
                        placeholder="amount"
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx ? { ...item, name: val } : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </label>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Kiểu dữ liệu" : "Data type"}
                      </span>
                      <select
                        className={styles.select}
                        value={field.type}
                        onChange={(e) => {
                          const nextType = e.target.value as WorkspaceConfigurationFieldType;
                          const nextTransforms = TRANSFORMS_BY_TYPE[nextType];
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) => {
                                    if (idx !== fIdx) return item;
                                    const nextJsonT = nextTransforms.includes(item.jsonTransform)
                                      ? item.jsonTransform
                                      : "IDENTITY";
                                    const nextCsvT = nextTransforms.includes(item.csvTransform)
                                      ? item.csvTransform
                                      : "IDENTITY";
                                    return {
                                      ...item,
                                      type: nextType,
                                      jsonTransform: nextJsonT,
                                      csvTransform: nextCsvT,
                                    };
                                  }),
                                }
                              : prev,
                          );
                        }}
                      >
                        {FIELD_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Mô tả trường" : "Field description"}
                      </span>
                      <input
                        className={styles.input}
                        value={field.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, description: val }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </label>
                  </div>
                  <div className={styles.checkboxRow}>
                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, required: checked }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                      <span>{vi ? "Bắt buộc" : "Required"}</span>
                    </label>
                    <label className={styles.checkboxLabel}>
                      <input
                        type="checkbox"
                        checked={field.sensitive}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, sensitive: checked }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                      <span>{vi ? "Nhạy cảm" : "Sensitive"}</span>
                    </label>
                  </div>
                  <div className={styles.editorGrid}>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Nguồn JSON (RFC 6901)" : "JSON source (RFC 6901)"}
                      </span>
                      <input
                        className={styles.input}
                        value={field.jsonSource}
                        placeholder="/total"
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, jsonSource: val }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </label>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Biến đổi JSON" : "JSON transform"}
                      </span>
                      <select
                        className={styles.select}
                        value={field.jsonTransform}
                        onChange={(e) => {
                          const val = e.target.value as WorkspaceConfigurationTransform;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, jsonTransform: val }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      >
                        {allowedTransforms.map((tr) => (
                          <option key={tr} value={tr}>
                            {tr}
                          </option>
                        ))}
                      </select>
                    </label>
                    {field.jsonTransform === "DIFFERENT_TEXT" && (
                      <label className={styles.formField}>
                        <span className={styles.formLabel}>
                          {vi ? "Nguồn JSON thứ hai" : "Second JSON source"}
                        </span>
                        <input
                          className={styles.input}
                          value={field.jsonOtherSource}
                          placeholder="/shipping/city"
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    fields: prev.fields.map((item, idx) =>
                                      idx === fIdx
                                        ? { ...item, jsonOtherSource: val }
                                        : item,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                        />
                      </label>
                    )}
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Cột CSV" : "CSV column"}
                      </span>
                      <input
                        className={styles.input}
                        value={field.csvSource}
                        placeholder="Total"
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, csvSource: val }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      />
                    </label>
                    <label className={styles.formField}>
                      <span className={styles.formLabel}>
                        {vi ? "Biến đổi CSV" : "CSV transform"}
                      </span>
                      <select
                        className={styles.select}
                        value={field.csvTransform}
                        onChange={(e) => {
                          const val = e.target.value as WorkspaceConfigurationTransform;
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fields: prev.fields.map((item, idx) =>
                                    idx === fIdx
                                      ? { ...item, csvTransform: val }
                                      : item,
                                  ),
                                }
                              : prev,
                          );
                        }}
                      >
                        {allowedTransforms.map((tr) => (
                          <option key={tr} value={tr}>
                            {tr}
                          </option>
                        ))}
                      </select>
                    </label>
                    {field.csvTransform === "DIFFERENT_TEXT" && (
                      <label className={styles.formField}>
                        <span className={styles.formLabel}>
                          {vi ? "Cột CSV thứ hai" : "Second CSV column"}
                        </span>
                        <input
                          className={styles.input}
                          value={field.csvOtherSource}
                          placeholder="Shipping city"
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    fields: prev.fields.map((item, idx) =>
                                      idx === fIdx
                                        ? { ...item, csvOtherSource: val }
                                        : item,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                {vi ? "Quy tắc trong bản nháp" : "Rules in draft"}
              </h3>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setLibraryPickerOpen(true)}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>{vi ? "Chọn từ thư viện" : "Pick from library"}</span>
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() =>
                    setEditor((prev) =>
                      prev
                        ? {
                            ...prev,
                            rules: [
                              ...prev.rules,
                              createEmptyRuleRow(prev.fields[0]?.name ?? ""),
                            ],
                          }
                        : prev,
                    )
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>{vi ? "Thêm quy tắc" : "Add rule"}</span>
                </button>
              </div>
            </div>
            {editor.rules.map((rule, rIdx) => (
              <div key={`rule-${rIdx}`} className={styles.editorItemCard}>
                <div className={styles.editorItemHeader}>
                  <strong>
                    {vi ? `Quy tắc #${rIdx + 1}` : `Rule #${rIdx + 1}`}
                  </strong>
                  {editor.rules.length > 1 && (
                    <button
                      type="button"
                      className={styles.dangerButton}
                      onClick={() =>
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.filter((_, idx) => idx !== rIdx),
                              }
                            : prev,
                        )
                      }
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      <span>{vi ? "Xóa quy tắc" : "Remove rule"}</span>
                    </button>
                  )}
                </div>
                <div className={styles.editorGrid}>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi ? "Mã quy tắc" : "Rule ID"}
                    </span>
                    <input
                      className={styles.input}
                      value={rule.id}
                      placeholder="large"
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.map((item, idx) =>
                                  idx === rIdx ? { ...item, id: val } : item,
                                ),
                              }
                            : prev,
                        );
                      }}
                    />
                  </label>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi ? "Tên quy tắc" : "Rule name"}
                    </span>
                    <input
                      className={styles.input}
                      value={rule.name}
                      placeholder="Large payment review"
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.map((item, idx) =>
                                  idx === rIdx ? { ...item, name: val } : item,
                                ),
                              }
                            : prev,
                        );
                      }}
                    />
                  </label>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi ? "Tổ hợp điều kiện" : "Logic"}
                    </span>
                    <select
                      className={styles.select}
                      value={rule.logic}
                      onChange={(e) => {
                        const val = e.target.value as WorkspaceConfigurationLogic;
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.map((item, idx) =>
                                  idx === rIdx ? { ...item, logic: val } : item,
                                ),
                              }
                            : prev,
                        );
                      }}
                    >
                      <option value="AND">AND</option>
                      <option value="OR">OR</option>
                    </select>
                  </label>
                  <label className={styles.formField}>
                    <span className={styles.formLabel}>
                      {vi ? "Mô tả quy tắc" : "Rule description"}
                    </span>
                    <input
                      className={styles.input}
                      value={rule.description}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.map((item, idx) =>
                                  idx === rIdx
                                    ? { ...item, description: val }
                                    : item,
                                ),
                              }
                            : prev,
                        );
                      }}
                    />
                  </label>
                </div>
                <div className={styles.checkboxRow}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditor((prev) =>
                          prev
                            ? {
                                ...prev,
                                rules: prev.rules.map((item, idx) =>
                                  idx === rIdx
                                    ? { ...item, enabled: checked }
                                    : item,
                                ),
                              }
                            : prev,
                        );
                      }}
                    />
                    <span>{vi ? "Bật quy tắc" : "Rule enabled"}</span>
                  </label>
                </div>

                {rule.conditions.map((cond, cIdx) => {
                  const hidesValue =
                    cond.operator === "HAS_VALUE" ||
                    cond.operator === "HAS_NO_VALUE";
                  return (
                    <div
                      key={`cond-${rIdx}-${cIdx}`}
                      className={styles.conditionEditorRow}
                    >
                      <label className={styles.formField}>
                        <span className={styles.formLabel}>
                          {vi ? "Trường" : "Field"}
                        </span>
                        <input
                          className={styles.input}
                          value={cond.field}
                          placeholder="amount"
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    rules: prev.rules.map((rItem, idx) =>
                                      idx === rIdx
                                        ? {
                                            ...rItem,
                                            conditions: rItem.conditions.map(
                                              (cItem, ci) =>
                                                ci === cIdx
                                                  ? { ...cItem, field: val }
                                                  : cItem,
                                            ),
                                          }
                                        : rItem,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                        />
                      </label>
                      <label className={styles.formField}>
                        <span className={styles.formLabel}>
                          {vi ? "Toán tử" : "Operator"}
                        </span>
                        <select
                          className={styles.select}
                          value={cond.operator}
                          onChange={(e) => {
                            const val = e.target.value as WorkspaceConfigurationOperator;
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    rules: prev.rules.map((rItem, idx) =>
                                      idx === rIdx
                                        ? {
                                            ...rItem,
                                            conditions: rItem.conditions.map(
                                              (cItem, ci) =>
                                                ci === cIdx
                                                  ? { ...cItem, operator: val }
                                                  : cItem,
                                            ),
                                          }
                                        : rItem,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                        >
                          {OPERATORS.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className={styles.formField}>
                        <span className={styles.formLabel}>
                          {vi ? "Giá trị" : "Value"}
                        </span>
                        <input
                          className={styles.input}
                          value={hidesValue ? "" : cond.valueText}
                          disabled={hidesValue}
                          placeholder={hidesValue ? "-" : "800000"}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    rules: prev.rules.map((rItem, idx) =>
                                      idx === rIdx
                                        ? {
                                            ...rItem,
                                            conditions: rItem.conditions.map(
                                              (cItem, ci) =>
                                                ci === cIdx
                                                  ? {
                                                      ...cItem,
                                                      valueText: val,
                                                      valueEdited: true,
                                                    }
                                                  : cItem,
                                            ),
                                          }
                                        : rItem,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                        />
                      </label>
                      {rule.conditions.length > 1 && (
                        <button
                          type="button"
                          className={styles.dangerButton}
                          onClick={() =>
                            setEditor((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    rules: prev.rules.map((rItem, idx) =>
                                      idx === rIdx
                                        ? {
                                            ...rItem,
                                            conditions: rItem.conditions.filter(
                                              (_, ci) => ci !== cIdx,
                                            ),
                                          }
                                        : rItem,
                                    ),
                                  }
                                : prev,
                            )
                          }
                        >
                          {vi ? "Xóa" : "Remove"}
                        </button>
                      )}
                    </div>
                  );
                })}
                <div>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() =>
                      setEditor((prev) =>
                        prev
                          ? {
                              ...prev,
                              rules: prev.rules.map((rItem, idx) =>
                                idx === rIdx
                                  ? {
                                      ...rItem,
                                      conditions: [
                                        ...rItem.conditions,
                                        {
                                          field: prev.fields[0]?.name ?? "",
                                          operator: "EQ",
                                          rawValue: "",
                                          valueText: "",
                                          valueEdited: true,
                                        },
                                      ],
                                    }
                                  : rItem,
                              ),
                            }
                          : prev,
                      )
                    }
                  >
                    <Plus size={13} aria-hidden="true" />
                    <span>{vi ? "Thêm điều kiện" : "Add condition"}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {cancelConfirmOpen && (
            <div className={styles.bannerWarning} role="alert">
              <span>
                {vi
                  ? "Bạn có thay đổi chưa lưu. Xác nhận bỏ các thay đổi này?"
                  : "You have unsaved changes. Discard these changes?"}
              </span>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.dangerButton}
                  onClick={handleConfirmDiscard}
                >
                  {vi ? "Bỏ thay đổi" : "Discard changes"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={() => setCancelConfirmOpen(false)}
                >
                  {vi ? "Tiếp tục chỉnh sửa" : "Keep editing"}
                </button>
              </div>
            </div>
          )}

          {saveConfirmOpen && (
            <div className={styles.bannerWarning} role="dialog" aria-label={vi ? "Xác nhận lưu bản nháp" : "Confirm save draft"}>
              <span>
                {vi
                  ? "Lưu bản nháp sẽ làm mất hiệu lực các kết quả chạy thử (test) trước đó đối với lần phát hành tiếp theo."
                  : "Saving this draft invalidates previous sample test results for the next release."}
              </span>
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={isSaving}
                  onClick={() => void handleConfirmSave()}
                >
                  <Save size={14} aria-hidden="true" />
                  <span>
                    {isSaving
                      ? vi
                        ? "Đang lưu..."
                        : "Saving..."
                      : vi
                        ? "Xác nhận lưu"
                        : "Confirm save"}
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={isSaving}
                  onClick={() => setSaveConfirmOpen(false)}
                >
                  {vi ? "Quay lại chỉnh sửa" : "Back to editing"}
                </button>
              </div>
            </div>
          )}

          <div className={styles.editorFooter}>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={isSaving}
              onClick={handleRequestCancel}
            >
              {vi ? "Hủy" : "Cancel"}
            </button>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={isSaving}
            >
              <Save size={14} aria-hidden="true" />
              <span>{vi ? "Lưu bản nháp" : "Save draft"}</span>
            </button>
          </div>
        </form>
      )}

      {!editor && status === "ready" && draft && (
        <>
          <div className={styles.metaGrid}>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>
                {vi ? "Phiên bản bản nháp" : "Draft version"}
              </span>
              <span className={styles.metaValue}>v{draft.version}</span>
            </div>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>
                {vi ? "Phiên bản đặc tả" : "Specification version"}
              </span>
              <span className={styles.metaValue}>
                v{draft.specificationVersion}
              </span>
            </div>
            <div className={styles.metaItem}>
              <span className={styles.metaLabel}>
                {vi ? "Cập nhật lần cuối" : "Last updated"}
              </span>
              <span className={styles.metaValue}>
                {formatTimestamp(draft.updatedAt, vi)}
              </span>
            </div>
          </div>

          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                {vi
                  ? "Trường dữ liệu và ánh xạ JSON / CSV"
                  : "Fields and JSON / CSV mappings"}
              </h3>
              <span className={styles.countPill}>
                {draft.definition.fields.length}{" "}
                {vi ? "trường" : "fields"}
              </span>
            </div>
            {draft.definition.fields.length === 0 ? (
              <div className={styles.stateBox}>
                {vi
                  ? "Bản nháp chưa có trường dữ liệu nào."
                  : "No fields defined in this draft."}
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>{vi ? "Tên trường" : "Field"}</th>
                      <th>{vi ? "Kiểu" : "Type"}</th>
                      <th>{vi ? "Bắt buộc" : "Required"}</th>
                      <th>{vi ? "Nhạy cảm" : "Sensitive"}</th>
                      <th>{vi ? "Nguồn JSON" : "JSON source"}</th>
                      <th>{vi ? "Cột CSV" : "CSV column"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.definition.fields.map((field) => (
                      <tr key={field.name}>
                        <td>
                          <div className={styles.mono}>{field.name}</div>
                          {field.description && (
                            <div className={styles.fieldDesc}>
                              {field.description}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={styles.mono}>{field.type}</span>
                        </td>
                        <td>
                          {field.required ? (
                            <span className={styles.badgeYes}>
                              {vi ? "Bắt buộc" : "Required"}
                            </span>
                          ) : (
                            <span className={styles.mutedText}>
                              {vi ? "Không" : "No"}
                            </span>
                          )}
                        </td>
                        <td>
                          {field.sensitive ? (
                            <span className={styles.badgeSensitive}>
                              {vi ? "Nhạy cảm" : "Sensitive"}
                            </span>
                          ) : (
                            <span className={styles.mutedText}>
                              {vi ? "Không" : "No"}
                            </span>
                          )}
                        </td>
                        <td>
                          {renderBindingCell(jsonByTarget.get(field.name), vi)}
                        </td>
                        <td>
                          {renderBindingCell(csvByTarget.get(field.name), vi)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                {vi ? "Quy tắc trong bản nháp" : "Rules in draft"}
              </h3>
              <span className={styles.countPill}>
                {draft.definition.rules.length}{" "}
                {vi ? "quy tắc" : "rules"}
              </span>
            </div>
            {draft.definition.rules.length === 0 ? (
              <div className={styles.stateBox}>
                {vi
                  ? "Chưa có quy tắc nào trong bản nháp."
                  : "No rules defined in this draft."}
              </div>
            ) : (
              <ul className={styles.rulesList}>
                {draft.definition.rules.map((rule) => (
                  <li key={rule.id} className={styles.ruleCard}>
                    <div className={styles.ruleHeader}>
                      <div className={styles.ruleTitleGroup}>
                        <span className={styles.ruleName}>{rule.name}</span>
                        <span className={styles.mono}>({rule.id})</span>
                        <span className={styles.transformTag}>{rule.logic}</span>
                      </div>
                      <span
                        className={
                          rule.enabled
                            ? styles.badgeEnabled
                            : styles.badgeDisabled
                        }
                      >
                        {rule.enabled
                          ? vi
                            ? "Đang bật"
                            : "Enabled"
                          : vi
                            ? "Đang tắt"
                            : "Disabled"}
                      </span>
                    </div>
                    {rule.description && (
                      <div className={styles.fieldDesc}>{rule.description}</div>
                    )}
                    <ul className={styles.conditionList}>
                      {rule.conditions.map((cond, idx) => {
                        const valText = formatConditionValue(cond.value);
                        return (
                          <li
                            key={`${rule.id}-cond-${idx}`}
                            className={styles.conditionItem}
                          >
                            <span className={styles.mono}>{cond.field}</span>{" "}
                            <span className={styles.transformTag}>
                              {cond.operator}
                            </span>
                            {valText ? (
                              <>
                                {" "}
                                <span className={styles.mono}>{valText}</span>
                              </>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      {workspaceId &&
        (status === "ready" || status === "empty") &&
        specGate !== "denied" && (
          <>
            <WorkspaceConfigurationOperationSection
              workspaceId={workspaceId}
              viewerRole={resolvedViewerRole}
              canEdit={canEdit}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
            <WorkspaceHandoverPanel
              workspaceId={workspaceId}
              viewerRole={resolvedViewerRole}
              handoverStatus={handoverStatus}
              handoverLoading={handoverLoading}
              handoverError={handoverError}
              onReloadHandover={() => setHandoverNonce((prev) => prev + 1)}
              onHandoverUpdated={(updated) => setHandoverStatus(updated)}
              onOpenRelease={(releaseId) => setExternalReleaseId(releaseId)}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
            {(resolvedViewerRole === "PLATFORM_ADMIN" ||
              resolvedViewerRole === "SME_ADMIN") && (
              <WorkspaceInitialPlanAndActivationPanel
                workspaceId={workspaceId}
                viewerRole={resolvedViewerRole}
                handoverStatus={handoverStatus}
                onReloadHandover={() => setHandoverNonce((prev) => prev + 1)}
                onHandoverUpdated={(updated) => setHandoverStatus(updated)}
                onSessionExpired={onSessionExpired}
                onUnauthenticated={onUnauthenticated}
              />
            )}
            <WorkspaceConfigurationSampleTestSection
              workspaceId={workspaceId}
              draftVersion={draft?.version ?? null}
              isEditingDraft={Boolean(editor)}
              canRunTests={canEdit}
              onReloadDraft={() => setReloadNonce((prev) => prev + 1)}
              onTestCompleted={() => setTestHistoryNonce((prev) => prev + 1)}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
            <WorkspaceConfigurationReleasesSection
              workspaceId={workspaceId}
              draftVersion={draft?.version ?? null}
              specificationVersion={draft?.specificationVersion ?? null}
              isEditingDraft={Boolean(editor)}
              canManageReleases={canEdit}
              testHistoryNonce={testHistoryNonce}
              handoverStatus={handoverStatus}
              onReadinessRecorded={() => setHandoverNonce((prev) => prev + 1)}
              externalReleaseId={externalReleaseId}
              onExternalReleaseHandled={() => setExternalReleaseId(null)}
              onReloadDraft={() => setReloadNonce((prev) => prev + 1)}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
            <WorkspaceRuleLibrarySection
              workspaceId={workspaceId}
              canEdit={canEdit}
              declaredFields={draft?.definition.fields ?? []}
              loadRules={loadRuleLibrary}
              loadRuleDetail={loadRuleLibraryItem}
              createRule={createRuleLibraryItem}
              updateRule={updateRuleLibraryItem}
              deleteRule={deleteRuleLibraryItem}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
            <WorkspaceIngestionKeysSection
              workspaceId={workspaceId}
              canEdit={canEdit}
              onSessionExpired={onSessionExpired}
              onUnauthenticated={onUnauthenticated}
            />
          </>
        )}

      <WorkspaceRuleLibraryPickerModal
        open={libraryPickerOpen && Boolean(editor)}
        workspaceId={workspaceId}
        draftFieldNames={(editor?.fields ?? []).map((f) => f.name)}
        existingDraftRuleIds={(editor?.rules ?? []).map((r) => r.id)}
        loadRules={loadRuleLibrary}
        onClose={() => setLibraryPickerOpen(false)}
        onSelectRule={(chosenRule, mode) => {
          const copied = ruleToEditorRow(chosenRule);
          setEditor((prev) => {
            if (!prev) return prev;
            if (mode === "replace") {
              return {
                ...prev,
                rules: prev.rules.map((r) =>
                  r.id.trim() === chosenRule.id ? copied : r,
                ),
              };
            }
            const nextRules =
              prev.rules.length === 1 &&
              !prev.rules[0].id.trim() &&
              !prev.rules[0].name.trim() &&
              !prev.rules[0].conditions[0]?.valueText.trim()
                ? [copied]
                : [...prev.rules, copied];
            return {
              ...prev,
              rules: nextRules,
            };
          });
        }}
        onSessionExpired={onSessionExpired}
        onUnauthenticated={onUnauthenticated}
      />
    </section>
  );
}
