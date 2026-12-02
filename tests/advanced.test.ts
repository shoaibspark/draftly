import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db";
import {
  addCollaborator,
  createDocument,
  getDocumentDetail,
  getVersion,
  listVersions,
  restoreVersion,
  updateDocument,
} from "@/lib/documents";
import { addComment, deleteComment, listComments, updateComment } from "@/lib/comments";
import {
  PRESENCE_INACTIVITY_TIMEOUT_MS,
  listPresence,
  touchPresence,
} from "@/lib/presence";
import { documentToMarkdown, exportDocumentMarkdown } from "@/lib/export";

type TestUser = { id: string; name: string; email: string };

let owner: TestUser;
let editor: TestUser;
let commenter: TestUser;
let viewer: TestUser;
let outsider: TestUser;

const initialContent = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Initial plan" }],
    },
    { type: "paragraph", content: [{ type: "text", text: "First draft." }] },
  ],
};

const secondContent = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Revised plan" }],
    },
    { type: "paragraph", content: [{ type: "text", text: "Second draft." }] },
  ],
};

const richContent = {
  type: "doc",
  content: [
    {
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Plan details" }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "This is " },
        { type: "text", text: "important", marks: [{ type: "bold" }] },
        { type: "text", text: ", " },
        { type: "text", text: "subtle", marks: [{ type: "italic" }] },
        { type: "text", text: ", and " },
        { type: "text", text: "underlined", marks: [{ type: "underline" }] },
        { type: "text", text: ". Read the " },
        {
          type: "text",
          text: "Example",
          marks: [{ type: "link", attrs: { href: "https://example.com" } }],
        },
        { type: "text", text: "." },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "First item" }] },
          ],
        },
      ],
    },
  ],
};

async function createUser(name: string, email: string) {
  return prisma.user.create({
    data: { name, email, title: "Test account" },
    select: { id: true, name: true, email: true },
  });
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

beforeEach(async () => {
  await resetDatabase();
  owner = await createUser("Owner User", "owner@test.draftly.local");
  editor = await createUser("Editor User", "editor@test.draftly.local");
  commenter = await createUser("Commenter User", "commenter@test.draftly.local");
  viewer = await createUser("Viewer User", "viewer@test.draftly.local");
  outsider = await createUser("Outsider User", "outsider@test.draftly.local");
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

describe("three-tier sharing permissions", () => {
  it("lets a Commenter add comments but not edit content", async () => {
    const created = await createDocument(owner.id, { title: "Commentable" });
    await addCollaborator(owner.id, created.id, {
      email: commenter.email,
      permission: "COMMENTER",
    });

    const detail = await getDocumentDetail(commenter.id, created.id);
    expect(detail?.role).toBe("COMMENTER");

    await expect(
      updateDocument(commenter.id, created.id, { content: initialContent, version: 1 }),
    ).rejects.toMatchObject({ status: 403 });

    const comment = await addComment(commenter.id, created.id, "Looks good to me.");
    expect(comment.author.id).toBe(commenter.id);
    expect(comment.resolvedAt).toBeNull();

    const comments = await listComments(commenter.id, created.id);
    expect(comments).toHaveLength(1);
  });

  it("keeps a Viewer read-only, including comments", async () => {
    const created = await createDocument(owner.id, { title: "View only" });
    await addCollaborator(owner.id, created.id, {
      email: viewer.email,
      permission: "VIEWER",
    });

    await addComment(owner.id, created.id, "Owner note");

    await expect(
      updateDocument(viewer.id, created.id, { content: initialContent, version: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      addComment(viewer.id, created.id, "Can I comment?"),
    ).rejects.toMatchObject({ status: 403 });

    const comments = await listComments(viewer.id, created.id);
    expect(comments).toHaveLength(1);
    expect(comments[0]?.author.id).toBe(owner.id);
  });

  it("lets an Editor update content and moderate comments as owner", async () => {
    const created = await createDocument(owner.id, { title: "Edited" });
    await addCollaborator(owner.id, created.id, {
      email: editor.email,
      permission: "EDITOR",
    });

    const updated = await updateDocument(editor.id, created.id, {
      content: initialContent,
      version: 1,
    });
    expect(updated.content).toEqual(initialContent);

    const comment = await addComment(editor.id, created.id, "Editor feedback");
    const resolved = await updateComment(owner.id, created.id, comment.id, {
      resolved: true,
    });
    expect(resolved.resolvedAt).not.toBeNull();

    await deleteComment(owner.id, created.id, comment.id);
    expect(await listComments(owner.id, created.id)).toHaveLength(0);
  });

  it("rejects unauthorized comment and version access", async () => {
    const created = await createDocument(owner.id, { title: "Private" });

    await expect(listComments(outsider.id, created.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(addComment(outsider.id, created.id, "Hello")).rejects.toMatchObject({
      status: 404,
    });
    await expect(listVersions(outsider.id, created.id)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("version history", () => {
  it("restores an earlier version and preserves the replaced state", async () => {
    const created = await createDocument(owner.id, {
      title: "History",
      content: initialContent,
    });

    const versionsAfterCreate = await listVersions(owner.id, created.id);
    expect(versionsAfterCreate).toHaveLength(1);
    const original = versionsAfterCreate[0];
    expect(original?.versionNumber).toBe(1);
    expect(original?.title).toBe("History");

    const second = await updateDocument(owner.id, created.id, {
      content: secondContent,
      version: 1,
    });
    expect(second.version).toBe(2);

    const restored = await restoreVersion(owner.id, created.id, original!.id);
    expect(restored.version).toBe(3);
    expect(restored.content).toEqual(initialContent);

    const history = await listVersions(owner.id, created.id);
    expect(history.map((version) => version.versionNumber)).toEqual([3, 2, 1]);

    const previous = history.find((version) => version.versionNumber === 2);
    expect(previous).toBeDefined();
    const previousDetail = await getVersion(owner.id, created.id, previous!.id);
    expect(previousDetail.content).toEqual(secondContent);

    const originalStillThere = history.find((version) => version.versionNumber === 1);
    expect(originalStillThere?.id).toBe(original!.id);
  });

  it("does not allow a Commenter to restore a version", async () => {
    const created = await createDocument(owner.id, {
      title: "Restore guard",
      content: initialContent,
    });
    await addCollaborator(owner.id, created.id, {
      email: commenter.email,
      permission: "COMMENTER",
    });

    const [version] = await listVersions(owner.id, created.id);
    await expect(
      restoreVersion(commenter.id, created.id, version!.id),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("Markdown export", () => {
  it("renders headings, inline marks, links, and lists", () => {
    const markdown = documentToMarkdown({ title: "Quarterly plan", content: richContent });

    expect(markdown.startsWith("# Quarterly plan")).toBe(true);
    expect(markdown).toContain("## Plan details");
    expect(markdown).toContain("**important**");
    expect(markdown).toContain("_subtle_");
    expect(markdown).toContain("<u>underlined</u>");
    expect(markdown).toContain("[Example](https://example.com)");
    expect(markdown).toMatch(/^-\s+First item/m);
  });

  it("exports the persisted content with a download filename", async () => {
    const created = await createDocument(owner.id, {
      title: "Product Strategy 2026",
      content: richContent,
    });

    const exported = await exportDocumentMarkdown(owner.id, created.id);
    expect(exported.filename).toBe("product-strategy-2026.md");
    expect(exported.markdown).toContain("## Plan details");
    expect(exported.markdown).toContain("**important**");

    await expect(exportDocumentMarkdown(outsider.id, created.id)).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("presence", () => {
  it("marks editors as editing and expires inactive sessions", async () => {
    const created = await createDocument(owner.id, { title: "Presence" });
    await addCollaborator(owner.id, created.id, {
      email: commenter.email,
      permission: "COMMENTER",
    });

    await touchPresence(owner.id, created.id, true);
    await touchPresence(commenter.id, created.id, true);

    let presence = await listPresence(owner.id, created.id);
    const ownerEntry = presence.find((entry) => entry.userId === owner.id);
    const commenterEntry = presence.find((entry) => entry.userId === commenter.id);
    expect(ownerEntry?.mode).toBe("EDITING");
    // A commenter heartbeat never claims editing rights.
    expect(commenterEntry?.mode).toBe("VIEWING");

    await prisma.documentPresence.updateMany({
      where: { documentId: created.id, userId: owner.id },
      data: {
        lastSeenAt: new Date(Date.now() - PRESENCE_INACTIVITY_TIMEOUT_MS - 1000),
      },
    });

    presence = await listPresence(owner.id, created.id);
    expect(presence.some((entry) => entry.userId === owner.id)).toBe(false);
    expect(
      await prisma.documentPresence.count({
        where: { documentId: created.id, userId: owner.id },
      }),
    ).toBe(0);
  });
});
