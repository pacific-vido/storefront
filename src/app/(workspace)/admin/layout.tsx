import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminShell } from "@/widgets/admin-users";

export const metadata: Metadata = { title: "Administration" };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
