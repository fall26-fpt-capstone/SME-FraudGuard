export interface PublicConsultationPayload {
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly website: string | null;
  readonly message: string;
}

export interface ConsultationReceipt {
  readonly id: string;
  readonly status: 'PENDING';
  readonly createdAt: string;
}

export interface PublicConsultationBridgeResult {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:8080';
const UPSTREAM_PATH = '/api/v1/consultation-requests';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9\s().-]{6,24}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

const ALLOWED_KEYS = new Set([
  'enterpriseName',
  'contactName',
  'contactEmail',
  'contactPhone',
  'website',
  'message',
]);

function isValidOptionalWebsite(raw: string): boolean {
  if (/\s/.test(raw)) return false;
  let candidate = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      if (parsed.username || parsed.password) return false;
      candidate = parsed.hostname;
    } catch {
      return false;
    }
  } else if (raw.includes('://')) {
    return false;
  } else {
    const slashIdx = raw.indexOf('/');
    candidate = slashIdx >= 0 ? raw.slice(0, slashIdx) : raw;
  }
  return DOMAIN_RE.test(candidate);
}

export function resolveLandingBackendBaseUrl(
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const configured = env.FRAUDGUARD_BACKEND_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_BACKEND_URL;
  return base.replace(/\/+$/, '');
}

export function parseConsultationReceipt(value: unknown): ConsultationReceipt | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.id !== 'string' ||
    !UUID_RE.test(record.id.trim()) ||
    record.status !== 'PENDING' ||
    typeof record.createdAt !== 'string' ||
    !record.createdAt.trim() ||
    !Number.isFinite(Date.parse(record.createdAt))
  ) {
    return null;
  }
  return {
    id: record.id.trim(),
    status: 'PENDING',
    createdAt: record.createdAt,
  };
}

function readOptionalString(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === undefined || value === null) {
    return { ok: true, value: null };
  }
  if (typeof value !== 'string') {
    return { ok: false };
  }
  const trimmed = value.trim();
  return { ok: true, value: trimmed.length > 0 ? trimmed : null };
}

export function validatePublicConsultationBody(
  body: unknown,
): { ok: true; payload: PublicConsultationPayload } | { ok: false; detail: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, detail: 'Dữ liệu yêu cầu tư vấn không hợp lệ.' };
  }
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_KEYS.has(key)) {
      return { ok: false, detail: `Trường không được hỗ trợ: ${key}.` };
    }
  }

  if (typeof record.enterpriseName !== 'string' || typeof record.contactName !== 'string' || typeof record.message !== 'string') {
    return { ok: false, detail: 'Thiếu thông tin bắt buộc trong yêu cầu tư vấn.' };
  }

  const enterpriseName = record.enterpriseName.trim();
  const contactName = record.contactName.trim();
  const message = record.message.trim();

  if (!enterpriseName || enterpriseName.length > 255) {
    return { ok: false, detail: 'Tên doanh nghiệp không hợp lệ.' };
  }
  if (!contactName || contactName.length > 120) {
    return { ok: false, detail: 'Họ tên người liên hệ không hợp lệ.' };
  }
  if (!message || message.length > 2000) {
    return { ok: false, detail: 'Nội dung cần tư vấn không hợp lệ.' };
  }

  const emailRes = readOptionalString(record.contactEmail);
  const phoneRes = readOptionalString(record.contactPhone);
  const websiteRes = readOptionalString(record.website);
  if (!emailRes.ok || !phoneRes.ok || !websiteRes.ok) {
    return { ok: false, detail: 'Định dạng thông tin liên hệ không hợp lệ.' };
  }

  const contactEmail = emailRes.value;
  const contactPhone = phoneRes.value;
  const website = websiteRes.value;

  if (!contactEmail && !contactPhone) {
    return { ok: false, detail: 'Cần cung cấp ít nhất email hoặc số điện thoại liên hệ.' };
  }
  if (
    contactEmail &&
    (contactEmail.length > 254 ||
      !EMAIL_RE.test(contactEmail) ||
      contactEmail.includes('..') ||
      contactEmail.endsWith('.'))
  ) {
    return { ok: false, detail: 'Email liên hệ không đúng định dạng.' };
  }
  if (contactPhone) {
    const digitsOnly = contactPhone.replace(/\D/g, '');
    if (
      contactPhone.length > 40 ||
      !PHONE_RE.test(contactPhone) ||
      digitsOnly.length < 8 ||
      digitsOnly.length > 15
    ) {
      return { ok: false, detail: 'Số điện thoại liên hệ không hợp lệ.' };
    }
  }
  if (website && (website.length > 255 || !isValidOptionalWebsite(website))) {
    return { ok: false, detail: 'Website doanh nghiệp không hợp lệ.' };
  }

  return {
    ok: true,
    payload: {
      enterpriseName,
      contactName,
      contactEmail,
      contactPhone,
      website,
      message,
    },
  };
}

function extractErrorDetail(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  for (const key of ['detail', 'message', 'error']) {
    if (typeof record[key] === 'string' && record[key].trim().length > 0) {
      return record[key].trim();
    }
  }
  return null;
}

export async function handlePublicConsultationPostBridgeRequest(options: {
  readonly readBodyText: () => Promise<string>;
  readonly fetchImpl?: typeof fetch;
  readonly backendBaseUrl?: string;
}): Promise<PublicConsultationBridgeResult> {
  let rawText: string;
  try {
    rawText = await options.readBodyText();
  } catch {
    return {
      status: 400,
      body: { code: 'VALIDATION_ERROR', detail: 'Không đọc được nội dung yêu cầu.' },
    };
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return {
      status: 400,
      body: { code: 'VALIDATION_ERROR', detail: 'Định dạng JSON không hợp lệ.' },
    };
  }

  const validated = validatePublicConsultationBody(parsedBody);
  if (!validated.ok) {
    return {
      status: 400,
      body: { code: 'VALIDATION_ERROR', detail: validated.detail },
    };
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const baseUrl = (options.backendBaseUrl ?? resolveLandingBackendBaseUrl()).replace(/\/+$/, '');

  let upstream: Response;
  try {
    upstream = await fetchFn(`${baseUrl}${UPSTREAM_PATH}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(validated.payload),
      cache: 'no-store',
    });
  } catch {
    return {
      status: 503,
      body: {
        code: 'UPSTREAM_UNAVAILABLE',
        detail: 'Chưa xác nhận được kết quả gửi yêu cầu tư vấn.',
      },
    };
  }

  let upstreamJson: unknown = null;
  try {
    const text = await upstream.text();
    if (text.trim().length > 0) {
      upstreamJson = JSON.parse(text);
    }
  } catch {
    upstreamJson = null;
  }

  if (upstream.status === 201) {
    const receipt = parseConsultationReceipt(upstreamJson);
    if (!receipt) {
      return {
        status: 502,
        body: {
          code: 'UPSTREAM_ERROR',
          detail: 'Chưa xác nhận được kết quả gửi yêu cầu tư vấn.',
        },
      };
    }
    return {
      status: 201,
      body: {
        id: receipt.id,
        status: receipt.status,
        createdAt: receipt.createdAt,
      },
    };
  }

  if (upstream.status === 400) {
    return {
      status: 400,
      body: {
        code: 'VALIDATION_ERROR',
        detail:
          extractErrorDetail(upstreamJson) ??
          'Thông tin yêu cầu tư vấn chưa hợp lệ. Vui lòng kiểm tra lại.',
      },
    };
  }

  const mappedStatus =
    upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502;
  return {
    status: mappedStatus,
    body: {
      code: 'UPSTREAM_ERROR',
      detail: 'Chưa xác nhận được kết quả gửi yêu cầu tư vấn.',
    },
  };
}
