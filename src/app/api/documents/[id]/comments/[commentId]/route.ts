import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteComment, updateComment } from "@/lib/comments";
import { updateCommentSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string; commentId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, commentId } = await params;
    const input = await parseJson(request, updateCommentSchema);
    const comment = await updateComment(user.id, id, commentId, input);
    return NextResponse.json({ comment });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, commentId } = await params;
    await deleteComment(user.id, id, commentId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
