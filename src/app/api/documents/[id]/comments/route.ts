import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { addComment, listComments } from "@/lib/comments";
import { createCommentSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const comments = await listComments(user.id, id);
    return NextResponse.json({ comments });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJson(request, createCommentSchema);
    const comment = await addComment(user.id, id, input.content);
    return NextResponse.json({ comment }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
