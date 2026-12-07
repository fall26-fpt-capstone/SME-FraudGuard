"use client";

import type { MouseEventHandler, Ref } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import styles from "./SecurityDashboard.module.css";

export interface DetailActionProps {
  readonly ref?: Ref<HTMLButtonElement | HTMLAnchorElement>;
  readonly ariaLabel?: string;
  readonly title?: string;
  readonly ariaHasPopup?: "dialog" | "menu" | "listbox" | "tree" | "grid" | boolean;
  readonly disabled?: boolean;
  readonly href?: string;
  readonly className?: string;
  readonly onClick?: MouseEventHandler<HTMLButtonElement | HTMLAnchorElement>;
}

export function DetailAction({
  ref,
  ariaLabel,
  title,
  ariaHasPopup,
  disabled = false,
  href,
  className,
  onClick,
}: DetailActionProps) {
  const { language } = useLanguage();
  const label = language === "vi" ? "Chi tiết" : "Details";
  const resolvedClassName = className ?? styles.detailActionTrigger;

  const content = (
    <span className={styles.detailActionCue} aria-hidden="true">
      <span>{label}</span>
      <ChevronRight size={13} />
    </span>
  );

  if (href) {
    return (
      <Link
        ref={ref as Ref<HTMLAnchorElement>}
        href={href}
        className={resolvedClassName}
        aria-label={ariaLabel ?? label}
        title={title}
        onClick={onClick}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type="button"
      className={resolvedClassName}
      aria-label={ariaLabel ?? label}
      aria-haspopup={ariaHasPopup}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      {content}
    </button>
  );
}
