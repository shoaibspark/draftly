import { NextResponse } from "next/server";
import mammoth from "mammoth";
import path from "node:path";

import { ApiError, errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { normalizeTiptapContent } from "@/lib/content";
import { createDocument } from "@/lib/documents";
import { htmlToContent, textFileToContent } from "@/lib/import-content";
import {
  ACCEPTED_IMPORT_EXTENSIONS,
  MAX_IMPORT_BYTES,
} from "@/lib/validations";

function cleanTitle(filename: string) {
  const base = path.basename(filename, path.extname(filename)).trim();
  return (base || "Imported document").slice(0, 200);
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError(400, "Upload a file using multipart form data.");
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      throw new ApiError(400, "Choose a file to import.");
    }

    const extension = path.extname(file.name).toLowerCase();
    if (!ACCEPTED_IMPORT_EXTENSIONS.includes(extension as (typeof ACCEPTED_IMPORT_EXTENSIONS)[number])) {
      throw new ApiError(
        400,
        "Unsupported file type. Upload a .txt, .md, or .docx document.",
      );
    }

    if (file.size === 0) {
      throw new ApiError(400, "That file is empty.");
    }

    if (file.size > MAX_IMPORT_BYTES) {
      throw new ApiError(413, "Files must be 5 MB or smaller.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let content: unknown;

    if (extension === ".docx") {
      // DOCX files are ZIP archives; verify the magic bytes rather than trusting
      // the browser-provided MIME type or the file extension.
      if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
        throw new ApiError(400, "That file does not look like a valid Word document.");
      }

      try {
        const result = await mammoth.convertToHtml({ buffer });
        content = htmlToContent(result.value);
      } catch {
        throw new ApiError(400, "We could not read that Word document.");
      }
    } else {
      if (buffer.includes(0)) {
        throw new ApiError(400, "That file does not appear to be plain text.");
      }

      const text = buffer.toString("utf8");
      content = textFileToContent(text, extension);
    }

    const document = await createDocument(user.id, {
      title: cleanTitle(file.name),
      content: normalizeTiptapContent(content),
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
