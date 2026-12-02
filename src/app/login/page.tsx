import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LoginView } from "@/components/login-view";
import { getCurrentUser } from "@/lib/auth";
import { listDemoAccounts } from "@/lib/documents";

export const metadata: Metadata = {
  title: "Choose a demo account",
};

export const instant = false;

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/documents");

  const accounts = await listDemoAccounts();

  return <LoginView accounts={accounts} />;
}
