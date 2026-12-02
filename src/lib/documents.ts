import { ApiError } from "@/lib/api";
import { emptyContent, normalizeTiptapContent } from "@/lib/content";
import { prisma } from "@/lib/db";
import { assertCanEdit, getDocumentAccess } from "@/lib/permissions";
import { canEditRole, roleFromPermission } from "@/lib/roles";
import {
  type DocumentCollaborator,
  type DocumentDetail,
  type DocumentRole,
  type DocumentSummary,
  type DocumentVersionDetail,
  type DocumentVersionSummary,
  type PublicUser,
  type SharePermission,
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

/**
 * Minimum time between automatic snapshots. Autosave already debounces
 * keystrokes, and this interval keeps semantically similar saves from filling
 * the history with near-identical entries.
 */
export const VERSION_SNAPSHOT_INTERVAL_MS = 5 * 60 * 1000;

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
  permission: SharePermission;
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

function mapVersion(version: {
  id: string;
  versionNumber: number;
  title: string;
  createdAt: Date;
  author: UserShape;
}): DocumentVersionSummary {
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    title: version.title,
    author: version.author,
    createdAt: version.createdAt.toISOString(),
  };
}

async function createSnapshot(documentId: string, authorId: string) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { version: true, title: true, content: true },
  });
  if (!document) return;

  try {
    await prisma.documentVersion.create({
      data: {
        documentId,
        versionNumber: document.version,
        title: document.title,
        content: normalizeTiptapContent(document.content),
        authorId,
      },
    });
  } catch (error) {
    // A snapshot for this version already exists (for example when two saves
    // land close together). History is append-only, so skipping is safe.
    if ((error as { code?: string })?.code !== "P2002") throw error;
  }
}

async function maybeCreateSnapshot(documentId: string, authorId: string) {
  const [document, latest] = await Promise.all([
    prisma.document.findUnique({
      where: { id: documentId },
      select: { version: true },
    }),
    prisma.documentVersion.findFirst({
      where: { documentId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true, createdAt: true },
    }),
  ]);

  if (!document) return;
  if (latest?.versionNumber === document.version) return;
  if (latest && Date.now() - latest.createdAt.getTime() < VERSION_SNAPSHOT_INTERVAL_MS) {
    return;
  }

  await createSnapshot(documentId, authorId);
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
    mapSummary(share.document, roleFromPermission(share.permission)),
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

  return documents.map((document) => {
    const ownShare = document.shares[0];
    return mapSummary(
      document,
      document.ownerId === userId
        ? "OWNER"
        : ownShare
          ? roleFromPermission(ownShare.permission)
          : "VIEWER",
    );
  });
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
        ? roleFromPermission(ownShare.permission)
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

  // Every document starts history at version 1 so an early accidental edit is
  // always recoverable.
  await createSnapshot(document.id, userId);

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

  await maybeCreateSnapshot(documentId, userId);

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

export async function listVersions(
  userId: string,
  documentId: string,
): Promise<DocumentVersionSummary[]> {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");

  const versions = await prisma.documentVersion.findMany({
    where: { documentId },
    include: { author: { select: publicUserSelect } },
    orderBy: { versionNumber: "desc" },
  });

  return versions.map(mapVersion);
}

export async function getVersion(
  userId: string,
  documentId: string,
  versionId: string,
): Promise<DocumentVersionDetail> {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");

  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
    include: { author: { select: publicUserSelect } },
  });
  if (!version) throw new ApiError(404, "Version not found.");

  return {
    ...mapVersion(version),
    content: version.content as DocumentVersionDetail["content"],
  };
}

/**
 * Restore a previous snapshot. The current state is captured first (when it
 * has no snapshot yet), then the restored content is written as a brand-new
 * version, so nothing disappears from history.
 */
export async function restoreVersion(
  userId: string,
  documentId: string,
  versionId: string,
): Promise<DocumentDetail> {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");
  assertCanEdit(access.role);

  const version = await prisma.documentVersion.findFirst({
    where: { id: versionId, documentId },
  });
  if (!version) throw new ApiError(404, "Version not found.");

  const content = normalizeTiptapContent(version.content);

  await prisma.$transaction(async (tx) => {
    const current = await tx.document.findUniqueOrThrow({
      where: { id: documentId },
      select: { version: true, title: true, content: true },
    });

    // Preserve whatever the document looks like right now before overwriting.
    await tx.documentVersion.upsert({
      where: {
        documentId_versionNumber: { documentId, versionNumber: current.version },
      },
      create: {
        documentId,
        versionNumber: current.version,
        title: current.title,
        content: normalizeTiptapContent(current.content),
        authorId: userId,
      },
      update: {},
    });

    await tx.document.update({
      where: { id: documentId },
      data: {
        title: version.title,
        content,
        lastEditedById: userId,
        version: { increment: 1 },
      },
    });

    const restored = await tx.document.findUniqueOrThrow({
      where: { id: documentId },
      select: { version: true },
    });

    await tx.documentVersion.create({
      data: {
        documentId,
        versionNumber: restored.version,
        title: version.title,
        content,
        authorId: userId,
      },
    });
  });

  const updated = await getDocumentDetail(userId, documentId);
  if (!updated) throw new ApiError(404, "Document not found.");
  return updated;
}

export async function addCollaborator(
  userId: string,
  documentId: string,
  input: { email: string; permission: SharePermission },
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
  permission: SharePermission,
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

export { canEditRole };
