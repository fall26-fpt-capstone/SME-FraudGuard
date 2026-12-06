import type { UserRole, SecondaryView } from "@/types/fraudguard";

export function getDashboardPath(role: UserRole, view: SecondaryView): string {
  if (role === "Platform Admin" && view === "onboarding") return "/fraud/workspaces";
  if (role === "Implementation Staff" && view === "projects") return "/fraud/assigned-workspaces";
  return `/fraud/${view}`;
}

export function getRoleHomeView(role: UserRole): SecondaryView {
  switch (role) {
    case "Platform Admin": return "platform-health";
    case "Implementation Staff": return "rule-sets";
    case "Operator":
    case "Investigator": return "active-cases";
    default: return "risk-overview";
  }
}
