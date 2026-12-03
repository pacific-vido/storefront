import type { Metadata } from "next";
import { AdminUsersScreen } from "@/widgets/admin-users";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return <AdminUsersScreen />;
}
