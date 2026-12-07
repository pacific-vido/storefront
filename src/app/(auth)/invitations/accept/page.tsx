import type { Metadata } from "next";
import { AcceptInvitationScreen } from "@/widgets/accept-invitation";

export const metadata: Metadata = {
  title: "Accept invitation",
  referrer: "no-referrer",
};

export default function AcceptInvitationPage() {
  return <AcceptInvitationScreen />;
}
