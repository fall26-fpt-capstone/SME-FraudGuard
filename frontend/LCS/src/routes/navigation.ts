import { canAccessView } from "@/utils/permissions";
import type { SecondaryView, UserProfile, ScoringSource } from "@/types/fraudguard";
import type { TranslationKey } from "@/config/translations";
import type { LucideIcon } from "lucide-react";
import {
  Building2,
  Activity,
  AlertTriangle,
  Briefcase,
  FolderKanban,
  Users,
  FileText,
  History,
  Server,
  ShieldCheck,
  CreditCard,
  MessageSquare,
  Upload,
  FileSpreadsheet,
  Paperclip,
  Sliders,
  Globe,
} from "lucide-react";

export function getOperatorAlertSources(plan?: string): ScoringSource[] {
  return plan === "Subscription" ? ["AI", "RULE_FALLBACK"] : plan === "Free" ? ["RULE"] : [];
}

interface NavItem {
  label: string;
  id: SecondaryView;
  icon: LucideIcon;
  badge?: string | number;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export function getSectionsForRole(role?: string, t?: TranslationKey): NavSection[] {
  return roleSections(role, t)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => canAccessView(role as UserProfile["role"], item.id)),
    }))
    .filter((section) => section.items.length);
}

function isVietnamese(t?: TranslationKey): boolean {
  return Boolean(t?.langLabel === "VI" || t?.nav?.items?.projects?.includes("Dự án"));
}

function roleSections(role?: string, t?: TranslationKey): NavSection[] {
  const nav = t?.nav;
  const vi = isVietnamese(t);

  if (role === "Platform Admin") {
    return [
      {
        title: nav?.sections.platformSystem || (vi ? "HỆ THỐNG NỀN TẢNG" : "PLATFORM"),
        items: [
          {
            id: "onboarding",
            label: nav?.items.onboarding || (vi ? "Thiết lập Doanh nghiệp" : "Enterprise setup"),
            icon: Building2,
          },
          {
            id: "consultation-requests",
            label: nav?.items.consultationRequests || (vi ? "Yêu cầu tư vấn" : "Consultation requests"),
            icon: MessageSquare,
          },
          {
            id: "plan-offers",
            label: vi ? "Gói dịch vụ" : "Plan offers",
            icon: CreditCard,
          },
          {
            id: "platform-health",
            label: nav?.items.platformHealth || (vi ? "Tình trạng hệ thống" : "Platform health"),
            icon: Server,
          },
          {
            id: "permissions",
            label: vi ? "Phân quyền" : "Permissions",
            icon: ShieldCheck,
          },
        ],
      },
    ];
  }

  if (role === "Implementation Staff") {
    return [
      {
        title: vi ? "TRIỂN KHAI DOANH NGHIỆP" : "ENTERPRISE DEPLOYMENT",
        items: [
          {
            id: "projects",
            label: nav?.items.assignedWorkspaces || (vi ? "Doanh nghiệp được phân công" : "Assigned enterprises"),
            icon: Building2,
          },
          {
            id: "staff-specifications",
            label: vi ? "Đặc tả nghiệp vụ" : "Business specifications",
            icon: FileText,
          },
          {
            id: "staff-documents",
            label: vi ? "Tài liệu đính kèm" : "Attached documents",
            icon: Paperclip,
          },
          {
            id: "staff-configuration",
            label: vi ? "Cấu hình dữ liệu & quy tắc" : "Data & rule configuration",
            icon: Sliders,
          },
          {
            id: "staff-woocommerce",
            label: vi ? "Kết nối WooCommerce" : "WooCommerce connections",
            icon: Globe,
          },
          {
            id: "staff-personnel",
            label: vi ? "Nhân sự doanh nghiệp" : "Enterprise personnel",
            icon: Users,
          },
        ],
      },
    ];
  }

  if (role === "Operator") {
    return [
      {
        title: nav?.sections.operationQueue || (vi ? "VẬN HÀNH" : "OPERATION QUEUE"),
        items: [
          {
            id: "risk-overview",
            label: vi ? "Giám sát rủi ro" : "Risk monitoring",
            icon: Activity,
          },
          {
            id: "recent-alerts",
            label: vi ? "Cảnh báo phát hiện" : "Detection alerts",
            icon: AlertTriangle,
          },
          {
            id: "active-cases",
            label: vi ? "Hồ sơ điều tra" : "Investigation cases",
            icon: Briefcase,
          },
          {
            id: "data-import",
            label: vi ? "Nhập dữ liệu" : "Data import",
            icon: Upload,
          },
          {
            id: "transactions",
            label: vi ? "Giao dịch" : "Transactions",
            icon: FileSpreadsheet,
          },
        ],
      },
      {
        title: vi ? "BÁO CÁO" : "REPORTING",
        items: [
          {
            id: "reports",
            label: vi ? "Báo cáo doanh nghiệp" : "Enterprise reports",
            icon: FileText,
          },
        ],
      },
    ];
  }

  if (role === "Investigator") {
    return [
      {
        title: nav?.sections.investigationPortal || (vi ? "CỔNG ĐIỀU TRA" : "INVESTIGATION PORTAL"),
        items: [
          {
            id: "active-cases",
            label: vi ? "Hồ sơ của tôi" : "My cases",
            icon: Briefcase,
          },
        ],
      },
    ];
  }

  // Default: SME Admin
  return [
    {
      title: vi ? "GIÁM SÁT" : "MONITORING",
      items: [
        {
          id: "risk-overview",
          label: vi ? "Tổng quan doanh nghiệp" : "Enterprise overview",
          icon: Activity,
        },
        {
          id: "recent-alerts",
          label: vi ? "Cảnh báo phát hiện" : "Detection alerts",
          icon: AlertTriangle,
        },
        {
          id: "active-cases",
          label: vi ? "Hồ sơ điều tra" : "Investigation cases",
          icon: Briefcase,
        },
      ],
    },
    {
      title: nav?.sections.configuration || (vi ? "CẤU HÌNH & QUẢN TRỊ" : "CONFIGURATION"),
      items: [
        {
          id: "rule-sets",
          label: vi ? "Quy tắc phát hiện" : "Detection rules",
          icon: FolderKanban,
        },
        {
          id: "projects",
          label: vi ? "Tài liệu doanh nghiệp" : "Enterprise documents",
          icon: FolderKanban,
        },
        {
          id: "members",
          label: vi ? "Thành viên doanh nghiệp" : "Enterprise members",
          icon: Users,
        },
        {
          id: "plan-offers",
          label: vi ? "Gói dịch vụ & gia hạn" : "Subscription plans & renewal",
          icon: CreditCard,
        },
      ],
    },
    {
      title: nav?.sections.analyticsAudit || (vi ? "BÁO CÁO & KIỂM TOÁN" : "REPORTING & AUDIT"),
      items: [
        {
          id: "reports",
          label: vi ? "Báo cáo doanh nghiệp" : "Enterprise reports",
          icon: FileText,
        },
        {
          id: "audit-trail",
          label: vi ? "Nhật ký hoạt động" : "Enterprise audit trail",
          icon: History,
        },
      ],
    },
  ];
}
