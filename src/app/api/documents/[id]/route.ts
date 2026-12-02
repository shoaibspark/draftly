import { NextResponse } from "next/server";

import { ApiError, errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import {
  deleteDocument,
  getDocumentDetail,
  updateDocument,
} from "@/lib/documents";
import { updateDocumentSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const document = await getDocumentDetail(user.id, id);

    if (!document) {
      throw new ApiError(404, "Document not found.");
    }

    return NextResponse.json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJson(request, updateDocumentSchema);
    const document = await updateDocument(user.id, id, input);
    return NextResponse.json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await deleteDocument(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
