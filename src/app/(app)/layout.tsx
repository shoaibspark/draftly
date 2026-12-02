import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/lib/auth";
import { listDemoAccounts } from "@/lib/documents";

export const instant = false;

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const accounts = await listDemoAccounts();

  return (
    <AppShell user={user} demoAccounts={accounts}>
      {children}
    </AppShell>
  );
}
