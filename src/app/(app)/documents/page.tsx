import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardView } from "@/components/documents/dashboard-view";
import { getCurrentUser } from "@/lib/auth";
import { listOwnedDocuments, listSharedDocuments } from "@/lib/documents";

export const metadata: Metadata = {
  title: "My documents",
};

export const instant = false;

export default async function DocumentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [owned, shared] = await Promise.all([
    listOwnedDocuments(user.id),
    listSharedDocuments(user.id),
  ]);

  return <DashboardView user={user} initialOwned={owned} initialShared={shared} />;
}
