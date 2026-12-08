import type { UserRole, SecondaryView } from "@/types/fraudguard";

export function getDashboardPath(role: UserRole, view: SecondaryView): string {
  if (role === "Platform Admin" && view === "onboarding") return "/fraud/workspaces";
  if (role === "Implementation Staff") {
    if (view === "projects") return "/fraud/assigned-workspaces";
    if (view === "staff-specifications") return "/fraud/specifications";
    if (view === "staff-documents") return "/fraud/documents";
    if (view === "staff-configuration") return "/fraud/configuration";
    if (view === "staff-woocommerce") return "/fraud/woocommerce";
    if (view === "staff-personnel") return "/fraud/personnel";
  }
  return `/fraud/${view}`;
}

export function getRoleHomeView(role: UserRole): SecondaryView {
  switch (role) {
    case "Platform Admin": return "platform-health";
    case "Implementation Staff": return "projects";
    case "Operator":
    case "Investigator": return "active-cases";
    default: return "risk-overview";
  }
}
