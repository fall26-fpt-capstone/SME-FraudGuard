"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Globe, Search, Sparkles, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import type { WorkspaceSubdomainCheckResult } from "@/types/workspace";
import {
  MAX_ENTERPRISE_NAME_LENGTH,
  WorkspaceServiceError,
  fetchWorkspaceSubdomainAvailability,
  fetchWorkspaceSubdomainSuggestion,
} from "@/services/workspaces";
import styles from "./SecurityDashboard.module.css";

type CheckState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | { readonly kind: "result"; readonly result: WorkspaceSubdomainCheckResult }
  | { readonly kind: "error"; readonly message: string };

export interface WorkspaceSubdomainCheckModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly suggestSubdomain?: (
    enterpriseName: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSubdomainCheckResult>;
  readonly checkAvailability?: (
    workspaceKey: string,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceSubdomainCheckResult>;
}

function isAbortError(err: unknown): boolean {
  return (
    (typeof DOMException !== "undefined" &&
      err instanceof DOMException &&
      err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

export function WorkspaceSubdomainCheckModal({
  open,
  onClose,
  onSessionExpired,
  onUnauthenticated,
  suggestSubdomain = fetchWorkspaceSubdomainSuggestion,
  checkAvailability = fetchWorkspaceSubdomainAvailability,
}: WorkspaceSubdomainCheckModalProps) {
  const { t } = useLanguage();
  const copy = t.platformWorkspaces.subdomainTool;

  const [enterpriseName, setEnterpriseName] = useState("");
  const [workspaceKey, setWorkspaceKey] = useState("");
  const [enterpriseError, setEnterpriseError] = useState("");
  const [keyError, setKeyError] = useState("");
  const [checkState, setCheckState] = useState<CheckState>({ kind: "idle" });
  const [activeOp, setActiveOp] = useState<"suggest" | "check" | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const activeOpRef = useRef<"suggest" | "check" | null>(null);

  const cancelInFlight = useCallback(() => {
    requestSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    activeOpRef.current = null;
    setActiveOp(null);
  }, []);

  const resetAll = useCallback(() => {
    cancelInFlight();
    setEnterpriseName("");
    setWorkspaceKey("");
    setEnterpriseError("");
    setKeyError("");
    setCheckState({ kind: "idle" });
  }, [cancelInFlight]);

  const handleClose = useCallback(() => {
    resetAll();
    onClose();
  }, [onClose, resetAll]);

  useEffect(() => {
    if (!open) {
      resetAll();
    }
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [open, resetAll]);

  const dialogRef = useDialogFocus(open, handleClose);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof WorkspaceServiceError) {
        if (err.code === "UNAUTHENTICATED") {
          handleClose();
          onUnauthenticated?.();
          return;
        }
        if (err.code === "SESSION_EXPIRED" || err.status === 401) {
          handleClose();
          onSessionExpired?.();
          return;
        }
        if (err.code === "FORBIDDEN" || err.status === 403) {
          setCheckState({ kind: "error", message: copy.errors.forbidden });
          return;
        }
        if (err.code === "VALIDATION_ERROR" || err.status === 400) {
          setCheckState({ kind: "error", message: copy.errors.invalidInput });
          return;
        }
      }
      setCheckState({ kind: "error", message: copy.errors.network });
    },
    [
      copy.errors.forbidden,
      copy.errors.invalidInput,
      copy.errors.network,
      handleClose,
      onSessionExpired,
      onUnauthenticated,
    ],
  );

  const handleEnterpriseNameChange = (value: string) => {
    setEnterpriseName(value);
    if (enterpriseError) setEnterpriseError("");
    if (activeOpRef.current === "suggest") {
      cancelInFlight();
      setCheckState({ kind: "idle" });
    }
  };

  const handleWorkspaceKeyChange = (value: string) => {
    setWorkspaceKey(value);
    if (keyError) setKeyError("");
    cancelInFlight();
    setCheckState({ kind: "idle" });
  };

  const handleSuggest = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    if (inFlightRef.current) return;

    setEnterpriseError("");
    setKeyError("");

    if (!enterpriseName.trim()) {
      setEnterpriseError(copy.errors.enterpriseRequired);
      return;
    }
    if (enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH) {
      setEnterpriseError(copy.errors.enterpriseTooLong);
      return;
    }

    const seq = ++requestSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    inFlightRef.current = true;
    activeOpRef.current = "suggest";
    setActiveOp("suggest");
    setCheckState({ kind: "checking" });

    try {
      const result = await suggestSubdomain(enterpriseName, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }
      setWorkspaceKey(result.workspaceKey);
      setCheckState({ kind: "result", result });
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== requestSeqRef.current ||
        isAbortError(err)
      ) {
        return;
      }
      handleError(err);
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        activeOpRef.current = null;
        setActiveOp(null);
      }
    }
  };

  const handleCheck = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    if (inFlightRef.current) return;

    setEnterpriseError("");
    setKeyError("");

    if (workspaceKey.length > MAX_ENTERPRISE_NAME_LENGTH) {
      setKeyError(copy.errors.keyTooLong);
      return;
    }

    const seq = ++requestSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    inFlightRef.current = true;
    activeOpRef.current = "check";
    setActiveOp("check");
    setCheckState({ kind: "checking" });

    try {
      const result = await checkAvailability(workspaceKey, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }
      setWorkspaceKey(result.workspaceKey);
      setCheckState({ kind: "result", result });
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== requestSeqRef.current ||
        isAbortError(err)
      ) {
        return;
      }
      handleError(err);
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        activeOpRef.current = null;
        setActiveOp(null);
      }
    }
  };

  if (!open) {
    return null;
  }

  const isBusy = activeOp !== null;

  const renderStatusReason = (result: WorkspaceSubdomainCheckResult): string => {
    switch (result.status) {
      case "AVAILABLE":
        return copy.reasons.available;
      case "TAKEN":
        return copy.reasons.taken;
      case "RESERVED":
        return copy.reasons.reserved;
      case "INVALID_FORMAT":
        return copy.reasons.invalidFormat;
    }
  };

  return (
    <div
      className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.onboardingModalDialog} ${styles.workspaceSubdomainDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-subdomain-check-title"
        aria-busy={isBusy}
        tabIndex={-1}
      >
        <div className={styles.onboardingModalHeader}>
          <div className={styles.workspaceDetailHeaderMain}>
            <div
              className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
            >
              <Globe size={15} aria-hidden="true" />
            </div>
            <div className={styles.workspaceDetailTitleWrap}>
              <h2
                id="platform-subdomain-check-title"
                className={styles.workspaceDetailTitle}
              >
                {copy.title}
              </h2>
              <p className={styles.onboardingCardSub}>{copy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            aria-label={copy.closeAria}
            onClick={handleClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.onboardingModalBody}>
          <form
            className={styles.workspaceSubdomainForm}
            onSubmit={(e) => void handleSuggest(e)}
            noValidate
          >
            <label
              className={styles.authLabel}
              htmlFor="subdomain-enterprise-name"
            >
              {copy.enterpriseNameLabel}
            </label>
            <div className={styles.workspaceSubdomainInputRow}>
              <input
                id="subdomain-enterprise-name"
                name="enterpriseName"
                type="text"
                className={`${styles.authInput} ${enterpriseError ? styles.authInputInvalid : ""}`}
                placeholder={copy.enterpriseNamePlaceholder}
                value={enterpriseName}
                onChange={(e) => handleEnterpriseNameChange(e.target.value)}
                aria-invalid={Boolean(enterpriseError)}
                aria-describedby={
                  enterpriseError ? "subdomain-enterprise-error" : undefined
                }
              />
              <button
                type="submit"
                className={styles.btnSecondary}
                disabled={isBusy}
                aria-busy={activeOp === "suggest"}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {activeOp === "suggest" ? copy.suggestingBtn : copy.suggestBtn}
                </span>
              </button>
            </div>
            {enterpriseError && (
              <p
                id="subdomain-enterprise-error"
                className={styles.authFieldError}
                role="alert"
              >
                {enterpriseError}
              </p>
            )}
          </form>

          <form
            className={styles.workspaceSubdomainForm}
            onSubmit={(e) => void handleCheck(e)}
            noValidate
          >
            <label
              className={styles.authLabel}
              htmlFor="subdomain-workspace-key"
            >
              {copy.workspaceKeyLabel}
            </label>
            <div className={styles.workspaceSubdomainInputRow}>
              <input
                id="subdomain-workspace-key"
                name="workspaceKey"
                type="text"
                className={`${styles.authInput} ${keyError ? styles.authInputInvalid : ""}`}
                placeholder={copy.workspaceKeyPlaceholder}
                value={workspaceKey}
                onChange={(e) => handleWorkspaceKeyChange(e.target.value)}
                aria-invalid={Boolean(keyError)}
                aria-describedby={keyError ? "subdomain-key-error" : undefined}
              />
              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={isBusy}
                aria-busy={activeOp === "check"}
              >
                <Search size={14} aria-hidden="true" />
                <span>
                  {activeOp === "check" ? copy.checkingBtn : copy.checkBtn}
                </span>
              </button>
            </div>
            {keyError && (
              <p
                id="subdomain-key-error"
                className={styles.authFieldError}
                role="alert"
              >
                {keyError}
              </p>
            )}
          </form>

          <div
            className={styles.workspaceSubdomainResultBox}
            role={checkState.kind === "error" ? "alert" : "status"}
            aria-live="polite"
          >
            <div className={styles.workspaceSubdomainResultHeader}>
              <span className={styles.workspaceSubdomainResultLabel}>
                {copy.resultHeading}
              </span>
              {checkState.kind === "idle" && (
                <span className={`${styles.badge} ${styles.medium}`}>
                  {copy.states.idle}
                </span>
              )}
              {checkState.kind === "checking" && (
                <span className={`${styles.badge} ${styles.medium}`}>
                  {copy.states.checking}
                </span>
              )}
              {checkState.kind === "result" && (
                <span
                  className={`${styles.badge} ${
                    checkState.result.available ? styles.low : styles.high
                  }`}
                >
                  {checkState.result.available ? (
                    <CheckCircle2 size={13} aria-hidden="true" />
                  ) : (
                    <AlertCircle size={13} aria-hidden="true" />
                  )}
                  <span>
                    {checkState.result.available
                      ? copy.states.available
                      : copy.states.unavailable}
                  </span>
                </span>
              )}
              {checkState.kind === "error" && (
                <span className={`${styles.badge} ${styles.high}`}>
                  <AlertCircle size={13} aria-hidden="true" />
                  <span>{copy.states.error}</span>
                </span>
              )}
            </div>

            {checkState.kind === "idle" && (
              <p className={styles.workspaceConfirmHint}>{copy.idleHint}</p>
            )}

            {checkState.kind === "checking" && (
              <p className={styles.workspaceConfirmHint}>{copy.checkingHint}</p>
            )}

            {checkState.kind === "result" && (
              <>
                <p className={styles.workspaceConfirmPrompt}>
                  {renderStatusReason(checkState.result)}
                </p>
                {checkState.result.hostname && (
                  <div className={styles.workspaceSubdomainHostnameRow}>
                    <span className={styles.workspaceSubdomainResultLabel}>
                      {copy.proposedHostnameLabel}
                    </span>
                    <code className={styles.workspaceKeyCode}>
                      {checkState.result.hostname}
                    </code>
                  </div>
                )}
              </>
            )}

            {checkState.kind === "error" && (
              <p className={styles.workspaceConfirmPrompt}>
                {checkState.message}
              </p>
            )}
          </div>

          <p className={styles.workspaceConfirmHint}>{copy.noReservationNote}</p>
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            onClick={handleClose}
          >
            {copy.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
