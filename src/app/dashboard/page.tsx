import type { Metadata } from "next";
import { DashboardScreen } from "@/widgets/account-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return <DashboardScreen />;
}
