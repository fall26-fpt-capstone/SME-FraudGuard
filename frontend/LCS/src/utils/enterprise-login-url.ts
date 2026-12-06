const WORKSPACE_KEY_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const ENTERPRISE_DOMAIN_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export function normalizeEnterpriseDomain(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) {
    return null;
  }
  return ENTERPRISE_DOMAIN_PATTERN.test(trimmed) ? trimmed : null;
}

export function resolveConfiguredEnterpriseDomain(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const configured = env.FRAUDGUARD_ENTERPRISE_DOMAIN;
  if (configured !== undefined) {
    return normalizeEnterpriseDomain(configured);
  }
  return env.NODE_ENV === "production" ? null : "localhost";
}

export function buildEnterpriseLoginUrl(input: {
  readonly workspaceKey: string | null | undefined;
  readonly enterpriseDomain: string | null | undefined;
  readonly currentOrigin?: string | null;
}): string | null {
  const key =
    typeof input.workspaceKey === "string"
      ? input.workspaceKey.trim().toLowerCase()
      : "";
  if (!WORKSPACE_KEY_PATTERN.test(key)) {
    return null;
  }

  const domain = normalizeEnterpriseDomain(input.enterpriseDomain);
  if (!domain) {
    return null;
  }

  let protocol =
    domain === "localhost" || domain.endsWith(".localhost") ? "http:" : "https:";
  let port = "";

  if (typeof input.currentOrigin === "string" && input.currentOrigin.trim()) {
    try {
      const parsed = new URL(input.currentOrigin.trim());
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        protocol = parsed.protocol;
      }
      port = parsed.port;
    } catch {
      return null;
    }
  }

  const host = port ? `${key}.${domain}:${port}` : `${key}.${domain}`;
  return `${protocol}//${host}/login`;
}
