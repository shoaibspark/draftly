import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  addCollaborator,
  createDocument,
  deleteDocument,
  getDocumentDetail,
  removeCollaborator,
  updateCollaboratorPermission,
  updateDocument,
} from "@/lib/documents";

type TestUser = { id: string; name: string; email: string };

let owner: TestUser;
let editor: TestUser;
let viewer: TestUser;
let outsider: TestUser;

async function createUser(name: string, email: string) {
  const user = await prisma.user.create({
    data: { name, email, title: "Test account" },
    select: { id: true, name: true, email: true },
  });
  return user;
}

async function resetDatabase() {
  await prisma.session.deleteMany();
  await prisma.documentComment.deleteMany();
  await prisma.documentVersion.deleteMany();
  await prisma.documentPresence.deleteMany();
  await prisma.documentShare.deleteMany();
  await prisma.document.deleteMany();
  await prisma.user.deleteMany();
}

const richContent = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Quarterly plan" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "This is " },
        { type: "text", text: "important", marks: [{ type: "bold" }] },
        { type: "text", text: " and " },
        { type: "text", text: "linked", marks: [{ type: "link", attrs: { href: "https://example.com" } }] },
        { type: "text", text: "." },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "First item", marks: [{ type: "italic" }] }],
            },
          ],
        },
      ],
    },
  ],
};

beforeEach(async () => {
  await resetDatabase();
  owner = await createUser("Owner User", "owner@test.draftly.local");
  editor = await createUser("Editor User", "editor@test.draftly.local");
  viewer = await createUser("Viewer User", "viewer@test.draftly.local");
  outsider = await createUser("Outsider User", "outsider@test.draftly.local");
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("document editing permissions", () => {
  it("lets an owner create and edit their own document", async () => {
    const created = await createDocument(owner.id, { title: "Owner document" });
    expect(created.role).toBe("OWNER");
    expect(created.title).toBe("Owner document");

    const updated = await updateDocument(owner.id, created.id, {
      title: "Renamed by owner",
      content: richContent,
      version: 1,
    });

    expect(updated.title).toBe("Renamed by owner");
    expect(updated.version).toBe(2);
    expect(updated.lastEditedBy?.id).toBe(owner.id);
    expect(updated.role).toBe("OWNER");
  });

  it("allows an Editor collaborator to update a shared document", async () => {
    const created = await createDocument(owner.id, { title: "Shared with editor" });
    await addCollaborator(owner.id, created.id, {
      email: editor.email,
      permission: "EDITOR",
    });

    const updated = await updateDocument(editor.id, created.id, {
      content: richContent,
      version: 1,
    });

    expect(updated.version).toBe(2);
    expect(updated.content).toEqual(richContent);
    expect(updated.role).toBe("EDITOR");
    expect(updated.lastEditedBy?.id).toBe(editor.id);
  });

  it("prevents a Viewer collaborator from updating a shared document", async () => {
    const created = await createDocument(owner.id, { title: "Viewer cannot edit" });
    await addCollaborator(owner.id, created.id, {
      email: viewer.email,
      permission: "VIEWER",
    });

    const detail = await getDocumentDetail(viewer.id, created.id);
    expect(detail?.role).toBe("VIEWER");
    expect(detail?.content).toEqual({ type: "doc", content: [{ type: "paragraph" }] });

    await expect(
      updateDocument(viewer.id, created.id, { content: richContent, version: 1 }),
    ).rejects.toMatchObject({ status: 403 });

    const unchanged = await getDocumentDetail(owner.id, created.id);
    expect(unchanged?.version).toBe(1);
    expect(unchanged?.title).toBe("Viewer cannot edit");
  });

  it("prevents an unrelated user from accessing a private document", async () => {
    const created = await createDocument(owner.id, { title: "Private notes" });

    expect(await getDocumentDetail(outsider.id, created.id)).toBeNull();

    await expect(
      updateDocument(outsider.id, created.id, { title: "Hijacked" }),
    ).rejects.toMatchObject({ status: 404 });

    await expect(deleteDocument(outsider.id, created.id)).rejects.toMatchObject({
      status: 403,
    });

    const stillThere = await getDocumentDetail(owner.id, created.id);
    expect(stillThere?.title).toBe("Private notes");
  });
});

describe("sharing permissions", () => {
  it("only allows the owner to add or change collaborators", async () => {
    const created = await createDocument(owner.id, { title: "Owner controls access" });
    await addCollaborator(owner.id, created.id, {
      email: editor.email,
      permission: "EDITOR",
    });

    await expect(
      addCollaborator(editor.id, created.id, { email: viewer.email, permission: "VIEWER" }),
    ).rejects.toMatchObject({ status: 403 });

    const detail = await getDocumentDetail(owner.id, created.id);
    const share = detail?.collaborators.find((item) => item.user.id === editor.id);
    expect(share).toBeDefined();

    await expect(
      updateCollaboratorPermission(editor.id, created.id, share!.shareId, "VIEWER"),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("prevents duplicate sharing records and supports revoking access", async () => {
    const created = await createDocument(owner.id, { title: "Access list" });

    const collaborator = await addCollaborator(owner.id, created.id, {
      email: viewer.email,
      permission: "VIEWER",
    });

    await expect(
      addCollaborator(owner.id, created.id, { email: viewer.email, permission: "EDITOR" }),
    ).rejects.toMatchObject({ status: 409 });

    await removeCollaborator(owner.id, created.id, collaborator.shareId);

    expect(await getDocumentDetail(viewer.id, created.id)).toBeNull();
  });

  it("rejects sharing with the owner or an unknown account", async () => {
    const created = await createDocument(owner.id, { title: "Share validation" });

    await expect(
      addCollaborator(owner.id, created.id, { email: owner.email, permission: "EDITOR" }),
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      addCollaborator(owner.id, created.id, {
        email: "missing@test.draftly.local",
        permission: "VIEWER",
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("persistence and concurrency", () => {
  it("reopens a document with formatting preserved", async () => {
    const created = await createDocument(owner.id, { title: "Formatted document" });
    await updateDocument(owner.id, created.id, {
      content: richContent,
      version: 1,
    });

    const reopened = await getDocumentDetail(owner.id, created.id);

    expect(reopened?.content).toEqual(richContent);
    expect(reopened?.version).toBe(2);
    expect(reopened?.title).toBe("Formatted document");
  });

  it("rejects stale writes instead of overwriting newer content", async () => {
    const created = await createDocument(owner.id, { title: "Versioned document" });

    const first = await updateDocument(owner.id, created.id, {
      title: "First save",
      version: 1,
    });
    expect(first.version).toBe(2);

    await expect(
      updateDocument(owner.id, created.id, { title: "Stale save", version: 1 }),
    ).rejects.toMatchObject({ status: 409 });

    const latest = await getDocumentDetail(owner.id, created.id);
    expect(latest?.title).toBe("First save");
    expect(latest?.version).toBe(2);
  });

  it("requires a version when saving content", async () => {
    const created = await createDocument(owner.id, { title: "Version required" });

    await expect(
      updateDocument(owner.id, created.id, { content: richContent }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("cascades document access when a document is deleted", async () => {
    const created = await createDocument(owner.id, { title: "Temporary" });
    await addCollaborator(owner.id, created.id, {
      email: editor.email,
      permission: "EDITOR",
    });

    await deleteDocument(owner.id, created.id);

    expect(await prisma.documentShare.count({ where: { documentId: created.id } })).toBe(0);
    expect(await getDocumentDetail(owner.id, created.id)).toBeNull();
  });
});
