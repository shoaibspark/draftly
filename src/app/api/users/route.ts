import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { searchUsers } from "@/lib/documents";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim().slice(0, 120) ?? "";
    const users = await searchUsers(user.id, query);
    return NextResponse.json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}
