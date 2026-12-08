import type {
  PlatformDashboardEnterprises,
  PlatformDashboardGranularity,
  PlatformDashboardPeriod,
  PlatformDashboardQuery,
  PlatformDashboardRevenue,
  PlatformDashboardRevenuePoint,
  PlatformDashboardRevenueSource,
  PlatformDashboardSnapshot,
} from "@/types/platform-dashboard";

export const MAX_PLATFORM_DASHBOARD_DAYS = 366;
export const DEFAULT_PLATFORM_DASHBOARD_CURRENCY = "VND";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CURRENCY_RE = /^[A-Z]{3}$/;
const DECIMAL_STRING_RE = /^-?\d+(?:\.\d+)?$/;

export function isValidIsoCalendarDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCFullYear(year);
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function isoDateToUtcMs(isoDate: string): number {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return Number.NaN;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCFullYear(Number(match[1]));
  return dt.getTime();
}

export function addCalendarDays(isoDate: string, deltaDays: number): string {
  const ms = isoDateToUtcMs(isoDate);
  if (!Number.isFinite(ms)) return "";
  const dt = new Date(ms + deltaDays * 24 * 60 * 60 * 1000);
  const y = String(dt.getUTCFullYear()).padStart(4, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const fromMs = isoDateToUtcMs(fromIso);
  const toMs = isoDateToUtcMs(toIso);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return Number.NaN;
  return Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

export function getVietnamTodayIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value ?? "";
    const m = parts.find((p) => p.type === "month")?.value ?? "";
    const d = parts.find((p) => p.type === "day")?.value ?? "";
    const candidate = `${y}-${m}-${d}`;
    if (isValidIsoCalendarDate(candidate)) return candidate;
  } catch {
    // Fallback below using fixed UTC+7 offset (Vietnam has no DST).
  }
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = String(vn.getUTCFullYear()).padStart(4, "0");
  const m = String(vn.getUTCMonth() + 1).padStart(2, "0");
  const d = String(vn.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export type PlatformDashboardPreset = "7d" | "30d" | "this_month";

export function getDashboardPresetDates(
  preset: PlatformDashboardPreset,
  todayIso: string = getVietnamTodayIso(),
): {
  readonly startDate: string;
  readonly endDate: string;
  readonly granularity: PlatformDashboardGranularity;
} {
  if (preset === "7d") {
    return {
      startDate: addCalendarDays(todayIso, -6),
      endDate: todayIso,
      granularity: "DAY",
    };
  }
  if (preset === "30d") {
    return {
      startDate: addCalendarDays(todayIso, -29),
      endDate: todayIso,
      granularity: "DAY",
    };
  }
  // this_month: first day of current Vietnam calendar month through today inclusive
  const monthStart = `${todayIso.slice(0, 8)}01`;
  return {
    startDate: monthStart,
    endDate: todayIso,
    granularity: "DAY",
  };
}

export type DashboardRangeValidationResult =
  | {
      readonly ok: true;
      readonly query: PlatformDashboardQuery;
      readonly dayCount: number;
    }
  | {
      readonly ok: false;
      readonly reason:
        | "INVALID_DATE"
        | "ORDER"
        | "MAX_DAYS"
        | "PRECEDES_YEAR_1"
        | "INVALID_GRANULARITY"
        | "INVALID_CURRENCY";
    };

export function buildDashboardQueryFromInclusiveDates(
  startDate: string,
  endDateInclusive: string,
  granularity: PlatformDashboardGranularity,
  currency: string = DEFAULT_PLATFORM_DASHBOARD_CURRENCY,
): DashboardRangeValidationResult {
  const from = startDate.trim();
  const endInc = endDateInclusive.trim();
  const normCurrency = currency.trim().toUpperCase();
  if (!isValidIsoCalendarDate(from) || !isValidIsoCalendarDate(endInc)) {
    return { ok: false, reason: "INVALID_DATE" };
  }
  if (granularity !== "DAY" && granularity !== "MONTH") {
    return { ok: false, reason: "INVALID_GRANULARITY" };
  }
  if (!CURRENCY_RE.test(normCurrency)) {
    return { ok: false, reason: "INVALID_CURRENCY" };
  }
  const to = addCalendarDays(endInc, 1);
  if (!isValidIsoCalendarDate(to)) {
    return { ok: false, reason: "INVALID_DATE" };
  }
  const dayCount = diffCalendarDays(from, to);
  if (!Number.isFinite(dayCount) || dayCount <= 0) {
    return { ok: false, reason: "ORDER" };
  }
  if (dayCount > MAX_PLATFORM_DASHBOARD_DAYS) {
    return { ok: false, reason: "MAX_DAYS" };
  }
  const previousFrom = addCalendarDays(from, -dayCount);
  if (!isValidIsoCalendarDate(previousFrom)) {
    return { ok: false, reason: "PRECEDES_YEAR_1" };
  }
  return {
    ok: true,
    query: { from, to, granularity, currency: normCurrency },
    dayCount,
  };
}

export function validatePlatformDashboardQueryParams(url: URL):
  | { readonly ok: true; readonly path: string; readonly query: PlatformDashboardQuery }
  | { readonly ok: false; readonly detail: string } {
  const from = url.searchParams.get("from")?.trim() ?? "";
  const to = url.searchParams.get("to")?.trim() ?? "";
  const granularityRaw = (url.searchParams.get("granularity")?.trim() || "DAY").toUpperCase();
  const currency = (url.searchParams.get("currency")?.trim() || DEFAULT_PLATFORM_DASHBOARD_CURRENCY).toUpperCase();

  if (!isValidIsoCalendarDate(from) || !isValidIsoCalendarDate(to)) {
    return { ok: false, detail: "Use valid YYYY-MM-DD dates for from and to." };
  }
  if (granularityRaw !== "DAY" && granularityRaw !== "MONTH") {
    return { ok: false, detail: "granularity must be DAY or MONTH." };
  }
  if (!CURRENCY_RE.test(currency)) {
    return { ok: false, detail: "currency must be a three-letter uppercase code." };
  }
  const dayCount = diffCalendarDays(from, to);
  if (!Number.isFinite(dayCount) || dayCount < 1 || dayCount > MAX_PLATFORM_DASHBOARD_DAYS) {
    return {
      ok: false,
      detail: "Use [from,to) of 1 to 366 days and a three-letter uppercase currency.",
    };
  }
  const previousFrom = addCalendarDays(from, -dayCount);
  if (!isValidIsoCalendarDate(previousFrom)) {
    return { ok: false, detail: "Comparison period precedes year 1." };
  }
  const query: PlatformDashboardQuery = {
    from,
    to,
    granularity: granularityRaw,
    currency,
  };
  return {
    ok: true,
    query,
    path: `/api/v1/platform/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&granularity=${encodeURIComponent(granularityRaw)}&currency=${encodeURIComponent(currency)}`,
  };
}

export function isValidDecimalString(value: unknown): value is string {
  return typeof value === "string" && DECIMAL_STRING_RE.test(value.trim());
}

export function isDecimalZero(decimalStr: string): boolean {
  const trimmed = decimalStr.trim().replace(/^-/, "");
  return /^0+(?:\.0+)?$/.test(trimmed);
}

export function formatDecimalMoneyString(
  decimalStr: string,
  currency: string,
  vi: boolean,
): string {
  const trimmed = decimalStr.trim();
  if (!DECIMAL_STRING_RE.test(trimmed)) {
    return `${decimalStr} ${currency}`.trim();
  }
  const negative = trimmed.startsWith("-");
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [intPartRaw, fracPartRaw] = unsigned.split(".");
  const intPart = intPartRaw.replace(/^0+(?=\d)/, "");
  const groupSep = vi ? "." : ",";
  const decSep = vi ? "," : ".";
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, groupSep);
  const fracPart = fracPartRaw ? fracPartRaw.replace(/0+$/, "") : "";
  const formatted = `${negative ? "-" : ""}${groupedInt}${fracPart ? `${decSep}${fracPart}` : ""}`;
  return `${formatted} ${currency}`;
}

export function toSafeChartNumber(
  decimalStr: string,
): { readonly ok: true; readonly value: number } | { readonly ok: false } {
  const trimmed = decimalStr.trim();
  if (!DECIMAL_STRING_RE.test(trimmed)) return { ok: false };
  const digitsOnly = trimmed.replace(/^-/, "").replace(".", "").replace(/^0+/, "");
  if (digitsOnly.length > 15) {
    return { ok: false };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || Math.abs(num) > Number.MAX_SAFE_INTEGER) {
    return { ok: false };
  }
  return { ok: true, value: num };
}

export function formatVietnamCalendarDate(
  isoDate: string,
  granularity: PlatformDashboardGranularity,
  vi: boolean,
): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  if (granularity === "MONTH") {
    return vi ? `Th${Number(month)}/${year}` : `${year}-${month}`;
  }
  return vi ? `${day}/${month}/${year}` : `${year}-${month}-${day}`;
}

export function formatVietnamAxisDate(
  isoDate: string,
  granularity: PlatformDashboardGranularity,
  vi: boolean,
): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  if (granularity === "MONTH") {
    return vi ? `T${Number(month)}/${year.slice(2)}` : `${year.slice(2)}-${month}`;
  }
  return vi ? `${day}/${month}` : `${month}/${day}`;
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parsePlatformDashboardSnapshot(
  raw: unknown,
): PlatformDashboardSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(r.generatedAt)) ||
    typeof r.timezone !== "string" ||
    !r.timezone.trim() ||
    !isNonNegativeSafeInt(r.availableOffers)
  ) {
    return null;
  }

  const p = r.period as Record<string, unknown> | undefined;
  if (
    !p ||
    typeof p !== "object" ||
    typeof p.from !== "string" ||
    typeof p.to !== "string" ||
    typeof p.previousFrom !== "string" ||
    typeof p.previousTo !== "string" ||
    !isValidIsoCalendarDate(p.from) ||
    !isValidIsoCalendarDate(p.to) ||
    !isValidIsoCalendarDate(p.previousFrom) ||
    !isValidIsoCalendarDate(p.previousTo) ||
    (p.granularity !== "DAY" && p.granularity !== "MONTH")
  ) {
    return null;
  }
  const period: PlatformDashboardPeriod = {
    from: p.from,
    to: p.to,
    previousFrom: p.previousFrom,
    previousTo: p.previousTo,
    granularity: p.granularity,
  };

  const e = r.enterprises as Record<string, unknown> | undefined;
  if (
    !e ||
    typeof e !== "object" ||
    !isNonNegativeSafeInt(e.total) ||
    !isNonNegativeSafeInt(e.activated) ||
    !isNonNegativeSafeInt(e.onboarding) ||
    !isNonNegativeSafeInt(e.free) ||
    !isNonNegativeSafeInt(e.subscription) ||
    !isNonNegativeSafeInt(e.expiredSubscription)
  ) {
    return null;
  }
  const enterprises: PlatformDashboardEnterprises = {
    total: e.total,
    activated: e.activated,
    onboarding: e.onboarding,
    free: e.free,
    subscription: e.subscription,
    expiredSubscription: e.expiredSubscription,
  };

  const rev = r.revenue as Record<string, unknown> | undefined;
  if (
    !rev ||
    typeof rev !== "object" ||
    typeof rev.currency !== "string" ||
    !CURRENCY_RE.test(rev.currency) ||
    !isValidDecimalString(rev.recognizedAmount) ||
    !isNonNegativeSafeInt(rev.recognitionCount) ||
    !isValidDecimalString(rev.previousAmount) ||
    !(rev.changePercent === null || isValidDecimalString(rev.changePercent)) ||
    !Array.isArray(rev.sources) ||
    !Array.isArray(rev.series)
  ) {
    return null;
  }

  const sources: PlatformDashboardRevenueSource[] = [];
  for (const item of rev.sources) {
    if (!item || typeof item !== "object") return null;
    const s = item as Record<string, unknown>;
    if (
      typeof s.source !== "string" ||
      !s.source.trim() ||
      !isValidDecimalString(s.amount) ||
      !isNonNegativeSafeInt(s.recognitionCount)
    ) {
      return null;
    }
    sources.push({
      source: s.source,
      amount: s.amount.trim(),
      recognitionCount: s.recognitionCount,
    });
  }

  const series: PlatformDashboardRevenuePoint[] = [];
  for (const item of rev.series) {
    if (!item || typeof item !== "object") return null;
    const pt = item as Record<string, unknown>;
    if (
      typeof pt.date !== "string" ||
      !isValidIsoCalendarDate(pt.date) ||
      !isValidDecimalString(pt.amount) ||
      !isNonNegativeSafeInt(pt.recognitionCount)
    ) {
      return null;
    }
    series.push({
      date: pt.date,
      amount: pt.amount.trim(),
      recognitionCount: pt.recognitionCount,
    });
  }

  const revenue: PlatformDashboardRevenue = {
    currency: rev.currency,
    recognizedAmount: rev.recognizedAmount.trim(),
    recognitionCount: rev.recognitionCount,
    previousAmount: rev.previousAmount.trim(),
    changePercent: rev.changePercent === null ? null : rev.changePercent.trim(),
    sources,
    series,
  };

  return {
    generatedAt: r.generatedAt,
    timezone: r.timezone,
    period,
    enterprises,
    availableOffers: r.availableOffers,
    revenue,
  };
}

export async function fetchPlatformDashboard(
  query: PlatformDashboardQuery,
  options?: {
    readonly signal?: AbortSignal;
    readonly fetchImpl?: typeof fetch;
  },
): Promise<PlatformDashboardSnapshot> {
  const queryUrl = new URL(
    `http://localhost/api/platform/dashboard?from=${encodeURIComponent(query.from)}&to=${encodeURIComponent(query.to)}&granularity=${encodeURIComponent(query.granularity)}&currency=${encodeURIComponent(query.currency)}`,
  );
  const validated = validatePlatformDashboardQueryParams(queryUrl);
  if (!validated.ok) {
    throw new Error(validated.detail);
  }
  const fetchFn = options?.fetchImpl ?? fetch;
  const response = await fetchFn(
    `/api/platform/dashboard?from=${encodeURIComponent(validated.query.from)}&to=${encodeURIComponent(validated.query.to)}&granularity=${encodeURIComponent(validated.query.granularity)}&currency=${encodeURIComponent(validated.query.currency)}`,
    {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: options?.signal,
    },
  );
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
    const message =
      (typeof record?.detail === "string" && record.detail.trim()) ||
      (typeof record?.message === "string" && record.message.trim()) ||
      `Request failed (${response.status})`;
    const err = new Error(message) as Error & {
      name: string;
      status: number;
      code: string;
    };
    err.name = "WorkspaceServiceError";
    err.status = response.status;
    err.code =
      typeof record?.code === "string"
        ? record.code
        : response.status === 401
          ? "UNAUTHENTICATED"
          : response.status === 403
            ? "FORBIDDEN"
            : "UPSTREAM_ERROR";
    throw err;
  }
  const parsed = parsePlatformDashboardSnapshot(body);
  if (!parsed) {
    throw new Error("Invalid platform dashboard payload.");
  }
  return parsed;
}
