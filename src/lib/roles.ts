import type { DocumentRole, SharePermission } from "@/lib/types";

export const SHARE_PERMISSIONS: readonly SharePermission[] = [
  "VIEWER",
  "COMMENTER",
  "EDITOR",
] as const;

export const PERMISSION_LABEL: Record<SharePermission, string> = {
  VIEWER: "Viewer",
  COMMENTER: "Commenter",
  EDITOR: "Editor",
};

export const PERMISSION_DESCRIPTION: Record<SharePermission, string> = {
  VIEWER: "Can view and read comments",
  COMMENTER: "Can add comments, cannot edit",
  EDITOR: "Can edit content and comment",
};

/**
 * Pure role checks shared by server authorization and client UI. Keeping them
 * free of database imports lets client components use the same rules.
 */
export function canEditRole(role: DocumentRole) {
  return role === "OWNER" || role === "EDITOR";
}

/**
 * Commenters, editors, and owners can write comments. Viewers can read the
 * comment thread but not post to it.
 */
export function canCommentRole(role: DocumentRole) {
  return role === "OWNER" || role === "EDITOR" || role === "COMMENTER";
}

export function canManageSharingRole(role: DocumentRole) {
  return role === "OWNER";
}

export function roleFromPermission(permission: SharePermission): DocumentRole {
  return permission;
}
