import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { addCollaborator } from "@/lib/documents";
import { shareDocumentSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJson(request, shareDocumentSchema);
    const collaborator = await addCollaborator(user.id, id, input);
    return NextResponse.json({ collaborator }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
