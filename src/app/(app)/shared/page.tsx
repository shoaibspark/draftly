import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LibraryView } from "@/components/documents/library-view";
import { getCurrentUser } from "@/lib/auth";
import { listSharedDocuments } from "@/lib/documents";

export const metadata: Metadata = {
  title: "Shared with me",
};

export const instant = false;

export default async function SharedPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const documents = await listSharedDocuments(user.id);

  return (
    <LibraryView
      title="Shared with me"
      description="Documents other people have shared with you. Your access level is shown on each row."
      initialDocuments={documents}
      scope="shared"
      emptyTitle="Nothing shared with you yet"
      emptyDescription="When someone shares a document with you, it will appear here."
    />
  );
}
