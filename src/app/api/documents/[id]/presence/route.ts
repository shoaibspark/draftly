import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { clearPresence, listPresence, touchPresence } from "@/lib/presence";
import { presenceSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const presence = await listPresence(user.id, id);
    return NextResponse.json({ presence });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJson(request, presenceSchema);
    await touchPresence(user.id, id, input.editing ?? false);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await clearPresence(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
