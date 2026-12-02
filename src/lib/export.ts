import { generateHTML } from "@tiptap/html";
import type { JSONContent } from "@tiptap/react";
import TurndownService from "turndown";

import { ApiError } from "@/lib/api";
import { createEditorExtensions } from "@/lib/editor-extensions";
import { getDocumentAccess } from "@/lib/permissions";
import { prisma } from "@/lib/db";

export type MarkdownExport = {
  filename: string;
  markdown: string;
};

export function slugifyFilename(title: string) {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "document";
}

/**
 * Convert TipTap JSON to Markdown through HTML. TipTap renders the document
 * with the same extension set the editor uses, and Turndown handles the
 * Markdown syntax, so this stays in step with formatting the app supports.
 */
export function documentToMarkdown(document: { title: string; content: JSONContent }) {
  const html = generateHTML(document.content, createEditorExtensions());

  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    hr: "---",
  });

  // Markdown has no underline syntax. Keeping the inline HTML tag preserves
  // the emphasis instead of silently dropping it.
  turndown.addRule("underline", {
    filter: ["u"],
    replacement: (content) => (content.trim() ? `<u>${content}</u>` : ""),
  });
  turndown.addRule("strikethrough", {
    filter: ["s", "del"],
    replacement: (content) => (content.trim() ? `~~${content}~~` : ""),
  });

  const body = turndown.turndown(html).trim();
  const title = document.title.trim() || "Untitled document";
  const titleHeading = `# ${title}`;

  if (!body) return `${titleHeading}\n`;
  if (body.startsWith(titleHeading)) return `${body}\n`;
  return `${titleHeading}\n\n${body}\n`;
}

export async function exportDocumentMarkdown(
  userId: string,
  documentId: string,
): Promise<MarkdownExport> {
  const access = await getDocumentAccess(userId, documentId);
  if (!access) throw new ApiError(404, "Document not found.");

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { title: true, content: true },
  });
  if (!document) throw new ApiError(404, "Document not found.");

  return {
    filename: `${slugifyFilename(document.title)}.md`,
    markdown: documentToMarkdown({
      title: document.title,
      content: document.content as JSONContent,
    }),
  };
}
