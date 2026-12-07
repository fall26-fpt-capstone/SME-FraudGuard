"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  Moon,
  Shield,
  Sun,
} from "lucide-react";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import {
  AuthServiceError,
  type SetupPasswordValidationCode,
  completePasswordReset,
  extractSetupTokenFromHash,
  isValidSetupToken,
  validateAccountSetupInput,
} from "@/services/auth";
import { readPreferredTheme, writePreferredTheme } from "@/utils/auth";
import styles from "./Login.module.css";

export interface ResetPasswordPageProps {
  readonly initialToken?: string | null;
  readonly submitReset?: (payload: {
    readonly token: string;
    readonly password: string;
    readonly confirmation: string;
  }) => Promise<void>;
}

export function ResetPasswordPageContent({
  initialToken,
  submitReset = completePasswordReset,
}: ResetPasswordPageProps) {
  const { language, toggleLanguage, t } = useLanguage();
  const vi = language === "vi";
  const setupCopy = t.auth.setupPassword;
  const loginCopy = t.auth.login;

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [token, setToken] = useState<string | null>(() =>
    initialToken !== undefined
      ? initialToken && isValidSetupToken(initialToken)
        ? initialToken
        : null
      : null,
  );
  const [tokenChecked, setTokenChecked] = useState<boolean>(
    initialToken !== undefined,
  );

  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmation?: string;
  }>({});
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const submittingRef = useRef(false);
  const tokenRef = useRef<string | null>(token);

  useEffect(() => {
    setTheme(readPreferredTheme());
  }, []);

  useEffect(() => {
    if (initialToken !== undefined) {
      return;
    }
    const readHashToken = () => {
      const extracted = extractSetupTokenFromHash(window.location.hash);
      if (extracted) {
        tokenRef.current = extracted;
        setToken(extracted);
        setTokenChecked(true);
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}`,
        );
        return;
      }
      if (tokenRef.current) {
        setToken(tokenRef.current);
        setTokenChecked(true);
        return;
      }
      setToken(null);
      setTokenChecked(true);
    };
    readHashToken();
    window.addEventListener("hashchange", readHashToken);
    return () => window.removeEventListener("hashchange", readHashToken);
  }, [initialToken]);

  const handleToggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    writePreferredTheme(next);
  };

  const mapValidationMessage = (code: SetupPasswordValidationCode): string => {
    switch (code) {
      case "PASSWORD_REQUIRED":
        return setupCopy.errors.passwordRequired;
      case "PASSWORD_TOO_SHORT":
        return setupCopy.errors.passwordTooShort;
      case "PASSWORD_TOO_LONG":
        return setupCopy.errors.passwordTooLong;
      case "CONFIRMATION_MISMATCH":
        return setupCopy.errors.confirmationMismatch;
      case "TOKEN_INVALID":
        return vi
          ? "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã thiếu mã xác nhận."
          : "The password-reset link is invalid or missing its recovery token.";
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || isCompleted) {
      return;
    }

    setFieldErrors({});
    setFormError("");

    const validation = validateAccountSetupInput({
      token,
      password,
      confirmation,
    });
    if (!validation.ok) {
      const msg = mapValidationMessage(validation.code);
      if (validation.field === "token") {
        setFormError(msg);
      } else if (validation.field === "confirmation") {
        setFieldErrors({ confirmation: msg });
      } else {
        setFieldErrors({ password: msg });
      }
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      await submitReset(validation.payload);
      setIsCompleted(true);
      setPassword("");
      setConfirmation("");
    } catch (err) {
      if (err instanceof AuthServiceError) {
        if (err.code === "BACKEND_UNAVAILABLE" || err.status >= 500) {
          setFormError(
            vi
              ? "Không thể kết nối tới máy chủ đặt lại mật khẩu. Vui lòng thử lại sau."
              : "Unable to reach the password reset service. Please try again later.",
          );
        } else {
          setFormError(
            vi
              ? "Liên kết đặt lại mật khẩu đã hết hạn, đã được sử dụng hoặc mật khẩu mới không hợp lệ."
              : "This password-reset link is invalid, expired, already used, or the new password does not meet policy requirements.",
          );
        }
      } else {
        setFormError(
          vi
            ? "Mất kết nối khi gửi yêu cầu đặt lại mật khẩu."
            : "Connection error while resetting password.",
        );
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.wrapper} data-theme={theme}>
      <div className={styles.leftPanel}>
        <header className={styles.topBar}>
          <a href="/login" className={styles.brandLogo}>
            <div className={styles.logoIconWrapper} aria-hidden="true">
              <Shield size={19} />
            </div>
            <span className={styles.brandTitle}>{t.brandName}</span>
          </a>

          <div className={styles.topBarActions}>
            <button
              type="button"
              className={styles.mobileLangBtn}
              onClick={toggleLanguage}
              title={t.switchLanguage}
              aria-label={t.switchLanguage}
            >
              <Globe size={15} aria-hidden="true" />
              <span>{t.langLabel}</span>
            </button>

            <button
              type="button"
              className={styles.themeToggleBtn}
              onClick={handleToggleTheme}
              title={
                theme === "dark"
                  ? vi
                    ? "Chuyển sang giao diện sáng"
                    : "Switch to light theme"
                  : vi
                    ? "Chuyển sang giao diện tối"
                    : "Switch to dark theme"
              }
              aria-label={theme === "dark" ? t.themeLight : t.themeDark}
            >
              {theme === "dark" ? (
                <Sun size={15} color="#eda765" aria-hidden="true" />
              ) : (
                <Moon size={15} color="#7c3aed" aria-hidden="true" />
              )}
              <span>{theme === "dark" ? t.themeLight : t.themeDark}</span>
            </button>
          </div>
        </header>

        <main className={styles.mainContent}>
          <h1 id="reset-password-heading" className={styles.heading}>
            {vi ? "Đặt lại mật khẩu" : "Reset password"}
          </h1>

          {isCompleted ? (
            <div className={styles.noticeBanner} role="status">
              <CheckCircle2
                size={16}
                className={styles.bannerIcon}
                aria-hidden="true"
              />
              <div>
                <strong>
                  {vi
                    ? "Đặt lại mật khẩu thành công"
                    : "Password reset completed"}
                </strong>
                <p className={styles.fieldHint} style={{ marginTop: 6 }}>
                  {vi
                    ? "Mật khẩu mới đã được lưu và các phiên đăng nhập cũ của tài khoản đã bị thu hồi. Vui lòng đăng nhập lại bằng mật khẩu mới tại đúng địa chỉ đăng nhập đã được cấp cho doanh nghiệp của bạn (hoặc cổng quản trị nền tảng)."
                    : "Your new password is saved and all previous active sessions have been revoked. Sign in again with your new password at the login address issued for your enterprise (or the platform admin portal)."}
                </p>
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 10 }}>
                  <a href="/login" style={{ color: "var(--security-blue)", fontWeight: 600 }}>
                    {vi ? "Đăng nhập Doanh nghiệp" : "Enterprise sign in"}
                  </a>
                  <a href="/platform/login" style={{ color: "var(--security-blue)", fontWeight: 600 }}>
                    {vi ? "Đăng nhập Nền tảng" : "Platform sign in"}
                  </a>
                </div>
              </div>
            </div>
          ) : tokenChecked && !token ? (
            <div className={styles.errorAlert} role="alert">
              <AlertCircle
                size={16}
                className={styles.bannerIcon}
                aria-hidden="true"
              />
              <div>
                <strong>
                  {vi
                    ? "Liên kết đặt lại mật khẩu không hợp lệ"
                    : "Invalid password-reset link"}
                </strong>
                <p style={{ margin: "6px 0 0" }}>
                  {vi
                    ? "Không tìm thấy mã đặt lại mật khẩu hợp lệ trong liên kết. Hãy mở lại liên kết từ email hoặc gửi yêu cầu quên mật khẩu mới."
                    : "No valid recovery token was found in this link. Open the link from your email again or request a new reset link."}
                </p>
              </div>
            </div>
          ) : (
            <form
              className={styles.form}
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
            >
              <p className={styles.fieldHint}>
                {vi
                  ? "Nhập mật khẩu mới cho tài khoản FraudGuard của bạn. Sau khi hoàn tất, toàn bộ phiên đăng nhập trước đó sẽ bị thu hồi."
                  : "Enter a new password for your FraudGuard account. All previous active sessions will be revoked upon completion."}
              </p>

              {formError && (
                <div className={styles.errorAlert} role="alert">
                  <AlertCircle
                    size={16}
                    className={styles.bannerIcon}
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <div className={styles.formGroup}>
                <label className={styles.label} htmlFor="reset-new-password">
                  {setupCopy.newPasswordLabel}
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="reset-new-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    className={`${styles.input} ${styles.inputWithIcon}`}
                    placeholder={setupCopy.newPasswordPlaceholder}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          password: undefined,
                        }));
                      }
                    }}
                    autoComplete="new-password"
                    maxLength={72}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password
                        ? "reset-password-error"
                        : "reset-password-hint"
                    }
                    required
                  />
                  <button
                    type="button"
                    className={styles.togglePasswordBtn}
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? loginCopy.hidePasswordAria
                        : loginCopy.showPasswordAria
                    }
                    title={
                      showPassword
                        ? loginCopy.hidePasswordAria
                        : loginCopy.showPasswordAria
                    }
                  >
                    {showPassword ? (
                      <EyeOff size={16} aria-hidden="true" />
                    ) : (
                      <Eye size={16} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.password ? (
                  <p
                    id="reset-password-error"
                    className={styles.fieldError}
                    role="alert"
                  >
                    {fieldErrors.password}
                  </p>
                ) : (
                  <p id="reset-password-hint" className={styles.fieldHint}>
                    {setupCopy.passwordHint}
                  </p>
                )}
              </div>

              <div className={styles.formGroup}>
                <label
                  className={styles.label}
                  htmlFor="reset-confirm-password"
                >
                  {setupCopy.confirmPasswordLabel}
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="reset-confirm-password"
                    name="confirmation"
                    type={showConfirmation ? "text" : "password"}
                    className={`${styles.input} ${styles.inputWithIcon}`}
                    placeholder={setupCopy.confirmPasswordPlaceholder}
                    value={confirmation}
                    onChange={(e) => {
                      setConfirmation(e.target.value);
                      if (fieldErrors.confirmation) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          confirmation: undefined,
                        }));
                      }
                    }}
                    autoComplete="new-password"
                    maxLength={72}
                    aria-invalid={Boolean(fieldErrors.confirmation)}
                    aria-describedby={
                      fieldErrors.confirmation
                        ? "reset-confirmation-error"
                        : undefined
                    }
                    required
                  />
                  <button
                    type="button"
                    className={styles.togglePasswordBtn}
                    onClick={() => setShowConfirmation((prev) => !prev)}
                    aria-label={
                      showConfirmation
                        ? loginCopy.hidePasswordAria
                        : loginCopy.showPasswordAria
                    }
                    title={
                      showConfirmation
                        ? loginCopy.hidePasswordAria
                        : loginCopy.showPasswordAria
                    }
                  >
                    {showConfirmation ? (
                      <EyeOff size={16} aria-hidden="true" />
                    ) : (
                      <Eye size={16} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {fieldErrors.confirmation && (
                  <p
                    id="reset-confirmation-error"
                    className={styles.fieldError}
                    role="alert"
                  >
                    {fieldErrors.confirmation}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className={styles.signInBtn}
                disabled={isSubmitting || !token}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <div className={styles.spinner} aria-hidden="true" />
                    <span>
                      {vi ? "Đang đặt lại mật khẩu..." : "Resetting password..."}
                    </span>
                  </>
                ) : (
                  <span>{vi ? "Xác nhận đặt lại mật khẩu" : "Reset password"}</span>
                )}
              </button>
            </form>
          )}
        </main>

        <footer className={styles.leftFooter}>{loginCopy.footerNote}</footer>
      </div>

      <aside className={styles.rightPanel} aria-labelledby="reset-hero-title">
        <div className={styles.rightTopBar}>
          <button
            type="button"
            className={styles.rightLangBtn}
            onClick={toggleLanguage}
            aria-label={t.switchLanguage}
          >
            <Globe size={15} /> {vi ? "Tiếng Việt" : "English"}{" "}
            <ChevronDown size={14} />
          </button>
        </div>
        <div className={styles.heroContent}>
          <div className={styles.heroEyebrow}>FraudGuard Connect 2026</div>
          <h2 id="reset-hero-title" className={styles.heroTitle}>
            Where Enterprise &amp; SME Fraud Defense Connects.
          </h2>
          <p className={styles.heroSubtitle}>{loginCopy.enterpriseHeroSubtitle}</p>
        </div>
      </aside>
    </div>
  );
}

export function ResetPasswordPage(props: ResetPasswordPageProps) {
  return (
    <LanguageProvider>
      <ResetPasswordPageContent {...props} />
    </LanguageProvider>
  );
}
