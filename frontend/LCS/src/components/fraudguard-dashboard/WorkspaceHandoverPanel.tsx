"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import {
  isWorkspaceServiceError,
  MAX_HANDOVER_COMMENT_LENGTH,
  requestWorkspaceHandoverChanges,
  reviewWorkspaceHandover,
} from "@/services/workspaces";
import type {
  WorkspaceHandoverChangePayload,
  WorkspaceHandoverReviewPayload,
  WorkspaceHandoverStage,
  WorkspaceHandoverStatus,
} from "@/types/workspace";
import { ActionConfirmDialog } from "./ActionConfirmDialog";
import styles from "./WorkspaceConfigurationDraftPanel.module.css";

export type HandoverViewerRole =
  | "PLATFORM_ADMIN"
  | "IMPLEMENTATION_STAFF"
  | "SME_ADMIN";

export interface WorkspaceHandoverPanelProps {
  readonly workspaceId: string;
  readonly viewerRole: HandoverViewerRole;
  readonly handoverStatus: WorkspaceHandoverStatus | null;
  readonly handoverLoading: boolean;
  readonly handoverError: string;
  readonly onReloadHandover: () => void;
  readonly onHandoverUpdated: (status: WorkspaceHandoverStatus) => void;
  readonly onOpenRelease?: (releaseId: string) => void;
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly submitReview?: (
    workspaceId: string,
    payload: WorkspaceHandoverReviewPayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHandoverStatus>;
  readonly submitChanges?: (
    workspaceId: string,
    payload: WorkspaceHandoverChangePayload,
    options?: { readonly signal?: AbortSignal },
  ) => Promise<WorkspaceHandoverStatus>;
}

type PendingAction =
  | { readonly kind: "approve" }
  | { readonly kind: "return" }
  | { readonly kind: "sme_changes" };

function formatDateTime(iso: string, vi: boolean): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(vi ? "vi-VN" : "en-US");
}

function getStageLabel(stage: WorkspaceHandoverStage, vi: boolean): string {
  switch (stage) {
    case "AWAITING_READINESS":
      return vi ? "Chờ sẵn sàng kỹ thuật" : "Awaiting technical readiness";
    case "READY_FOR_REVIEW":
      return vi ? "Chờ Platform Admin duyệt" : "Ready for Platform Admin review";
    case "APPROVED":
      return vi ? "Đã duyệt bàn giao" : "Handover approved";
    case "ACTIVE":
      return vi ? "Đã kích hoạt" : "Activated";
    case "CHANGES_REQUESTED":
      return vi ? "Yêu cầu chỉnh sửa" : "Changes requested";
    case "STALE_CONFIGURATION":
      return vi ? "Cấu hình đã thay đổi" : "Stale configuration";
    case "READINESS_REVOKED":
      return vi ? "Đã thu hồi sẵn sàng" : "Readiness revoked";
  }
}

function getStageBadgeClass(stage: WorkspaceHandoverStage): string {
  switch (stage) {
    case "APPROVED":
    case "ACTIVE":
      return styles.badgeYes;
    case "CHANGES_REQUESTED":
    case "READINESS_REVOKED":
    case "STALE_CONFIGURATION":
      return styles.badgeFail;
    case "READY_FOR_REVIEW":
      return styles.badgeSensitive;
    default:
      return styles.badgeDisabled;
  }
}

export function WorkspaceHandoverPanel({
  workspaceId,
  viewerRole,
  handoverStatus,
  handoverLoading,
  handoverError,
  onReloadHandover,
  onHandoverUpdated,
  onOpenRelease,
  onSessionExpired,
  onUnauthenticated,
  submitReview = reviewWorkspaceHandover,
  submitChanges = requestWorkspaceHandoverChanges,
}: WorkspaceHandoverPanelProps) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [comment, setComment] = useState("");
  const [validationError, setValidationError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitConflict, setSubmitConflict] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitAbortRef = useRef<AbortController | null>(null);
  const isSubmittingRef = useRef(false);
  const activeWorkspaceRef = useRef(workspaceId);
  activeWorkspaceRef.current = workspaceId;

  useEffect(() => {
    submitAbortRef.current?.abort();
    isSubmittingRef.current = false;
    setComment("");
    setValidationError("");
    setSubmitError("");
    setSubmitConflict(false);
    setSubmitSuccess("");
    setPendingAction(null);
    setIsSubmitting(false);
  }, [workspaceId]);

  useEffect(() => {
    return () => {
      submitAbortRef.current?.abort();
    };
  }, []);

  const canPlatformReview =
    viewerRole === "PLATFORM_ADMIN" &&
    handoverStatus !== null &&
    handoverStatus.stage === "READY_FOR_REVIEW" &&
    handoverStatus.releaseId !== null &&
    handoverStatus.activatedAt === null;

  const canSmeRequestChanges =
    viewerRole === "SME_ADMIN" &&
    handoverStatus !== null &&
    handoverStatus.activatedAt === null;

  const handleOpenConfirm = (kind: PendingAction["kind"]) => {
    if (isSubmittingRef.current || !handoverStatus) return;
    setValidationError("");
    setSubmitError("");
    setSubmitConflict(false);
    setSubmitSuccess("");

    const trimmed = comment.trim();
    if ((kind === "return" || kind === "sme_changes") && !trimmed) {
      setValidationError(
        vi
          ? "Vui lòng nhập lý do yêu cầu chỉnh sửa (tối đa 2000 ký tự)."
          : "Please enter a reason for requesting changes (max 2000 characters).",
      );
      return;
    }
    if (trimmed.length > MAX_HANDOVER_COMMENT_LENGTH) {
      setValidationError(
        vi
          ? `Nội dung vượt quá giới hạn ${MAX_HANDOVER_COMMENT_LENGTH} ký tự.`
          : `Comment exceeds ${MAX_HANDOVER_COMMENT_LENGTH} characters.`,
      );
      return;
    }
    setPendingAction({ kind });
  };

  const handleConfirmSubmit = async () => {
    if (!pendingAction || !handoverStatus || isSubmittingRef.current) return;

    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError("");
    setSubmitConflict(false);
    setSubmitSuccess("");

    const targetWs = workspaceId;
    const trimmed = comment.trim();

    try {
      let updated: WorkspaceHandoverStatus;
      if (pendingAction.kind === "sme_changes") {
        updated = await submitChanges(
          targetWs,
          {
            version: handoverStatus.version,
            comment: trimmed,
          },
          { signal: controller.signal },
        );
      } else {
        if (!handoverStatus.releaseId) {
          setPendingAction(null);
          return;
        }
        updated = await submitReview(
          targetWs,
          {
            version: handoverStatus.version,
            releaseId: handoverStatus.releaseId,
            approved: pendingAction.kind === "approve",
            comment: trimmed ? trimmed : null,
          },
          { signal: controller.signal },
        );
      }

      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }

      const completedKind = pendingAction.kind;
      setPendingAction(null);
      setComment("");
      setValidationError("");
      onHandoverUpdated(updated);
      setSubmitSuccess(
        completedKind === "approve"
          ? vi
            ? "Đã duyệt bàn giao cấu hình. Doanh nghiệp vẫn chưa tự kích hoạt."
            : "Handover approved. Workspace activation remains a separate step."
          : vi
            ? "Đã gửi yêu cầu chỉnh sửa cấu hình và cập nhật trạng thái bàn giao."
            : "Change request submitted and handover status updated.",
      );
    } catch (cause) {
      if (controller.signal.aborted || activeWorkspaceRef.current !== targetWs) {
        return;
      }
      if (isWorkspaceServiceError(cause) && cause.status === 401) {
        setPendingAction(null);
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      setPendingAction(null);
      if (isWorkspaceServiceError(cause) && cause.status === 409) {
        setSubmitConflict(true);
        setSubmitError(
          vi
            ? "Trạng thái bàn giao đã thay đổi trên máy chủ (409). Nội dung của bạn vẫn được giữ nguyên; hãy tải lại trạng thái mới nhất trước khi thử lại."
            : "Handover state changed on the server (409). Your input has been preserved; reload the latest status before trying again.",
        );
      } else {
        setSubmitError(
          cause instanceof Error
            ? cause.message
            : vi
              ? "Không thể cập nhật trạng thái bàn giao."
              : "Could not update handover status.",
        );
      }
    } finally {
      if (activeWorkspaceRef.current === targetWs) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  };

  const confirmDialogMeta = (() => {
    if (!pendingAction || !handoverStatus) return null;
    if (pendingAction.kind === "approve") {
      return {
        tone: "primary" as const,
        title: vi ? "Xác nhận duyệt bàn giao" : "Confirm handover approval",
        prompt: vi
          ? `Xác nhận duyệt bàn giao cho bản phát hành ${handoverStatus.releaseId ?? ""} (phiên bản bàn giao v${handoverStatus.version})? Thao tác này không tự kích hoạt doanh nghiệp.`
          : `Approve handover for release ${handoverStatus.releaseId ?? ""} (handover v${handoverStatus.version})? This does not activate the workspace.`,
        confirmLabel: vi ? "Duyệt bàn giao" : "Approve handover",
        confirmingLabel: vi ? "Đang duyệt..." : "Approving...",
      };
    }
    return {
      tone: "danger" as const,
      title: vi ? "Xác nhận yêu cầu chỉnh sửa" : "Confirm change request",
      prompt: vi
        ? `Xác nhận gửi yêu cầu chỉnh sửa (phiên bản bàn giao v${handoverStatus.version})?${handoverStatus.releaseId ? " Trạng thái sẵn sàng và duyệt bàn giao hiện tại sẽ được đặt lại để nhóm triển khai cập nhật." : ""}`
        : `Submit this change request (handover v${handoverStatus.version})?${handoverStatus.releaseId ? " Current readiness and approval state will reset for implementation updates." : ""}`,
      confirmLabel: vi ? "Gửi yêu cầu chỉnh sửa" : "Request changes",
      confirmingLabel: vi ? "Đang gửi..." : "Submitting...",
    };
  })();

  return (
    <div className={styles.sectionCard} data-testid="workspace-handover-panel">
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>
          {vi ? "Bàn giao & duyệt cấu hình" : "Configuration handover & review"}
        </h3>
        {handoverStatus ? (
          <span className={getStageBadgeClass(handoverStatus.stage)}>
            {getStageLabel(handoverStatus.stage, vi)} (v{handoverStatus.version})
          </span>
        ) : null}
      </div>

      {handoverLoading && !handoverStatus ? (
        <div className={styles.mutedText}>
          {vi ? "Đang tải trạng thái bàn giao..." : "Loading handover status..."}
        </div>
      ) : null}

      {handoverError ? (
        <div className={styles.bannerError} role="alert">
          <span>{handoverError}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onReloadHandover}
          >
            {vi ? "Thử lại" : "Retry"}
          </button>
        </div>
      ) : null}

      {submitSuccess ? (
        <div className={styles.bannerSuccess} role="status">
          {submitSuccess}
        </div>
      ) : null}

      {submitError ? (
        <div className={styles.bannerError} role="alert">
          <span>{submitError}</span>
          {submitConflict ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onReloadHandover}
            >
              {vi ? "Tải lại trạng thái" : "Reload status"}
            </button>
          ) : null}
        </div>
      ) : null}

      {handoverStatus ? (
        <>
          <div className={styles.milestoneGrid}>
            <div className={styles.milestoneCard}>
              <span className={styles.milestoneTitle}>
                {vi ? "1. Sẵn sàng kỹ thuật" : "1. Technical readiness"}
              </span>
              <span className={styles.milestoneStatus}>
                {handoverStatus.readyAt
                  ? vi
                    ? `Đã ghi nhận (${formatDateTime(handoverStatus.readyAt, vi)})`
                    : `Recorded (${formatDateTime(handoverStatus.readyAt, vi)})`
                  : vi
                    ? "Chưa ghi nhận"
                    : "Not recorded yet"}
              </span>
            </div>
            <div className={styles.milestoneCard}>
              <span className={styles.milestoneTitle}>
                {vi ? "2. Đã duyệt bàn giao" : "2. Handover approved"}
              </span>
              <span className={styles.milestoneStatus}>
                {handoverStatus.approvedAt
                  ? vi
                    ? `Đã duyệt (${formatDateTime(handoverStatus.approvedAt, vi)})`
                    : `Approved (${formatDateTime(handoverStatus.approvedAt, vi)})`
                  : handoverStatus.stage === "CHANGES_REQUESTED"
                    ? vi
                      ? "Đã yêu cầu chỉnh sửa"
                      : "Changes requested"
                    : handoverStatus.stage === "READY_FOR_REVIEW"
                      ? vi
                        ? "Chờ Platform Admin duyệt"
                        : "Pending Platform Admin review"
                      : vi
                        ? "Chưa duyệt"
                        : "Not approved"}
              </span>
            </div>
            <div className={styles.milestoneCard}>
              <span className={styles.milestoneTitle}>
                {vi ? "3. Đã kích hoạt" : "3. Activated"}
              </span>
              <span className={styles.milestoneStatus}>
                {handoverStatus.activatedAt
                  ? vi
                    ? `Đã kích hoạt (${formatDateTime(handoverStatus.activatedAt, vi)})`
                    : `Activated (${formatDateTime(handoverStatus.activatedAt, vi)})`
                  : vi
                    ? "Chưa kích hoạt (bước kích hoạt riêng)"
                    : "Not activated (separate activation step)"}
              </span>
            </div>
          </div>

          <dl className={styles.receiptDl}>
            <div className={styles.receiptDlItem}>
              <dt>{vi ? "Phiên bản bàn giao" : "Handover version"}</dt>
              <dd className={styles.mono}>v{handoverStatus.version}</dd>
            </div>
            <div className={styles.receiptDlItem}>
              <dt>{vi ? "Bản nháp / Đặc tả" : "Draft / Specification"}</dt>
              <dd>
                {handoverStatus.draftVersion !== null
                  ? `v${handoverStatus.draftVersion}`
                  : vi
                    ? "Chưa có"
                    : "None"}{" "}
                /{" "}
                {handoverStatus.specificationVersion !== null
                  ? `v${handoverStatus.specificationVersion}`
                  : vi
                    ? "Chưa có"
                    : "None"}
              </dd>
            </div>
            <div className={styles.receiptDlItem}>
              <dt>{vi ? "Bản phát hành bàn giao" : "Handover release"}</dt>
              <dd className={styles.mono}>
                {handoverStatus.releaseId ??
                  (vi ? "Chưa gắn bản phát hành" : "No release attached")}
              </dd>
            </div>
            {handoverStatus.readyBy ? (
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Người xác nhận kỹ thuật" : "Readiness recorded by"}</dt>
                <dd className={styles.mono}>{handoverStatus.readyBy}</dd>
              </div>
            ) : null}
            {handoverStatus.approvedBy ? (
              <div className={styles.receiptDlItem}>
                <dt>{vi ? "Người duyệt bàn giao" : "Approved by"}</dt>
                <dd className={styles.mono}>{handoverStatus.approvedBy}</dd>
              </div>
            ) : null}
          </dl>

          {handoverStatus.releaseId && onOpenRelease ? (
            <div className={styles.editorFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={() => onOpenRelease(handoverStatus.releaseId!)}
              >
                {vi
                  ? "Xem bản phát hành bàn giao"
                  : "Inspect handover release"}
              </button>
            </div>
          ) : null}

          {!handoverStatus.releaseId ? (
            <div className={styles.bannerInfo}>
              {vi
                ? "Hiện chưa có bản phát hành nào được gắn cho lượt bàn giao này."
                : "No release is currently attached to this handover cycle."}
            </div>
          ) : null}

          {handoverStatus.comment ? (
            <div
              className={
                handoverStatus.stage === "CHANGES_REQUESTED"
                  ? styles.bannerWarning
                  : styles.bannerInfo
              }
              role="status"
            >
              <div>
                <strong>
                  {handoverStatus.stage === "CHANGES_REQUESTED"
                    ? vi
                      ? "Lý do yêu cầu chỉnh sửa: "
                      : "Change request comment: "
                    : vi
                      ? "Nhận xét bàn giao: "
                      : "Handover comment: "}
                </strong>
                <span>{handoverStatus.comment}</span>
              </div>
            </div>
          ) : null}

          {canPlatformReview ? (
            <div className={styles.editorForm}>
              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="handover-review-comment">
                  {vi
                    ? "Nhận xét duyệt (bắt buộc khi yêu cầu chỉnh sửa)"
                    : "Review comment (required when requesting changes)"}
                </label>
                <textarea
                  id="handover-review-comment"
                  className={styles.textarea}
                  rows={3}
                  maxLength={MAX_HANDOVER_COMMENT_LENGTH}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (validationError) setValidationError("");
                  }}
                  placeholder={
                    vi
                      ? "Nhập nhận xét duyệt hoặc lý do trả lại để Staff chỉnh sửa..."
                      : "Enter an approval note or reason to return for edits..."
                  }
                  disabled={isSubmitting}
                />
                <span className={styles.mutedText}>
                  {comment.length}/{MAX_HANDOVER_COMMENT_LENGTH}
                </span>
              </div>
              {validationError ? (
                <div className={styles.bannerError} role="alert">
                  {validationError}
                </div>
              ) : null}
              <div className={styles.editorFooter}>
                <button
                  type="button"
                  className={styles.dangerButton}
                  onClick={() => handleOpenConfirm("return")}
                  disabled={isSubmitting}
                >
                  {vi ? "Yêu cầu chỉnh sửa" : "Request changes"}
                </button>
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={() => handleOpenConfirm("approve")}
                  disabled={isSubmitting}
                >
                  {vi ? "Duyệt bàn giao" : "Approve handover"}
                </button>
              </div>
            </div>
          ) : null}

          {canSmeRequestChanges ? (
            <div className={styles.editorForm}>
              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="handover-sme-comment">
                  {vi
                    ? "Yêu cầu chỉnh sửa cấu hình (bắt buộc)"
                    : "Request configuration changes (required)"}
                </label>
                <textarea
                  id="handover-sme-comment"
                  className={styles.textarea}
                  rows={3}
                  maxLength={MAX_HANDOVER_COMMENT_LENGTH}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value);
                    if (validationError) setValidationError("");
                  }}
                  placeholder={
                    vi
                      ? "Mô tả nội dung cần đội triển khai điều chỉnh..."
                      : "Describe what needs to be adjusted by implementation..."
                  }
                  disabled={isSubmitting}
                />
                <span className={styles.mutedText}>
                  {comment.length}/{MAX_HANDOVER_COMMENT_LENGTH}
                </span>
              </div>
              {validationError ? (
                <div className={styles.bannerError} role="alert">
                  {validationError}
                </div>
              ) : null}
              <div className={styles.editorFooter}>
                <button
                  type="button"
                  className={styles.dangerButton}
                  onClick={() => handleOpenConfirm("sme_changes")}
                  disabled={isSubmitting}
                >
                  {vi ? "Yêu cầu chỉnh sửa" : "Request changes"}
                </button>
              </div>
            </div>
          ) : null}

          {viewerRole === "SME_ADMIN" && handoverStatus.activatedAt !== null ? (
            <div className={styles.bannerInfo}>
              {vi
                ? "Doanh nghiệp đã kích hoạt cấu hình nên không thể gửi yêu cầu chỉnh sửa bàn giao."
                : "Workspace configuration is already activated; handover change requests are closed."}
            </div>
          ) : null}
        </>
      ) : null}

      <ActionConfirmDialog
        open={Boolean(confirmDialogMeta)}
        titleId="handover-action-confirm-title"
        descId="handover-action-confirm-desc"
        title={confirmDialogMeta?.title ?? ""}
        prompt={confirmDialogMeta?.prompt ?? ""}
        cancelLabel={vi ? "Hủy" : "Cancel"}
        confirmLabel={confirmDialogMeta?.confirmLabel ?? ""}
        confirmingLabel={confirmDialogMeta?.confirmingLabel ?? ""}
        isSubmitting={isSubmitting}
        tone={confirmDialogMeta?.tone ?? "primary"}
        initialFocus="cancel"
        onCancel={() => {
          if (!isSubmitting) setPendingAction(null);
        }}
        onConfirm={() => void handleConfirmSubmit()}
      />
    </div>
  );
}
