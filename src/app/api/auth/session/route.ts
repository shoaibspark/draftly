import { NextResponse } from "next/server";

import { errorResponse } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
