import type { JSONContent } from "@tiptap/react";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  title: string | null;
  avatarColor: string;
};

/** Everyone with access to a document, including the owner. */
export type DocumentRole = "OWNER" | "EDITOR" | "COMMENTER" | "VIEWER";

/** Permissions that can be granted through a DocumentShare row. */
export type SharePermission = "VIEWER" | "COMMENTER" | "EDITOR";

export type DocumentCollaborator = {
  shareId: string;
  user: PublicUser;
  permission: SharePermission;
  createdAt: string;
};

export type DocumentSummary = {
  id: string;
  title: string;
  owner: PublicUser;
  lastEditedBy: PublicUser | null;
  createdAt: string;
  updatedAt: string;
  collaboratorCount: number;
  role: DocumentRole;
};

export type DocumentDetail = DocumentSummary & {
  content: JSONContent;
  version: number;
  collaborators: DocumentCollaborator[];
};

export type DocumentComment = {
  id: string;
  content: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: PublicUser;
};

export type DocumentVersionSummary = {
  id: string;
  versionNumber: number;
  title: string;
  author: PublicUser;
  createdAt: string;
};

export type DocumentVersionDetail = DocumentVersionSummary & {
  content: JSONContent;
};

export type PresenceMode = "VIEWING" | "EDITING";

export type PresenceEntry = {
  userId: string;
  user: PublicUser;
  mode: PresenceMode;
  lastSeenAt: string;
  isCurrentUser: boolean;
};

export const EMPTY_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export type DemoAccount = PublicUser;
