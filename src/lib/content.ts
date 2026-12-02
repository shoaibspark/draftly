import type { JSONContent } from "@tiptap/react";

import { ApiError } from "@/lib/api";
import { EMPTY_DOCUMENT } from "@/lib/types";

const MAX_CONTENT_CHARS = 2_000_000;

export function normalizeTiptapContent(input: unknown): JSONContent {
  if (!input || typeof input !== "object") {
    throw new ApiError(400, "Document content is invalid.");
  }

  const candidate = input as JSONContent;
  if (candidate.type !== "doc") {
    throw new ApiError(400, "Document content must be a Tiptap document.");
  }

  const content = Array.isArray(candidate.content) ? candidate.content : [];
  if (content.length > 50_000) {
    throw new ApiError(400, "Document content is too large.");
  }

  const serialized = JSON.stringify({ type: "doc", content });
  if (serialized.length > MAX_CONTENT_CHARS) {
    throw new ApiError(413, "Document content is too large to save.");
  }

  return { type: "doc", content };
}

export function emptyContent(): JSONContent {
  return structuredClone(EMPTY_DOCUMENT);
}

export function isEffectivelyEmpty(content: JSONContent) {
  return !content.content || content.content.length === 0;
}

const paragraph = (value: string): JSONContent => ({
  type: "paragraph",
  ...(value ? { content: [{ type: "text", text: value }] } : {}),
});

/** Convert plain text into one paragraph per non-empty line. */
export function plainTextToContent(value: string): JSONContent {
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  const content: JSONContent[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed) content.push(paragraph(trimmed));
  }

  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

type InlineNode = JSONContent;

function parseInline(input: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let index = 0;

  const pushText = (value: string) => {
    if (value) nodes.push({ type: "text", text: value });
  };

  while (index < input.length) {
    const rest = input.slice(index);

    const linkMatch = /^\[([^\]]+)\]\(([^)\s]+)\)/.exec(rest);
    if (linkMatch) {
      nodes.push({
        type: "text",
        text: linkMatch[1],
        marks: [{ type: "link", attrs: { href: linkMatch[2] } }],
      });
      index += linkMatch[0].length;
      continue;
    }

    const boldMatch = /^\*\*([^*]+)\*\*/.exec(rest);
    if (boldMatch) {
      nodes.push({ type: "text", text: boldMatch[1], marks: [{ type: "bold" }] });
      index += boldMatch[0].length;
      continue;
    }

    const italicMatch = /^[*_]([^*_]+)[*_]/.exec(rest);
    if (italicMatch) {
      nodes.push({ type: "text", text: italicMatch[1], marks: [{ type: "italic" }] });
      index += italicMatch[0].length;
      continue;
    }

    const codeMatch = /^`([^`]+)`/.exec(rest);
    if (codeMatch) {
      nodes.push({ type: "text", text: codeMatch[1], marks: [{ type: "code" }] });
      index += codeMatch[0].length;
      continue;
    }

    const nextSpecial = rest.slice(1).search(/[[*_`]/);
    const chunkLength = nextSpecial === -1 ? rest.length : nextSpecial + 1;
    pushText(rest.slice(0, chunkLength));
    index += chunkLength;
  }

  return nodes;
}

function paragraphFromInline(value: string): JSONContent {
  const content = parseInline(value);
  return content.length ? { type: "paragraph", content } : paragraph("");
}

/**
 * A deliberately small Markdown reader covering the constructs Draftly can
 * edit: headings, paragraphs, lists, quotes, code fences, rules, and the
 * common inline marks. It is not a full CommonMark implementation.
 */
export function markdownToContent(value: string): JSONContent {
  const lines = value.replace(/\r\n?/g, "\n").split("\n");
  const content: JSONContent[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const code: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      content.push({
        type: "codeBlock",
        content: code.length ? [{ type: "text", text: code.join("\n") }] : [],
      });
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      content.push({
        type: "heading",
        attrs: { level: Math.min(headingMatch[1].length, 3) },
        content: parseInline(headingMatch[2]),
      });
      index += 1;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      content.push({ type: "horizontalRule" });
      index += 1;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: JSONContent[] = [];
      while (index < lines.length && /^[-*+]\s+/.test(lines[index].trim())) {
        items.push({
          type: "listItem",
          content: [paragraphFromInline(lines[index].trim().replace(/^[-*+]\s+/, ""))],
        });
        index += 1;
      }
      content.push({ type: "bulletList", content: items });
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: JSONContent[] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index].trim())) {
        items.push({
          type: "listItem",
          content: [paragraphFromInline(lines[index].trim().replace(/^\d+[.)]\s+/, ""))],
        });
        index += 1;
      }
      content.push({ type: "orderedList", content: items });
      continue;
    }

    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith("> ")) {
        quoteLines.push(lines[index].trim().slice(2));
        index += 1;
      }
      content.push({
        type: "blockquote",
        content: quoteLines.map((quoteLine) => paragraphFromInline(quoteLine)),
      });
      continue;
    }

    const paragraphLines = [trimmed];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (
        !next ||
        /^(#{1,6})\s+/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+[.)]\s+/.test(next) ||
        next.startsWith("> ") ||
        next.startsWith("```")
      ) {
        break;
      }
      paragraphLines.push(next);
      index += 1;
    }

    content.push(paragraphFromInline(paragraphLines.join(" ")));
  }

  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** Strip HTML tags, used as a safe fallback when HTML parsing fails. */
export function htmlToPlainText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n");
}
