export type AnomalyStatus = "Abnormal" | "Normal";
export type RiskLevel = "Abnormal" | "Normal" | "Undetermined";
export type ScoringSource = "AI" | "RULE" | "RULE_FALLBACK";
export type CaseStatus =
  | "Open"
  | "Assigned"
  | "Investigating"
  | "Reported"
  | "Confirmed Fraud"
  | "False Alarm"
  | "Resolved";

export type InvestigationFinding = "Suspicious" | "Legitimate" | "Need More Info";

export interface InvestigationReport {
  finding: InvestigationFinding;
  notes: string;
  evidenceNotes?: string;
  submittedAt: string;
  submittedBy: string;
}

export interface CaseNote {
  text: string;
  time: string;
  author: string;
}

export interface CaseDecision {
  status: CaseStatus;
  decidedBy: string;
  decidedAt: string;
  directive?: string;
}

export interface RuleSetEvaluation {
  ruleSet?: { id: string; name: string; version: number };
  applicable: number; evaluated: number; matched: number; failed: number;
  status: 'Complete' | 'Incomplete' | 'NotEvaluated'; result: RiskLevel; evaluatedAt: string;
  fields: Record<string, string | number | boolean>;
  rules: Array<{ id: string; name: string; version: string; conditionGroup: ConditionGroupNode; outcome: 'Matched' | 'NotMatched' | 'Error'; error?: string }>;
}
export interface TransactionRisk {
  dataOrigin?: 'sandbox' | 'import';
  ruleEvaluation?: RuleSetEvaluation;
  id: string;
  transactionReference: string;
  projectId: string;
  projectName: string;
  transactionType: string;
  entityReference: string;
  amount?: number;
  currency?: string;
  channel?: string;
  deviceId?: string;

  riskLevel: RiskLevel;
  confidence?: number;
  modelVersion?: string;
  scoringSource: ScoringSource;
  triggeredRules: string[];
  ruleEvidence?: Array<{ code: string; name: string; observed: string; condition: string }>;
  explanation?: string;
  alertId?: string;
  alertName?: string;
  caseId?: string;
  caseStatus?: CaseStatus;
  assignedInvestigator?: string;
  assignedInvestigatorId?: string;
  assignedAt?: string;
  investigationReport?: InvestigationReport;
  investigationNotes?: CaseNote[];
  caseDecision?: CaseDecision;
  processedAt: string;
}

export interface FraudGuardFilters {
  query: string;
  projectId: "all" | string;
  transactionType: "all" | string;
  riskLevel: "all" | RiskLevel;
  scoringSource: "all" | ScoringSource;
  caseStatus: "all" | CaseStatus;
  range: 7 | 30 | 90;
}

/* ── New types for interactivity ── */

export type TableTab = "all" | "alerts" | "cases";

export type SortField =
  | "riskLevel"
  | "processedAt"
  | "projectName"
  | "transactionType";

export type SortDirection = "asc" | "desc";

export interface SortState {
  field: SortField;
  direction: SortDirection;
}

export interface PaginationState {
  page: number;
  pageSize: number;
}

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

/* ── Rule Engine types ── */

export type ConditionOperator = ">" | ">=" | "<" | "<=" | "==" | "!=" | "in" | "not_in" | "between";
export type LogicGroup = "AND" | "OR";
export type RuleCategory = "velocity" | "amount" | "identity" | "behavior" | "geo" | "device" | "custom";
export type RuleLifecycleStatus = "Draft" | "Testing" | "Validated" | "Published" | "Deprecated";

export interface RuleConditionNode {
  type: "condition";
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string | number | boolean;
}

export interface ConditionGroupNode {
  type: "group";
  id: string;
  logic: LogicGroup;
  children: Array<RuleConditionNode | ConditionGroupNode>;
}

export interface RuleTemplate {
  enterpriseId?: string;
  id: string;
  name: string;
  description: string;
  category: RuleCategory;
  version: string;
  status: RuleLifecycleStatus;
  conditionGroup: ConditionGroupNode;

  enabled: boolean;
  appliesTo: {
    transactionTypes: string[];
    projects: string[];
  };
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  draft?: Omit<RuleTemplate, "draft" | "history">;
  history?: Omit<RuleTemplate, "draft" | "history">[];
}

/* ── View types ── */

export type SecondaryView =
  | "consultation-requests"
  | "plan-offers"
  | "members"
  | "risk-overview"
  | "recent-alerts"
  | "active-cases"
  | "my-cases"
  | "rule-templates"
  | "rule-testing"
  | "rule-sets"
  | "onboarding"
  | "projects"
  | "staff-specifications"
  | "staff-documents"
  | "staff-configuration"
  | "staff-woocommerce"
  | "staff-personnel"
  | "reports"
  | "audit-trail"
  | "platform-health"
  | "permissions"
  | "data-import"
  | "transactions";

/* ── Project types ── */

export interface ProjectItem {
  id: string;
  name: string;
  code: string;
  description: string;
  environment: "Production" | "Staging";
  apiKey: string;
  webhookUrl?: string;
  quota: {
    used: number;
    total: number;
    resetDate: string;
  };
  status: "Active" | "Inactive";
  createdAt: string;
}

/* ── Audit Trail types ── */

export type {
  BuildConfirmedReportFeedbackPreviewArgs,
  BuildConfirmedReportFeedbackPreviewResult,
  FeedbackActorDirectoryEntry,
  InvestigationActorReference,
  InvestigationReportFeedback,
  InvestigationReportFeedbackAlertItem,
  InvestigationReportFeedbackErrorCode,
  InvestigationReportFeedbackSnapshot,
  ReadReportFeedbackDetailResult,
  SubmitConfirmedReportFeedbackArgs,
  SubmitConfirmedReportFeedbackResult,
} from "./report-feedback";

export type InvestigationAuditAction =
  | "CASE_STATUS_UPDATED"
  | "CASE_CREATED"
  | "INVESTIGATOR_ASSIGNED"
  | "OPERATOR_SELF_ASSIGNED"
  | "REPORT_SUBMITTED"
  | "REVISION_REQUESTED"
  | "REPORT_CONFIRMED_AND_CLOSED";

export type AuditAction =
  | InvestigationAuditAction
  | "REPORT_FEEDBACK_SENT"
  | "RULE_UPDATED"
  | "PROJECT_UPDATED"
  | "RULE_CREATED"
  | "RULE_TOGGLED"
  | "RULE_DELETED"
  | "API_KEY_GENERATED"
  | "WEBHOOK_UPDATED"
  | "ALERT_REVIEWED"
  | "EXPORT_GENERATED";

export type ExtendedAuditAction = AuditAction;

export interface AuditLogEntry {
  enterpriseId?: string;
  id: string;
  timestamp: string;
  actor: {
    name: string;
    email: string;
    role: string;
  };
  action: AuditAction;
  target: string;
  ipAddress: string;
  details: string;
}

/* ── RBAC types ── */

export type UserRole =
  | "Platform Admin"
  | "Implementation Staff"
  | "SME Admin"
  | "Operator"
  | "Investigator"
  | "Viewer";

export interface UserProfile {
  enterpriseId?: string;
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  avatarLetter: string;
  avatarBg: string;
  description: string;
}

export interface RolePermissions {
  canManageProjects: boolean;
  canManageRules: boolean;
  canManageCases: boolean; // Phân công, phê duyệt kết quả điều tra, đóng/xác nhận case
  canInvestigateCases: boolean; // Thêm ghi chú điều tra, đề xuất kết quả, nộp báo cáo
  canViewAllCases: boolean; // Xem toàn bộ hàng đợi case (Operation, SME Admin, Viewer, Platform Admin)
  canViewAudit: boolean;
  canExport: boolean;
  isReadOnly: boolean;
  isSuperAdmin: boolean;
  canAccessRuleTesting: boolean;
  canAccessOnboarding: boolean;
}

/* ── Platform Health & Tenant types ── */

export type ServiceStatus = "Healthy" | "Degraded" | "Offline";

export interface MicroserviceHealth {
  id: string;
  name: string;
  type: "AI Service" | "Rule Gateway" | "Message Queue" | "Database / Cache";
  version: string;
  status: ServiceStatus;
  latencyMs: number;
  throughput: string;
  cpuUsage: number;
  memoryUsage: number;
  uptime: string;
  details: string;
}

export interface SmeTenantItem {
  id: string;
  name: string;
  code: string;
  plan: "Free Tier" | "Growth" | "Enterprise";
  scoringEngine: "Dynamic Rules" | "AI Detection + Fallback";
  totalTransactions: number;
  quotaLimit: number;
  quotaUsed: number;
  status: "Active" | "Warning" | "Suspended";
  joinedDate: string;
  activeProjectsCount: number;
}

export interface FallbackHourlyPoint {
  time: string;
  totalRequests: number;
  aiRequests: number;
  fallbackRequests: number;
  avgLatencyMs: number;
}

