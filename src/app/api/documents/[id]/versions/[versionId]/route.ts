import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getVersion } from "@/lib/documents";

type RouteContext = { params: Promise<{ id: string; versionId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, versionId } = await params;
    const version = await getVersion(user.id, id, versionId);
    return NextResponse.json({ version });
  } catch (error) {
    return errorResponse(error);
  }
}
