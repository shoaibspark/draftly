import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import {
  createDocument,
  listOwnedDocuments,
  listRecentDocuments,
  listSharedDocuments,
} from "@/lib/documents";
import { createDocumentSchema } from "@/lib/validations";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") ?? "owned";
    const query = searchParams.get("q")?.trim().slice(0, 120) || undefined;

    const documents =
      scope === "shared"
        ? await listSharedDocuments(user.id, query)
        : scope === "recent"
          ? await listRecentDocuments(user.id)
          : await listOwnedDocuments(user.id, query);

    return NextResponse.json({ documents });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const input = await parseJson(request, createDocumentSchema);
    const document = await createDocument(user.id, input);
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
