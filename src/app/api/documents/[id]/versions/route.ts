import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { listVersions } from "@/lib/documents";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const versions = await listVersions(user.id, id);
    return NextResponse.json({ versions });
  } catch (error) {
    return errorResponse(error);
  }
}
