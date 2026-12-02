import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { DocumentEditor } from "@/components/editor/document-editor";
import { getCurrentUser } from "@/lib/auth";
import { getDocumentDetail } from "@/lib/documents";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const user = await getCurrentUser();
  if (!user) return { title: "Document" };

  const { id } = await params;
  const document = await getDocumentDetail(user.id, id);

  return { title: document?.title ?? "Document not found" };
}

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { id } = await params;
  const document = await getDocumentDetail(user.id, id);

  if (!document) notFound();

  return <DocumentEditor key={document.id} document={document} currentUser={user} />;
}
