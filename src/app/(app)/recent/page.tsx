import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LibraryView } from "@/components/documents/library-view";
import { getCurrentUser } from "@/lib/auth";
import { listRecentDocuments } from "@/lib/documents";

export const metadata: Metadata = {
  title: "Recent",
};

export const instant = false;

export default async function RecentPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const documents = await listRecentDocuments(user.id, 20);

  return (
    <LibraryView
      title="Recent"
      description="The documents you and your collaborators touched most recently."
      initialDocuments={documents}
      scope="recent"
      searchable={false}
      emptyTitle="No recent activity"
      emptyDescription="Open a document and it will show up here."
    />
  );
}
