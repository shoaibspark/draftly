import { getSchema } from "@tiptap/core";
import * as Y from "yjs";
import { z } from "zod";
import { NextResponse } from "next/server";

import { ApiError, errorResponse, parseJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { normalizeTiptapContent } from "@/lib/content";
import { createEditorExtensions } from "@/lib/editor-extensions";
import { getDocumentAccess } from "@/lib/permissions";
import { canEditRole } from "@/lib/roles";
import {
  broadcastAwareness,
  broadcastMessage,
  getOrCreateDocumentState,
  registerClient,
  unregisterClient,
  type SseClient,
} from "@/lib/sse-manager";

type RouteContext = { params: Promise<{ id: string }> };

const encodedUpdate = z
  .string()
  .min(1)
  .max(1_500_000)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/);

const collaborationMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("update"),
    updates: z.array(encodedUpdate).min(1).max(10),
  }),
  z.object({
    type: z.literal("awareness"),
    update: encodedUpdate.max(100_000),
  }),
]);

function decodeUpdate(encoded: string): Uint8Array {
  try {
    const binary = atob(encoded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    throw new ApiError(400, "Collaboration update is not valid base64.");
  }
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const access = await getDocumentAccess(user.id, id);
    if (!access) throw new ApiError(404, "Document not found.");

    if (!(request.headers.get("accept") ?? "").includes("text/event-stream")) {
      return Response.json({ ok: true });
    }

    const schema = getSchema(createEditorExtensions());
    const ydoc = getOrCreateDocumentState(
      id,
      normalizeTiptapContent(access.document.content),
      schema,
    );
    const encoder = new TextEncoder();
    let client: SseClient | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    const removeClient = () => {
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
      if (client) {
        unregisterClient(id, client);
        client = null;
      }
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        client = {
          controller,
          encoder,
          userId: user.id,
          lastSeen: Date.now(),
        };
        registerClient(id, client, ydoc);
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "connected" })}\n\n`),
        );
        heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": keep-alive\n\n"));
          } catch {
            removeClient();
          }
        }, 20_000);
      },
      cancel: removeClient,
    });

    request.signal.addEventListener("abort", removeClient, { once: true });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const input = await parseJson(request, collaborationMessageSchema);
    const access = await getDocumentAccess(user.id, id);
    if (!access) throw new ApiError(404, "Document not found.");

    if (input.type === "update") {
      if (!canEditRole(access.role)) {
        throw new ApiError(403, "You don't have permission to edit this document.");
      }

      const schema = getSchema(createEditorExtensions());
      const ydoc = getOrCreateDocumentState(
        id,
        normalizeTiptapContent(access.document.content),
        schema,
      );

      for (const encoded of input.updates) {
        const update = decodeUpdate(encoded);
        try {
          Y.applyUpdate(ydoc, update, user.id);
        } catch {
          throw new ApiError(400, "Collaboration update is invalid.");
        }
        broadcastMessage(id, { type: "update", update: encoded }, user.id);
      }
    } else {
      broadcastAwareness(id, user.id, input.update);
    }

    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
