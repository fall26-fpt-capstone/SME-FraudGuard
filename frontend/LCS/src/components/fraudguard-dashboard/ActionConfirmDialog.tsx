"use client";

import type { ReactNode } from "react";
import { AlertCircle, X } from "lucide-react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import styles from "./SecurityDashboard.module.css";

export interface ConfirmChangeItem {
  readonly label: string;
  readonly before?: string;
  readonly after?: string;
}

export interface ActionConfirmDialogProps {
  readonly open: boolean;
  readonly titleId: string;
  readonly descId: string;
  readonly title: string;
  readonly prompt: string;
  readonly hint?: string;
  readonly changes?: readonly ConfirmChangeItem[];
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  readonly confirmingLabel?: string;
  readonly closeAriaLabel?: string;
  readonly isSubmitting?: boolean;
  readonly tone?: "primary" | "danger";
  readonly initialFocus?: "cancel" | "confirm";
  readonly icon?: ReactNode;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function ActionConfirmDialog({
  open,
  titleId,
  descId,
  title,
  prompt,
  hint,
  changes,
  cancelLabel,
  confirmLabel,
  confirmingLabel,
  closeAriaLabel,
  isSubmitting = false,
  tone = "primary",
  initialFocus = "cancel",
  icon,
  onCancel,
  onConfirm,
}: ActionConfirmDialogProps) {
  const safeCancel = () => {
    if (!isSubmitting) {
      onCancel();
    }
  };
  const dialogRef = useDialogFocus(open, safeCancel);

  if (!open) {
    return null;
  }

  return (
    <div
      className={`${styles.onboardingModalBackdrop} ${styles.workspaceDetailBackdrop} ${styles.workspaceConfirmBackdrop}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          safeCancel();
        }
      }}
    >
      <div
        ref={dialogRef}
        className={`${styles.onboardingModalDialog} ${styles.workspaceConfirmDialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        aria-busy={isSubmitting}
        tabIndex={-1}
      >
        <div className={styles.onboardingModalHeader}>
          <div className={styles.workspaceDetailHeaderMain}>
            <div
              className={`${styles.onboardingStepNumber} ${styles.workspaceDetailIconBadge}`}
            >
              {icon ?? <AlertCircle size={15} aria-hidden="true" />}
            </div>
            <div className={styles.workspaceDetailTitleWrap}>
              <h2 id={titleId} className={styles.workspaceDetailTitle}>
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className={styles.drawerCloseBtn}
            aria-label={closeAriaLabel ?? cancelLabel}
            onClick={safeCancel}
            disabled={isSubmitting}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.onboardingModalBody}>
          <p id={descId} className={styles.workspaceConfirmPrompt}>
            {prompt}
          </p>
          {changes && changes.length > 0 && (
            <ul className={styles.workspaceConfirmChangeList}>
              {changes.map((change) => (
                <li
                  key={change.label}
                  className={styles.workspaceConfirmChangeItem}
                >
                  <span className={styles.workspaceConfirmChangeLabel}>
                    {change.label}
                  </span>
                  {change.before !== undefined && change.after !== undefined && (
                    <span className={styles.workspaceConfirmChangeValues}>
                      <span>{change.before}</span>
                      <span
                        className={styles.workspaceConfirmChangeArrow}
                        aria-hidden="true"
                      >
                        {" -> "}
                      </span>
                      <strong>{change.after}</strong>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {hint && <p className={styles.workspaceConfirmHint}>{hint}</p>}
        </div>

        <div className={styles.onboardingModalFooter}>
          <button
            type="button"
            className={styles.btnSecondary}
            data-initial-focus={initialFocus === "cancel" ? "true" : undefined}
            onClick={safeCancel}
            disabled={isSubmitting}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={
              tone === "danger"
                ? styles.workspaceConfirmDangerBtn
                : styles.btnPrimary
            }
            data-initial-focus={initialFocus === "confirm" ? "true" : undefined}
            onClick={() => {
              if (!isSubmitting) {
                onConfirm();
              }
            }}
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            <span>
              {isSubmitting ? (confirmingLabel ?? confirmLabel) : confirmLabel}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
