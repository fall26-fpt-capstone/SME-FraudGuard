"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Eye, RefreshCw, Search, Users, X } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import {
  fetchMemberDetail,
  fetchMemberPage,
  type EnterpriseMember,
  type EnterpriseMemberPage,
} from "@/services/members";
import { WorkspaceServiceError } from "@/services/workspaces";
import styles from "./EnterpriseMembersView.module.css";

interface Props {
  readonly onSessionExpired: () => void;
  readonly onUnauthenticated: () => void;
  readonly loadPage?: (
    search: string,
    page: number,
    signal?: AbortSignal,
  ) => Promise<EnterpriseMemberPage>;
  readonly loadDetail?: (
    id: string,
    signal?: AbortSignal,
  ) => Promise<EnterpriseMember>;
}

interface DetailErrorState {
  readonly message: string;
  readonly retryable: boolean;
}

export function EnterpriseMembersView({
  onSessionExpired,
  onUnauthenticated,
  loadPage = fetchMemberPage,
  loadDetail = fetchMemberDetail,
}: Props) {
  const { language } = useLanguage();
  const vi = language === "vi";

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterpriseMemberPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);
  const [selected, setSelected] = useState<EnterpriseMember | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<DetailErrorState | null>(null);

  const detailRequest = useRef<AbortController | null>(null);
  const detailRequestSeq = useRef(0);

  const closeDetail = useCallback(() => {
    detailRequestSeq.current += 1;
    detailRequest.current?.abort();
    detailRequest.current = null;
    setDetailMemberId(null);
    setSelected(null);
    setDetailLoading(false);
    setDetailError(null);
  }, []);

  const isModalOpen =
    detailMemberId !== null || selected !== null || detailLoading || detailError !== null;
  const dialogRef = useDialogFocus(isModalOpen, closeDetail);

  const handleListError = useCallback(
    (cause: unknown) => {
      if (cause instanceof WorkspaceServiceError && cause.status === 401) {
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      const message =
        cause instanceof WorkspaceServiceError && cause.status === 403
          ? vi
            ? "Bạn không có quyền xem thành viên."
            : "You cannot view members."
          : vi
            ? "Không tải được danh sách thành viên. Vui lòng thử lại."
            : "Could not load enterprise members. Please try again.";
      setError(message);
    },
    [onSessionExpired, onUnauthenticated, vi],
  );

  const handleDetailError = useCallback(
    (cause: unknown) => {
      if (cause instanceof WorkspaceServiceError && cause.status === 401) {
        closeDetail();
        (cause.code === "UNAUTHENTICATED" ? onUnauthenticated : onSessionExpired)();
        return;
      }
      if (cause instanceof WorkspaceServiceError && cause.status === 403) {
        setDetailError({
          message: vi
            ? "Bạn không có quyền xem thông tin thành viên này."
            : "You do not have permission to view this member.",
          retryable: false,
        });
        return;
      }
      if (cause instanceof WorkspaceServiceError && cause.status === 404) {
        setDetailError({
          message: vi
            ? "Thành viên không còn tồn tại trong doanh nghiệp."
            : "This member no longer exists in the workspace.",
          retryable: false,
        });
        return;
      }
      setDetailError({
        message: vi
          ? "Không tải được chi tiết thành viên. Vui lòng thử lại."
          : "Could not load member details. Please try again.",
        retryable: true,
      });
    },
    [closeDetail, onSessionExpired, onUnauthenticated, vi],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadPage(search, page, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult(data);
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          handleListError(cause);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [search, page, revision, loadPage, handleListError]);

  useEffect(() => () => detailRequest.current?.abort(), []);

  const openDetail = useCallback(
    async (id: string) => {
      detailRequest.current?.abort();
      const controller = new AbortController();
      detailRequest.current = controller;
      const requestSeq = detailRequestSeq.current + 1;
      detailRequestSeq.current = requestSeq;

      setDetailMemberId(id);
      setSelected(null);
      setDetailError(null);
      setDetailLoading(true);
      try {
        const member = await loadDetail(id, controller.signal);
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          setSelected(member);
        }
      } catch (cause) {
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          handleDetailError(cause);
        }
      } finally {
        if (!controller.signal.aborted && detailRequestSeq.current === requestSeq) {
          setDetailLoading(false);
        }
      }
    },
    [loadDetail, handleDetailError],
  );

  const handleClearSearch = () => {
    setSearchInput("");
    setSearch("");
    setPage(0);
  };

  const roleName = (role: EnterpriseMember["role"]) =>
    ({
      SME_ADMIN: vi ? "Quản trị doanh nghiệp" : "SME Admin",
      OPERATOR: "Operator",
      INVESTIGATOR: "Investigator",
    })[role];

  const statusName = (member: EnterpriseMember) =>
    member.enabled
      ? vi
        ? "Đang hoạt động"
        : "Active"
      : vi
        ? "Đã vô hiệu hóa"
        : "Disabled";

  const hasSearchOrInput = searchInput.length > 0 || search.length > 0;
  const totalPages = Math.max(result?.totalPages ?? 1, 1);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>
            {vi ? "Thành viên doanh nghiệp" : "Enterprise members"}
          </h1>
          <p className={styles.subtitle}>
            {vi
              ? "Tra cứu danh sách tài khoản, vai trò và trạng thái hoạt động trong không gian làm việc của doanh nghiệp."
              : "Browse accounts, roles, and account status within your enterprise workspace."}
          </p>
        </div>
      </div>

      <section className={styles.card} aria-busy={loading}>
        <div className={styles.toolbar}>
          <form
            role="search"
            className={styles.searchForm}
            onSubmit={(event) => {
              event.preventDefault();
              setPage(0);
              setSearch(searchInput.trim());
            }}
          >
            <div className={styles.searchField}>
              <label htmlFor="enterprise-member-search" className={styles.searchLabel}>
                {vi ? "Tìm tên đăng nhập" : "Search login name"}
              </label>
              <div className={styles.searchInputWrap}>
                <Search size={15} className={styles.searchIcon} aria-hidden="true" />
                <input
                  id="enterprise-member-search"
                  type="search"
                  className={styles.searchInput}
                  maxLength={100}
                  placeholder={
                    vi ? "Nhập tên đăng nhập thành viên..." : "Enter member login name..."
                  }
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                />
              </div>
            </div>

            <div className={styles.searchActions}>
              <button type="submit" className={styles.primaryBtn}>
                {vi ? "Tìm kiếm" : "Search"}
              </button>
              {hasSearchOrInput && (
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={handleClearSearch}
                >
                  <X size={14} aria-hidden="true" />
                  <span>{vi ? "Xóa tìm kiếm" : "Clear search"}</span>
                </button>
              )}
            </div>
          </form>

          {!loading && !error && result && (
            <span className={styles.countPill}>
              {result.totalElements} {vi ? "thành viên" : "members"}
            </span>
          )}
        </div>

        {loading && (
          <div className={styles.stateBox} role="status" aria-live="polite">
            <p className={styles.stateTitle}>
              {vi ? "Đang tải thành viên..." : "Loading members..."}
            </p>
            <p className={styles.stateDesc}>
              {vi
                ? "Đang truy vấn danh sách thành viên từ máy chủ."
                : "Fetching enterprise members from the server."}
            </p>
          </div>
        )}

        {!loading && error && (
          <div className={styles.stateErrorBox} role="alert">
            <AlertCircle size={20} aria-hidden="true" />
            <p className={styles.stateErrorText}>{error}</p>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>{vi ? "Thử lại" : "Retry"}</span>
            </button>
          </div>
        )}

        {!loading && !error && result && (
          <>
            {result.items.length === 0 ? (
              <div className={styles.stateBox}>
                <Users size={22} color="var(--security-muted)" aria-hidden="true" />
                {search ? (
                  <>
                    <p className={styles.stateTitle}>
                      {vi ? "Không tìm thấy thành viên phù hợp" : "No matching members found"}
                    </p>
                    <p className={styles.stateDesc}>
                      {vi
                        ? `Không có tài khoản nào khớp với từ khóa "${search}".`
                        : `No member accounts match "${search}".`}
                    </p>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={handleClearSearch}
                    >
                      <X size={14} aria-hidden="true" />
                      <span>{vi ? "Xóa tìm kiếm" : "Clear search"}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className={styles.stateTitle}>
                      {vi ? "Doanh nghiệp chưa có thành viên" : "No members yet"}
                    </p>
                    <p className={styles.stateDesc}>
                      {vi
                        ? "Danh sách sẽ hiển thị khi có tài khoản thành viên được cấp trong không gian làm việc này."
                        : "Members will appear here once accounts are provisioned for this workspace."}
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">{vi ? "Tên đăng nhập" : "Login name"}</th>
                      <th scope="col">{vi ? "Vai trò" : "Role"}</th>
                      <th scope="col">{vi ? "Trạng thái" : "Status"}</th>
                      <th scope="col" className={styles.actionHeader}>
                        {vi ? "Chi tiết" : "Details"}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map((member) => (
                      <tr key={member.id}>
                        <td className={styles.loginCell}>{member.loginName}</td>
                        <td className={styles.roleCell}>{roleName(member.role)}</td>
                        <td>
                          <span
                            className={`${styles.statusBadge} ${
                              member.enabled ? styles.statusActive : styles.statusDisabled
                            }`}
                          >
                            <span className={styles.statusDot} aria-hidden="true" />
                            <span>{statusName(member)}</span>
                          </span>
                        </td>
                        <td className={styles.actionCell}>
                          <button
                            type="button"
                            className={styles.secondaryBtn}
                            aria-haspopup="dialog"
                            aria-label={
                              vi
                                ? `Xem chi tiết thành viên ${member.loginName}`
                                : `View details for ${member.loginName}`
                            }
                            onClick={() => void openDetail(member.id)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>{vi ? "Xem chi tiết" : "View details"}</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className={styles.pagination}>
              <p className={styles.paginationInfo}>
                {result.totalElements} {vi ? "thành viên" : "members"} ·{" "}
                {vi ? "Trang" : "Page"} {result.page + 1}/{totalPages}
              </p>
              <div className={styles.paginationControls}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={page === 0}
                  onClick={() => setPage((value) => value - 1)}
                >
                  {vi ? "Trước" : "Previous"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={page + 1 >= result.totalPages}
                  onClick={() => setPage((value) => value + 1)}
                >
                  {vi ? "Sau" : "Next"}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {isModalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeDetail();
            }
          }}
        >
          <div
            ref={dialogRef}
            className={styles.modalDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-detail-title"
            aria-busy={detailLoading}
            tabIndex={-1}
          >
            <div className={styles.modalHeader}>
              <div className={styles.modalTitleWrap}>
                <p className={styles.modalKicker}>
                  {vi ? "Chi tiết thành viên" : "Member details"}
                </p>
                <h2 id="member-detail-title" className={styles.modalTitle}>
                  {selected
                    ? selected.loginName
                    : vi
                      ? "Đang xem tài khoản"
                      : "Account details"}
                </h2>
              </div>
              <button
                type="button"
                className={styles.modalCloseIconBtn}
                aria-label={vi ? "Đóng chi tiết thành viên" : "Close member details"}
                onClick={closeDetail}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.modalBody}>
              {detailLoading && (
                <div className={styles.stateBox} role="status" aria-live="polite">
                  <p className={styles.stateTitle}>
                    {vi ? "Đang tải chi tiết..." : "Loading details..."}
                  </p>
                </div>
              )}

              {!detailLoading && detailError && (
                <div className={styles.modalErrorBox} role="alert">
                  <p className={styles.stateErrorText}>{detailError.message}</p>
                  {detailError.retryable && detailMemberId && (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => void openDetail(detailMemberId)}
                    >
                      <RefreshCw size={14} aria-hidden="true" />
                      <span>{vi ? "Thử lại" : "Retry"}</span>
                    </button>
                  )}
                </div>
              )}

              {!detailLoading && !detailError && selected && (
                <dl className={styles.detailList}>
                  <div className={styles.detailRow}>
                    <dt className={styles.detailTerm}>
                      {vi ? "Tên đăng nhập" : "Login name"}
                    </dt>
                    <dd className={styles.detailValue}>{selected.loginName}</dd>
                  </div>

                  <div className={styles.detailRow}>
                    <dt className={styles.detailTerm}>{vi ? "Vai trò" : "Role"}</dt>
                    <dd className={styles.detailValue}>{roleName(selected.role)}</dd>
                  </div>

                  <div className={styles.detailRow}>
                    <dt className={styles.detailTerm}>
                      {vi ? "Trạng thái tài khoản" : "Account status"}
                    </dt>
                    <dd className={styles.detailValue}>
                      <span
                        className={`${styles.statusBadge} ${
                          selected.enabled ? styles.statusActive : styles.statusDisabled
                        }`}
                      >
                        <span className={styles.statusDot} aria-hidden="true" />
                        <span>{statusName(selected)}</span>
                      </span>
                    </dd>
                  </div>

                  <div className={styles.detailRow}>
                    <dt className={styles.detailTerm}>
                      {vi ? "Yêu cầu đổi mật khẩu" : "Password change required"}
                    </dt>
                    <dd className={styles.detailValue}>
                      <span
                        className={`${styles.statusBadge} ${
                          selected.mustChangePassword
                            ? styles.passwordRequired
                            : styles.passwordNotRequired
                        }`}
                      >
                        {selected.mustChangePassword
                          ? vi
                            ? "Có, cần đổi mật khẩu lần đầu"
                            : "Yes, initial password change required"
                          : vi
                            ? "Không"
                            : "No"}
                      </span>
                      <p className={styles.detailHelper}>
                        {selected.mustChangePassword
                          ? vi
                            ? "Tài khoản vẫn có thể đang hoạt động nhưng cần đổi mật khẩu trước khi dùng đầy đủ tính năng."
                            : "An active account can still require a password change before full workspace access."
                          : vi
                            ? "Tài khoản không có yêu cầu đổi mật khẩu bắt buộc."
                            : "No mandatory password change is pending for this account."}
                      </p>
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={closeDetail}
              >
                {vi ? "Đóng" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
