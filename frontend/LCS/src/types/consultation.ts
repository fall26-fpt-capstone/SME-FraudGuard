export type ConsultationStatus = "PENDING" | "CONSULTED";

export type ConsultationStatusFilter = "ALL" | ConsultationStatus;

export interface ConsultationRequestItem {
  readonly id: string;
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string | null;
  readonly contactPhone: string | null;
  readonly website: string | null;
  readonly message: string;
  readonly status: ConsultationStatus;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly consultedAt: string | null;
  readonly consultedBy: string | null;
}

export interface ConsultationRequestListQuery {
  readonly status: ConsultationStatusFilter;
  readonly page: number;
  readonly size: number;
}

export interface ConsultationRequestPageResponse {
  readonly items: readonly ConsultationRequestItem[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface ConsultationRequestMarkConsultedPayload {
  readonly version: number;
}

export type ConsultationErrorCode =
  | "UNAUTHENTICATED"
  | "SESSION_EXPIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "API_NOT_CONNECTED"
  | "BACKEND_UNAVAILABLE"
  | "UPSTREAM_ERROR";

export class ConsultationServiceError extends Error {
  readonly code: ConsultationErrorCode;
  readonly status: number;
  readonly detail?: string;

  constructor(code: ConsultationErrorCode, status: number, detail?: string) {
    super(detail || code);
    this.name = "ConsultationServiceError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}
