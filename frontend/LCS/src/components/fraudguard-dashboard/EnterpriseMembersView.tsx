"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { fetchMemberDetail, fetchMemberPage, type EnterpriseMember, type EnterpriseMemberPage } from "@/services/members";
import { WorkspaceServiceError } from "@/services/workspaces";
import styles from "./SecurityDashboard.module.css";

interface Props {
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
}

export function EnterpriseMembersView({ onSessionExpired, onUnauthenticated }: Props) {
  const { language } = useLanguage();
  const vi = language === "vi";
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<EnterpriseMemberPage | null>(null);
  const [selected, setSelected] = useState<EnterpriseMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const detailRequest = useRef<AbortController | null>(null);
  const closeDetail = () => {
    detailRequest.current?.abort();
    setSelected(null);
    setDetailLoading(false);
    setDetailError("");
  };
  const [revision, setRevision] = useState(0);
  const dialogRef = useDialogFocus(selected !== null || detailLoading || detailError !== "", closeDetail);

  const handleError = useCallback((cause: unknown, detail = false) => {
    if (cause instanceof WorkspaceServiceError && cause.status === 401) {
      (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
      return;
    }
    const message = cause instanceof WorkspaceServiceError && cause.status === 403
      ? (vi ? "Bạn không có quyền xem thành viên." : "You cannot view members.")
      : cause instanceof WorkspaceServiceError && cause.status === 404
        ? (vi ? "Không tìm thấy thành viên." : "Member not found.")
        : (vi ? "Không tải được dữ liệu. Vui lòng thử lại." : "Could not load data. Please try again.");
    if (detail) setDetailError(message);
    else setError(message);
  }, [onSessionExpired, onUnauthenticated, vi]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchMemberPage(search, page, controller.signal)
      .then((data) => setResult(data))
      .catch((cause) => { if (!controller.signal.aborted) handleError(cause); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, page, revision, handleError]);

  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetail = async (id: string) => {
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    setDetailError("");
    setDetailLoading(true);
    try { const member = await fetchMemberDetail(id, controller.signal); if (!controller.signal.aborted) setSelected(member); }
    catch (cause) { if (!controller.signal.aborted) handleError(cause, true); }
    finally { if (!controller.signal.aborted) setDetailLoading(false); }
  };

  const roleName = (role: EnterpriseMember["role"]) => ({ SME_ADMIN: vi ? "Quản trị doanh nghiệp" : "SME Admin", OPERATOR: "Operator", INVESTIGATOR: "Investigator" })[role];
  const statusName = (member: EnterpriseMember) => member.enabled
    ? (vi ? "Đang hoạt động" : "Active") : (vi ? "Đã vô hiệu hóa" : "Disabled");

  return <div className={styles.onboardingContainer}>
    <div className={styles.pageHeading}><div><h1>{vi ? "Thành viên doanh nghiệp" : "Enterprise members"}</h1></div></div>
    <section className={`${styles.panel} ${styles.workflowPanel}`}>
      <form onSubmit={(event) => { event.preventDefault(); setPage(0); setSearch(searchInput.trim()); }} className={styles.onboardingCreateForm}>
        <label>{vi ? "Tìm tên đăng nhập" : "Search login name"}<input className={styles.control} maxLength={100} value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></label>
        <button type="submit" className={styles.btnPrimary}>{vi ? "Tìm kiếm" : "Search"}</button>
      </form>
      {loading && <p role="status">{vi ? "Đang tải thành viên…" : "Loading members…"}</p>}
      {error && <p role="alert" className={styles.workflowError}>{error} <button type="button" onClick={() => setRevision((value) => value + 1)}>{vi ? "Thử lại" : "Retry"}</button></p>}
      {!loading && !error && result && <>
        {result.items.length === 0 ? <p>{search ? (vi ? "Không có thành viên phù hợp." : "No matching members.") : (vi ? "Doanh nghiệp chưa có thành viên." : "No members yet.")}</p> :
          <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{vi ? "Tên đăng nhập" : "Login name"}</th><th>{vi ? "Vai trò" : "Role"}</th><th>{vi ? "Trạng thái" : "Status"}</th><th>{vi ? "Chi tiết" : "Details"}</th></tr></thead><tbody>
            {result.items.map((member) => <tr key={member.id}><td>{member.loginName}</td><td>{roleName(member.role)}</td><td>{statusName(member)}</td><td><button className={styles.btnSecondary} type="button" onClick={() => void openDetail(member.id)}>{vi ? "Xem" : "View"}</button></td></tr>)}
          </tbody></table></div>}
        <div className={styles.setupFooter}><p>{result.totalElements} {vi ? "thành viên" : "members"} · {vi ? "Trang" : "Page"} {result.page + 1}/{Math.max(result.totalPages, 1)}</p>
          <div><button type="button" className={styles.btnSecondary} disabled={page === 0} onClick={() => setPage((value) => value - 1)}>{vi ? "Trước" : "Previous"}</button>{" "}<button type="button" className={styles.btnSecondary} disabled={page + 1 >= result.totalPages} onClick={() => setPage((value) => value + 1)}>{vi ? "Sau" : "Next"}</button></div></div>
      </>}
    </section>
    {(selected || detailLoading || detailError) && <div className={styles.builderOverlay} onClick={(event) => { if (event.target === event.currentTarget) closeDetail(); }}>
      <div ref={dialogRef} className={styles.builderModal} role="dialog" aria-modal="true" aria-labelledby="member-detail-title" tabIndex={-1}>
        <div className={styles.builderHeader}><h2 id="member-detail-title" className={styles.builderTitle}>{vi ? "Chi tiết thành viên" : "Member details"}</h2></div>
        <div className={styles.builderBody}><div className={styles.importBody}>
          {detailLoading && <p role="status">{vi ? "Đang tải…" : "Loading…"}</p>}
          {detailError && <p role="alert" className={styles.workflowError}>{detailError}</p>}
          {selected && <dl className={styles.specificationReadOnly}><div><dt>{vi ? "Tên đăng nhập" : "Login name"}</dt><dd>{selected.loginName}</dd></div><div><dt>{vi ? "Vai trò" : "Role"}</dt><dd>{roleName(selected.role)}</dd></div><div><dt>{vi ? "Trạng thái" : "Status"}</dt><dd>{statusName(selected)}</dd></div><div><dt>{vi ? "Yêu cầu đổi mật khẩu" : "Password change required"}</dt><dd>{selected.mustChangePassword ? (vi ? "Có" : "Yes") : (vi ? "Không" : "No")}</dd></div></dl>}
        </div><div className={styles.setupFooter}><button type="button" className={styles.btnSecondary} onClick={closeDetail}>{vi ? "Đóng" : "Close"}</button></div></div>
      </div>
    </div>}
  </div>;
}
