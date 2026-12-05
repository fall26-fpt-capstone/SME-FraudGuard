"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import type {
  WorkspaceCreatePayload,
  WorkspaceProvisionedResponse,
  WorkspaceSubdomainCheckResult,
} from "@/types/workspace";
import {
  MAX_ADMIN_DELIVERY_EMAIL_LENGTH,
  MAX_ADMIN_NAME_LENGTH,
  MAX_ADMIN_USERNAME_LENGTH,
  MAX_CONTACT_EMAIL_LENGTH,
  MAX_CONTACT_NAME_LENGTH,
  MAX_CONTACT_PHONE_LENGTH,
  MAX_ENTERPRISE_NAME_LENGTH,
  MAX_WORKSPACE_KEY_LENGTH,
  type WorkspaceCreateField,
  type WorkspaceCreateValidationCode,
  WorkspaceServiceError,
  classifyWorkspaceCreateConflict,
  createWorkspace,
  fetchWorkspaceSubdomainAvailability,
  fetchWorkspaceSubdomainSuggestion,
  validateWorkspaceCreateInput,
} from "@/services/workspaces";
import styles from "./SecurityDashboard.module.css";

interface CreateFormDraft {
  readonly enterpriseName: string;
  readonly workspaceKey: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly adminUsername: string;
  readonly adminName: string;
  readonly adminDeliveryEmail: string;
}

const INITIAL_CREATE_DRAFT: CreateFormDraft = {
  enterpriseName: "",
  workspaceKey: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  adminUsername: "",
  adminName: "",
  adminDeliveryEmail: "",
};

type SubdomainCheckState =
  | { readonly kind: "idle" }
  | { readonly kind: "checking" }
  | { readonly kind: "result"; readonly result: WorkspaceSubdomainCheckResult }
  | { readonly kind: "error"; readonly message: string };

export interface WorkspaceCreateModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onCreated: (provisioned: WorkspaceProvisionedResponse) => void;
  readonly onSessionExpired?: () => void;
  readonly onUnauthenticated?: () => void;
  readonly submitCreate?: (
    payload: WorkspaceCreatePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceProvisionedResponse>;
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

function isWorkspaceError(err: unknown): err is WorkspaceServiceError {
  return (
    err instanceof WorkspaceServiceError ||
    Boolean(
      err &&
        typeof err === "object" &&
        (err as { name?: unknown }).name === "WorkspaceServiceError" &&
        typeof (err as { code?: unknown }).code === "string",
    )
  );
}

export function WorkspaceCreateModal({
  open,
  onClose,
  onCreated,
  onSessionExpired,
  onUnauthenticated,
  submitCreate = createWorkspace,
  suggestSubdomain = fetchWorkspaceSubdomainSuggestion,
  checkAvailability = fetchWorkspaceSubdomainAvailability,
}: WorkspaceCreateModalProps) {
  const { t } = useLanguage();
  const createCopy = t.platformWorkspaces.create;
  const subdomainCopy = t.platformWorkspaces.subdomainTool;

  const [draft, setDraft] = useState<CreateFormDraft>(INITIAL_CREATE_DRAFT);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<WorkspaceCreateField, string>>
  >({});
  const [formBanner, setFormBanner] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [subdomainState, setSubdomainState] = useState<SubdomainCheckState>({
    kind: "idle",
  });
  const [subdomainOp, setSubdomainOp] = useState<"suggest" | "check" | null>(
    null,
  );

  const isSubmittingRef = useRef(false);
  const submitAbortRef = useRef<AbortController | null>(null);
  const subdomainSeqRef = useRef(0);
  const subdomainAbortRef = useRef<AbortController | null>(null);
  const subdomainInFlightRef = useRef(false);
  const subdomainOpRef = useRef<"suggest" | "check" | null>(null);

  const cancelSubdomainInFlight = useCallback(() => {
    subdomainSeqRef.current += 1;
    subdomainAbortRef.current?.abort();
    subdomainAbortRef.current = null;
    subdomainInFlightRef.current = false;
    subdomainOpRef.current = null;
    setSubdomainOp(null);
  }, []);

  const resetAll = useCallback(() => {
    cancelSubdomainInFlight();
    submitAbortRef.current?.abort();
    submitAbortRef.current = null;
    isSubmittingRef.current = false;
    setIsSubmitting(false);
    setDraft(INITIAL_CREATE_DRAFT);
    setFieldErrors({});
    setFormBanner("");
    setSubdomainState({ kind: "idle" });
  }, [cancelSubdomainInFlight]);

  const handleClose = useCallback(() => {
    if (isSubmittingRef.current) {
      return;
    }
    resetAll();
    onClose();
  }, [onClose, resetAll]);

  useEffect(() => {
    if (!open) {
      resetAll();
    }
    return () => {
      subdomainAbortRef.current?.abort();
      subdomainAbortRef.current = null;
      submitAbortRef.current?.abort();
      submitAbortRef.current = null;
    };
  }, [open, resetAll]);

  const dialogRef = useDialogFocus(open, handleClose);

  const mapValidationMessage = useCallback(
    (code: WorkspaceCreateValidationCode): string => {
      switch (code) {
        case "ENTERPRISE_NAME_REQUIRED":
          return createCopy.errors.enterpriseNameRequired;
        case "ENTERPRISE_NAME_TOO_LONG":
          return createCopy.errors.enterpriseNameTooLong;
        case "WORKSPACE_KEY_REQUIRED":
          return createCopy.errors.workspaceKeyRequired;
        case "WORKSPACE_KEY_INVALID":
          return createCopy.errors.workspaceKeyInvalid;
        case "CONTACT_NAME_REQUIRED":
          return createCopy.errors.contactNameRequired;
        case "CONTACT_NAME_TOO_LONG":
          return createCopy.errors.contactNameTooLong;
        case "CONTACT_EMAIL_REQUIRED":
          return createCopy.errors.contactEmailRequired;
        case "CONTACT_EMAIL_TOO_LONG":
          return createCopy.errors.contactEmailTooLong;
        case "CONTACT_EMAIL_INVALID":
          return createCopy.errors.contactEmailInvalid;
        case "CONTACT_PHONE_REQUIRED":
          return createCopy.errors.contactPhoneRequired;
        case "CONTACT_PHONE_TOO_LONG":
          return createCopy.errors.contactPhoneTooLong;
        case "CONTACT_PHONE_INVALID":
          return createCopy.errors.contactPhoneInvalid;
        case "ADMIN_USERNAME_REQUIRED":
          return createCopy.errors.adminUsernameRequired;
        case "ADMIN_USERNAME_INVALID":
          return createCopy.errors.adminUsernameInvalid;
        case "ADMIN_NAME_REQUIRED":
          return createCopy.errors.adminNameRequired;
        case "ADMIN_NAME_TOO_LONG":
          return createCopy.errors.adminNameTooLong;
        case "ADMIN_DELIVERY_EMAIL_REQUIRED":
          return createCopy.errors.adminDeliveryEmailRequired;
        case "ADMIN_DELIVERY_EMAIL_TOO_LONG":
          return createCopy.errors.adminDeliveryEmailTooLong;
        case "ADMIN_DELIVERY_EMAIL_INVALID":
          return createCopy.errors.adminDeliveryEmailInvalid;
      }
    },
    [createCopy.errors],
  );

  const handleFieldChange = (field: WorkspaceCreateField, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (formBanner) {
      setFormBanner("");
    }
    if (field === "enterpriseName" && subdomainOpRef.current === "suggest") {
      cancelSubdomainInFlight();
      setSubdomainState({ kind: "idle" });
    }
    if (field === "workspaceKey") {
      cancelSubdomainInFlight();
      setSubdomainState({ kind: "idle" });
    }
  };

  const handleSubdomainError = useCallback(
    (err: unknown) => {
      if (isWorkspaceError(err)) {
        if (err.code === "UNAUTHENTICATED") {
          resetAll();
          onClose();
          onUnauthenticated?.();
          return;
        }
        if (err.code === "SESSION_EXPIRED" || err.status === 401) {
          resetAll();
          onClose();
          onSessionExpired?.();
          return;
        }
        if (err.code === "FORBIDDEN" || err.status === 403) {
          setSubdomainState({
            kind: "error",
            message: subdomainCopy.errors.forbidden,
          });
          return;
        }
        if (err.code === "VALIDATION_ERROR" || err.status === 400) {
          setSubdomainState({
            kind: "error",
            message: subdomainCopy.errors.invalidInput,
          });
          return;
        }
      }
      setSubdomainState({
        kind: "error",
        message: subdomainCopy.errors.network,
      });
    },
    [
      onClose,
      onSessionExpired,
      onUnauthenticated,
      resetAll,
      subdomainCopy.errors,
    ],
  );

  const handleSuggestSubdomain = async () => {
    if (isSubmittingRef.current || subdomainInFlightRef.current) {
      return;
    }
    if (!draft.enterpriseName.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        enterpriseName: subdomainCopy.errors.enterpriseRequired,
      }));
      return;
    }
    if (draft.enterpriseName.length > MAX_ENTERPRISE_NAME_LENGTH) {
      setFieldErrors((prev) => ({
        ...prev,
        enterpriseName: subdomainCopy.errors.enterpriseTooLong,
      }));
      return;
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.enterpriseName;
      delete next.workspaceKey;
      return next;
    });

    const seq = ++subdomainSeqRef.current;
    subdomainAbortRef.current?.abort();
    const controller = new AbortController();
    subdomainAbortRef.current = controller;
    subdomainInFlightRef.current = true;
    subdomainOpRef.current = "suggest";
    setSubdomainOp("suggest");
    setSubdomainState({ kind: "checking" });

    try {
      const result = await suggestSubdomain(draft.enterpriseName, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || seq !== subdomainSeqRef.current) {
        return;
      }
      setDraft((prev) => ({ ...prev, workspaceKey: result.workspaceKey }));
      setSubdomainState({ kind: "result", result });
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== subdomainSeqRef.current ||
        isAbortError(err)
      ) {
        return;
      }
      handleSubdomainError(err);
    } finally {
      if (seq === subdomainSeqRef.current) {
        subdomainInFlightRef.current = false;
        subdomainOpRef.current = null;
        setSubdomainOp(null);
      }
    }
  };

  const handleCheckSubdomain = async () => {
    if (isSubmittingRef.current || subdomainInFlightRef.current) {
      return;
    }
    if (!draft.workspaceKey.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        workspaceKey: createCopy.errors.workspaceKeyRequired,
      }));
      return;
    }
    if (draft.workspaceKey.length > MAX_ENTERPRISE_NAME_LENGTH) {
      setFieldErrors((prev) => ({
        ...prev,
        workspaceKey: subdomainCopy.errors.keyTooLong,
      }));
      return;
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.workspaceKey;
      return next;
    });

    const seq = ++subdomainSeqRef.current;
    subdomainAbortRef.current?.abort();
    const controller = new AbortController();
    subdomainAbortRef.current = controller;
    subdomainInFlightRef.current = true;
    subdomainOpRef.current = "check";
    setSubdomainOp("check");
    setSubdomainState({ kind: "checking" });

    try {
      const result = await checkAvailability(draft.workspaceKey, {
        signal: controller.signal,
      });
      if (controller.signal.aborted || seq !== subdomainSeqRef.current) {
        return;
      }
      setDraft((prev) => ({ ...prev, workspaceKey: result.workspaceKey }));
      setSubdomainState({ kind: "result", result });
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== subdomainSeqRef.current ||
        isAbortError(err)
      ) {
        return;
      }
      handleSubdomainError(err);
    } finally {
      if (seq === subdomainSeqRef.current) {
        subdomainInFlightRef.current = false;
        subdomainOpRef.current = null;
        setSubdomainOp(null);
      }
    }
  };

  const handleSubmit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (isSubmittingRef.current) {
      return;
    }

    setFormBanner("");
    const validation = validateWorkspaceCreateInput(draft);
    if (!validation.ok) {
      const mapped: Partial<Record<WorkspaceCreateField, string>> = {};
      for (const key of Object.keys(
        validation.fieldErrors,
      ) as WorkspaceCreateField[]) {
        const code = validation.fieldErrors[key];
        if (code) {
          mapped[key] = mapValidationMessage(code);
        }
      }
      setFieldErrors(mapped);
      setFormBanner(createCopy.errors.validationBanner);
      return;
    }

    setFieldErrors({});
    cancelSubdomainInFlight();

    const controller = new AbortController();
    submitAbortRef.current = controller;
    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const provisioned = await submitCreate(validation.payload, {
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        return;
      }
      resetAll();
      onCreated(provisioned);
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      isSubmittingRef.current = false;
      setIsSubmitting(false);

      if (isWorkspaceError(err)) {
        if (err.code === "UNAUTHENTICATED") {
          resetAll();
          onClose();
          onUnauthenticated?.();
          return;
        }
        if (err.code === "SESSION_EXPIRED" || err.status === 401) {
          resetAll();
          onClose();
          onSessionExpired?.();
          return;
        }
        if (err.code === "FORBIDDEN" || err.status === 403) {
          setFormBanner(createCopy.errors.forbidden);
          return;
        }
        if (err.code === "CSRF_REJECTED") {
          setFormBanner(createCopy.errors.csrfRejected);
          return;
        }
        if (err.code === "VALIDATION_ERROR" || err.status === 400) {
          setFormBanner(createCopy.errors.validationBanner);
          return;
        }
        if (err.code === "CONFLICT" || err.status === 409) {
          const reason = classifyWorkspaceCreateConflict(err.detail);
          if (reason === "WORKSPACE_KEY_UNAVAILABLE") {
            setSubdomainState({ kind: "idle" });
            setFieldErrors({
              workspaceKey: createCopy.errors.workspaceKeyConflict,
            });
            setFormBanner(createCopy.errors.workspaceKeyConflict);
            return;
          }
          if (reason === "ADMIN_LOGIN_CONFLICT") {
            setFieldErrors({
              adminUsername: createCopy.errors.adminLoginConflict,
            });
            setFormBanner(createCopy.errors.adminLoginConflict);
            return;
          }
          if (reason === "ENTERPRISE_NAME_CONFLICT") {
            setFieldErrors({
              enterpriseName: createCopy.errors.enterpriseNameConflict,
            });
            setFormBanner(createCopy.errors.enterpriseNameConflict);
            return;
          }
          setFormBanner(createCopy.errors.genericConflict);
          return;
        }
      }

      setFormBanner(createCopy.errors.unconfirmedNetwork);
    }
  };

  if (!open) {
    return null;
  }

  const isSubdomainBusy = subdomainOp !== null;
  const renderSubdomainReason = (
    result: WorkspaceSubdomainCheckResult,
  ): string => {
    switch (result.status) {
      case "AVAILABLE":
        return subdomainCopy.reasons.available;
      case "TAKEN":
        return subdomainCopy.reasons.taken;
      case "RESERVED":
        return subdomainCopy.reasons.reserved;
      case "INVALID_FORMAT":
        return subdomainCopy.reasons.invalidFormat;
    }
  };

  const previewUsername =
    draft.adminUsername.trim() ||
    createCopy.fields.loginPreviewUsernamePlaceholder;
  const previewKey =
    draft.workspaceKey.trim() || createCopy.fields.loginPreviewKeyPlaceholder;
  const loginPreview = `${previewUsername}@${previewKey}.fg`;

  return (
    <div
      className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          handleClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.onboardingModalDialog} ${styles.workspaceDetailDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-workspace-create-title"
        aria-busy={isSubmitting}
        tabIndex={-1}
      >
        <div className={styles.onboardingModalHeader}>
          <div className={styles.workspaceDetailHeaderMain}>
            <div
              className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
            >
              <Building2 size={15} aria-hidden="true" />
            </div>
            <div className={styles.workspaceDetailTitleWrap}>
              <h2
                id="platform-workspace-create-title"
                className={styles.workspaceDetailTitle}
              >
                {createCopy.title}
              </h2>
              <p className={styles.onboardingCardSub}>{createCopy.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            aria-label={createCopy.closeAria}
            onClick={handleClose}
            disabled={isSubmitting}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form
          className={styles.workspaceDetailEditForm}
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
        >
          <div
            className={`${styles.onboardingModalBody} ${styles.workspaceDetailBody}`}
          >
            {formBanner && (
              <div className={styles.workspaceEditErrorBanner} role="alert">
                <div className={styles.workspaceBannerRow}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{formBanner}</span>
                </div>
              </div>
            )}

            <section className={styles.onboardingFormSection}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <Building2
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{createCopy.groups.enterprise}</span>
              </h3>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-enterprise-name"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.enterpriseNameLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <div className={styles.workspaceSubdomainInputRow}>
                  <input
                    id="workspace-create-enterprise-name"
                    name="enterpriseName"
                    type="text"
                    data-initial-focus="true"
                    className={styles.onboardingFormInput}
                    placeholder={createCopy.fields.enterpriseNamePlaceholder}
                    value={draft.enterpriseName}
                    maxLength={MAX_ENTERPRISE_NAME_LENGTH}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange("enterpriseName", e.target.value)
                    }
                    aria-invalid={Boolean(fieldErrors.enterpriseName)}
                    aria-describedby={
                      fieldErrors.enterpriseName
                        ? "workspace-create-enterprise-name-error"
                        : undefined
                    }
                    required
                  />
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => void handleSuggestSubdomain()}
                    disabled={isSubmitting || isSubdomainBusy}
                    aria-busy={subdomainOp === "suggest"}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    <span>
                      {subdomainOp === "suggest"
                        ? subdomainCopy.suggestingBtn
                        : subdomainCopy.suggestBtn}
                    </span>
                  </button>
                </div>
                {fieldErrors.enterpriseName && (
                  <p
                    id="workspace-create-enterprise-name-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.enterpriseName}
                  </p>
                )}
              </div>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-workspace-key"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.workspaceKeyLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <div className={styles.workspaceSubdomainInputRow}>
                  <input
                    id="workspace-create-workspace-key"
                    name="workspaceKey"
                    type="text"
                    className={styles.onboardingFormInput}
                    placeholder={createCopy.fields.workspaceKeyPlaceholder}
                    value={draft.workspaceKey}
                    maxLength={MAX_WORKSPACE_KEY_LENGTH}
                    disabled={isSubmitting}
                    onChange={(e) =>
                      handleFieldChange("workspaceKey", e.target.value)
                    }
                    aria-invalid={Boolean(fieldErrors.workspaceKey)}
                    aria-describedby={
                      fieldErrors.workspaceKey
                        ? "workspace-create-workspace-key-error"
                        : "workspace-create-workspace-key-hint"
                    }
                    required
                  />
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={() => void handleCheckSubdomain()}
                    disabled={isSubmitting || isSubdomainBusy}
                    aria-busy={subdomainOp === "check"}
                  >
                    <Search size={14} aria-hidden="true" />
                    <span>
                      {subdomainOp === "check"
                        ? subdomainCopy.checkingBtn
                        : subdomainCopy.checkBtn}
                    </span>
                  </button>
                </div>
                {fieldErrors.workspaceKey ? (
                  <p
                    id="workspace-create-workspace-key-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.workspaceKey}
                  </p>
                ) : (
                  <p
                    id="workspace-create-workspace-key-hint"
                    className={styles.onboardingFormHint}
                  >
                    {createCopy.fields.workspaceKeyHint}
                  </p>
                )}

                {subdomainState.kind !== "idle" && (
                  <div
                    className={styles.workspaceSubdomainResultBox}
                    role={subdomainState.kind === "error" ? "alert" : "status"}
                    aria-live="polite"
                  >
                    <div className={styles.workspaceSubdomainResultHeader}>
                      <span className={styles.workspaceSubdomainResultLabel}>
                        {subdomainCopy.resultHeading}
                      </span>
                      {subdomainState.kind === "checking" && (
                        <span className={`${styles.badge} ${styles.medium}`}>
                          {subdomainCopy.states.checking}
                        </span>
                      )}
                      {subdomainState.kind === "result" && (
                        <span
                          className={`${styles.badge} ${
                            subdomainState.result.available
                              ? styles.low
                              : styles.high
                          }`}
                        >
                          {subdomainState.result.available ? (
                            <CheckCircle2 size={13} aria-hidden="true" />
                          ) : (
                            <AlertCircle size={13} aria-hidden="true" />
                          )}
                          <span>
                            {subdomainState.result.available
                              ? subdomainCopy.states.available
                              : subdomainCopy.states.unavailable}
                          </span>
                        </span>
                      )}
                      {subdomainState.kind === "error" && (
                        <span className={`${styles.badge} ${styles.high}`}>
                          <AlertCircle size={13} aria-hidden="true" />
                          <span>{subdomainCopy.states.error}</span>
                        </span>
                      )}
                    </div>

                    {subdomainState.kind === "checking" && (
                      <p className={styles.workspaceConfirmHint}>
                        {subdomainCopy.checkingHint}
                      </p>
                    )}

                    {subdomainState.kind === "result" && (
                      <>
                        <p className={styles.workspaceConfirmPrompt}>
                          {renderSubdomainReason(subdomainState.result)}
                        </p>
                        {subdomainState.result.hostname && (
                          <div className={styles.workspaceSubdomainHostnameRow}>
                            <span
                              className={styles.workspaceSubdomainResultLabel}
                            >
                              {subdomainCopy.proposedHostnameLabel}
                            </span>
                            <code className={styles.workspaceKeyCode}>
                              {subdomainState.result.hostname}
                            </code>
                          </div>
                        )}
                      </>
                    )}

                    {subdomainState.kind === "error" && (
                      <p className={styles.workspaceConfirmPrompt}>
                        {subdomainState.message}
                      </p>
                    )}
                  </div>
                )}

                <p className={styles.onboardingFormHint}>
                  {createCopy.fields.advisoryNote}
                </p>
              </div>
            </section>

            <section className={styles.onboardingFormSection}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <User
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{createCopy.groups.contact}</span>
              </h3>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-contact-name"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.contactNameLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-contact-name"
                  name="contactName"
                  type="text"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.contactNamePlaceholder}
                  value={draft.contactName}
                  maxLength={MAX_CONTACT_NAME_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("contactName", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.contactName)}
                  aria-describedby={
                    fieldErrors.contactName
                      ? "workspace-create-contact-name-error"
                      : undefined
                  }
                  required
                />
                {fieldErrors.contactName && (
                  <p
                    id="workspace-create-contact-name-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.contactName}
                  </p>
                )}
              </div>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-contact-email"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.contactEmailLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-contact-email"
                  name="contactEmail"
                  type="email"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.contactEmailPlaceholder}
                  value={draft.contactEmail}
                  maxLength={MAX_CONTACT_EMAIL_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("contactEmail", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.contactEmail)}
                  aria-describedby={
                    fieldErrors.contactEmail
                      ? "workspace-create-contact-email-error"
                      : undefined
                  }
                  required
                />
                {fieldErrors.contactEmail && (
                  <p
                    id="workspace-create-contact-email-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.contactEmail}
                  </p>
                )}
              </div>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-contact-phone"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.contactPhoneLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-contact-phone"
                  name="contactPhone"
                  type="tel"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.contactPhonePlaceholder}
                  value={draft.contactPhone}
                  maxLength={MAX_CONTACT_PHONE_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("contactPhone", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.contactPhone)}
                  aria-describedby={
                    fieldErrors.contactPhone
                      ? "workspace-create-contact-phone-error"
                      : "workspace-create-contact-phone-hint"
                  }
                  required
                />
                {fieldErrors.contactPhone ? (
                  <p
                    id="workspace-create-contact-phone-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.contactPhone}
                  </p>
                ) : (
                  <p
                    id="workspace-create-contact-phone-hint"
                    className={styles.onboardingFormHint}
                  >
                    {createCopy.fields.contactPhoneHint}
                  </p>
                )}
              </div>
            </section>

            <section className={styles.onboardingFormSection}>
              <h3 className={styles.onboardingFormSectionTitle}>
                <ShieldCheck
                  size={15}
                  style={{ color: "var(--security-blue)" }}
                  aria-hidden="true"
                />
                <span>{createCopy.groups.admin}</span>
              </h3>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-admin-username"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.adminUsernameLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-admin-username"
                  name="adminUsername"
                  type="text"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.adminUsernamePlaceholder}
                  value={draft.adminUsername}
                  maxLength={MAX_ADMIN_USERNAME_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("adminUsername", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.adminUsername)}
                  aria-describedby={
                    fieldErrors.adminUsername
                      ? "workspace-create-admin-username-error"
                      : "workspace-create-admin-username-hint"
                  }
                  required
                />
                {fieldErrors.adminUsername ? (
                  <p
                    id="workspace-create-admin-username-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.adminUsername}
                  </p>
                ) : (
                  <p
                    id="workspace-create-admin-username-hint"
                    className={styles.onboardingFormHint}
                  >
                    {createCopy.fields.adminUsernameHint}
                  </p>
                )}
                <p className={styles.onboardingFormHint}>
                  <span>{createCopy.fields.loginPreviewLabel} </span>
                  <code className={styles.workspaceKeyCode}>{loginPreview}</code>
                </p>
              </div>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-admin-name"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.adminNameLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-admin-name"
                  name="adminName"
                  type="text"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.adminNamePlaceholder}
                  value={draft.adminName}
                  maxLength={MAX_ADMIN_NAME_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("adminName", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.adminName)}
                  aria-describedby={
                    fieldErrors.adminName
                      ? "workspace-create-admin-name-error"
                      : undefined
                  }
                  required
                />
                {fieldErrors.adminName && (
                  <p
                    id="workspace-create-admin-name-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.adminName}
                  </p>
                )}
              </div>

              <div className={styles.onboardingFormField}>
                <label
                  htmlFor="workspace-create-admin-delivery-email"
                  className={styles.onboardingFormLabel}
                >
                  <span>{createCopy.fields.adminDeliveryEmailLabel}</span>
                  <span style={{ color: "var(--critical-text)" }}>*</span>
                </label>
                <input
                  id="workspace-create-admin-delivery-email"
                  name="adminDeliveryEmail"
                  type="email"
                  className={styles.onboardingFormInput}
                  placeholder={createCopy.fields.adminDeliveryEmailPlaceholder}
                  value={draft.adminDeliveryEmail}
                  maxLength={MAX_ADMIN_DELIVERY_EMAIL_LENGTH}
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleFieldChange("adminDeliveryEmail", e.target.value)
                  }
                  aria-invalid={Boolean(fieldErrors.adminDeliveryEmail)}
                  aria-describedby={
                    fieldErrors.adminDeliveryEmail
                      ? "workspace-create-admin-delivery-email-error"
                      : "workspace-create-admin-delivery-email-hint"
                  }
                  required
                />
                {fieldErrors.adminDeliveryEmail ? (
                  <p
                    id="workspace-create-admin-delivery-email-error"
                    className={styles.authFieldError}
                    role="alert"
                  >
                    {fieldErrors.adminDeliveryEmail}
                  </p>
                ) : (
                  <p
                    id="workspace-create-admin-delivery-email-hint"
                    className={styles.onboardingFormHint}
                  >
                    {createCopy.fields.adminDeliveryEmailHint}
                  </p>
                )}
              </div>
            </section>
          </div>

          <div className={styles.onboardingModalFooter}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleClose}
              disabled={isSubmitting}
            >
              {createCopy.cancelBtn}
            </button>
            <button
              type="submit"
              className={styles.btnPrimary}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? createCopy.submittingBtn : createCopy.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
