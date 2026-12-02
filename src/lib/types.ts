import type { JSONContent } from "@tiptap/react";

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  title: string | null;
  avatarColor: string;
};

export type DocumentRole = "OWNER" | "EDITOR" | "VIEWER";

export type DocumentCollaborator = {
  shareId: string;
  user: PublicUser;
  permission: "VIEWER" | "EDITOR";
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

export const EMPTY_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export type DemoAccount = PublicUser;
