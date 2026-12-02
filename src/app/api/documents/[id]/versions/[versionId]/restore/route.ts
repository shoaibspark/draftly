import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { restoreVersion } from "@/lib/documents";

type RouteContext = { params: Promise<{ id: string; versionId: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, versionId } = await params;
    const document = await restoreVersion(user.id, id, versionId);
    return NextResponse.json({ document });
  } catch (error) {
    return errorResponse(error);
  }
}
