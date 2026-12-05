'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  parseConsultationReceipt,
  type ConsultationReceipt,
} from '../lib/consultation-api';
import s from './landing.module.css';

export const MAX_CONSULTATION_ENTERPRISE_LENGTH = 255;
export const MAX_CONSULTATION_CONTACT_NAME_LENGTH = 120;
export const MAX_CONSULTATION_EMAIL_LENGTH = 254;
export const MAX_CONSULTATION_PHONE_LENGTH = 40;
export const MAX_CONSULTATION_WEBSITE_LENGTH = 255;
export const MAX_CONSULTATION_MESSAGE_LENGTH = 2000;

export interface ConsultationFormDraft {
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly website: string;
  readonly message: string;
}

export interface ConsultationSubmitPayload {
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly website: string | null;
  readonly message: string;
}

export type ConsultationFieldKey = keyof ConsultationFormDraft;

export type ConsultationValidationResult =
  | { readonly ok: true; readonly payload: ConsultationSubmitPayload }
  | {
      readonly ok: false;
      readonly firstField: ConsultationFieldKey;
      readonly fieldErrors: Partial<Record<ConsultationFieldKey, string>>;
    };

const CONSULT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONSULT_PHONE_RE = /^\+?[0-9][0-9\s().-]{6,24}$/;
const CONSULT_DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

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
  return CONSULT_DOMAIN_RE.test(candidate);
}

export function validateConsultationInput(
  draft: ConsultationFormDraft,
): ConsultationValidationResult {
  const fieldErrors: Partial<Record<ConsultationFieldKey, string>> = {};

  const enterpriseName = draft.enterpriseName.trim();
  if (!enterpriseName) {
    fieldErrors.enterpriseName = 'Vui lòng nhập tên doanh nghiệp.';
  } else if (enterpriseName.length > MAX_CONSULTATION_ENTERPRISE_LENGTH) {
    fieldErrors.enterpriseName = 'Tên doanh nghiệp không vượt quá 255 ký tự.';
  }

  const contactName = draft.contactName.trim();
  if (!contactName) {
    fieldErrors.contactName = 'Vui lòng nhập họ tên người liên hệ.';
  } else if (contactName.length > MAX_CONSULTATION_CONTACT_NAME_LENGTH) {
    fieldErrors.contactName = 'Họ tên người liên hệ không vượt quá 120 ký tự.';
  }

  const contactEmail = draft.contactEmail.trim();
  const contactPhone = draft.contactPhone.trim();

  if (!contactEmail && !contactPhone) {
    const channelMsg = 'Cần nhập ít nhất email hoặc số điện thoại để nhân viên liên hệ lại.';
    fieldErrors.contactEmail = channelMsg;
    fieldErrors.contactPhone = channelMsg;
  } else {
    if (contactEmail) {
      if (contactEmail.length > MAX_CONSULTATION_EMAIL_LENGTH) {
        fieldErrors.contactEmail = 'Email không vượt quá 254 ký tự.';
      } else if (
        !CONSULT_EMAIL_RE.test(contactEmail) ||
        contactEmail.includes('..') ||
        contactEmail.endsWith('.')
      ) {
        fieldErrors.contactEmail = 'Email liên hệ không đúng định dạng.';
      }
    }
    if (contactPhone) {
      const digitsOnly = contactPhone.replace(/\D/g, '');
      if (contactPhone.length > MAX_CONSULTATION_PHONE_LENGTH) {
        fieldErrors.contactPhone = 'Số điện thoại không vượt quá 40 ký tự.';
      } else if (
        !CONSULT_PHONE_RE.test(contactPhone) ||
        digitsOnly.length < 8 ||
        digitsOnly.length > 15
      ) {
        fieldErrors.contactPhone = 'Số điện thoại không hợp lệ (cần từ 8 đến 15 chữ số).';
      }
    }
  }

  const website = draft.website.trim();
  if (website) {
    if (website.length > MAX_CONSULTATION_WEBSITE_LENGTH) {
      fieldErrors.website = 'Website doanh nghiệp không vượt quá 255 ký tự.';
    } else if (!isValidOptionalWebsite(website)) {
      fieldErrors.website = 'Website không hợp lệ (ví dụ: dienminhhoa.vn).';
    }
  }

  const message = draft.message.trim();
  if (!message) {
    fieldErrors.message = 'Vui lòng nhập nội dung cần tư vấn.';
  } else if (message.length > MAX_CONSULTATION_MESSAGE_LENGTH) {
    fieldErrors.message = 'Nội dung cần tư vấn không vượt quá 2.000 ký tự.';
  }

  const orderedFields: readonly ConsultationFieldKey[] = [
    'enterpriseName',
    'contactName',
    'contactEmail',
    'contactPhone',
    'website',
    'message',
  ];
  const firstField = orderedFields.find(key => fieldErrors[key] !== undefined);
  if (firstField) {
    return { ok: false, firstField, fieldErrors };
  }

  return {
    ok: true,
    payload: {
      enterpriseName,
      contactName,
      contactEmail: contactEmail || null,
      contactPhone: contactPhone || null,
      website: website || null,
      message,
    },
  };
}

const EMPTY_CONSULTATION_DRAFT: ConsultationFormDraft = {
  enterpriseName: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  website: '',
  message: '',
};

export class ConsultationSubmitError extends Error {
  readonly kind: 'validation' | 'unconfirmed';
  readonly status?: number;

  constructor(kind: 'validation' | 'unconfirmed', message: string, status?: number) {
    super(message);
    this.name = 'ConsultationSubmitError';
    this.kind = kind;
    this.status = status;
  }
}

export async function defaultSubmitConsultation(
  payload: ConsultationSubmitPayload,
): Promise<ConsultationReceipt> {
  let response: Response;
  try {
    response = await fetch('/api/consultation-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'omit',
      cache: 'no-store',
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ConsultationSubmitError(
      'unconfirmed',
      'Chưa xác nhận được kết quả gửi. Nội dung bạn đã nhập vẫn được giữ nguyên để tránh gửi trùng; vui lòng kiểm tra kết nối trước khi thử gửi lại.',
    );
  }

  let body: unknown = null;
  try {
    const text = await response.text();
    if (text.trim().length > 0) {
      body = JSON.parse(text);
    }
  } catch {
    body = null;
  }

  if (response.status === 201) {
    const receipt = parseConsultationReceipt(body);
    if (!receipt) {
      throw new ConsultationSubmitError(
        'unconfirmed',
        'Chưa xác nhận được kết quả gửi. Nội dung bạn đã nhập vẫn được giữ nguyên để tránh gửi trùng; vui lòng kiểm tra lại trước khi gửi tiếp.',
        response.status,
      );
    }
    return receipt;
  }

  if (response.status === 400) {
    const detail =
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      typeof (body as Record<string, unknown>).detail === 'string'
        ? (body as Record<string, unknown>).detail as string
        : '';
    throw new ConsultationSubmitError(
      'validation',
      detail.trim() ||
        'Thông tin yêu cầu tư vấn chưa hợp lệ. Nội dung bạn nhập vẫn được giữ nguyên, vui lòng kiểm tra lại.',
      400,
    );
  }

  throw new ConsultationSubmitError(
    'unconfirmed',
    'Chưa xác nhận được kết quả gửi. Nội dung bạn đã nhập vẫn được giữ nguyên để tránh gửi trùng; vui lòng thử lại sau ít phút hoặc liên hệ qua hotline/email.',
    response.status,
  );
}

export interface LandingProps {
  readonly submitConsultation?: (payload: ConsultationSubmitPayload) => Promise<unknown>;
}

function Shield({ small = false }: { small?: boolean }) {
  return (
    <svg width={small ? 20 : 26} height={small ? 22 : 28} viewBox="0 0 24 26" fill="none" aria-hidden="true">
      <path d="M12 2 21 6v7c0 5-5 9-9 11-4-2-9-6-9-11V6l9-4Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="m8 13 3 3 5-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="m4 10 4 4 8-8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const steps = [
  {
    name: 'Tiếp nhận giao dịch',
    stage: 'Tiếp nhận',
    title: '01 · Tiếp nhận thông tin giao dịch',
    description: 'Hệ thống tự động ghi nhận thông tin đơn hàng, số tiền, kênh thanh toán và thời gian giao dịch của doanh nghiệp để chuẩn bị kiểm tra.',
    cardIndex: 0,
  },
  {
    name: 'Dấu hiệu nghi vấn',
    stage: 'Đã phân công',
    title: '02 · Tổng hợp dấu hiệu & giao việc',
    description: 'Khi phát hiện điểm nghi vấn, hệ thống tự động gom các dấu hiệu cảnh báo vào hồ sơ và giao cho nhân viên phụ trách kiểm tra.',
    cardIndex: 1,
  },
  {
    name: 'Báo cáo xác minh',
    stage: 'Chờ duyệt',
    title: '03 · Kiểm tra thực tế & gửi đề xuất',
    description: 'Nhân viên đối chiếu thông tin khách hàng, ghi lại kết quả kiểm tra thực tế và gửi đề xuất xử lý lên cấp quản lý.',
    cardIndex: 2,
  },
  {
    name: 'Phê duyệt & Lưu trữ',
    stage: 'Hoàn tất',
    title: '04 · Quản lý phê duyệt & lưu vào hệ thống',
    description: 'Cấp quản lý xem xét đề xuất, đưa ra quyết định xử lý cuối cùng và hệ thống tự động lưu trữ kết quả để tra cứu về sau.',
    cardIndex: 3,
  },
];

const detectionModes = {
  AI: {
    badge: 'AI NEURAL',
    label: 'Trí tuệ nhân tạo (AI)',
    title: 'Phát hiện bằng AI + Giải thích căn cứ',
    description: 'AI tự động phân tích hành vi phức tạp để nhận diện giao dịch Bất thường hay Bình thường, kèm mức độ tin cậy và giải thích rõ vì sao nghi vấn.',
    signals: [
      ['Kết quả kiểm tra', 'Bất thường (Cần lưu ý)'],
      ['Độ tin cậy của AI', '91% (Rất đáng ngờ)'],
      ['Căn cứ kèm theo', 'Giải thích chi tiết các điểm bất thường'],
    ],
  },
  RULE: {
    badge: 'RULE ENGINE',
    label: 'Bộ quy tắc tự động',
    title: 'Kiểm tra theo các điều kiện đặt trước',
    description: 'Tự động so sánh thông tin giao dịch với các điều kiện kinh doanh do doanh nghiệp đặt ra (ví dụ: đơn hàng vượt hạn mức, đặt nhiều lần liên tiếp).',
    signals: [
      ['Kết quả kiểm tra', 'Bất thường / Bình thường / Chưa rõ'],
      ['Cách thức kiểm tra', 'So khớp điều kiện đặt sẵn'],
      ['Căn cứ kèm theo', 'Danh sách điều kiện đã vi phạm'],
    ],
  },
  RULE_FALLBACK: {
    badge: 'DỰ PHÒNG',
    label: 'Khi AI gặp sự cố',
    title: 'Tự động chuyển sang quy tắc dự phòng',
    description: 'Nếu dịch vụ AI tạm thời gián đoạn, hệ thống tự động dùng bộ quy tắc của doanh nghiệp để kiểm tra, đảm bảo công việc kinh doanh không bao giờ bị ngừng trệ.',
    signals: [
      ['Phương thức áp dụng', 'Quy tắc dự phòng (Ghi rõ nguồn)'],
      ['Tính ổn định', 'Giao dịch được kiểm tra liên tục'],
      ['Căn cứ kèm theo', 'Quy tắc dự phòng đã kích hoạt'],
    ],
  },
};

const howSteps = [
  {
    number: '1',
    title: 'Khởi tạo không gian làm việc',
    description: 'Thiết lập khu vực riêng cho doanh nghiệp, kết nối nhận dữ liệu tự động hoặc tải tệp giao dịch lên hệ thống trong môi trường hoàn toàn bảo mật.',
  },
  {
    number: '2',
    title: 'Hệ thống tự động kiểm tra',
    description: 'Hệ thống đối chiếu giao dịch qua AI và bộ quy tắc thông minh, phân loại kết quả và gửi thông báo nếu phát hiện dấu hiệu bất thường.',
  },
  {
    number: '3',
    title: 'Xác minh & duyệt quyết định',
    description: 'Nhân viên kiểm tra bằng chứng thực tế, ghi lại ý kiến và cấp quản lý phê duyệt hướng xử lý cuối cùng, lưu lịch sử minh bạch.',
  },
];

const questions = [
  [
    'FraudGuard phân loại giao dịch như thế nào?',
    'Hệ thống tự động xếp giao dịch vào 3 nhóm: Bất thường, Bình thường hoặc Chưa rõ. Với gói AI, hệ thống chỉ rõ mức độ tin cậy và lý do nghi vấn; với gói quy tắc, hệ thống cho biết chính xác giao dịch đã vi phạm điều kiện nào do bạn thiết lập.',
  ],
  [
    'Ai là người thiết lập quy tắc và ai ra quyết định xử lý?',
    'Đội ngũ kỹ thuật sẽ hỗ trợ doanh nghiệp cài đặt và kiểm tra thử các quy tắc ban đầu. Trong công việc hằng ngày, nhân viên phụ trách sẽ kiểm tra thông tin thực tế và gửi báo cáo để cấp quản lý đưa ra quyết định xử lý cuối cùng.',
  ],
  [
    'Nếu dịch vụ AI tạm thời gián đoạn thì giao dịch được xử lý ra sao?',
    'Hệ thống sẽ tự động chuyển sang kiểm tra bằng bộ quy tắc thông thường của doanh nghiệp, giúp việc kiểm soát đơn hàng luôn liên tục mà không bao giờ bị ngắt quãng.',
  ],
  [
    'Doanh nghiệp cần chuẩn bị những gì khi bắt đầu sử dụng?',
    'Doanh nghiệp chỉ cần cho biết những thông tin giao dịch cần theo dõi và các rủi ro hay gặp. Đội ngũ kỹ thuật sẽ hỗ trợ thiết lập, chạy thử nghiệm trên dữ liệu mẫu và bàn giao tài khoản sử dụng ngay.',
  ],
];

function resolveEnterpriseLoginUrl(): string {
  const configuredLogin = process.env.NEXT_PUBLIC_FRAUDGUARD_LOGIN_URL?.trim();
  if (configuredLogin) return configuredLogin;
  const configuredDashboard = process.env.NEXT_PUBLIC_FRAUDGUARD_DASHBOARD_URL?.trim();
  if (configuredDashboard) {
    try {
      return new URL('/login', configuredDashboard).toString();
    } catch {
      return '/login';
    }
  }
  return 'http://localhost:3000/login';
}

export default function Landing({
  submitConsultation = defaultSubmitConsultation,
}: LandingProps = {}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [motionReady, setMotionReady] = useState(false);
  const [step, setStep] = useState(0);
  const [source, setSource] = useState<'AI' | 'RULE' | 'RULE_FALLBACK'>('AI');

  const [consultDraft, setConsultDraft] = useState<ConsultationFormDraft>(EMPTY_CONSULTATION_DRAFT);
  const [consultErrors, setConsultErrors] = useState<Partial<Record<ConsultationFieldKey, string>>>({});
  const [isSubmittingConsult, setIsSubmittingConsult] = useState(false);
  const [consultSubmitError, setConsultSubmitError] = useState('');
  const [consultSubmitted, setConsultSubmitted] = useState(false);
  const submittingGuardRef = useRef(false);

  const updateConsultField = (field: ConsultationFieldKey, value: string) => {
    setConsultDraft(prev => ({ ...prev, [field]: value }));
    setConsultSubmitError('');
    setConsultErrors(prev => {
      if (field === 'contactEmail' || field === 'contactPhone') {
        const next = { ...prev };
        delete next.contactEmail;
        delete next.contactPhone;
        return next;
      }
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleConsultSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingGuardRef.current || isSubmittingConsult) return;

    setConsultSubmitError('');
    const validation = validateConsultationInput(consultDraft);
    if (!validation.ok) {
      setConsultErrors(validation.fieldErrors);
      return;
    }

    setConsultErrors({});
    submittingGuardRef.current = true;
    setIsSubmittingConsult(true);
    try {
      await submitConsultation(validation.payload);
      setConsultSubmitted(true);
      setConsultDraft(EMPTY_CONSULTATION_DRAFT);
    } catch (err) {
      if (err instanceof ConsultationSubmitError) {
        setConsultSubmitError(err.message);
      } else {
        setConsultSubmitError(
          'Chưa xác nhận được kết quả gửi. Nội dung bạn đã nhập vẫn được giữ nguyên để tránh gửi trùng; vui lòng kiểm tra kết nối trước khi thử gửi lại.',
        );
      }
    } finally {
      submittingGuardRef.current = false;
      setIsSubmittingConsult(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-scroll-section]'));
    const revealItems = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));

    if (typeof IntersectionObserver === 'undefined') {
      sections.forEach(el => el.classList.add(s.inView));
      revealItems.forEach(el => {
        el.setAttribute('data-revealed', 'true');
        el.setAttribute('data-reveal-settled', 'true');
      });
      return;
    }

    setMotionReady(true);
    const settleTimers = new Map<HTMLElement, number>();

    const clearSettleTimer = (el: HTMLElement) => {
      const id = settleTimers.get(el);
      if (id !== undefined) {
        window.clearTimeout(id);
        settleTimers.delete(el);
      }
    };

    const scheduleSettle = (el: HTMLElement) => {
      if (el.getAttribute('data-reveal-settled') === 'true' || settleTimers.has(el)) return;
      const id = window.setTimeout(() => {
        settleTimers.delete(el);
        if (el.getAttribute('data-revealed') === 'true') {
          el.setAttribute('data-reveal-settled', 'true');
        }
      }, 1100);
      settleTimers.set(el, id);
    };

    const revealElement = (el: HTMLElement, immediateSettle = false) => {
      if (el.getAttribute('data-revealed') !== 'true') {
        el.setAttribute('data-revealed', 'true');
      }
      if (immediateSettle) {
        clearSettleTimer(el);
        el.setAttribute('data-reveal-settled', 'true');
      } else {
        scheduleSettle(el);
      }
    };

    const resetElement = (el: HTMLElement) => {
      clearSettleTimer(el);
      el.removeAttribute('data-revealed');
      el.removeAttribute('data-reveal-settled');
    };

    const syncByViewport = () => {
      const vh = window.innerHeight;
      sections.forEach(sec => {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= vh * 0.94) {
          sec.classList.add(s.inView);
        } else {
          sec.classList.remove(s.inView);
        }
      });
      revealItems.forEach(el => {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          revealElement(el, true);
        } else if (rect.top <= vh * 0.92) {
          revealElement(el, false);
        } else if (rect.top > vh * 0.96) {
          resetElement(el);
        }
      });
    };

    let rafId = 0;
    const requestSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncByViewport();
      });
    };

    const sectionObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            entry.target.classList.add(s.inView);
          } else if (entry.boundingClientRect.top > window.innerHeight * 0.94) {
            entry.target.classList.remove(s.inView);
          }
        });
      },
      { rootMargin: '0px 0px -4% 0px', threshold: [0, 0.05] }
    );

    const itemObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            revealElement(el, false);
          } else if (entry.boundingClientRect.bottom < 0) {
            revealElement(el, true);
          } else if (entry.boundingClientRect.top > window.innerHeight * 0.96) {
            resetElement(el);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: [0, 0.08] }
    );

    sections.forEach(el => sectionObserver.observe(el));
    revealItems.forEach(el => itemObserver.observe(el));
    syncByViewport();
    window.addEventListener('scroll', requestSync, { passive: true });
    window.addEventListener('resize', requestSync, { passive: true });

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', requestSync);
      window.removeEventListener('resize', requestSync);
      settleTimers.forEach(id => window.clearTimeout(id));
      settleTimers.clear();
      sectionObserver.disconnect();
      itemObserver.disconnect();
    };
  }, []);

  const currentStep = steps[step];
  const currentDetection = detectionModes[source];

  return (
    <div ref={rootRef} className={`${s.pageRoot} ${motionReady ? s.motionReady : ''}`}>
      <a className={s.skip} href="#main">Đến nội dung chính</a>

      {/* Floating Island Header */}
      <header className={`${s.header} ${scrolled ? s.headerScrolled : ''}`}>
        <div className={s.headerInner}>
          <a className={s.brand} href="#" aria-label="FraudGuard, về đầu trang">
            <Shield />
            <span>Fraud<span className={s.brandLight}>Guard</span></span>
          </a>

          <button
            ref={menuButton}
            className={s.menuButton}
            aria-expanded={menuOpen}
            aria-controls="navigation"
            onClick={() => setMenuOpen(!menuOpen)}
            onKeyDown={e => { if (e.key === 'Escape') setMenuOpen(false); }}
          >
            {menuOpen ? 'Đóng' : 'Menu'} <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
          </button>

          <nav
            id="navigation"
            className={`${s.nav} ${menuOpen ? s.navOpen : ''}`}
            aria-label="Điều hướng chính"
            onKeyDown={e => { if (e.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus(); } }}
          >
            {[
              ['Tính năng', '#tinh-nang'],
              ['Hồ sơ điều tra', '#ho-so'],
              ['Cơ chế phát hiện', '#co-che'],
              ['Cách hoạt động', '#vai-tro'],
              ['Gói sử dụng', '#goi-su-dung'],
            ].map(([label, href]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
            ))}
            <a href={resolveEnterpriseLoginUrl()} onClick={() => setMenuOpen(false)}>
              Đăng nhập
            </a>
            <a className={s.navCta} href="#lien-he" onClick={() => setMenuOpen(false)}>
              Liên hệ tư vấn <Arrow />
            </a>
          </nav>
        </div>
      </header>

      <main id="main">
        {/* Cinematic Apple Hero Section */}
        <div className={s.heroWrap}>
          <section className={`${s.container} ${s.hero}`} id="san-pham" aria-labelledby="hero-heading">
            <div className={s.heroCopy}>
              <p className={s.kickerPill}>
                <span className={s.liveDot} aria-hidden="true" />
                <Shield small /> FraudGuard 2.0 · Nền tảng kiểm soát rủi ro giao dịch
              </p>

              <h1 id="hero-heading">
                Quy trình rõ ràng.<br />
                <span>Kiểm soát rủi ro liền mạch.</span>
              </h1>

              <p className={s.heroDescription}>
                Kết nối theo dõi giao dịch đa kênh, nhận diện sớm dấu hiệu bất thường và xử lý hồ sơ tập trung trong một quy trình thống nhất. Mọi bước đều có bằng chứng rõ ràng, người chịu trách nhiệm và lịch sử ghi nhận đầy đủ.
              </p>

              <div className={s.actions}>
                <a className={s.primary} href="#lien-he">
                  Liên hệ với chúng tôi <Arrow />
                </a>
                <a className={s.secondary} href="#ho-so">
                  Xem luồng hồ sơ điều tra
                </a>
              </div>

              {/* Apple Window Mockup Showcase */}
              <div className={s.heroWindow}>
                <div className={s.windowHeader}>
                  <div className={s.windowDots}>
                    <span className={`${s.windowDot} ${s.dotRed}`} />
                    <span className={`${s.windowDot} ${s.dotYellow}`} />
                    <span className={`${s.windowDot} ${s.dotGreen}`} />
                  </div>
                  <span className={s.windowTitle}>
                    <Shield small /> FraudGuard Security Engine · Realtime Dashboard
                  </span>
                  <span className={s.windowStatus}>
                    <span className={s.liveDot} /> Giám sát trực tiếp
                  </span>
                </div>

                <div className={s.windowContent}>
                  <div className={s.telemetryGrid}>
                    <div className={s.telemetryCard}>
                      <div className={s.telemetryLabel}>ĐỘ CHÍNH XÁC PHÂN LOẠI</div>
                      <div className={s.telemetryValue}>99.4%</div>
                      <div className={s.telemetrySub}>Xác minh chuẩn xác qua 2 lớp</div>
                    </div>
                    <div className={s.telemetryCard}>
                      <div className={s.telemetryLabel}>TỐC ĐỘ PHẢN HỒI AI</div>
                      <div className={s.telemetryValue}>&lt; 45ms</div>
                      <div className={s.telemetrySub}>Phân tích và cảnh báo tức thì</div>
                    </div>
                    <div className={s.telemetryCard}>
                      <div className={s.telemetryLabel}>TÍNH LIÊN TỤC VẬN HÀNH</div>
                      <div className={s.telemetryValue}>100%</div>
                      <div className={s.telemetrySub}>Tự động kích hoạt quy tắc dự phòng</div>
                    </div>
                  </div>

                  <div className={s.windowLiveBar}>
                    <div className={s.windowLiveInfo}>
                      <span className={s.windowPillDanger}>Cảnh báo rủi ro</span>
                      <span>Giao dịch <strong>#TX-98214</strong> · 15.800.000 đ · Vượt hạn mức bất thường</span>
                    </div>
                    <div className={s.windowLiveAction}>
                      Đã đưa vào hồ sơ điều tra →
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Section 01: Apple Bento Grid */}
        <section className={`${s.section} ${s.sectionSurface} ${s.scrollSection}`} data-scroll-section id="tinh-nang" aria-labelledby="features-heading">
          <div className={s.container}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>01 / QUY TRÌNH KIỂM SOÁT RỦI RO</p>
              <h2 id="features-heading">
                Đánh giá chuẩn xác,<br />
                <span>vận hành xuyên suốt</span>
              </h2>
              <p className={s.centerSub}>
                Từ cổng thanh toán, ví điện tử đến đơn hàng giao tận nơi (COD), mỗi doanh nghiệp đều có quy tắc riêng nhưng chung một quy trình kiểm soát, rà soát và đối chiếu minh bạch.
              </p>
            </div>

            <div className={s.bentoGrid}>
              {/* Card 1 (Span 8) */}
              <article className={`${s.bentoCard} ${s.bentoCol8} ${s.revealSlideLeft}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>TIÊU CHUẨN ĐÁNH GIÁ</span>
                  <h3>Phân loại kết quả giao dịch rõ ràng</h3>
                  <p>
                    Tự động phân loại từng giao dịch thành Bình thường, Bất thường hoặc Cần kiểm tra thêm, kèm theo lý do và dấu hiệu cụ thể để nhân viên dễ dàng đối chiếu.
                  </p>
                </div>
                <div className={s.bentoVisualPills}>
                  <span className={`${s.visualChip} ${s.chipGreen}`}><Check /> Bình thường · Tự động duyệt</span>
                  <span className={`${s.visualChip} ${s.chipRed}`}>▲ Bất thường · Cảnh báo rủi ro</span>
                </div>
              </article>

              {/* Card 2 (Span 4) */}
              <article className={`${s.bentoCard} ${s.bentoCol4} ${s.revealSlideRight} ${s.delay1}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>BẢO MẬT DỮ LIỆU</span>
                  <h3>Hồ sơ doanh nghiệp riêng biệt</h3>
                  <p>
                    Dữ liệu và quy trình được gắn theo từng hồ sơ doanh nghiệp cụ thể, bảo mật thông tin nội bộ, tự quản lý nhân sự và thiết lập phạm vi kiểm soát riêng biệt.
                  </p>
                </div>
                <div className={s.bentoVisualToggle}>
                  <span>Bảo mật dữ liệu hồ sơ</span>
                  <span style={{ color: 'var(--green)' }}>Đã kích hoạt</span>
                </div>
              </article>

              {/* Card 3 (Span 4) */}
              <article className={`${s.bentoCard} ${s.bentoCol4} ${s.revealSlideLeft}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>KIỂM THỬ AN TOÀN</span>
                  <h3>Chạy thử an toàn trước khi áp dụng</h3>
                  <p>
                    Cho phép thiết lập và kiểm tra thử nghiệm các quy tắc kiểm soát trên dữ liệu mẫu trước khi đưa vào hoạt động chính thức, tránh chặn nhầm khách hàng.
                  </p>
                </div>
                <div className={s.bentoVisualToggle}>
                  <span>Chế độ kiểm thử (Sandbox)</span>
                  <div className={s.toggleSwitch}><div className={s.toggleThumb} /></div>
                </div>
              </article>

              {/* Card 4 (Span 8) */}
              <article className={`${s.bentoCard} ${s.bentoCol8} ${s.revealSlideRight} ${s.delay1}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>PHÂN ĐỊNH TRÁCH NHIỆM</span>
                  <h3>Quy trình xác minh và phê duyệt hai bước</h3>
                  <p>
                    Phân định rõ trách nhiệm giữa nhân viên kiểm tra bằng chứng thực tế và cấp quản lý phê duyệt quyết định cuối cùng trên từng trường hợp nghi vấn.
                  </p>
                </div>
                <div className={s.bentoVisualTimeline}>
                  <span className={s.timelineNode}>1. Nhân viên kiểm tra bằng chứng</span>
                  <span className={s.timelineArrow}>→</span>
                  <span className={s.timelineNode}>2. Báo cáo đề xuất</span>
                  <span className={s.timelineArrow}>→</span>
                  <span className={s.timelineNode} style={{ background: 'var(--blue-subtle)', color: 'var(--blue)' }}>3. Quản lý duyệt quyết định</span>
                </div>
              </article>

              {/* Card 5 (Span 4) */}
              <article className={`${s.bentoCard} ${s.bentoCol4} ${s.revealSlideLeft}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>LỊCH SỬ MINH BẠCH</span>
                  <h3>Ghi nhận lịch sử xử lý đầy đủ</h3>
                  <p>
                    Lưu lại toàn bộ lịch sử thao tác, từ thay đổi cài đặt đến người đưa ra quyết định xử lý, giúp việc kiểm tra và đối chiếu nội bộ luôn rõ ràng.
                  </p>
                </div>
                <div className={s.bentoVisualToggle} style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  <span>Log #8812: Đã duyệt bởi Quản lý</span>
                  <span>14:20:05</span>
                </div>
              </article>

              {/* Card 6 (Span 8) */}
              <article className={`${s.bentoCard} ${s.bentoCol8} ${s.revealSlideRight} ${s.delay1}`} data-reveal>
                <div>
                  <span className={s.bentoBadge}>ĐỘNG CƠ KÉP THÔNG MINH</span>
                  <h3>Kết hợp AI và bộ quy tắc linh hoạt</h3>
                  <p>
                    Áp dụng công nghệ trí tuệ nhân tạo (AI) cùng các quy tắc do doanh nghiệp đặt ra, tự động chuyển đổi phương án dự phòng để quy trình đánh giá không bao giờ bị gián đoạn.
                  </p>
                </div>
                <div className={s.bentoVisualPills}>
                  <span className={`${s.visualChip} ${s.chipGreen}`}>AI Neural Engine: Hoạt động</span>
                  <span className={`${s.visualChip} ${s.chipOrange}`}>Rule Engine Dự phòng: Sẵn sàng</span>
                  <span className={`${s.visualChip} ${s.chipGreen}`}>Độ trễ chuyển đổi: 0ms</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Section 02: Apple Segmented Control & Central Case Hub */}
        <section className={`${s.section} ${s.scrollSection}`} data-scroll-section id="ho-so" aria-labelledby="story-heading">
          <div className={s.container}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>02 / QUẢN LÝ HỒ SƠ TẬP TRUNG</p>
              <h2 id="story-heading">
                Một hồ sơ xử lý,<br />
                <span>toàn bộ thông tin trên một màn hình</span>
              </h2>
              <p className={s.centerSub}>
                Từ lúc phát hiện giao dịch bất thường đến khi kết luận, nhân viên kiểm tra và cấp quản lý đều xem chung một hồ sơ thống nhất, không sợ thất lạc thông tin.
              </p>
            </div>

            {/* Apple Segmented Control */}
            <div className={`${s.segmentedWrap} ${s.revealFadeBlur}`} data-reveal>
              <div className={s.segmentedControl} role="group" aria-label="Các bước trong tình huống">
                {steps.map((item, i) => (
                  <button
                    key={item.name}
                    type="button"
                    aria-pressed={step === i}
                    onClick={() => setStep(i)}
                    className={`${s.segmentedTab} ${step === i ? s.segmentedTabActive : ''}`}
                  >
                    <span>0{i + 1}</span> {item.name}
                  </button>
                ))}
              </div>
            </div>

            <div className={s.hubGrid} aria-live="polite">
              <div className={`${s.hubCol} ${s.revealSlideLeft}`} data-reveal>
                <article
                  onClick={() => setStep(0)}
                  className={`${s.caseSheet} ${currentStep.cardIndex === 0 ? s.caseSheetActive : ''}`}
                >
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>01</span>
                    <span>Thông tin giao dịch ban đầu</span>
                  </div>
                  <h3>Thông tin ban đầu từ doanh nghiệp</h3>
                  <p>Tập hợp thông tin giao dịch, kênh thanh toán và các yếu tố liên quan để nhân viên có cái nhìn tổng quát ngay từ đầu.</p>
                </article>

                <article
                  onClick={() => setStep(1)}
                  className={`${s.caseSheet} ${currentStep.cardIndex === 1 ? s.caseSheetActive : ''}`}
                >
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>02</span>
                    <span>Dấu hiệu cảnh báo</span>
                  </div>
                  <h3>Lý do giao dịch cần kiểm tra</h3>
                  <p>Hiển thị rõ các dấu hiệu bất thường hoặc điều kiện cảnh báo để nhân viên biết chính xác vì sao giao dịch cần được xem xét.</p>
                </article>
              </div>

              <div className={`${s.hubCenter} ${s.revealZoomIn} ${s.delay1}`} data-reveal>
                <div>
                  <div className={s.hubTop}>
                    <span className={s.hubCode}>Hồ sơ xử lý tập trung · Quy trình 4 bước</span>
                    <span className={s.sourceLabel}>{currentStep.stage}</span>
                  </div>
                  <h3>Liên kết xuyên suốt từ lúc phát hiện nghi vấn đến quyết định xử lý cuối cùng</h3>

                  <div className={s.hubMetaGrid}>
                    <div className={s.hubMetaItem}>
                      <span>NGƯỜI XÁC MINH</span>
                      <strong>Nhân viên kiểm tra</strong>
                    </div>
                    <div className={s.hubMetaItem}>
                      <span>NGƯỜI PHÊ DUYỆT</span>
                      <strong>Quản lý vận hành</strong>
                    </div>
                  </div>

                  <div className={s.stepperTrack} aria-label="Tiến trình hồ sơ">
                    {['Tiếp nhận', 'Giao việc', 'Báo cáo', 'Kết luận'].map((label, idx) => (
                      <div
                        key={label}
                        onClick={() => setStep(idx)}
                        className={`${s.stepperNode} ${idx < step ? s.stepperNodeDone : idx === step ? s.stepperNodeActive : ''}`}
                      >
                        <span>Bước {idx + 1}</span>
                        <strong>{label}</strong>
                      </div>
                    ))}
                  </div>

                  <div className={s.hubFocusBox} key={step}>
                    <strong>{currentStep.title}</strong>
                    <p>{currentStep.description}</p>
                  </div>
                </div>

                <div className={s.stepPagination}>
                  <span>0{step + 1} <span>/ 04 · Quy trình xử lý hồ sơ</span></span>
                  <button
                    type="button"
                    className={s.circleBtn}
                    onClick={() => setStep((step + 1) % steps.length)}
                    aria-label={step === 3 ? 'Xem lại từ giao dịch' : 'Xem bước tiếp theo'}
                  >
                    <Arrow />
                  </button>
                </div>
              </div>

              <div className={`${s.hubCol} ${s.revealSlideRight} ${s.delay2}`} data-reveal>
                <article
                  onClick={() => setStep(2)}
                  className={`${s.caseSheet} ${currentStep.cardIndex === 2 ? s.caseSheetActive : ''}`}
                >
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>03</span>
                    <span>Báo cáo xác minh</span>
                  </div>
                  <h3>Đề xuất phương án có căn cứ</h3>
                  <p>Nhân viên ghi lại kết quả kiểm tra thực tế, đính kèm nhận định và gửi đề xuất phương án xử lý lên người quản lý.</p>
                </article>

                <article
                  onClick={() => setStep(3)}
                  className={`${s.caseSheet} ${currentStep.cardIndex === 3 ? s.caseSheetActive : ''}`}
                >
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>04</span>
                    <span>Quyết định &amp; Lưu lịch sử</span>
                  </div>
                  <h3>Chốt phương án và lưu trữ hệ thống</h3>
                  <p>Người quản lý duyệt quyết định xử lý cuối cùng; mọi thao tác và thời gian đều được lưu tự động để tra cứu đối soát khi cần.</p>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Section 03: Detection Window */}
        <section className={`${s.section} ${s.sectionSurface} ${s.scrollSection}`} data-scroll-section id="co-che" aria-labelledby="detection-heading">
          <div className={s.container}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>03 / CÁCH HỆ THỐNG PHÁT HIỆN GIAN LẬN</p>
              <h2 id="detection-heading">
                Kết quả kiểm tra rõ ràng.<br />
                <span>Có căn cứ. Có giải thích.</span>
              </h2>
              <p className={s.centerSub}>
                Biết chính xác giao dịch được phát hiện nhờ trí tuệ nhân tạo (AI), bộ quy tắc kiểm tra tự động hay phương án dự phòng trước khi đưa ra quyết định.
              </p>
            </div>

            {/* Segmented Control for Engine Modes */}
            <div className={`${s.segmentedWrap} ${s.revealFadeBlur}`} data-reveal>
              <div className={s.segmentedControl} role="group" aria-label="Chọn nguồn đánh giá">
                {(['AI', 'RULE', 'RULE_FALLBACK'] as const).map(value => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSource(value)}
                    aria-pressed={source === value}
                    className={`${s.segmentedTab} ${source === value ? s.segmentedTabActive : ''}`}
                  >
                    <span>{value}</span> {detectionModes[value].label}
                  </button>
                ))}
              </div>
            </div>

            <div className={s.detectionWindow} aria-live="polite">
              <div className={s.detectionThreeCol}>
                <div className={`${s.caseSheet} ${s.revealSlideLeft}`} data-reveal>
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>Đầu vào</span>
                    <span>Cách nhận dữ liệu</span>
                  </div>
                  <h3>Nhận giao dịch từ nhiều kênh</h3>
                  <p>Hỗ trợ kết nối tự động từ website, ứng dụng hoặc tải lên bằng tệp Excel/CSV, hệ thống tự kiểm tra định dạng trước khi xử lý.</p>
                  <div style={{ marginTop: '16px', display: 'grid', gap: '8px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#f5f5f7', borderRadius: '6px' }}>
                      <span style={{ color: 'var(--muted)' }}>Kết nối</span>
                      <strong>API / Excel / CSV</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#f5f5f7', borderRadius: '6px' }}>
                      <span style={{ color: 'var(--muted)' }}>Phạm vi</span>
                      <strong>Hồ sơ riêng của doanh nghiệp</strong>
                    </div>
                  </div>
                </div>

                <div className={`${s.engineBox} ${source === 'RULE' ? s.engineBoxRule : source === 'RULE_FALLBACK' ? s.engineBoxFallback : ''} ${s.revealZoomIn} ${s.delay1}`} data-reveal>
                  <div>
                    <div className={s.engineHead}>
                      <div className={s.engineIcon} aria-hidden="true">{source === 'AI' ? 'AI' : '{ }'}</div>
                      <span className={s.sourceLabel}>{currentDetection.badge}</span>
                    </div>
                    <h3>{currentDetection.title}</h3>
                    <p>{currentDetection.description}</p>
                  </div>
                  <div className={s.engineSignals}>
                    {currentDetection.signals.map(([k, v]) => (
                      <div className={s.engineSignalRow} key={k}>
                        <span>{k}</span>
                        <span>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`${s.caseSheet} ${s.revealSlideRight} ${s.delay2}`} data-reveal>
                  <div className={s.sheetHeader}>
                    <span className={s.sheetNum}>Đầu ra</span>
                    <span>Thông báo &amp; Hồ sơ</span>
                  </div>
                  <h3>Hỗ trợ con người ra quyết định</h3>
                  <p>Khi phát hiện giao dịch bất thường, hệ thống tạo thông báo cảnh báo kèm căn cứ để con người xử lý, tuyệt đối không tự ý hủy đơn làm mất khách.</p>
                  <div style={{ marginTop: '16px', display: 'grid', gap: '8px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#f5f5f7', borderRadius: '6px' }}>
                      <span style={{ color: 'var(--muted)' }}>Hành động</span>
                      <strong>Tạo cảnh báo &amp; Giao việc</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: '#f5f5f7', borderRadius: '6px' }}>
                      <span style={{ color: 'var(--muted)' }}>Quyết định</span>
                      <strong>Do nhân sự chốt duyệt</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 04: How FraudGuard Works */}
        <section className={`${s.section} ${s.scrollSection}`} data-scroll-section id="vai-tro" aria-labelledby="roles-heading">
          <div className={s.container}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>04 / QUY TRÌNH VẬN HÀNH</p>
              <h2 id="roles-heading">Cách FraudGuard hoạt động</h2>
              <p className={s.centerSub}>
                Ba bước đơn giản từ khi nhận thông tin giao dịch đến kết quả xác minh rõ ràng, có căn cứ.
              </p>
            </div>

            <div className={s.howGrid}>
              {howSteps.map((item, i) => (
                <div
                  key={item.number}
                  className={`${s.howCard} ${s.revealFadeUp} ${i === 1 ? s.delay1 : i === 2 ? s.delay2 : ''}`}
                  data-reveal
                >
                  <div className={s.howBadge}>{item.number}</div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 05: Apple Solutions & Plans */}
        <section className={`${s.section} ${s.sectionSurface} ${s.scrollSection}`} data-scroll-section id="goi-su-dung" aria-labelledby="plans-heading">
          <div className={s.container}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>05 / CÁC GÓI SỬ DỤNG</p>
              <h2 id="plans-heading">
                Chọn phương án kiểm soát<br />
                <span>phù hợp với quy mô kinh doanh</span>
              </h2>
              <p className={s.centerSub}>
                Doanh nghiệp có thể bắt đầu với gói cơ bản dùng bộ quy tắc tự động hoặc nâng cấp lên gói AI có sẵn phương án dự phòng liên tục.
              </p>
            </div>

            <div className={s.plansGrid}>
              {/* Plan 1: Basic */}
              <div className={`${s.planCard} ${s.revealSlideLeft}`} data-reveal>
                <div>
                  <span className={s.planCardTag}>BẮT ĐẦU NHANH</span>
                  <h3 className={s.planName}>Gói Cơ bản (Miễn phí)</h3>
                  <div className={s.planPrice}>0 đ <span style={{ fontSize: '15px', color: 'var(--muted)', fontWeight: 400 }}>/ tháng</span></div>
                  <p className={s.planDesc}>
                    Bộ quy tắc tự động do doanh nghiệp tự thiết lập, phù hợp cho các cửa hàng và doanh nghiệp nhỏ muốn chuẩn hóa quy trình.
                  </p>
                  <ul className={s.planFeatures}>
                    <li><Check /> Kiểm tra theo bộ quy tắc do bạn đặt ra</li>
                    <li><Check /> Phân loại Bình thường / Bất thường</li>
                    <li><Check /> Chỉ rõ các điều kiện vi phạm trong giao dịch</li>
                    <li><Check /> Quản lý theo từng hồ sơ doanh nghiệp riêng biệt</li>
                    <li><Check /> Quy trình phối hợp xử lý hồ sơ 2 bước</li>
                  </ul>
                </div>
                <a className={`${s.planBtn} ${s.planBtnSecondary}`} href="#lien-he">
                  Bắt đầu miễn phí
                </a>
              </div>

              {/* Plan 2: Pro Subscription */}
              <div className={`${s.planCard} ${s.planCardFeatured} ${s.revealSlideRight} ${s.delay1}`} data-reveal>
                <div>
                  <span className={s.planCardTag}>KHUYÊN DÙNG CHO SME TĂNG TRƯỞNG</span>
                  <h3 className={s.planName}>Gói Nâng cao (Đăng ký)</h3>
                  <div className={s.planPrice} style={{ color: 'var(--blue)' }}>
                    Liên hệ tư vấn
                  </div>
                  <p className={s.planDesc}>
                    Mô hình AI thông minh kết hợp bộ quy tắc dự phòng tự động, bảo vệ an toàn toàn diện cho doanh nghiệp đang mở rộng.
                  </p>
                  <ul className={s.planFeatures}>
                    <li><Check /> Toàn bộ tính năng có trong gói Cơ bản</li>
                    <li><Check /> Mô hình AI phân tích hành vi gian lận chuyên sâu</li>
                    <li><Check /> Tự động chuyển đổi quy tắc dự phòng khi AI gián đoạn</li>
                    <li><Check /> Đội ngũ kỹ thuật hỗ trợ thiết lập &amp; đồng hành 1-1</li>
                  </ul>
                </div>
                <a className={`${s.planBtn} ${s.planBtnPrimary}`} href="#lien-he">
                  Liên hệ nhận tư vấn gói Nâng cao
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Section 06: Apple FAQ */}
        <section className={`${s.section} ${s.scrollSection}`} data-scroll-section id="giai-dap" aria-labelledby="faq-heading">
          <div className={`${s.container} ${s.faqWrap}`}>
            <div className={`${s.centerHeader} ${s.revealFadeBlur}`} data-reveal>
              <p className={s.sectionNumber}>06 / CÂU HỎI THƯỜNG GẶP</p>
              <h2 id="faq-heading">
                Giải đáp thắc mắc<br />
                <span>về FraudGuard</span>
              </h2>
              <p className={s.centerSub}>
                Những điều doanh nghiệp thường quan tâm về cách nhận diện giao dịch bất thường và quy trình triển khai.
              </p>
            </div>

            <div className={`${s.faqCard} ${s.revealZoomIn}`} data-reveal>
              {questions.map(([question, answer], i) => (
                <details key={question}>
                  <summary>
                    <span className={s.faqNumber}>0{i + 1}</span>
                    <span>{question}</span>
                    <span className={s.faqPlus} aria-hidden="true" />
                  </summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA & Consultation Intake Form */}
        <section className={`${s.container} ${s.finalCta} ${s.scrollSection} ${s.revealZoomIn}`} id="lien-he" data-scroll-section data-reveal aria-labelledby="final-heading">
          <div className={s.consultIntro}>
            <p className={s.sectionNumber}>BẮT ĐẦU VỚI FRAUDGUARD</p>
            <h2 id="final-heading">
              Kết nối với chuyên gia:<br />
              <span>Giải pháp đúng theo nhu cầu riêng của doanh nghiệp!</span>
            </h2>
            <p className={s.consultLead}>
              Gửi thông tin liên hệ ngay cả khi doanh nghiệp chưa có tài khoản. Đội ngũ FraudGuard sẽ tiếp nhận yêu cầu, trao đổi nhu cầu thực tế qua điện thoại, email hoặc Zalo trước khi khởi tạo không gian làm việc riêng.
            </p>
            <div className={s.consultChannelCard}>
              <div>
                <span className={s.consultChannelLabel}>Email tiếp nhận</span>
                <strong>contact@fraudguard.vn</strong>
              </div>
              <div>
                <span className={s.consultChannelLabel}>Hotline hỗ trợ (08:30 - 18:00)</span>
                <strong>1900 6868</strong>
              </div>
            </div>
          </div>

          <div className={s.consultFormPanel}>
            {consultSubmitted ? (
              <div className={s.consultSuccessBox} role="status" aria-live="polite">
                <h3>Đã gửi yêu cầu tư vấn</h3>
                <p>FraudGuard sẽ liên hệ với bạn qua thông tin đã cung cấp.</p>
                <button
                  type="button"
                  className={s.secondary}
                  onClick={() => {
                    setConsultSubmitted(false);
                    setConsultSubmitError('');
                  }}
                >
                  Gửi yêu cầu khác
                </button>
              </div>
            ) : (
              <form className={s.consultForm} onSubmit={handleConsultSubmit} noValidate>
                <div className={s.consultFormHeader}>
                  <h3>Đăng ký nhận tư vấn triển khai</h3>
                  <p>Các trường đánh dấu (*) là bắt buộc. Để lại ít nhất email hoặc số điện thoại liên hệ.</p>
                </div>

                {consultSubmitError && (
                  <div className={s.consultErrorBanner} role="alert">
                    {consultSubmitError}
                  </div>
                )}

                <div className={s.consultFieldGroup}>
                  <label className={s.consultLabel} htmlFor="consult-enterprise-name">
                    Tên doanh nghiệp <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="consult-enterprise-name"
                    name="enterpriseName"
                    type="text"
                    className={`${s.consultInput} ${consultErrors.enterpriseName ? s.consultInputInvalid : ''}`}
                    placeholder="Ví dụ: Công ty TNHH Điện Minh Hòa"
                    maxLength={MAX_CONSULTATION_ENTERPRISE_LENGTH}
                    value={consultDraft.enterpriseName}
                    onChange={e => updateConsultField('enterpriseName', e.target.value)}
                    disabled={isSubmittingConsult}
                    aria-required="true"
                    aria-invalid={Boolean(consultErrors.enterpriseName)}
                    aria-describedby={consultErrors.enterpriseName ? 'consult-enterprise-error' : undefined}
                  />
                  {consultErrors.enterpriseName && (
                    <p id="consult-enterprise-error" className={s.consultFieldError} role="alert">
                      {consultErrors.enterpriseName}
                    </p>
                  )}
                </div>

                <div className={s.consultFieldGroup}>
                  <label className={s.consultLabel} htmlFor="consult-contact-name">
                    Họ tên người liên hệ <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="consult-contact-name"
                    name="contactName"
                    type="text"
                    className={`${s.consultInput} ${consultErrors.contactName ? s.consultInputInvalid : ''}`}
                    placeholder="Ví dụ: Nguyễn Văn Hòa"
                    maxLength={MAX_CONSULTATION_CONTACT_NAME_LENGTH}
                    value={consultDraft.contactName}
                    onChange={e => updateConsultField('contactName', e.target.value)}
                    disabled={isSubmittingConsult}
                    aria-required="true"
                    aria-invalid={Boolean(consultErrors.contactName)}
                    aria-describedby={consultErrors.contactName ? 'consult-contact-name-error' : undefined}
                  />
                  {consultErrors.contactName && (
                    <p id="consult-contact-name-error" className={s.consultFieldError} role="alert">
                      {consultErrors.contactName}
                    </p>
                  )}
                </div>

                <div className={s.consultRowTwo}>
                  <div className={s.consultFieldGroup}>
                    <label className={s.consultLabel} htmlFor="consult-contact-email">
                      Email liên hệ
                    </label>
                    <input
                      id="consult-contact-email"
                      name="contactEmail"
                      type="email"
                      autoComplete="email"
                      className={`${s.consultInput} ${consultErrors.contactEmail ? s.consultInputInvalid : ''}`}
                      placeholder="hoa@dienminhhoa.vn"
                      maxLength={MAX_CONSULTATION_EMAIL_LENGTH}
                      value={consultDraft.contactEmail}
                      onChange={e => updateConsultField('contactEmail', e.target.value)}
                      disabled={isSubmittingConsult}
                      aria-invalid={Boolean(consultErrors.contactEmail)}
                      aria-describedby={consultErrors.contactEmail ? 'consult-contact-email-error' : 'consult-channel-hint'}
                    />
                    {consultErrors.contactEmail && (
                      <p id="consult-contact-email-error" className={s.consultFieldError} role="alert">
                        {consultErrors.contactEmail}
                      </p>
                    )}
                  </div>

                  <div className={s.consultFieldGroup}>
                    <label className={s.consultLabel} htmlFor="consult-contact-phone">
                      Số điện thoại
                    </label>
                    <input
                      id="consult-contact-phone"
                      name="contactPhone"
                      type="tel"
                      autoComplete="tel"
                      className={`${s.consultInput} ${consultErrors.contactPhone ? s.consultInputInvalid : ''}`}
                      placeholder="0909 123 456"
                      maxLength={MAX_CONSULTATION_PHONE_LENGTH}
                      value={consultDraft.contactPhone}
                      onChange={e => updateConsultField('contactPhone', e.target.value)}
                      disabled={isSubmittingConsult}
                      aria-invalid={Boolean(consultErrors.contactPhone)}
                      aria-describedby={consultErrors.contactPhone ? 'consult-contact-phone-error' : 'consult-channel-hint'}
                    />
                    {consultErrors.contactPhone && consultErrors.contactPhone !== consultErrors.contactEmail && (
                      <p id="consult-contact-phone-error" className={s.consultFieldError} role="alert">
                        {consultErrors.contactPhone}
                      </p>
                    )}
                  </div>
                </div>
                <p id="consult-channel-hint" className={s.consultHint}>
                  Cần nhập ít nhất một trong hai kênh trên để đội ngũ liên hệ phản hồi.
                </p>

                <div className={s.consultFieldGroup}>
                  <label className={s.consultLabel} htmlFor="consult-website">
                    Website doanh nghiệp <span className={s.consultOptionalTag}>(tùy chọn)</span>
                  </label>
                  <input
                    id="consult-website"
                    name="website"
                    type="text"
                    inputMode="url"
                    className={`${s.consultInput} ${consultErrors.website ? s.consultInputInvalid : ''}`}
                    placeholder="dienminhhoa.vn"
                    maxLength={MAX_CONSULTATION_WEBSITE_LENGTH}
                    value={consultDraft.website}
                    onChange={e => updateConsultField('website', e.target.value)}
                    disabled={isSubmittingConsult}
                    aria-invalid={Boolean(consultErrors.website)}
                    aria-describedby={consultErrors.website ? 'consult-website-error' : undefined}
                  />
                  {consultErrors.website && (
                    <p id="consult-website-error" className={s.consultFieldError} role="alert">
                      {consultErrors.website}
                    </p>
                  )}
                </div>

                <div className={s.consultFieldGroup}>
                  <label className={s.consultLabel} htmlFor="consult-message">
                    Nội dung cần tư vấn <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="consult-message"
                    name="message"
                    rows={4}
                    className={`${s.consultTextarea} ${consultErrors.message ? s.consultInputInvalid : ''}`}
                    placeholder="Mô tả kênh giao dịch, quy mô đơn hàng hoặc rủi ro bất thường mà doanh nghiệp muốn kiểm soát..."
                    maxLength={MAX_CONSULTATION_MESSAGE_LENGTH}
                    value={consultDraft.message}
                    onChange={e => updateConsultField('message', e.target.value)}
                    disabled={isSubmittingConsult}
                    aria-required="true"
                    aria-invalid={Boolean(consultErrors.message)}
                    aria-describedby={consultErrors.message ? 'consult-message-error' : undefined}
                  />
                  {consultErrors.message && (
                    <p id="consult-message-error" className={s.consultFieldError} role="alert">
                      {consultErrors.message}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className={`${s.primary} ${s.consultSubmitBtn}`}
                  disabled={isSubmittingConsult}
                  aria-busy={isSubmittingConsult}
                >
                  <span>{isSubmittingConsult ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu tư vấn'}</span>
                  {!isSubmittingConsult && <Arrow />}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Apple Minimalist Footer */}
      <footer className={`${s.container} ${s.footer} ${s.scrollSection}`} data-scroll-section>
        <div className={`${s.footerLeft} ${s.revealSlideLeft}`} data-reveal>
          <a className={s.brand} href="#" aria-label="FraudGuard, về đầu trang">
            <Shield small />
            <span>Fraud<span className={s.brandLight}>Guard</span></span>
          </a>
          <p>Nền tảng hỗ trợ nhận diện giao dịch bất thường và quản lý hồ sơ kiểm soát rủi ro cho doanh nghiệp SME.</p>
        </div>
        <div className={`${s.footerRight} ${s.revealSlideRight} ${s.delay1}`} data-reveal>
          <span>Phân định rõ trách nhiệm. Xử lý dựa trên bằng chứng minh bạch.</span>
          <a href="#giai-dap">Câu hỏi thường gặp</a>
          <a href="#">Về đầu trang ↑</a>
        </div>
      </footer>
    </div>
  );
}
