import { NextResponse } from "next/server";

import { errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { removeCollaborator, updateCollaboratorPermission } from "@/lib/documents";
import { updatePermissionSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string; shareId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, shareId } = await params;
    const { permission } = await parseJson(request, updatePermissionSchema);
    const collaborator = await updateCollaboratorPermission(
      user.id,
      id,
      shareId,
      permission,
    );
    return NextResponse.json({ collaborator });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id, shareId } = await params;
    await removeCollaborator(user.id, id, shareId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
