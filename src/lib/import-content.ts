import { generateJSON } from "@tiptap/html/server";
import type { JSONContent } from "@tiptap/react";

import {
  htmlToPlainText,
  markdownToContent,
  plainTextToContent,
} from "@/lib/content";
import { createEditorExtensions } from "@/lib/editor-extensions";

const extensions = createEditorExtensions();

export function htmlToContent(html: string): JSONContent {
  const normalized = html
    .replace(/<h([4-6])>/gi, "<h3>")
    .replace(/<\/h[4-6]>/gi, "</h3>");

  try {
    const json = generateJSON(normalized, extensions) as JSONContent;
    if (json?.type === "doc" && Array.isArray(json.content) && json.content.length > 0) {
      return json;
    }
  } catch (error) {
    console.warn("[draftly] HTML conversion failed, falling back to plain text", error);
  }

  return plainTextToContent(htmlToPlainText(normalized));
}

export function textFileToContent(text: string, extension: string) {
  return extension === ".md" || extension === ".markdown"
    ? markdownToContent(text)
    : plainTextToContent(text);
}
