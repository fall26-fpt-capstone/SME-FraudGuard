export type PlatformDashboardGranularity = "DAY" | "MONTH";

export interface PlatformDashboardPeriod {
  readonly from: string;
  readonly to: string;
  readonly previousFrom: string;
  readonly previousTo: string;
  readonly granularity: PlatformDashboardGranularity;
}

export interface PlatformDashboardEnterprises {
  readonly total: number;
  readonly activated: number;
  readonly onboarding: number;
  readonly free: number;
  readonly subscription: number;
  readonly expiredSubscription: number;
}

export interface PlatformDashboardRevenueSource {
  readonly source: string;
  readonly amount: string;
  readonly recognitionCount: number;
}

export interface PlatformDashboardRevenuePoint {
  readonly date: string;
  readonly amount: string;
  readonly recognitionCount: number;
}

export interface PlatformDashboardRevenue {
  readonly currency: string;
  readonly recognizedAmount: string;
  readonly recognitionCount: number;
  readonly previousAmount: string;
  readonly changePercent: string | null;
  readonly sources: readonly PlatformDashboardRevenueSource[];
  readonly series: readonly PlatformDashboardRevenuePoint[];
}

export interface PlatformDashboardSnapshot {
  readonly generatedAt: string;
  readonly timezone: string;
  readonly period: PlatformDashboardPeriod;
  readonly enterprises: PlatformDashboardEnterprises;
  readonly availableOffers: number;
  readonly revenue: PlatformDashboardRevenue;
}

export interface PlatformDashboardQuery {
  readonly from: string;
  readonly to: string;
  readonly granularity: PlatformDashboardGranularity;
  readonly currency: string;
}
