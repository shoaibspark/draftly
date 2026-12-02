import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { assertCanComment, getDocumentAccess } from "@/lib/permissions";
import type { DocumentComment, PublicUser } from "@/lib/types";

export const MAX_COMMENT_LENGTH = 2000;

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  title: true,
  avatarColor: true,
} as const;

function mapComment(comment: {
  id: string;
  content: string;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  author: PublicUser;
}): DocumentComment {
  return {
    id: comment.id,
    content: comment.content,
    resolvedAt: comment.resolvedAt?.toISOString() ?? null,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
    author: comment.author,
  };
}

async function requireAccess(userId: string, documentId: string) {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");
  return access;
}

/** Any collaborator (including a viewer) can read the comment thread. */
export async function listComments(
  userId: string,
  documentId: string,
): Promise<DocumentComment[]> {
  await requireAccess(userId, documentId);

  const comments = await prisma.documentComment.findMany({
    where: { documentId },
    include: { author: { select: publicUserSelect } },
    orderBy: { createdAt: "asc" },
  });

  return comments.map(mapComment);
}

export async function addComment(
  userId: string,
  documentId: string,
  content: string,
): Promise<DocumentComment> {
  const access = await requireAccess(userId, documentId);
  assertCanComment(access.role);

  const trimmed = content.trim();
  if (!trimmed) throw new ApiError(400, "Write a comment first.");
  if (trimmed.length > MAX_COMMENT_LENGTH) {
    throw new ApiError(400, `Comments must be ${MAX_COMMENT_LENGTH} characters or fewer.`);
  }

  const comment = await prisma.documentComment.create({
    data: { documentId, authorId: userId, content: trimmed },
    include: { author: { select: publicUserSelect } },
  });

  return mapComment(comment);
}

export async function updateComment(
  userId: string,
  documentId: string,
  commentId: string,
  input: { content?: string; resolved?: boolean },
): Promise<DocumentComment> {
  const access = await requireAccess(userId, documentId);

  const comment = await prisma.documentComment.findFirst({
    where: { id: commentId, documentId },
  });
  if (!comment) throw new ApiError(404, "Comment not found.");

  const isAuthor = comment.authorId === userId;
  const isOwner = access.role === "OWNER";

  const data: {
    content?: string;
    resolvedAt?: Date | null;
    updatedAt?: Date;
  } = {};

  if (input.content !== undefined) {
    if (!isAuthor && !isOwner) {
      throw new ApiError(403, "You can only edit your own comments.");
    }
    const trimmed = input.content.trim();
    if (!trimmed) throw new ApiError(400, "Comment text cannot be empty.");
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      throw new ApiError(400, `Comments must be ${MAX_COMMENT_LENGTH} characters or fewer.`);
    }
    data.content = trimmed;
  }

  if (input.resolved !== undefined) {
    // Resolving is a review action: anyone who can write comments may do it.
    assertCanComment(access.role);
    data.resolvedAt = input.resolved ? new Date() : null;
  }

  const updated = await prisma.documentComment.update({
    where: { id: comment.id },
    data,
    include: { author: { select: publicUserSelect } },
  });

  return mapComment(updated);
}

export async function deleteComment(
  userId: string,
  documentId: string,
  commentId: string,
): Promise<void> {
  const access = await requireAccess(userId, documentId);

  const comment = await prisma.documentComment.findFirst({
    where: { id: commentId, documentId },
    select: { id: true, authorId: true },
  });
  if (!comment) throw new ApiError(404, "Comment not found.");

  if (comment.authorId !== userId && access.role !== "OWNER") {
    throw new ApiError(403, "You can only delete your own comments.");
  }

  await prisma.documentComment.delete({ where: { id: comment.id } });
}
