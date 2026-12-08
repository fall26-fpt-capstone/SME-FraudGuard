export interface WorkspaceDirectoryItem {
  readonly id: string;
  readonly workspaceKey: string;
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WorkspaceMetadataUpdatePayload {
  readonly version: number;
  readonly enterpriseName: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string | null;
}

export interface WorkspaceListQuery {
  readonly search?: string;
  readonly page?: number;
  readonly size?: number;
}

export interface NormalizedWorkspaceListQuery {
  readonly search: string;
  readonly page: number;
  readonly size: number;
}

export interface WorkspacePageResponse {
  readonly items: readonly WorkspaceDirectoryItem[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceHistoryQuery {
  readonly page?: number;
  readonly size?: number;
}

export interface NormalizedWorkspaceHistoryQuery {
  readonly page: number;
  readonly size: number;
}

export interface WorkspaceHistoryItem {
  readonly id: string;
  readonly actorId: string;
  readonly actorName?: string | null;
  readonly action: string;
  readonly workspaceVersion: number;
  readonly occurredAt: string;
  readonly details: Record<string, unknown> | null;
}

export interface WorkspaceHistoryPageResponse {
  readonly items: readonly WorkspaceHistoryItem[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceStaffAssignmentsQuery {
  readonly page?: number;
  readonly size?: number;
}

export type NormalizedWorkspaceStaffAssignmentsQuery =
  NormalizedWorkspaceHistoryQuery;

export interface WorkspaceStaffAssignmentItem {
  readonly staffId: string;
  readonly assignedAt: string;
}

export interface WorkspaceStaffAssignmentPageResponse {
  readonly items: readonly WorkspaceStaffAssignmentItem[];
  readonly workspaceVersion: number;
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceEligibleStaffQuery {
  readonly search?: string;
  readonly page?: number;
  readonly size?: number;
}

export type NormalizedWorkspaceEligibleStaffQuery =
  NormalizedWorkspaceListQuery;

export interface WorkspaceEligibleStaffItem {
  readonly id: string;
  readonly loginName: string;
}

export interface WorkspaceEligibleStaffPageResponse {
  readonly items: readonly WorkspaceEligibleStaffItem[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceAssignStaffPayload {
  readonly staffId: string;
  readonly version: number;
}

export type WorkspaceRemoveStaffPayload = WorkspaceAssignStaffPayload;

export interface WorkspaceStaffAssignmentResult {
  readonly workspaceId: string;
  readonly staffId: string;
  readonly assigned: boolean;
  readonly workspaceVersion: number;
}

export interface WorkspaceSpecificationItem {
  readonly workspaceId: string;
  readonly businessSpecification: string;
  readonly fieldDescriptions: string | null;
  readonly knownAnomalyConditions: string | null;
  readonly version: number;
  readonly updatedAt: string;
}

export interface WorkspaceSpecificationCreatePayload {
  readonly businessSpecification: string;
  readonly fieldDescriptions: string | null;
  readonly knownAnomalyConditions: string | null;
}

export interface WorkspaceSpecificationUpdatePayload {
  readonly version: number;
  readonly specification: WorkspaceSpecificationCreatePayload;
}

export type WorkspaceSpecificationNotFoundReason =
  | "NOT_SUBMITTED"
  | "WORKSPACE_NOT_FOUND"
  | "AMBIGUOUS";

export type WorkspaceErrorCode =
  | "UNAUTHENTICATED"
  | "SESSION_EXPIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "CSRF_REJECTED"
  | "VALIDATION_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "BACKEND_UNAVAILABLE"
  | "UPSTREAM_ERROR";

export type WorkspaceConflictReason =
  | "STALE_VERSION"
  | "DUPLICATE_NAME"
  | "UNKNOWN";

export interface WorkspaceApiErrorBody {
  readonly errorCode: WorkspaceErrorCode;
  readonly status: number;
  readonly detail?: string;
}

export type WorkspaceSubdomainStatus =
  | "AVAILABLE"
  | "TAKEN"
  | "RESERVED"
  | "INVALID_FORMAT";

export interface WorkspaceSubdomainCheckResult {
  readonly workspaceKey: string;
  readonly hostname: string | null;
  readonly available: boolean;
  readonly status: WorkspaceSubdomainStatus;
}

export interface WorkspaceCreatePayload {
  readonly enterpriseName: string;
  readonly workspaceKey: string;
  readonly contactName: string;
  readonly contactEmail: string;
  readonly contactPhone: string;
  readonly adminUsername: string;
  readonly adminName: string;
  readonly adminDeliveryEmail: string;
}

export interface ProvisionedAdministratorItem {
  readonly id: string;
  readonly workspaceId: string;
  readonly loginName: string;
  readonly displayName: string;
  readonly contactEmail: string;
  readonly role: "SME_ADMIN";
  readonly enabled: boolean;
  readonly setupPending: boolean;
  readonly deliveryStatus: string;
  readonly setupExpiresAt: string | null;
  readonly version: number;
}

export interface WorkspaceProvisionedResponse {
  readonly enterprise: WorkspaceDirectoryItem;
  readonly administrator: ProvisionedAdministratorItem;
}

export type WorkspaceCreateConflictReason =
  | "WORKSPACE_KEY_UNAVAILABLE"
  | "ADMIN_LOGIN_CONFLICT"
  | "ENTERPRISE_NAME_CONFLICT"
  | "GENERIC_CONFLICT";

export type WorkspacePersonnelRole =
  | "SME_ADMIN"
  | "OPERATOR"
  | "INVESTIGATOR";

export type WorkspaceProvisionablePersonnelRole = "OPERATOR" | "INVESTIGATOR";

export interface WorkspacePersonnelCreatePayload {
  readonly username: string;
  readonly displayName: string;
  readonly contactEmail: string;
  readonly role: WorkspaceProvisionablePersonnelRole;
  readonly confirmationReference: string;
  readonly requester: string;
}

export interface WorkspacePersonnelItem {
  readonly id: string;
  readonly workspaceId: string;
  readonly loginName: string;
  readonly displayName: string;
  readonly contactEmail: string;
  readonly role: WorkspacePersonnelRole;
  readonly enabled: boolean;
  readonly setupPending: boolean;
  readonly deliveryStatus: string;
  readonly setupExpiresAt: string | null;
  readonly version: number;
  readonly deletedAt?: string | null;
}

export interface WorkspaceReplaceAdministratorPayload {
  readonly previousAdminId: string;
  readonly version: number;
  readonly username: string;
  readonly displayName: string;
  readonly deliveryEmail: string;
  readonly confirmationReference: string;
}

export interface WorkspacePersonnelLifecyclePayload {
  readonly version: number;
  readonly confirmationReference: string;
}

export interface WorkspaceFieldPermissionsPayload {
  readonly version: number;
  readonly fields: readonly string[];
}

export interface WorkspacePersonnelListResponse {
  readonly items: readonly WorkspacePersonnelItem[];
}

export interface WorkspaceSetupDeliveryPayload {
  readonly version: number;
}

export interface WorkspacePersonnelChangePayload {
  readonly version: number;
  readonly role: WorkspaceProvisionablePersonnelRole | null;
  readonly lock: boolean;
  readonly confirmationReference: string;
}

export interface WorkspacePersonnelHistoryItem {
  readonly id: string;
  readonly actorId: string | null;
  readonly action: string;
  readonly confirmationReference: string | null;
  readonly requester: string | null;
  readonly role: WorkspacePersonnelRole;
  readonly enabled: boolean;
  readonly accountVersion: number;
  readonly occurredAt: string | null;
}

export interface WorkspaceDocumentItem {
  readonly id: string;
  readonly fileName: string;
  readonly byteSize: number;
  readonly uploadedBy: string;
  readonly uploadedAt: string;
}

export interface WorkspaceDocumentsQuery {
  readonly page?: number;
  readonly size?: number;
}

export type WorkspaceConfigurationDraftNotFoundReason =
  | "DRAFT_NOT_FOUND"
  | "WORKSPACE_NOT_FOUND"
  | "AMBIGUOUS";

export type WorkspaceConfigurationFieldType =
  | "STRING"
  | "NUMBER"
  | "BOOLEAN"
  | "INSTANT";

export type WorkspaceConfigurationTransform =
  | "IDENTITY"
  | "TRIM"
  | "UPPERCASE"
  | "DECIMAL"
  | "BOOLEAN"
  | "ISO_INSTANT"
  | "DIFFERENT_TEXT";

export type WorkspaceConfigurationLogic = "AND" | "OR";

export type WorkspaceConfigurationOperator =
  | "EQ"
  | "NE"
  | "GT"
  | "GTE"
  | "LT"
  | "LTE"
  | "IN"
  | "NOT_IN"
  | "HAS_VALUE"
  | "HAS_NO_VALUE";

export interface WorkspaceConfigurationField {
  readonly name: string;
  readonly type: WorkspaceConfigurationFieldType;
  readonly required: boolean;
  readonly sensitive: boolean;
  readonly description: string | null;
}

export interface WorkspaceConfigurationBinding {
  readonly target: string;
  readonly source: string;
  readonly transform: WorkspaceConfigurationTransform | null;
  readonly otherSource: string | null;
}

export interface WorkspaceConfigurationCondition {
  readonly field: string;
  readonly operator: WorkspaceConfigurationOperator;
  readonly value: unknown;
}

export interface WorkspaceConfigurationRule {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly enabled: boolean;
  readonly logic: WorkspaceConfigurationLogic;
  readonly conditions: readonly WorkspaceConfigurationCondition[];
}

export interface WorkspaceRuleConfiguration {
  readonly fields: readonly WorkspaceConfigurationField[];
  readonly jsonMapping: readonly WorkspaceConfigurationBinding[];
  readonly csvMapping: readonly WorkspaceConfigurationBinding[];
  readonly rules: readonly WorkspaceConfigurationRule[];
}

export interface WorkspaceConfigurationDraft {
  readonly workspaceId: string;
  readonly version: number;
  readonly specificationVersion: number;
  readonly definition: WorkspaceRuleConfiguration;
  readonly updatedAt: string;
}

export interface WorkspaceConfigurationDraftSavePayload {
  readonly version: number | null;
  readonly definition: WorkspaceRuleConfiguration;
}

export interface WorkspaceRuleLibraryItem {
  readonly id: string;
  readonly version: number;
  readonly rule: WorkspaceConfigurationRule;
  readonly deleted: boolean;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

export interface WorkspaceRuleLibraryCreatePayload {
  readonly rule: WorkspaceConfigurationRule;
}

export interface WorkspaceRuleLibraryUpdatePayload {
  readonly version: number;
  readonly rule: WorkspaceConfigurationRule;
}

export type WorkspaceConfigurationChannel = "JSON" | "CSV";

export type WorkspaceConfigurationExpectedOutcome = "NORMAL" | "ABNORMAL";

export type WorkspaceConfigurationRowOutcome =
  | "VALID"
  | "INVALID"
  | "ABNORMAL"
  | "NORMAL";

export interface WorkspaceConfigurationConditionResult {
  readonly field: string;
  readonly operator: string;
  readonly matched: boolean;
}

export interface WorkspaceConfigurationRuleResult {
  readonly ruleId: string;
  readonly name: string;
  readonly matched: boolean;
  readonly conditions: readonly WorkspaceConfigurationConditionResult[];
}

export interface WorkspaceConfigurationEvalRow {
  readonly row: number;
  readonly outcome: WorkspaceConfigurationRowOutcome;
  readonly normalized: Record<string, unknown>;
  readonly rules: readonly WorkspaceConfigurationRuleResult[];
  readonly error: string | null;
}

export interface WorkspaceConfigurationPreviewResponse {
  readonly channel: WorkspaceConfigurationChannel;
  readonly rows: readonly WorkspaceConfigurationEvalRow[];
}

export interface WorkspaceConfigurationTestReceipt {
  readonly id: string;
  readonly workspaceId: string;
  readonly draftVersion: number;
  readonly specificationVersion: number;
  readonly channel: WorkspaceConfigurationChannel;
  readonly evaluatorVersion: string;
  readonly total: number;
  readonly errors: number;
  readonly abnormal: number;
  readonly labeled: number;
  readonly mismatches: number;
  readonly passed: boolean;
  readonly executedBy: string;
  readonly createdAt: string;
}

export interface WorkspaceConfigurationTestResponse {
  readonly receipt: WorkspaceConfigurationTestReceipt;
  readonly rows: readonly WorkspaceConfigurationEvalRow[];
}

export interface WorkspaceConfigurationReceiptPageResponse {
  readonly items: readonly WorkspaceConfigurationTestReceipt[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceConfigurationSamplesPayload {
  readonly version: number;
  readonly channel: WorkspaceConfigurationChannel;
  readonly rowsJson?: string;
  readonly csv?: string;
  readonly expected?: readonly WorkspaceConfigurationExpectedOutcome[];
}

export interface WorkspaceConfigurationRelease {
  readonly id: string;
  readonly workspaceId: string;
  readonly number: number;
  readonly draftVersion: number;
  readonly specificationVersion: number;
  readonly evaluatorVersion: string;
  readonly definition: WorkspaceRuleConfiguration;
  readonly jsonTestId: string;
  readonly csvTestId: string;
  readonly reviewNote: string;
  readonly publishedBy: string;
  readonly publishedAt: string;
  readonly readinessBy: string | null;
  readonly readinessAt: string | null;
  readonly confirmationReference: string | null;
}

export interface WorkspaceConfigurationReleasePageResponse {
  readonly items: readonly WorkspaceConfigurationRelease[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceConfigurationPublishPayload {
  readonly version: number;
  readonly jsonTestId: string;
  readonly csvTestId: string;
  readonly reviewNote: string;
  readonly approved: true;
}

export interface WorkspaceConfigurationReadinessPayload {
  readonly confirmationReference: string;
  readonly reviewed: true;
}

export type WorkspaceHandoverStage =
  | "AWAITING_READINESS"
  | "READY_FOR_REVIEW"
  | "APPROVED"
  | "ACTIVE"
  | "CHANGES_REQUESTED"
  | "STALE_CONFIGURATION"
  | "READINESS_REVOKED";

export interface WorkspaceHandoverStatus {
  readonly workspaceId: string;
  readonly version: number;
  readonly stage: WorkspaceHandoverStage;
  readonly draftVersion: number | null;
  readonly specificationVersion: number | null;
  readonly releaseId: string | null;
  readonly readyBy: string | null;
  readonly readyAt: string | null;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly activatedBy: string | null;
  readonly activatedAt: string | null;
  readonly comment: string | null;
}

export interface WorkspaceHandoverReviewPayload {
  readonly version: number;
  readonly releaseId: string;
  readonly approved: boolean;
  readonly comment: string | null;
}

export interface WorkspaceHandoverChangePayload {
  readonly version: number;
  readonly comment: string;
}

export type WorkspacePlanType = "FREE" | "SUBSCRIPTION";
export type WorkspaceBillingPeriod = "MONTH" | "YEAR";
export type WorkspaceActivationState = "ACTIVE" | "AWAITING_ACTIVATION";

export interface WorkspaceInitialPlanAllocation {
  readonly workspaceId: string;
  readonly version: number;
  readonly offerId: string;
  readonly offerName: string;
  readonly planType: WorkspacePlanType;
  readonly period: WorkspaceBillingPeriod | null;
  readonly allocatedBy: string;
  readonly allocatedAt: string;
}

export interface WorkspaceInitialPlanAllocatePayload {
  readonly version?: number;
  readonly offerId: string;
  readonly offerVersion: number;
  readonly period: WorkspaceBillingPeriod | null;
}

export interface WorkspaceActivationPayload {
  readonly version: number;
  readonly releaseId: string;
  readonly accepted: true;
}

export interface WorkspaceSubscriptionCurrent {
  readonly workspaceId: string;
  readonly activationState: WorkspaceActivationState;
  readonly planType: WorkspacePlanType;
  readonly activatedAt: string | null;
  readonly validFrom: string | null;
  readonly validUntil: string | null;
  readonly canUseAi: boolean;
  readonly canCreateCases: boolean;
  readonly canPurchase: boolean;
  readonly gatewayAvailable: boolean;
  readonly initialAllocation: WorkspaceInitialPlanAllocation | null;
}

export type WorkspacePlanPurchaseStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | string;

export interface WorkspacePlanPurchaseCreatePayload {
  readonly requestId: string;
  readonly offerId: string;
  readonly offerVersion: number;
  readonly period: WorkspaceBillingPeriod;
}

export interface WorkspacePlanPurchase {
  readonly id: string;
  readonly requestId: string;
  readonly offerId: string;
  readonly offerName: string;
  readonly offerVersion: number;
  readonly period: WorkspaceBillingPeriod;
  readonly amount: number;
  readonly currency: string;
  readonly taxTreatment: string;
  readonly status: WorkspacePlanPurchaseStatus;
  readonly createdAt: string;
  readonly checkoutExpiresAt: string;
  readonly checkoutUrl: string;
  readonly providerTransactionNo: string | null;
  readonly paidAt: string | null;
  readonly appliedFrom: string | null;
  readonly appliedUntil: string | null;
}

export interface WorkspacePlanPurchasePageResponse {
  readonly items: readonly WorkspacePlanPurchase[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export type WorkspaceImportStatus = "PROCESSING" | "COMPLETED" | "FAILED" | string;
export type WorkspaceImportRowStatus =
  | "PROCESSED"
  | "DUPLICATE"
  | "INVALID"
  | "CONFLICT"
  | string;

export interface WorkspaceImportRow {
  readonly row: number;
  readonly status: WorkspaceImportRowStatus;
  readonly transactionId: string | null;
  readonly error: string | null;
}

export interface WorkspaceImportResponse {
  readonly id: string;
  readonly releaseId: string;
  readonly status: WorkspaceImportStatus;
  readonly total: number;
  readonly accepted: number;
  readonly duplicates: number;
  readonly errors: number;
  readonly rows: readonly WorkspaceImportRow[];
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface WorkspaceCsvImportPayload {
  readonly csv: string;
  readonly idColumn: string;
  readonly timeColumn: string;
}

export type WorkspaceAlertSource = "AI" | "RULE" | string;

export interface WorkspaceAlertConditionEvidence {
  readonly field: string;
  readonly operator: string;
  readonly expected: unknown;
  readonly matched: boolean;
}

export interface WorkspaceAlertRuleEvidence {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly conditions: readonly WorkspaceAlertConditionEvidence[];
}

export interface WorkspaceDetectionAttempt {
  readonly id: string;
  readonly transactionId: string;
  readonly releaseId: string;
  readonly source: "AI" | "RULE" | "RULE_FALLBACK" | string;
  readonly outcome: string;
  readonly evaluatorVersion: string | null;
  readonly modelVersion: string | null;
  readonly rules: readonly WorkspaceAlertRuleEvidence[];
  readonly createdAt: string;
}

export interface WorkspaceDetectionAlert {
  readonly id: string;
  readonly transactionId: string;
  readonly attemptId: string;
  readonly source: WorkspaceAlertSource;
  readonly rules: readonly WorkspaceAlertRuleEvidence[];
  readonly createdAt: string;
  readonly version: number;
  readonly flagged: boolean;
}

export interface WorkspaceDetectionAlertPageResponse {
  readonly items: readonly WorkspaceDetectionAlert[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceAlertReviewPayload {
  readonly version: number;
  readonly flagged: boolean;
}

export interface WorkspaceAlertReviewEvent {
  readonly id: string;
  readonly actorId: string;
  readonly version: number;
  readonly flagged: boolean;
  readonly occurredAt: string;
}

export interface WorkspaceAlertReviewHistoryPageResponse {
  readonly items: readonly WorkspaceAlertReviewEvent[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceTransactionDetail {
  readonly id: string;
  readonly occurredAt: string;
  readonly acceptedAt: string;
  readonly channel: string;
  readonly releaseId: string;
  readonly values: Readonly<Record<string, unknown>>;
  readonly attempts: readonly WorkspaceDetectionAttempt[];
}

export type WorkspaceNotificationKind =
  | "ALERT_CREATED"
  | "CASE_OPENED"
  | "INVESTIGATOR_ASSIGNED"
  | "SELF_INVESTIGATION_STARTED"
  | "FINDINGS_SAVED"
  | "REPORT_SUBMITTED"
  | "CASE_CLOSED"
  | "ADDITIONAL_WORK_REQUESTED"
  | (string & {});

export interface WorkspaceNotification {
  readonly id: string;
  readonly kind: WorkspaceNotificationKind;
  readonly referenceId: string;
  readonly createdAt: string;
  readonly readAt: string | null;
}

export interface WorkspaceNotificationPageResponse {
  readonly items: readonly WorkspaceNotification[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export type WorkspaceEmailDeliveryStatus =
  | "PENDING"
  | "RETRY"
  | "SUBMITTED"
  | "FAILED"
  | "CANCELLED"
  | (string & {});

export interface WorkspaceEmailDelivery {
  readonly notificationId: string;
  readonly version: number;
  readonly status: WorkspaceEmailDeliveryStatus;
  readonly attempts: number;
  readonly nextAttemptAt: string | null;
  readonly submittedAt: string | null;
  readonly failureCode: string | null;
}

export interface WorkspaceEmailRetryPayload {
  readonly version: number;
}

export type WorkspaceReportCategory = "DETECTION" | "INVESTIGATION" | "ALL";

export interface WorkspaceReportingOverview {
  readonly workspaceId: string;
  readonly asOf: string;
  readonly planType: WorkspacePlanType;
  readonly transactions: number;
  readonly detection: Readonly<Record<string, number>>;
  readonly cases: Readonly<Record<string, number>>;
}

export interface WorkspaceEnterpriseReport {
  readonly id: string;
  readonly workspaceId: string;
  readonly generatedBy: string;
  readonly generatedAt: string;
  readonly from: string;
  readonly to: string;
  readonly category: WorkspaceReportCategory;
  readonly status: string;
  readonly counts: Readonly<Record<string, number>>;
}

export interface WorkspaceGenerateReportPayload {
  readonly from: string;
  readonly to: string;
  readonly category: WorkspaceReportCategory;
}

export interface WorkspaceOperationalFailure {
  readonly reference: string | null;
  readonly occurredAt: string;
  readonly category: string;
  readonly status: number;
}

export interface PlatformOperationsSnapshot {
  readonly observedAt: string;
  readonly from: string;
  readonly to: string;
  readonly database: string;
  readonly ai: string;
  readonly emailDispatcher: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly coverage: Readonly<Record<string, string>>;
  readonly recentFailures: readonly WorkspaceOperationalFailure[];
  readonly telemetryStartedAt: string;
}

export type PlatformAiConnectionState =
  | "DISABLED"
  | "NOT_CONFIGURED"
  | "READY"
  | "UNAVAILABLE"
  | (string & {});

export interface PlatformAiConnection {
  readonly enabled: boolean;
  readonly configured: boolean;
  readonly available: boolean;
  readonly state: PlatformAiConnectionState;
  readonly modelVersion: string | null;
  readonly version: number;
  readonly updatedAt: string | null;
  readonly updatedBy: string | null;
}

export interface PlatformAiConnectionUpdatePayload {
  readonly enabled: boolean;
  readonly version: number;
}

export interface EnterpriseAuditEvent {
  readonly id: string;
  readonly actorId: string | null;
  readonly action: string;
  readonly objectId: string | null;
  readonly occurredAt: string;
}

export interface EnterpriseAuditEventPageResponse {
  readonly items: readonly EnterpriseAuditEvent[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export type WorkspaceConfigurationApplicationStatus =
  | "SUBMITTED"
  | "APPROVED"
  | "APPLIED"
  | "RETURNED"
  | "CHANGES_REQUESTED"
  | "SUPERSEDED";

export type WorkspaceConfigurationBlockingReason =
  | "BASE_RELEASE_CHANGED"
  | "DRAFT_CHANGED"
  | "SPECIFICATION_CHANGED"
  | "EVALUATOR_CHANGED"
  | "READINESS_REQUIRED"
  | "READINESS_REVOKED";

export interface WorkspaceConfigurationOperation {
  readonly workspaceId: string;
  readonly activeReleaseId: string;
  readonly releaseNumber: number;
  readonly activatedAt: string;
  readonly appliedAt: string;
  readonly lastApplicationId: string | null;
}

export interface WorkspaceConfigurationApplication {
  readonly id: string;
  readonly workspaceId: string;
  readonly version: number;
  readonly baseReleaseId: string;
  readonly releaseId: string;
  readonly status: WorkspaceConfigurationApplicationStatus;
  readonly confirmationReference: string;
  readonly submittedBy: string;
  readonly submittedAt: string;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly appliedBy: string | null;
  readonly appliedAt: string | null;
  readonly blockingReason: WorkspaceConfigurationBlockingReason | null;
}

export interface WorkspaceConfigurationApplicationsPageResponse {
  readonly items: readonly WorkspaceConfigurationApplication[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceConfigurationApplicationEvent {
  readonly id: string;
  readonly actorId: string;
  readonly action: string;
  readonly version: number;
  readonly note: string | null;
  readonly occurredAt: string;
}

export interface WorkspaceConfigurationApplicationHistoryPageResponse {
  readonly items: readonly WorkspaceConfigurationApplicationEvent[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceConfigurationApplicationSubmitPayload {
  readonly baseReleaseId: string;
  readonly releaseId: string;
  readonly confirmationReference: string;
}

export interface WorkspaceConfigurationApplicationReviewPayload {
  readonly version: number;
  readonly approved: boolean;
  readonly comment: string | null;
}

export interface WorkspaceConfigurationApplicationChangesPayload {
  readonly version: number;
  readonly comment: string;
}

export interface WorkspaceConfigurationApplicationApplyPayload {
  readonly version: number;
  readonly accepted: true;
}

export interface WorkspaceIngestionKeyMetadata {
  readonly id: string;
  readonly label: string;
  readonly issuedAt: string;
  readonly revokedAt: string | null;
}

export interface WorkspaceIngestionIssuedKey {
  readonly metadata: WorkspaceIngestionKeyMetadata;
  readonly apiKey: string;
}

export interface WorkspaceIngestionKeyCreatePayload {
  readonly label: string;
}

export interface WorkspaceTransactionsPageResponse {
  readonly items: readonly WorkspaceTransactionDetail[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceTransactionRevealPayload {
  readonly fields: readonly string[];
}

export interface WorkspaceTransactionRecoveryReceipt {
  readonly id: string;
  readonly status: string;
  readonly duplicate: boolean;
  readonly detection: WorkspaceDetectionAttempt | null;
}

export type WorkspaceCaseStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "PENDING_REVIEW"
  | "CLOSED"
  | string;

export type WorkspaceCaseConclusion =
  | "CONFIRMED_FRAUD"
  | "ABNORMAL_LEGITIMATE"
  | "FALSE_ALERT"
  | "INSUFFICIENT_EVIDENCE";

export interface WorkspaceInvestigationCase {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly description: string;
  readonly status: WorkspaceCaseStatus;
  readonly createdBy: string;
  readonly assignedTo: string | null;
  readonly conclusion: WorkspaceCaseConclusion | null;
  readonly alertIds: readonly string[];
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface WorkspaceInvestigationCasePageResponse {
  readonly items: readonly WorkspaceInvestigationCase[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export interface WorkspaceCaseInvestigator {
  readonly id: string;
  readonly displayName: string;
}

export interface WorkspaceCaseReportAttachment {
  readonly fileName: string;
  readonly byteSize: number;
}

export interface WorkspaceCaseReport {
  readonly id: string;
  readonly number: number;
  readonly submittedBy: string;
  readonly findings: string;
  readonly proposedConclusion: WorkspaceCaseConclusion;
  readonly submittedAt: string;
  readonly attachment?: WorkspaceCaseReportAttachment | null;
}

export interface WorkspaceCaseHistoryEvent {
  readonly id: string;
  readonly actor: string;
  readonly action: string;
  readonly version: number;
  readonly note: string;
  readonly occurredAt: string;
}

export interface WorkspaceCaseCreatePayload {
  readonly title: string;
  readonly description: string;
  readonly alertIds: readonly string[];
}

export interface WorkspaceCaseAssignPayload {
  readonly version: number;
  readonly investigatorId: string;
  readonly note: string;
}

export interface WorkspaceCaseStartPayload {
  readonly version: number;
  readonly note: string;
}

export interface WorkspaceCaseNotePayload {
  readonly version: number;
  readonly findings: string;
  readonly transactionIds: readonly string[];
}

export interface WorkspaceCaseReportPayload {
  readonly version: number;
  readonly findings: string;
  readonly proposedConclusion: WorkspaceCaseConclusion;
}

export interface WorkspaceCaseReviewPayload {
  readonly version: number;
  readonly approved: boolean;
  readonly conclusion: WorkspaceCaseConclusion | null;
  readonly note: string;
}

export type WorkspaceWooCommerceConnectionState =
  | "AWAITING_SETUP"
  | "REACHABLE_UNVERIFIED"
  | "VERIFIED"
  | "DISABLED"
  | (string & {});

export interface WorkspaceWooCommerceConnection {
  readonly id: string;
  readonly workspaceId: string;
  readonly label: string;
  readonly sourceUrl: string;
  readonly webhookUrl: string;
  readonly version: number;
  readonly enabled: boolean;
  readonly state: WorkspaceWooCommerceConnectionState;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lastPingAt: string | null;
  readonly verifiedAt: string | null;
  readonly lastReceivedAt: string | null;
  readonly lastOutcome: string | null;
}

export interface WorkspaceWooCommerceIssuedSecret {
  readonly connection: WorkspaceWooCommerceConnection;
  readonly secret: string;
}

export interface WorkspaceWooCommerceCreatePayload {
  readonly label: string;
  readonly sourceUrl: string;
}

export interface WorkspaceWooCommerceStatusPayload {
  readonly version: number;
  readonly enabled: boolean;
}

export interface WorkspaceWooCommerceRotatePayload {
  readonly version: number;
}
