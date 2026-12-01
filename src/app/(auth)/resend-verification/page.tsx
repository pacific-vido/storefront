import type { Metadata } from "next";
import { ResendVerificationForm } from "@/features/auth";

export const metadata: Metadata = { title: "Resend verification" };

export default function ResendVerificationPage() {
  return <ResendVerificationForm />;
}
