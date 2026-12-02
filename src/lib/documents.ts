import { ApiError } from "@/lib/api";
import { emptyContent, normalizeTiptapContent } from "@/lib/content";
import { prisma } from "@/lib/db";
import { assertCanEdit, getDocumentAccess } from "@/lib/permissions";
import {
  type DocumentCollaborator,
  type DocumentDetail,
  type DocumentRole,
  type DocumentSummary,
  type PublicUser,
} from "@/lib/types";

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  title: true,
  avatarColor: true,
} as const;

const summaryInclude = {
  owner: { select: publicUserSelect },
  lastEditedBy: { select: publicUserSelect },
  _count: { select: { shares: true } },
} as const;

type UserShape = PublicUser;

type SummaryShape = {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  owner: UserShape;
  lastEditedBy: UserShape | null;
  _count: { shares: number };
};

function mapSummary(document: SummaryShape, role: DocumentRole): DocumentSummary {
  return {
    id: document.id,
    title: document.title,
    owner: document.owner,
    lastEditedBy: document.lastEditedBy,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    collaboratorCount: document._count.shares,
    role,
  };
}

function mapCollaborator(share: {
  id: string;
  permission: "VIEWER" | "EDITOR";
  createdAt: Date;
  user: UserShape;
}): DocumentCollaborator {
  return {
    shareId: share.id,
    permission: share.permission,
    createdAt: share.createdAt.toISOString(),
    user: share.user,
  };
}

export async function listOwnedDocuments(userId: string, query?: string) {
  const documents = await prisma.document.findMany({
    where: {
      ownerId: userId,
      ...(query ? { title: { contains: query, mode: "insensitive" } } : {}),
    },
    include: summaryInclude,
    orderBy: { updatedAt: "desc" },
  });

  return documents.map((document) => mapSummary(document, "OWNER"));
}

export async function listSharedDocuments(userId: string, query?: string) {
  const shares = await prisma.documentShare.findMany({
    where: {
      userId,
      ...(query ? { document: { title: { contains: query, mode: "insensitive" } } } : {}),
    },
    include: { document: { include: summaryInclude } },
    orderBy: { document: { updatedAt: "desc" } },
  });

  return shares.map((share) =>
    mapSummary(share.document, share.permission === "EDITOR" ? "EDITOR" : "VIEWER"),
  );
}

export async function listRecentDocuments(userId: string, limit = 8) {
  const documents = await prisma.document.findMany({
    where: {
      OR: [{ ownerId: userId }, { shares: { some: { userId } } }],
    },
    include: {
      ...summaryInclude,
      shares: { where: { userId }, select: { permission: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: limit,
  });

  return documents.map((document) =>
    mapSummary(
      document,
      document.ownerId === userId
        ? "OWNER"
        : document.shares[0]?.permission === "EDITOR"
          ? "EDITOR"
          : "VIEWER",
    ),
  );
}

export async function getDocumentDetail(
  userId: string,
  documentId: string,
): Promise<DocumentDetail | null> {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      ...summaryInclude,
      shares: {
        include: { user: { select: publicUserSelect } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!document) return null;

  const ownShare = document.shares.find((share) => share.userId === userId);
  const role: DocumentRole | null =
    document.ownerId === userId
      ? "OWNER"
      : ownShare
        ? ownShare.permission === "EDITOR"
          ? "EDITOR"
          : "VIEWER"
        : null;

  if (!role) return null;

  return {
    ...mapSummary(document, role),
    content: document.content as DocumentDetail["content"],
    version: document.version,
    collaborators: document.shares.map(mapCollaborator),
  };
}

export async function createDocument(
  userId: string,
  input: { title?: string; content?: unknown } = {},
) {
  const document = await prisma.document.create({
    data: {
      title: input.title?.trim() || "Untitled document",
      content: input.content ? normalizeTiptapContent(input.content) : emptyContent(),
      ownerId: userId,
      version: 1,
    },
    include: summaryInclude,
  });

  return mapSummary(document, "OWNER");
}

export async function updateDocument(
  userId: string,
  documentId: string,
  input: { title?: string; content?: unknown; version?: number },
) {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) {
    throw new ApiError(404, "Document not found.");
  }

  assertCanEdit(access.role);

  if (input.content !== undefined && input.version === undefined) {
    throw new ApiError(400, "A document version is required when saving content.");
  }

  const data: {
    title?: string;
    content?: ReturnType<typeof normalizeTiptapContent>;
    version?: { increment: number };
    lastEditedById: string;
  } = { lastEditedById: userId };

  if (input.title !== undefined) data.title = input.title;
  if (input.content !== undefined) data.content = normalizeTiptapContent(input.content);

  if (input.version !== undefined) {
    const result = await prisma.document.updateMany({
      where: { id: documentId, version: input.version },
      data: { ...data, version: { increment: 1 } },
    });

    if (result.count === 0) {
      throw new ApiError(
        409,
        "This document was updated elsewhere. Your latest changes will be retried.",
      );
    }
  } else {
    await prisma.document.update({ where: { id: documentId }, data });
  }

  const updated = await getDocumentDetail(userId, documentId);
  if (!updated) {
    throw new ApiError(404, "Document not found.");
  }
  return updated;
}

export async function deleteDocument(userId: string, documentId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { ownerId: true },
  });

  if (!document) {
    throw new ApiError(404, "Document not found.");
  }

  if (document.ownerId !== userId) {
    throw new ApiError(403, "Only the document owner can delete this document.");
  }

  await prisma.document.delete({ where: { id: documentId } });
}

export async function addCollaborator(
  userId: string,
  documentId: string,
  input: { email: string; permission: "VIEWER" | "EDITOR" },
) {
  return prisma
    .$transaction(async (tx) => {
      const document = await tx.document.findUnique({
        where: { id: documentId },
        select: { id: true, ownerId: true },
      });

      if (!document) throw new ApiError(404, "Document not found.");
      if (document.ownerId !== userId) {
        throw new ApiError(403, "Only the document owner can manage sharing.");
      }

      const target = await tx.user.findUnique({ where: { email: input.email } });
      if (!target) {
        throw new ApiError(404, "No Draftly demo account uses that email address.");
      }
      if (target.id === document.ownerId) {
        throw new ApiError(400, "The owner already has full access.");
      }

      const existing = await tx.documentShare.findUnique({
        where: { documentId_userId: { documentId, userId: target.id } },
      });
      if (existing) {
        throw new ApiError(409, "That person already has access to this document.");
      }

      const share = await tx.documentShare.create({
        data: { documentId, userId: target.id, permission: input.permission },
        include: { user: { select: publicUserSelect } },
      });

      return mapCollaborator(share);
    })
    .catch((error: unknown) => {
      if ((error as { code?: string })?.code === "P2002") {
        throw new ApiError(409, "That person already has access to this document.");
      }
      throw error;
    });
}

export async function updateCollaboratorPermission(
  userId: string,
  documentId: string,
  shareId: string,
  permission: "VIEWER" | "EDITOR",
) {
  return prisma.$transaction(async (tx) => {
    const document = await tx.document.findUnique({
      where: { id: documentId },
      select: { id: true, ownerId: true },
    });

    if (!document) throw new ApiError(404, "Document not found.");
    if (document.ownerId !== userId) {
      throw new ApiError(403, "Only the document owner can manage sharing.");
    }

    const share = await tx.documentShare.findFirst({
      where: { id: shareId, documentId },
    });
    if (!share) throw new ApiError(404, "Collaborator not found.");

    const updated = await tx.documentShare.update({
      where: { id: share.id },
      data: { permission },
      include: { user: { select: publicUserSelect } },
    });

    return mapCollaborator(updated);
  });
}

export async function removeCollaborator(
  userId: string,
  documentId: string,
  shareId: string,
) {
  return prisma.$transaction(async (tx) => {
    const document = await tx.document.findUnique({
      where: { id: documentId },
      select: { id: true, ownerId: true },
    });

    if (!document) throw new ApiError(404, "Document not found.");
    if (document.ownerId !== userId) {
      throw new ApiError(403, "Only the document owner can manage sharing.");
    }

    const share = await tx.documentShare.findFirst({
      where: { id: shareId, documentId },
    });
    if (!share) throw new ApiError(404, "Collaborator not found.");

    await tx.documentShare.delete({ where: { id: share.id } });
  });
}

export async function searchUsers(actorId: string, query: string) {
  const trimmed = query.trim();

  const users = await prisma.user.findMany({
    where: {
      id: { not: actorId },
      ...(trimmed
        ? {
            OR: [
              { email: { contains: trimmed, mode: "insensitive" as const } },
              { name: { contains: trimmed, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 6,
    select: publicUserSelect,
  });

  return users;
}

export async function listDemoAccounts() {
  return prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: publicUserSelect,
  });
}
