import { NextResponse } from "next/server";

import { ApiError, errorResponse, parseJson } from "@/lib/api";
import {
  SESSION_COOKIE,
  createSession,
  sessionCookieOptions,
  toPublicUser,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validations";

export async function POST(request: Request) {
  try {
    const { email } = await parseJson(request, loginSchema);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new ApiError(401, "That demo account does not exist.");
    }

    await prisma.session.deleteMany({
      where: { userId: user.id, expiresAt: { lt: new Date() } },
    });

    const { token, expiresAt } = await createSession(user.id);
    const response = NextResponse.json({ user: toPublicUser(user) });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
