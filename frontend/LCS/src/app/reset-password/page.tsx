import type { Metadata } from "next";
import { ResetPasswordPage } from "@/components/auth/ResetPasswordPage";

export const metadata: Metadata = {
  title: "Reset password | FraudGuard",
  description: "Reset the password for your FraudGuard account",
};

export default function ResetPasswordRoute() {
  return <ResetPasswordPage />;
}
