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
  type AccountSetupResult,
  type SetupPasswordValidationCode,
  completeAccountSetup,
  extractSetupTokenFromHash,
  isValidSetupToken,
  validateAccountSetupInput,
} from "@/services/auth";
import { readPreferredTheme, writePreferredTheme } from "@/utils/auth";
import { buildEnterpriseLoginUrl } from "@/utils/enterprise-login-url";
import styles from "./Login.module.css";

export interface SetupPasswordPageProps {
  readonly enterpriseDomain?: string | null;
  readonly initialToken?: string | null;
  readonly submitSetup?: (payload: {
    readonly token: string;
    readonly password: string;
    readonly confirmation: string;
  }) => Promise<AccountSetupResult | void>;
}

export function SetupPasswordPageContent({
  enterpriseDomain,
  initialToken,
  submitSetup = completeAccountSetup,
}: SetupPasswordPageProps) {
  const { language, toggleLanguage, t } = useLanguage();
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
  const [loginUrl, setLoginUrl] = useState<string | null>(null);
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
        return setupCopy.invalidTokenDesc;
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
      if (validation.field === "token") {
        setToken(null);
        setFormError(setupCopy.invalidTokenDesc);
        return;
      }
      setFieldErrors({
        [validation.field]: mapValidationMessage(validation.code),
      });
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await submitSetup(validation.payload);
      if (result) {
        setLoginUrl(result.workspaceKey === null
          ? "/platform/login"
          : buildEnterpriseLoginUrl({
              workspaceKey: result.workspaceKey,
              enterpriseDomain,
              currentOrigin: window.location.origin,
            }));
      }
      tokenRef.current = null;
      setPassword("");
      setConfirmation("");
      setIsCompleted(true);
    } catch (err) {
      const authErr =
        err instanceof AuthServiceError ||
        (err &&
          typeof err === "object" &&
          (err as { name?: unknown }).name === "AuthServiceError" &&
          typeof (err as { code?: unknown }).code === "string")
          ? (err as AuthServiceError)
          : null;
      if (authErr) {
        if (authErr.code === "CSRF_REJECTED") {
          setFormError(setupCopy.errors.csrfRejected);
        } else if (authErr.code === "BACKEND_UNAVAILABLE" || authErr.status >= 500) {
          setFormError(setupCopy.errors.networkUnavailable);
        } else {
          setFormError(setupCopy.errors.invalidOrExpiredRequest);
        }
      } else {
        setFormError(setupCopy.errors.networkUnavailable);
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
          <div className={styles.brandLogo}>
            <div className={styles.logoIconWrapper} aria-hidden="true">
              <Shield size={19} />
            </div>
            <span className={styles.brandTitle}>{t.brandName}</span>
          </div>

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
          <h1 id="setup-password-heading" className={styles.heading}>
            {setupCopy.title}
          </h1>

          {isCompleted ? (
            <>
            <div className={styles.noticeBanner} role="status">
              <CheckCircle2
                size={16}
                className={styles.bannerIcon}
                aria-hidden="true"
              />
              <div>
                <strong>{setupCopy.successTitle}</strong>
                <p className={styles.fieldHint} style={{ marginTop: "6px" }}>
                  {setupCopy.successDesc}
                </p>
              </div>
            </div>
            {loginUrl ? (
              <a href={loginUrl} className={styles.signInBtn}>
                {language === "vi" ? "Đến trang đăng nhập" : "Go to sign in"}
              </a>
            ) : null}
            </>
          ) : tokenChecked && !token ? (
            <div className={styles.errorAlert} role="alert">
              <AlertCircle
                size={16}
                className={styles.bannerIcon}
                aria-hidden="true"
              />
              <div>
                <strong>{setupCopy.invalidTokenTitle}</strong>
                <p style={{ margin: "6px 0 0" }}>{setupCopy.invalidTokenDesc}</p>
              </div>
            </div>
          ) : (
            <form
              className={styles.form}
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
            >
              <p className={styles.fieldHint}>{setupCopy.subtitle}</p>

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
                <label className={styles.label} htmlFor="setup-new-password">
                  {setupCopy.newPasswordLabel}
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="setup-new-password"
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
                    disabled={isSubmitting}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={
                      fieldErrors.password
                        ? "setup-password-error"
                        : "setup-password-hint"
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
                    id="setup-password-error"
                    className={styles.fieldError}
                    role="alert"
                  >
                    {fieldErrors.password}
                  </p>
                ) : (
                  <p id="setup-password-hint" className={styles.fieldHint}>
                    {setupCopy.passwordHint}
                  </p>
                )}
              </div>

              <div className={styles.formGroup}>
                <label
                  className={styles.label}
                  htmlFor="setup-confirm-password"
                >
                  {setupCopy.confirmPasswordLabel}
                </label>
                <div className={styles.inputWrapper}>
                  <input
                    id="setup-confirm-password"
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
                    disabled={isSubmitting}
                    aria-invalid={Boolean(fieldErrors.confirmation)}
                    aria-describedby={
                      fieldErrors.confirmation
                        ? "setup-confirmation-error"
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
                    id="setup-confirmation-error"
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
                disabled={isSubmitting}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <div className={styles.spinner} aria-hidden="true" />
                    <span>{setupCopy.submittingBtn}</span>
                  </>
                ) : (
                  <span>{setupCopy.submitBtn}</span>
                )}
              </button>
            </form>
          )}
        </main>

        <footer className={styles.leftFooter}>{loginCopy.footerNote}</footer>
      </div>

      <aside className={styles.rightPanel} aria-labelledby="setup-hero-title">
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
          <h2 id="setup-hero-title" className={styles.heroTitle}>
            Where Enterprise &amp; SME Fraud Defense Connects.
          </h2>
          <p className={styles.heroSubtitle}>{loginCopy.enterpriseHeroSubtitle}</p>
        </div>
      </aside>
    </div>
  );
}

export function SetupPasswordPage(props: SetupPasswordPageProps) {
  return (
    <LanguageProvider>
      <SetupPasswordPageContent {...props} />
    </LanguageProvider>
  );
}
