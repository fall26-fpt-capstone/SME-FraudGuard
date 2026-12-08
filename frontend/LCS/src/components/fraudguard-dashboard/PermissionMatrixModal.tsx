"use client";

import { useEffect, useState } from "react";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { createPortal } from "react-dom";
import { X, Check, ShieldAlert, Info } from "lucide-react";
import { getPermissionMatrixData } from "@/config/permissions";
import { useLanguage } from "@/context/LanguageContext";
import { Panel } from "./Panel";
import styles from "./SecurityDashboard.module.css";

function PermissionMatrixTable() {
  const { t, language } = useLanguage();
  const vi = language === "vi";
  const rows = getPermissionMatrixData(language);

  const renderBadge = (val: string) => {
    if (val.startsWith("Có") || val.startsWith("Yes")) {
      return (
        <span className={styles.matrixBadgeYes}>
          <Check size={12} aria-hidden="true" /> {val}
        </span>
      );
    }
    if (val.startsWith("Không") || val.startsWith("No")) {
      return (
        <span className={styles.matrixBadgeNo}>
          <ShieldAlert size={12} aria-hidden="true" /> {val}
        </span>
      );
    }
    return <span className={styles.matrixBadgeScope}>{val}</span>;
  };

  return (
    <div className={styles.tableScroll}>
      <table className={styles.matrixTable}>
        <thead>
          <tr>
            <th scope="col" style={{ width: "5%" }}>
              {vi ? "STT" : "#"}
            </th>
            <th scope="col" style={{ width: "27%" }}>
              {t.permissionMatrixModal.colCapability}
            </th>
            <th scope="col" style={{ width: "13%" }}>
              Platform Admin
            </th>
            <th scope="col" style={{ width: "15%" }}>
              Implementation Staff
            </th>
            <th scope="col" style={{ width: "14%" }}>
              SME Admin
            </th>
            <th scope="col" style={{ width: "13%" }}>
              Operator
            </th>
            <th scope="col" style={{ width: "13%" }}>
              Investigator
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item, idx) => (
            <tr key={`${item.category}-${idx}`}>
              <td>{idx + 1}</td>
              <td>
                <div style={{ fontWeight: 500 }}>{item.capability}</div>
                <div style={{ fontSize: 12, color: "var(--security-muted)" }}>
                  {t.permissionMatrixModal.groupPrefix} {item.category}
                </div>
              </td>
              <td>{renderBadge(item.platformAdmin)}</td>
              <td>{renderBadge(item.deploymentStaff)}</td>
              <td>{renderBadge(item.smeAdmin)}</td>
              <td>{renderBadge(item.operation)}</td>
              <td>{renderBadge(item.investigator)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PermissionMatrixView() {
  const { language } = useLanguage();
  const vi = language === "vi";

  return (
    <div className={styles.onboardingContainer} data-testid="permissions-page">
      <div className={styles.pageHeading}>
        <div>
          <h1>{vi ? "Phân quyền" : "Permissions"}</h1>
          <p>
            {vi
              ? "Bảng tham chiếu phạm vi quyền thực tế theo từng vai trò trong hệ thống FraudGuard."
              : "Reference matrix of implemented access boundaries across FraudGuard roles."}
          </p>
        </div>
      </div>

      <div className={styles.workspaceNoticeBanner} role="note">
        <Info size={16} aria-hidden="true" />
        <span>
          {vi
            ? "Đây là trang tham chiếu ma trận phân quyền đã triển khai ở backend và giao diện. Hệ thống không hỗ trợ chỉnh sửa quyền động trên trang này."
            : "This page is a read-only reference of enforced backend and dashboard permissions. Dynamic role permission editing is not enabled here."}
        </span>
      </div>

      <Panel
        title={
          vi
            ? "Ma trận phân quyền theo vai trò"
            : "Role-based permission matrix"
        }
      >
        <PermissionMatrixTable />
      </Panel>
    </div>
  );
}

interface PermissionMatrixModalProps {
  open: boolean;
  onClose: () => void;
}

export function PermissionMatrixModal({ open, onClose }: PermissionMatrixModalProps) {
  const { t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const dialogRef = useDialogFocus(open && mounted, onClose);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!open || !mounted) return null;

  return createPortal(
    <div className={styles.matrixModalOverlay} onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t.permissionMatrixModal.title}
        className={styles.matrixModalContent}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.matrixModalHeader}>
          <div>
            <h2>{t.permissionMatrixModal.title}</h2>
            <p>{t.permissionMatrixModal.subtitle}</p>
          </div>
          <button
            className={styles.button}
            onClick={onClose}
            aria-label="Close modal"
            type="button"
            style={{ width: 32, height: 32, padding: 0, display: "grid", placeItems: "center" }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.matrixModalBody}>
          <PermissionMatrixTable />
        </div>
      </div>
    </div>,
    document.body,
  );
}
