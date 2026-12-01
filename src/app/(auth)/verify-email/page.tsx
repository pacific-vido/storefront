import type { Metadata } from "next";
import { VerifyEmailScreen } from "@/features/auth";

export const metadata: Metadata = {
  title: "Verify email",
  referrer: "no-referrer",
};

export default function VerifyEmailPage() {
  return <VerifyEmailScreen />;
}
