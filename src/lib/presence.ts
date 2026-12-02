import { ApiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { canEditRole } from "@/lib/roles";
import { getDocumentAccess } from "@/lib/permissions";
import type { PresenceEntry } from "@/lib/types";

/**
 * Presence is intentionally lightweight: clients post a heartbeat and read the
 * active list on the same interval. Entries older than this window are treated
 * as offline. Ten-second heartbeats give a comfortable margin.
 */
export const PRESENCE_INACTIVITY_TIMEOUT_MS = 30_000;

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  title: true,
  avatarColor: true,
} as const;

async function requireAccess(userId: string, documentId: string) {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");
  return access;
}

export async function touchPresence(
  userId: string,
  documentId: string,
  editing: boolean,
): Promise<void> {
  const access = await requireAccess(userId, documentId);
  const mode = editing && canEditRole(access.role) ? "EDITING" : "VIEWING";

  await prisma.documentPresence.upsert({
    where: { documentId_userId: { documentId, userId } },
    create: { documentId, userId, mode },
    update: { mode, lastSeenAt: new Date() },
  });
}

export async function listPresence(
  userId: string,
  documentId: string,
  now: Date = new Date(),
): Promise<PresenceEntry[]> {
  await requireAccess(userId, documentId);

  const cutoff = new Date(now.getTime() - PRESENCE_INACTIVITY_TIMEOUT_MS);
  await prisma.documentPresence.deleteMany({
    where: { documentId, lastSeenAt: { lt: cutoff } },
  });

  const presence = await prisma.documentPresence.findMany({
    where: { documentId, lastSeenAt: { gte: cutoff } },
    include: { user: { select: publicUserSelect } },
    orderBy: { lastSeenAt: "asc" },
  });

  return presence.map((entry) => ({
    userId: entry.userId,
    user: entry.user,
    mode: entry.mode,
    lastSeenAt: entry.lastSeenAt.toISOString(),
    isCurrentUser: entry.userId === userId,
  }));
}

export async function clearPresence(userId: string, documentId: string): Promise<void> {
  await requireAccess(userId, documentId);
  await prisma.documentPresence.deleteMany({ where: { documentId, userId } });
}
