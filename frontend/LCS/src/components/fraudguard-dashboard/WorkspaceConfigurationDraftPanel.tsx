"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  classifyWorkspaceConfigurationDraftNotFound,
  fetchWorkspaceConfigurationDraft,
  isWorkspaceServiceError,
} from "@/services/workspaces";
import type {
  WorkspaceConfigurationBinding,
  WorkspaceConfigurationDraft,
} from "@/types/workspace";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export interface WorkspaceConfigurationDraftPanelProps {
  readonly workspaceId: string | null;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly embedded?: boolean;
  readonly loadDraft?: (
    workspaceId: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceConfigurationDraft>;
}

type DraftPanelStatus =
  | "loading"
  | "ready"
  | "empty"
  | "not_found"
  | "forbidden"
  | "error";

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

export function WorkspaceConfigurationDraftPanel({
  workspaceId,
  onSessionExpired = () => {},
  onUnauthenticated = () => {},
  embedded = false,
  loadDraft = fetchWorkspaceConfigurationDraft,
}: WorkspaceConfigurationDraftPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [status, setStatus] = useState<DraftPanelStatus>("loading");
  const [draft, setDraft] = useState<WorkspaceConfigurationDraft | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);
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

  // Immediately clear prior workspace draft when workspaceId changes so stale responses never leak across workspaces.
  useEffect(() => {
    abortRef.current?.abort();
    seqRef.current += 1;
    setDraft(null);
    setErrorMessage("");
    setStatus(workspaceId ? "loading" : "not_found");
  }, [workspaceId]);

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

    loadDraft(targetWorkspaceId, { signal: controller.signal })
      .then((data) => {
        if (
          controller.signal.aborted ||
          seqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspaceId
        ) {
          return;
        }
        setDraft(data);
        setStatus("ready");
      })
      .catch((cause) => {
        if (
          controller.signal.aborted ||
          seqRef.current !== seq ||
          activeWorkspaceRef.current !== targetWorkspaceId
        ) {
          return;
        }
        if (handleAuth(cause)) {
          return;
        }
        if (isWorkspaceServiceError(cause)) {
          if (cause.status === 404) {
            const reason = classifyWorkspaceConfigurationDraftNotFound(cause.detail);
            if (reason === "DRAFT_NOT_FOUND") {
              setDraft(null);
              setStatus("empty");
              return;
            }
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
  }, [workspaceId, reloadNonce, loadDraft, handleAuth, vi]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // Key mappings strictly by target field name per backend RuleConfiguration contract, never by array index.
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

      {status === "loading" && (
        <div className={styles.stateBox} role="status">
          {vi
            ? "Đang tải bản nháp cấu hình dữ liệu và quy tắc..."
            : "Loading configuration draft..."}
        </div>
      )}

      {status === "empty" && (
        <div className={styles.stateBox}>
          {vi
            ? "Doanh nghiệp chưa có bản nháp cấu hình"
            : "No configuration draft yet"}
        </div>
      )}

      {(status === "not_found" || status === "forbidden" || status === "error") && (
        <div className={styles.stateBox} role="alert">
          <span className={status === "error" || status === "forbidden" ? styles.errorText : undefined}>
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

      {status === "ready" && draft && (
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
    </section>
  );
}
