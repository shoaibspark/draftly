import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { canCommentRole, canEditRole, roleFromPermission } from "@/lib/roles";
import type { DocumentRole } from "@/lib/types";

/**
 * Fetch a document together with the acting user's role.
 * Returns null both when the document is missing and when the user has no
 * access, so callers can respond with 404 without leaking document existence.
 */
export async function getDocumentAccess(userId: string, documentId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: { select: { id: true, name: true, email: true, title: true, avatarColor: true } },
      shares: { where: { userId }, select: { permission: true } },
    },
  });

  if (!document) return null;

  if (document.ownerId === userId) {
    return { document, role: "OWNER" as DocumentRole };
  }

  const share = document.shares[0];
  if (!share) return null;

  return { document, role: roleFromPermission(share.permission) };
}

export const canEdit = canEditRole;
export const canComment = canCommentRole;

export function assertCanEdit(role: DocumentRole) {
  if (!canEditRole(role)) {
    throw new ApiError(403, "You don't have permission to edit this document.");
  }
}

export function assertCanComment(role: DocumentRole) {
  if (!canCommentRole(role)) {
    throw new ApiError(403, "You have view-only access to this document's comments.");
  }
}

export function assertOwner(role: DocumentRole) {
  if (role !== "OWNER") {
    throw new ApiError(403, "Only the document owner can manage sharing.");
  }
}
