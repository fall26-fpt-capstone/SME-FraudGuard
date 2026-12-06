import type { Metadata } from "next";
import { SetupPasswordPage } from "@/components/auth/SetupPasswordPage";

export const metadata: Metadata = {
  title: "Set up password | FraudGuard",
  description: "Set up the initial password for your FraudGuard account",
};

export default function SetupPasswordRoute() {
  return <SetupPasswordPage />;
}
