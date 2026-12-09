import type { Metadata } from "next";
import { SetupPasswordPage } from "@/components/auth/SetupPasswordPage";
import { resolveConfiguredEnterpriseDomain } from "@/utils/enterprise-login-url";

export const metadata: Metadata = {
  title: "Set up password | FraudGuard",
  description: "Set up the initial password for your FraudGuard account",
};

export default function SetupPasswordRoute() {
  return <SetupPasswordPage enterpriseDomain={resolveConfiguredEnterpriseDomain()} />;
}
