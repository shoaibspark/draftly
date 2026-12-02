import { NextResponse } from "next/server";

import { ApiError, errorResponse } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { exportDocumentMarkdown } from "@/lib/export";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") ?? "md";

    if (format !== "md") {
      throw new ApiError(400, "That export format is not available yet.");
    }

    const { filename, markdown } = await exportDocumentMarkdown(user.id, id);

    return new NextResponse(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
