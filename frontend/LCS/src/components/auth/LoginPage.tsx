"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Shield,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Globe,
  AlertCircle,
  Info,
  ChevronDown,
  ExternalLink,
} from "lucide-react";
import type { AuthPortal, LoginNoticeReason } from "@/types/auth";
import {
  buildLoginRequestPayload,
  readPreferredTheme,
  resolveLoginPathForPortal,
  writePreferredTheme,
  type LoginValidationErrorCode,
} from "@/utils/auth";
import {
  AuthServiceError,
  fetchCurrentSession,
  loginWithCredentials,
  logoutCurrentSession,
  requestPasswordReset,
} from "@/services/auth";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { ToastProvider } from "@/context/ToastProvider";
import styles from "./Login.module.css";

export type { LoginNoticeReason } from "@/types/auth";

export interface LoginPageProps {
  readonly portal?: AuthPortal;
  readonly initialReason?: LoginNoticeReason;
  readonly skipInitialSessionCheck?: boolean;
  readonly submitForgotPassword?: (payload: {
    readonly loginName: string;
    readonly portal: AuthPortal;
  }) => Promise<{ readonly message: string }>;
}

export function LoginPageContent({
  portal = "ENTERPRISE",
  initialReason,
  skipInitialSessionCheck = false,
  submitForgotPassword = requestPasswordReset,
}: LoginPageProps) {
  const router = useRouter();
  const { language, toggleLanguage, t } = useLanguage();

  // Portal is strictly fixed by the owning route (/login vs /platform/login).
  const fixedPortal: AuthPortal = portal === "PLATFORM" ? "PLATFORM" : "ENTERPRISE";
  const isEnterprise = fixedPortal === "ENTERPRISE";

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isCheckingSession, setIsCheckingSession] = useState(!skipInitialSessionCheck);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    loginName?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState("");
  const submittedRef = useRef(false);

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryLoginName, setRecoveryLoginName] = useState("");
  const [recoveryFieldError, setRecoveryFieldError] = useState("");
  const [recoveryError, setRecoveryError] = useState("");
  const [recoverySuccess, setRecoverySuccess] = useState(false);
  const [isRecoverySubmitting, setIsRecoverySubmitting] = useState(false);
  const recoverySubmittingRef = useRef(false);

  useEffect(() => {
    setTheme(readPreferredTheme());
  }, []);

  useEffect(() => {
    if (skipInitialSessionCheck) {
      setIsCheckingSession(false);
      return;
    }

    const controller = new AbortController();

    if (initialReason === "session_expired") {
      const finishSessionCheck = () => {
        if (!controller.signal.aborted) {
          setIsCheckingSession(false);
        }
      };
      void logoutCurrentSession({ signal: controller.signal }).then(
        finishSessionCheck,
        finishSessionCheck,
      );
      return () => controller.abort();
    }

    fetchCurrentSession({ signal: controller.signal })
      .then(() => {
        if (!controller.signal.aborted && !submittedRef.current) {
          router.replace("/fraud");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setIsCheckingSession(false);
        }
      });

    return () => controller.abort();
  }, [initialReason, router, skipInitialSessionCheck]);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      writePreferredTheme(next);
      return next;
    });
  };

  const mapFieldValidationMessage = (code: LoginValidationErrorCode): string => {
    const errors = t.auth.login.errors;
    switch (code) {
      case "LOGIN_REQUIRED":
        return errors.loginRequired;
      case "LOGIN_TOO_LONG":
        return errors.loginTooLong;
      case "PASSWORD_REQUIRED":
        return errors.passwordRequired;
      case "PASSWORD_TOO_LONG":
        return errors.passwordTooLong;
      default:
        return errors.validationError;
    }
  };

  const mapServiceErrorMessage = (error: unknown): string => {
    const errors = t.auth.login.errors;
    if (error instanceof AuthServiceError) {
      switch (error.code) {
        case "INVALID_CREDENTIALS":
          return errors.invalidCredentials;
        case "BACKEND_UNAVAILABLE":
          return errors.backendUnavailable;
        case "CSRF_REJECTED":
          return errors.csrfRejected;
        case "VALIDATION_ERROR":
          return error.detail === "ENTERPRISE_ADDRESS_REQUIRED" ? errors.enterpriseAddressRequired : errors.validationError;
        default:
          return errors.unexpectedError;
      }
    }
    return errors.unexpectedError;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setFieldErrors({});
    setFormError("");

    const validation = buildLoginRequestPayload({
      loginName,
      password,
      portal: fixedPortal,
    });

    if (!validation.ok) {
      const msg = mapFieldValidationMessage(validation.code);
      if (
        validation.field === "loginName" ||
        validation.field === "password"
      ) {
        setFieldErrors({ [validation.field]: msg });
      } else {
        setFormError(msg);
      }
      return;
    }

    submittedRef.current = true;
    setIsSubmitting(true);

    try {
      await loginWithCredentials(validation.payload);
      setPassword("");
      router.replace("/fraud");
    } catch (err) {
      submittedRef.current = false;
      setFormError(mapServiceErrorMessage(err));
      setIsSubmitting(false);
    }
  };

  const noticeConfig = (() => {
    if (!initialReason || formError) return null;
    const notices = t.auth.login.notices;
    switch (initialReason) {
      case "auth_required":
        return { tone: "info" as const, text: notices.authRequired };
      case "session_expired":
        return { tone: "warning" as const, text: notices.sessionExpired };
      case "signed_out":
        return { tone: "info" as const, text: notices.signedOut };
      case "logout_expired":
        return { tone: "info" as const, text: notices.logoutExpiredToken };
      case "logout_unconfirmed":
        return { tone: "warning" as const, text: notices.logoutUnconfirmed };
      default:
        return null;
    }
  })();

  const handleOpenRecovery = () => {
    setRecoveryLoginName((prev) => prev || loginName.trim());
    setRecoveryFieldError("");
    setRecoveryError("");
    setRecoverySuccess(false);
    setRecoveryMode(true);
  };

  const handleBackToLogin = () => {
    if (recoverySubmittingRef.current) return;
    setRecoveryMode(false);
    setRecoveryFieldError("");
    setRecoveryError("");
    setRecoverySuccess(false);
  };

  const handleRecoverySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (recoverySubmittingRef.current) return;
    setRecoveryFieldError("");
    setRecoveryError("");

    const trimmed = recoveryLoginName.trim();
    if (!trimmed) {
      setRecoveryFieldError(
        language === "vi"
          ? "Vui lòng nhập tên đăng nhập."
          : "Please enter your login name.",
      );
      return;
    }
    if (trimmed.length > 128) {
      setRecoveryFieldError(
        language === "vi"
          ? "Tên đăng nhập không được vượt quá 128 ký tự."
          : "Login name cannot exceed 128 characters.",
      );
      return;
    }

    recoverySubmittingRef.current = true;
    setIsRecoverySubmitting(true);
    try {
      await submitForgotPassword({
        loginName: trimmed,
        portal: fixedPortal,
      });
      setRecoverySuccess(true);
    } catch (err) {
      if (err instanceof AuthServiceError) {
        if (err.detail === "ENTERPRISE_ADDRESS_REQUIRED") {
          setRecoveryError(loginCopy.errors.enterpriseAddressRequired);
        } else if (err.code === "BACKEND_UNAVAILABLE" || err.status >= 500) {
          setRecoveryError(
            language === "vi"
              ? "Không thể kết nối tới máy chủ khôi phục mật khẩu. Yêu cầu chưa được tiếp nhận; vui lòng thử lại sau."
              : "Unable to reach the password recovery service. Your request has not been accepted; please try again.",
          );
        } else {
          setRecoveryError(
            language === "vi"
              ? "Không thể gửi yêu cầu khôi phục mật khẩu. Vui lòng kiểm tra tên đăng nhập và thử lại."
              : "Unable to submit password recovery request. Please check your login name and try again.",
          );
        }
      } else {
        setRecoveryError(
          language === "vi"
            ? "Mất kết nối tới máy chủ. Yêu cầu chưa được tiếp nhận."
            : "Connection error. Request was not accepted.",
        );
      }
    } finally {
      recoverySubmittingRef.current = false;
      setIsRecoverySubmitting(false);
    }
  };

  const loginCopy = t.auth.login;
  const headingText = recoveryMode
    ? language === "vi"
      ? isEnterprise
        ? "Quên mật khẩu doanh nghiệp"
        : "Quên mật khẩu nền tảng"
      : isEnterprise
        ? "Enterprise password recovery"
        : "Platform password recovery"
    : isEnterprise
      ? loginCopy.enterpriseHeading
      : loginCopy.platformHeading;
  const loginPlaceholder = isEnterprise
    ? loginCopy.enterpriseLoginPlaceholder
    : loginCopy.platformLoginPlaceholder;
  const heroSubtitleText = isEnterprise
    ? loginCopy.enterpriseHeroSubtitle
    : loginCopy.platformHeroSubtitle;

  return (
    <div className={styles.wrapper} data-theme={theme}>
      <div className={styles.leftPanel}>
        <header className={styles.topBar}>
          <a href={resolveLoginPathForPortal(fixedPortal)} className={styles.brandLogo}>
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
                  ? language === "vi"
                    ? "Chuyển sang giao diện sáng"
                    : "Switch to light theme"
                  : language === "vi"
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
          <h1 className={styles.heading}>{headingText}</h1>

          {noticeConfig && (
            <div
              className={
                noticeConfig.tone === "warning"
                  ? styles.warningBanner
                  : styles.noticeBanner
              }
              role="status"
            >
              <Info size={16} className={styles.bannerIcon} aria-hidden="true" />
              <span>{noticeConfig.text}</span>
            </div>
          )}

          {formError && (
            <div className={styles.errorAlert} role="alert">
              <AlertCircle size={16} className={styles.bannerIcon} aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {isCheckingSession && (
            <div className={styles.noticeBanner} role="status" aria-live="polite">
              <span>{loginCopy.checkingSession}</span>
            </div>
          )}

          {recoveryMode ? (
            <form
              className={styles.form}
              onSubmit={(e) => void handleRecoverySubmit(e)}
              noValidate
            >
              <p className={styles.fieldHint}>
                {language === "vi"
                  ? isEnterprise
                    ? "Nhập tên đăng nhập doanh nghiệp tại địa chỉ không gian của bạn để nhận liên kết đặt lại mật khẩu qua email."
                    : "Nhập tên đăng nhập quản trị nền tảng để nhận liên kết đặt lại mật khẩu qua email."
                  : isEnterprise
                    ? "Enter your enterprise login name on your workspace address to receive a password-reset link via email."
                    : "Enter your platform admin login name to receive a password-reset link via email."}
              </p>

              {recoverySuccess ? (
                <div className={styles.noticeBanner} role="status">
                  <Info size={16} className={styles.bannerIcon} aria-hidden="true" />
                  <span>
                    {language === "vi"
                      ? "Nếu tài khoản đủ điều kiện, liên kết đặt lại mật khẩu sẽ được gửi đến email đã đăng ký."
                      : "If the account is eligible, a password-reset link will be sent to its registered contact email."}
                  </span>
                </div>
              ) : null}

              {recoveryError ? (
                <div className={styles.errorAlert} role="alert">
                  <AlertCircle size={16} className={styles.bannerIcon} aria-hidden="true" />
                  <span>{recoveryError}</span>
                </div>
              ) : null}

              <div className={styles.formGroup}>
                <label className={styles.label} htmlFor="recovery-identifier">
                  {loginCopy.loginNameLabel}
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="recovery-identifier"
                    name="loginName"
                    type="text"
                    className={styles.input}
                    placeholder={loginPlaceholder}
                    value={recoveryLoginName}
                    onChange={(e) => {
                      setRecoveryLoginName(e.target.value);
                      if (recoveryFieldError) setRecoveryFieldError("");
                    }}
                    autoComplete="username"
                    maxLength={128}
                    aria-invalid={Boolean(recoveryFieldError)}
                    aria-describedby={
                      recoveryFieldError ? "recovery-identifier-error" : undefined
                    }
                    required
                  />
                </div>
                {recoveryFieldError ? (
                  <p id="recovery-identifier-error" className={styles.fieldError} role="alert">
                    {recoveryFieldError}
                  </p>
                ) : null}
              </div>

              <button
                type="submit"
                className={styles.signInBtn}
                disabled={isRecoverySubmitting}
                aria-busy={isRecoverySubmitting}
              >
                {isRecoverySubmitting ? (
                  <>
                    <div className={styles.spinner} aria-hidden="true" />
                    <span>
                      {language === "vi" ? "Đang gửi yêu cầu..." : "Sending request..."}
                    </span>
                  </>
                ) : (
                  <span>
                    {language === "vi" ? "Gửi liên kết đặt lại mật khẩu" : "Send reset link"}
                  </span>
                )}
              </button>

              <button
                type="button"
                className={styles.themeToggleBtn}
                style={{ width: "100%", justifyContent: "center", marginTop: 8 }}
                disabled={isRecoverySubmitting}
                onClick={handleBackToLogin}
              >
                {language === "vi" ? "Quay lại đăng nhập" : "Back to sign in"}
              </button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className={styles.form} noValidate>
            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="login-identifier">
                {loginCopy.loginNameLabel}
              </label>
              <div className={styles.inputWrapper}>
                <input
                  id="login-identifier"
                  name="loginName"
                  type="text"
                  className={styles.input}
                  placeholder={loginPlaceholder}
                  value={loginName}
                  onChange={(e) => {
                    setLoginName(e.target.value);
                    if (fieldErrors.loginName) {
                      setFieldErrors((prev) => ({ ...prev, loginName: undefined }));
                    }
                  }}
                  autoComplete="username"
                  maxLength={128}
                  aria-invalid={Boolean(fieldErrors.loginName)}
                  aria-describedby={
                    fieldErrors.loginName ? "login-identifier-error" : undefined
                  }
                  required
                />
              </div>
              {fieldErrors.loginName && (
                <p id="login-identifier-error" className={styles.fieldError} role="alert">
                  {fieldErrors.loginName}
                </p>
              )}
            </div>

            <div className={styles.formGroup}>
              <label className={styles.label} htmlFor="login-password">
                {loginCopy.passwordLabel}
              </label>
              <div className={styles.inputWrapper}>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  className={`${styles.input} ${styles.inputWithIcon}`}
                  placeholder={loginCopy.passwordPlaceholder}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  autoComplete="current-password"
                  maxLength={72}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={
                    fieldErrors.password ? "login-password-error" : undefined
                  }
                  required
                />
                <button
                  type="button"
                  className={styles.togglePasswordBtn}
                  onClick={() => setShowPassword((prev) => !prev)}
                  title={
                    showPassword
                      ? loginCopy.hidePasswordAria
                      : loginCopy.showPasswordAria
                  }
                  aria-label={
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
              {fieldErrors.password && (
                <p id="login-password-error" className={styles.fieldError} role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
              <button
                type="button"
                onClick={handleOpenRecovery}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  color: "var(--security-blue)",
                  fontSize: "0.875rem",
                  fontWeight: 500,
                }}
              >
                {language === "vi" ? "Quên mật khẩu?" : "Forgot password?"}
              </button>
            </div>

            <button
              type="submit"
              className={styles.signInBtn}
              disabled={isSubmitting}
              aria-busy={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <div className={styles.spinner} aria-hidden="true" />
                  <span>{loginCopy.submittingBtn}</span>
                </>
              ) : (
                <span>{loginCopy.submitBtn}</span>
              )}
            </button>
          </form>
          )}
        </main>

        <footer className={styles.leftFooter}>{loginCopy.footerNote}</footer>
      </div>

      <aside className={styles.rightPanel} aria-labelledby="login-hero-title">
        <div className={styles.rightTopBar}>
          <button
            type="button"
            className={styles.rightLangBtn}
            onClick={toggleLanguage}
            aria-label={t.switchLanguage}
          >
            <Globe size={15} /> {language === "vi" ? "Tiếng Việt" : "English"}{" "}
            <ChevronDown size={14} />
          </button>
        </div>
        <div className={styles.heroContent}>
          <div className={styles.heroEyebrow}>FraudGuard Connect 2026</div>
          <h2 id="login-hero-title" className={styles.heroTitle}>
            Where Enterprise &amp; SME Fraud Defense Connects.
          </h2>
          <p className={styles.heroSubtitle}>{heroSubtitleText}</p>
          <a className={styles.heroCtaBtn} href="#login-identifier">
            <ExternalLink size={14} /> {loginCopy.submitBtn}
          </a>
        </div>
      </aside>
    </div>
  );
}

export function LoginPage(props: LoginPageProps) {
  return (
    <LanguageProvider>
      <ToastProvider>
        <LoginPageContent {...props} />
      </ToastProvider>
    </LanguageProvider>
  );
}
